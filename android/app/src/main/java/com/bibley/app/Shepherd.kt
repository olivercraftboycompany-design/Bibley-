package com.bibley.app

import android.app.ActivityManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.PowerManager
import android.os.StatFs
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile

/**
 * "Big model": the Bibley Big-Model Engine (Shepherd Method) — large mixture-of-experts models that stream their
 * experts from storage. Opt-in (off by default). On first use a quick device check picks the method and model tier.
 * Bibley names only in the UI; model and engine credits live in Settings > About (see [ABOUT]).
 */
object Shepherd {
    // New settings keys (existing keys are untouched).
    const val KEY_ON = "bigModelOn"
    const val KEY_CHECK = "bigModelCheck"
    const val KEY_PICK = "bigModelPick"

    private const val HF = "https://huggingface.co/"

    val presets: List<NativeLLM.Preset> = listOf(
        NativeLLM.Preset("bibley-big", "Bibley Big",
            "Our largest model (30B mixture-of-experts, about 3B active per word). Its experts stream from storage, so it runs on phones with far less RAM than its size.",
            "unsloth/Qwen3-30B-A3B-GGUF", "Qwen3-30B-A3B-Q3_K_M.gguf", null,
            listOf(NativeLLM.FileSpec("Qwen3-30B-A3B-Q3_K_M.gguf", 14_711_847_488L, "a63f06070fccd2e3a329f3bfe5e996709a7f305d04c6acf2c8ae900c4723fffa")),
            null, 8, false, "Best on phones with fast storage and 8 GB+ RAM. Speed depends on storage speed.",
            engine = "shepherd", base = HF + "unsloth/Qwen3-30B-A3B-GGUF/resolve/main/"),
        NativeLLM.Preset("bibley-big-lite", "Bibley Big Lite",
            "The same 30B model packed smaller (2-bit experts). Works on mid-range and older phones with a small expert cache — slowly.",
            "unsloth/Qwen3-30B-A3B-GGUF", "Qwen3-30B-A3B-Q2_K.gguf", null,
            listOf(NativeLLM.FileSpec("Qwen3-30B-A3B-Q2_K.gguf", 11_258_610_240L, "db3ce897ccc9e7d9dbf17fe083cae7880a2092aa473b45eba8b77715aa9ca170")),
            null, 4, false, "Slow on older phones (short answers recommended).",
            engine = "shepherd", base = HF + "unsloth/Qwen3-30B-A3B-GGUF/resolve/main/"),
        NativeLLM.Preset("bibley-compact", "Bibley Compact",
            "A small mixture-of-experts model (3B, under 1B active per word) for phones with little RAM or storage.",
            "bartowski/granite-3.1-3b-a800m-instruct-GGUF", "granite-3.1-3b-a800m-instruct-Q4_K_M.gguf", null,
            listOf(NativeLLM.FileSpec("granite-3.1-3b-a800m-instruct-Q4_K_M.gguf", 2_016_888_384L, "48e0edcd578fd4462f26127f04c651d0e650741110185297741089aea01a82b3")),
            null, 3, false, "Quick on most phones.",
            engine = "shepherd", base = HF + "bartowski/granite-3.1-3b-a800m-instruct-GGUF/resolve/main/"),
    )

    fun enabled(c: Context): Boolean = Prefs.of(c).getBoolean(KEY_ON, false)
    fun setEnabled(c: Context, on: Boolean) { Prefs.of(c).edit().putBoolean(KEY_ON, on).apply() }
    fun lastCheck(c: Context): JSONObject? = Prefs.of(c).getString(KEY_CHECK, null)?.let { runCatching { JSONObject(it) }.getOrNull() }
    /** The user's override, or the device check's pick. */
    fun pickedPreset(c: Context): String =
        Prefs.of(c).getString(KEY_PICK, null)?.takeIf { it.isNotBlank() } ?: lastCheck(c)?.optString("preset").orEmpty()
    fun setOverride(c: Context, id: String?) { Prefs.of(c).edit().putString(KEY_PICK, id ?: "").apply() }

    fun status(c: Context): JSONObject = JSONObject().put("enabled", enabled(c)).put("picked", pickedPreset(c))
        .put("check", lastCheck(c) ?: JSONObject.NULL).put("engineAvailable", ShepherdEngine.available())

    // ---------------- device check ----------------
    class Device(
        val soc: String, val htpArch: Int, val vulkan: Boolean, val ramGb: Double, val freeRamGb: Double,
        val freeStorageGb: Double, val readGbps: Double, val readMeasured: Boolean, val android: Int,
        val thermal: Int, val is64: Boolean, val cpuCores: Int, val dotprod: Boolean,
    )

    class Pick(val method: String, val preset: String?, val title: String, val detail: String, val cacheGb: Double)

    /** Pure decision logic (unit-tested): which method and model tier fit this phone. */
    fun decide(d: Device): Pick {
        val hot = d.thermal >= 3 // PowerManager.THERMAL_STATUS_SEVERE or worse
        if (!d.is64 || d.android < 26 || d.ramGb < 2.5 || d.freeStorageGb < 2.6) {
            return Pick("cloud", null, "Bibley Cloud is the best fit",
                "This phone is a little short on " + (if (!d.is64 || d.android < 26) "system support" else if (d.ramGb < 2.5) "memory" else "free storage") +
                    " for an on-phone big model. Bibley Cloud gives you the same help without using your phone's space or battery.", 0.0)
        }
        // flagship Snapdragon with a supported NPU and lots of RAM: the fastest path is the NPU Phone AI model
        if (d.htpArch >= 73 && d.ramGb >= 11 && d.freeStorageGb >= 15.5 && !hot) {
            return Pick("npu", "qwen35-35b-npu", "Fastest: the phone's AI chip",
                "Your phone has a supported AI chip and plenty of memory, so Bibley uses the chip-accelerated big model.", 0.0)
        }
        val cache = ((d.freeRamGb.coerceAtMost(d.ramGb * 0.6)) * 0.6).coerceIn(0.3, 6.0)
        val fastStorage = d.readGbps >= 0.9
        if (d.ramGb >= 7.5 && d.freeStorageGb >= 15.5 && fastStorage && !hot) {
            return Pick("stream", "bibley-big", "Big model, streamed from storage",
                "Bibley keeps the core of the model in memory and reads the rest from your fast storage as needed.", cache)
        }
        if (d.ramGb >= 3.5 && d.freeStorageGb >= 12.0 && d.readGbps >= 0.35) {
            return Pick("stream-lite", "bibley-big-lite", "Big model (lighter pack), streamed",
                "Your phone can run the big model with a smaller memory cache. Answers will come slowly — best for short questions.", cache.coerceAtMost(1.5))
        }
        return Pick("compact", "bibley-compact", "Compact model",
            "Your phone's memory or storage suits the compact model best. It's quick and works fully offline.", cache.coerceAtMost(1.0))
    }

    private fun thermalStatus(c: Context): Int = if (Build.VERSION.SDK_INT >= 29)
        (c.getSystemService(Context.POWER_SERVICE) as PowerManager).currentThermalStatus else 0

    private fun hasVulkan(c: Context): Boolean = Build.VERSION.SDK_INT >= 24 &&
        c.packageManager.hasSystemFeature(PackageManager.FEATURE_VULKAN_HARDWARE_VERSION, 0x401000)

    /** Short storage read benchmark (64 MB temp file in the models folder). Returns GB/s and whether the cache was bypassed. */
    private fun storageSpeed(dir: File): Pair<Double, Boolean> {
        val f = File(dir, ".speedtest")
        return try {
            val buf = ByteArray(4 shl 20) { (it * 31).toByte() }
            RandomAccessFile(f, "rw").use { raf -> repeat(16) { raf.write(buf) }; raf.fd.sync() }
            val native = ShepherdEngine.readSpeed(f.path, 64L shl 20)
            if (native > 0) native / 1e9 to true
            else {
                val t0 = System.nanoTime(); var n = 0L
                f.inputStream().use { s -> while (true) { val r = s.read(buf); if (r < 0) break; n += r } }
                (n / ((System.nanoTime() - t0) / 1e9) / 1e9).coerceAtMost(3.0) to false
            }
        } catch (_: Exception) { 0.5 to false } finally { f.delete() }
    }

    fun runCheck(c: Context): JSONObject {
        val am = c.getSystemService(ActivityManager::class.java)
        val mi = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        val dir = NativeLLM.modelsDir()
        val (speed, measured) = storageSpeed(dir)
        val features = NativeLLM.cpuFeatures
        val d = Device(
            soc = NativeLLM.socModel.ifBlank { Build.HARDWARE ?: "" }, htpArch = NativeLLM.htpArch, vulkan = hasVulkan(c),
            ramGb = phoneRamClassGb(mi.totalMem).toDouble(), freeRamGb = mi.availMem / 1073741824.0,
            freeStorageGb = runCatching { StatFs(dir.path).availableBytes / 1e9 }.getOrDefault(0.0),
            readGbps = speed, readMeasured = measured, android = Build.VERSION.SDK_INT, thermal = thermalStatus(c),
            is64 = NativeLLM.is64, cpuCores = Runtime.getRuntime().availableProcessors(), dotprod = "asimddp" in features,
        )
        val p = decide(d)
        val o = JSONObject().put("time", System.currentTimeMillis())
            .put("soc", d.soc).put("npu", if (d.htpArch >= 73) "supported" else "none").put("vulkan", d.vulkan)
            .put("ramGb", d.ramGb).put("freeRamGb", d.freeRamGb).put("freeStorageGb", d.freeStorageGb)
            .put("readGbps", d.readGbps).put("readMeasured", d.readMeasured).put("android", d.android)
            .put("thermal", d.thermal).put("cores", d.cpuCores).put("dotprod", d.dotprod)
            .put("method", p.method).put("preset", p.preset ?: "").put("title", p.title).put("detail", p.detail).put("cacheGb", p.cacheGb)
        Prefs.of(c).edit().putString(KEY_CHECK, o.toString()).apply()
        return o
    }

    const val ABOUT = "Big model uses the Bibley Big-Model Engine (the Shepherd Method), Bibley's own code built on llama.cpp and ggml " +
        "\u00a9 the ggml authors, MIT License. Models: Qwen3-30B-A3B by the Qwen team (Apache-2.0, GGUF files by Unsloth) and " +
        "Granite 3.1 3B-A800M by IBM (Apache-2.0, GGUF files by bartowski), downloaded from Hugging Face."
}

/** JNI wrapper for libbibley_shepherd.so. Every call is safe when the library is missing (older builds). */
object ShepherdEngine {
    @JvmStatic private external fun nativeOpen(model: String, profile: String, nCtx: Int, threads: Int, budget: Long, kv: Int, prefetch: Boolean): String
    @JvmStatic private external fun nativeClose()
    @JvmStatic private external fun nativeStop()
    @JvmStatic private external fun nativeTrim(level: Int)
    @JvmStatic private external fun nativeChat(messages: String, maxTok: Int, temp: Float, topP: Float, topK: Int, cb: NativeLLM.PieceCb): String
    @JvmStatic private external fun nativeStats(): String
    @JvmStatic private external fun nativeReadSpeed(path: String, maxBytes: Long): Double

    @Volatile private var state = 0 // 0 unknown, 1 loaded, -1 missing
    @Volatile var opened = false
    private var callbacks: ComponentCallbacks2? = null

    @Synchronized fun available(): Boolean {
        if (state == 0) state = try { System.loadLibrary("bibley_shepherd"); 1 } catch (_: Throwable) { -1 }
        return state == 1
    }

    fun readSpeed(path: String, maxBytes: Long): Double = if (available()) try { nativeReadSpeed(path, maxBytes) } catch (_: Throwable) { -1.0 } else -1.0

    fun open(c: Context, model: String, nCtx: Int): String {
        if (!available()) return "Big model isn't included in this version of the app."
        val check = Shepherd.lastCheck(c)
        val cacheGb = check?.optDouble("cacheGb", 1.0) ?: 1.0
        val am = c.getSystemService(ActivityManager::class.java)
        val mi = ActivityManager.MemoryInfo().also { am.getMemoryInfo(it) }
        // RAM budget: dense weights + KV + expert cache; never more than half of what is free right now
        val budget = minOf((cacheGb * 1.0e9).toLong() + 2_000_000_000L, mi.availMem / 2).coerceAtLeast(600_000_000L)
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 8).let { if (it > 4) 4 else it }
        val err = try { nativeOpen(model, "", nCtx, threads, budget, 1, false) /* prefetch off until measured on a phone, see engine/BENCHMARKS.md */ } catch (t: Throwable) { t.message ?: "Engine failed to start" }
        opened = err.isEmpty()
        if (opened && callbacks == null) {
            callbacks = object : ComponentCallbacks2 {
                override fun onTrimMemory(level: Int) {
                    if (!opened) return
                    @Suppress("DEPRECATION")
                    when {
                        level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL -> nativeTrim(2)
                        level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW -> nativeTrim(1)
                    }
                }
                override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {}
                @Deprecated("") override fun onLowMemory() { if (opened) nativeTrim(2) }
            }.also { c.applicationContext.registerComponentCallbacks(it) }
        }
        return err
    }

    fun chat(messages: String, maxTok: Int, temp: Float, topP: Float, topK: Int, onPiece: (ByteArray) -> Boolean): String {
        if (!opened) return "The big model is not loaded."
        return try {
            nativeChat(messages, maxTok, temp, topP, topK, object : NativeLLM.PieceCb { override fun onPiece(b: ByteArray) = onPiece(b) })
        } catch (t: Throwable) { t.message ?: "Generation failed" }
    }

    fun stats(): JSONObject = if (opened) runCatching { JSONObject(nativeStats()) }.getOrDefault(JSONObject()) else JSONObject()
    fun stop() { if (opened) runCatching { nativeStop() } }
    fun close() { if (opened) { runCatching { nativeClose() }; opened = false } }
}
