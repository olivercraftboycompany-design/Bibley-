package com.bibley.app

import android.app.ActivityManager
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.StatFs
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors

/**
 * On-device LLM for the Study Assistant: MobiInfer's llama.cpp-omni engine (prebuilt native libs from
 * MobiInfer-Android v0.5.14, (c) 2026 Erhu Feng, Apache-2.0 + commercial-use terms, used non-commercially)
 * driven by Bibley's own JNI layer (libbibley_llm.so). Models are downloaded, never bundled.
 */
object NativeLLM {
    class FileSpec(val path: String, val size: Long, val sha256: String?)
    class Preset(
        val id: String, val name: String, val blurb: String, val repo: String,
        val mainFile: String, val expertsDir: String?, val files: List<FileSpec>, val sumsFile: FileSpec?,
        val minRamGb: Int, val needsNpu: Boolean, val speed: String,
        /** "mobi" = the existing Phone AI engine, "shepherd" = the Bibley Big-Model Engine (opt-in "Big model"). */
        val engine: String = "mobi",
        /** File URL prefix; defaults to ModelScope's resolve/master for [repo]. */
        val base: String? = null,
    ) {
        val totalBytes get() = files.sumOf { it.size }
        val fileBase get() = base ?: (MS + repo + "/resolve/master/")
        val isBig get() = engine == "shepherd"
    }

    private const val MS = "https://modelscope.cn/models/"

    // Qwen3.5-35B-A3B NPU bundle: experts-stripped dense GGUF + 41 tiled expert layers (LES streaming).
    // Per-file SHA-256 comes from the repo's SHA256SUMS (itself pinned below). Vision projector and
    // speculative drafts are skipped (text-only, plain decoding).
    private val npuFiles: List<FileSpec> = buildList {
        add(FileSpec("models/qwen35-les-hexagon.gguf", 1_295_504_224L, null))
        add(FileSpec("experts-htp-tiled/manifest.json", 317_601L, null))
        for (i in 0..40) add(FileSpec(String.format(Locale.ROOT, "experts-htp-tiled/layer_%03d.bin", i), NPU_LAYER, null))
    }

    val presets: List<Preset> = listOf(
        Preset("qwen35-35b-npu", "Big — Qwen3.5 35B (MoE, 3B active)",
            "35B mixture-of-experts on the Snapdragon NPU. Experts stream from storage (MobiInfer LES).",
            "fengerhu1/Qwen3.5-35B-A3B-gguf-hexagon-q2k", "models/qwen35-les-hexagon.gguf", "experts-htp-tiled",
            npuFiles, FileSpec("SHA256SUMS", 4510L, "fb60ddd6a900eb7d222baab05c0ca255c5e383cee6c0b0489f5732cea2f857ce"),
            11, true, "About 8–12 words/s on Snapdragon 8 Gen 3 / Elite class NPUs (MobiInfer's figures)."),
        Preset("qwen35-35b-cpu", "Big — Qwen3.5 35B Q2_K (CPU)",
            "Same 35B MoE as one standard GGUF for phones without a supported NPU. Runs from storage (mmap).",
            "fengerhu1/Qwen3.5-35B-A3B-gguf-q2k", "Qwen3.5-35B-A3B-Q2_K.gguf", null,
            listOf(FileSpec("Qwen3.5-35B-A3B-Q2_K.gguf", 13_247_182_592L, "9e8949de1744178003889893410136ec6924490a84319c0571256d74d0c9b9a3")),
            null, 11, false, "Slow: about 0.7–1.5 words/s on a flagship CPU. Best for short questions."),
        Preset("qwen3vl-4b", "Medium — Qwen3-VL 4B",
            "Smaller model for phones under 12 GB RAM. Quick and good for everyday study questions.",
            "Qwen/Qwen3-VL-4B-Instruct-GGUF", "Qwen3VL-4B-Instruct-Q4_K_M.gguf", null,
            listOf(FileSpec("Qwen3VL-4B-Instruct-Q4_K_M.gguf", 2_497_281_664L, "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a")),
            null, 4, false, "About 4–10 words/s on recent phones."),
    ) + Shepherd.presets
    // Per-layer size of the NPU bundle (all 41 layers are the same size).
    private const val NPU_LAYER = 310_378_496L

    // ---------- native ----------
    @JvmStatic private external fun nativeInit(libDir: String, npu: Boolean): String
    @JvmStatic private external fun nativeLoad(model: String, experts: String, backend: String, nCtx: Int, threads: Int, bank: Int): String
    @JvmStatic private external fun nativeUnload()
    @JvmStatic private external fun nativeStop()
    @JvmStatic private external fun nativeGenerate(roles: Array<String>, contents: Array<String>, maxTok: Int, temp: Float,
                                                   topP: Float, topK: Int, cb: PieceCb, counts: IntArray): String
    interface PieceCb { fun onPiece(b: ByteArray): Boolean }

    lateinit var app: Context
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val net = Executors.newSingleThreadExecutor()
    @Volatile private var libState = 0   // 0 unknown, 1 ok, -1 failed
    @Volatile var libError = ""
    @Volatile var devices = ""
    @Volatile var loadedId: String? = null
    @Volatile var loadedBackend = ""
    @Volatile var busy = false
    val listeners = CopyOnWriteArraySet<(JSONObject) -> Unit>()

    fun init(c: Context) { if (!::app.isInitialized) app = c.applicationContext }

    fun emit(o: JSONObject) { main.post { listeners.forEach { runCatching { it(o) } } } }

    // ---------- device ----------
    val socModel: String get() = if (Build.VERSION.SDK_INT >= 31) Build.SOC_MODEL ?: "" else ""
    /** Hexagon HTP arch from SoC model (same table MobiInfer uses), 0 = unknown/unsupported. */
    val htpArch: Int by lazy {
        val s = socModel.uppercase()
        fun has(t: String) = Regex("(^|[^A-Z0-9])$t(?![0-9])").containsMatchIn(s)
        when {
            has("SM8975") -> 85; has("SM8850") || has("SM8845") -> 81; has("SM8750") -> 79
            has("SM8650") || has("SM8635") || has("SM7675") || has("SM7550") -> 75; has("SM8550") -> 73
            else -> 0
        }
    }
    val cpuFeatures: Set<String> by lazy {
        try {
            File("/proc/cpuinfo").readLines().filter { it.startsWith("Features") }
                .map { it.substringAfter(":").trim().split(Regex("\\s+")).toSet() }
                .reduceOrNull { a, b -> a intersect b } ?: emptySet()
        } catch (_: Exception) { emptySet() }
    }
    val is64 get() = Build.SUPPORTED_ABIS.contains("arm64-v8a")
    /** Total RAM never changes, so read it once. */
    val ramGb: Double by lazy {
        val mi = ActivityManager.MemoryInfo()
        app.getSystemService(ActivityManager::class.java).getMemoryInfo(mi)
        mi.totalMem / 1073741824.0
    }
    val npuUsable get() = htpArch >= 73 && devices.contains("HTP")
    fun freeBytes(): Long = try { StatFs(modelsDir().path).availableBytes } catch (_: Exception) { 0L }
    fun onWifi(): Boolean {
        val cm = app.getSystemService(ConnectivityManager::class.java)
        val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
        return caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ||
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
    }

    /** Loads the native libraries once. Never throws. */
    @Synchronized fun ensureLibs(): Boolean {
        if (libState != 0) return libState == 1
        if (!is64) { libState = -1; libError = "Needs a 64-bit (arm64) phone."; return false }
        return try {
            val f = cpuFeatures
            if ("asimddp" in f && "i8mm" in f && "bf16" in f && ("fphp" in f || "asimdhp" in f)) {
                try { System.loadLibrary("ggml-cpu-v86") } catch (_: Throwable) {}
            }
            System.loadLibrary("bibley_llm")
            devices = nativeInit(app.applicationInfo.nativeLibraryDir, htpArch >= 73)
            libState = 1; true
        } catch (t: Throwable) { libState = -1; libError = "Engine failed to start: ${t.message}"; false }
    }

    fun isAvailable(): Boolean = is64 && Build.VERSION.SDK_INT >= 26 && ensureLibs()

    fun recommended(): String {
        val ram = ramGb
        return when {
            ram >= 11 && htpArch >= 73 -> "qwen35-35b-npu"
            ram >= 11 -> "qwen35-35b-cpu"
            else -> "qwen3vl-4b"
        }
    }

    // ---------- files ----------
    fun modelsDir(): File = File(app.getExternalFilesDir(null) ?: app.filesDir, "native-models").apply { mkdirs() }
    fun dir(p: Preset) = File(modelsDir(), p.id)
    fun preset(id: String) = presets.firstOrNull { it.id == id }
    fun installed(p: Preset) = File(dir(p), ".ok").exists()
    fun downloadedBytes(p: Preset): Long = p.files.sumOf { f ->
        val d = File(dir(p), f.path); val part = File(dir(p), f.path + ".part")
        if (d.exists()) d.length() else if (part.exists()) part.length() else 0L
    }

    // ---------- downloads ----------
    class Dl(val id: String) { @Volatile var stop = 0; @Volatile var state = "queued"; @Volatile var error = ""; @Volatile var speed = 0L }
    private val dls = ConcurrentHashMap<String, Dl>()

    fun download(id: String, allowCellular: Boolean): String {
        val p = preset(id) ?: return "Unknown model"
        if (installed(p)) return "Already downloaded"
        if (p.needsNpu && htpArch < 73) return "This model needs a Snapdragon NPU (8 Gen 2 or newer)."
        if (!allowCellular && !onWifi()) return "wifi_required"
        val need = p.totalBytes - downloadedBytes(p) + 300_000_000L
        if (freeBytes() < need) return "Not enough storage: needs %.1f GB free.".format(need / 1e9)
        synchronized(dls) {
            dls[id]?.let { if (it.state == "downloading" || it.state == "queued") return "" }
            val d = Dl(id); dls[id] = d
            net.execute { runDownload(p, d) }
        }
        emit(statusEvent(p))
        return ""
    }

    fun pause(id: String) { dls[id]?.let { it.stop = 1; if (it.state == "queued") it.state = "paused" }; preset(id)?.let { emit(statusEvent(it)) } }
    fun cancel(id: String) {
        val d = dls[id]
        if (d != null && (d.state == "downloading" || d.state == "queued")) d.stop = 2 else preset(id)?.let { delete(it.id) }
    }
    fun delete(id: String): Boolean {
        val p = preset(id) ?: return false
        if (loadedId == id) unload()
        dls[id]?.stop = 2
        dir(p).deleteRecursively(); dls.remove(id)
        emit(statusEvent(p)); return true
    }

    private fun open(url: String, from: Long): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 20_000; c.readTimeout = 60_000; c.instanceFollowRedirects = true
        c.setRequestProperty("User-Agent", "BibleyAndroid/${BuildConfig.VERSION_NAME}")
        if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
        return c
    }

    private fun sha256(f: File, d: Dl): String {
        val md = MessageDigest.getInstance("SHA-256"); val buf = ByteArray(1 shl 20)
        FileInputStream(f).use { s -> while (true) { if (d.stop != 0) return ""; val n = s.read(buf); if (n < 0) break; md.update(buf, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun runDownload(p: Preset, d: Dl) {
        try {
            if (d.stop != 0) return
            d.state = "downloading"; emit(statusEvent(p))
            val root = dir(p).apply { mkdirs() }
            val base = p.fileBase
            var sums = emptyMap<String, String>()
            p.sumsFile?.let { sf ->
                val txt = URL(base + sf.path).openStream().use { it.readBytes() }
                val got = MessageDigest.getInstance("SHA-256").digest(txt).joinToString("") { "%02x".format(it) }
                if (got != sf.sha256) throw Exception("Checksum list did not match")
                sums = String(txt).lines().mapNotNull { l -> l.trim().split(Regex("\\s+"), 2).takeIf { it.size == 2 }?.let { it[1].removePrefix("*").removePrefix("./") to it[0] } }.toMap()
            }
            var t0 = System.currentTimeMillis(); var bytesWin = 0L; var lastEmit = 0L
            for (f in p.files) {
                val dst = File(root, f.path); if (dst.exists()) continue
                val part = File(root, f.path + ".part"); part.parentFile?.mkdirs()
                val want = f.sha256 ?: sums[f.path] ?: throw Exception("No checksum for ${f.path}")
                var tries = 0
                while (true) {
                    if (d.stop != 0) break
                    var have = if (part.exists()) part.length() else 0L
                    if (have < f.size || f.size <= 0) try {
                        val c = open(base + f.path, have)
                        val code = c.responseCode
                        if (code == 416) { /* already complete */ } else {
                            if (code != 200 && code != 206) throw Exception("HTTP $code")
                            if (code == 200) have = 0
                            RandomAccessFile(part, "rw").use { raf ->
                                raf.setLength(have); raf.seek(have)
                                c.inputStream.use { ins ->
                                    val buf = ByteArray(256 * 1024)
                                    while (d.stop == 0) {
                                        val n = ins.read(buf); if (n < 0) break
                                        raf.write(buf, 0, n); bytesWin += n
                                        val now = System.currentTimeMillis()
                                        if (now - t0 >= 1000) { d.speed = bytesWin * 1000 / (now - t0); t0 = now; bytesWin = 0 }
                                        if (now - lastEmit > 700) { lastEmit = now; emit(statusEvent(p)) }
                                    }
                                }
                            }
                        }
                        c.disconnect()
                    } catch (e: Exception) {
                        if (d.stop != 0) break
                        if (++tries > 5) throw e
                        Thread.sleep(2000L * tries); continue
                    }
                    if (d.stop != 0) break
                    d.state = "verifying"; emit(statusEvent(p))
                    val got = sha256(part, d)
                    if (d.stop != 0) break
                    if (got == want) {
                        if (!part.renameTo(dst)) throw java.io.IOException("Couldn't save ${f.path}")
                        d.state = "downloading"
                        break
                    }
                    part.delete()
                    if (++tries > 2) throw Exception("Checksum failed for ${f.path}")
                    d.state = "downloading"
                }
                if (d.stop != 0) break
            }
            when (d.stop) {
                1 -> d.state = "paused"
                2 -> { root.deleteRecursively(); d.state = "cancelled"; dls.remove(p.id) }
                else -> { File(root, ".ok").writeText("ok"); d.state = "done"; dls.remove(p.id) }
            }
        } catch (e: Exception) {
            d.state = "error"; d.error = e.message ?: "Download failed"
        }
        emit(statusEvent(p))
    }

    // ---------- status ----------
    fun modelJson(p: Preset): JSONObject {
        val d = dls[p.id]
        val state = when {
            installed(p) -> if (loadedId == p.id) "loaded" else "installed"
            d != null -> d.state
            downloadedBytes(p) > 0 -> "paused"
            else -> "none"
        }
        val runnable = !p.needsNpu || htpArch >= 73
        return JSONObject().put("id", p.id).put("name", p.name).put("description", p.blurb).put("repo", p.repo)
            .put("url", MS + p.repo).put("sizeBytes", p.totalBytes).put("downloadedBytes", downloadedBytes(p))
            .put("state", state).put("error", d?.error ?: "").put("speedBps", d?.speed ?: 0)
            .put("minRamGb", p.minRamGb).put("needsNpu", p.needsNpu).put("runnable", runnable)
            .put("hidden", p.needsNpu && !runnable).put("speedNote", p.speed)
            .put("recommended", if (p.isBig) p.id == Shepherd.pickedPreset(app) else p.id == recommended())
            .put("warning", when {
                !runnable -> "Needs a Snapdragon 8 Gen 2 or newer NPU; it won't run on this phone."
                ramGb < p.minRamGb -> "This phone has %.0f GB RAM; %d GB+ is recommended.".format(ramGb, p.minRamGb)
                else -> ""
            })
    }
    fun statusEvent(p: Preset) = JSONObject().put("type", "download").put("model", modelJson(p))

    fun status(): JSONObject = JSONObject()
        .put("available", isAvailable()).put("error", libError).put("devices", devices)
        .put("soc", socModel).put("htpArch", htpArch).put("npu", npuUsable).put("ramGb", ramGb)
        .put("freeBytes", freeBytes()).put("wifi", onWifi()).put("recommended", recommended())
        .put("loaded", loadedId ?: JSONObject.NULL).put("backend", loadedBackend).put("busy", busy)
        .put("bigModel", Shepherd.status(app))

    /** Big-model presets only appear when the user has turned Big model on. */
    fun listModels(): JSONArray = JSONArray().apply {
        presets.forEach { if (!it.isBig || Shepherd.enabled(app)) put(modelJson(it).put("bigModel", it.isBig)) }
    }

    // ---------- inference ----------
    fun unload() { worker.execute {
        try { if (libState == 1) nativeUnload() } catch (_: Throwable) {}
        ShepherdEngine.close(); loadedId = null; loadedBackend = "" } }
    fun stop() { try { if (libState == 1) nativeStop() } catch (_: Throwable) {}; ShepherdEngine.stop() }

    private fun loadIfNeeded(p: Preset, backend: String, nCtx: Int): String {
        val want = if (p.needsNpu) "npu" else backend
        if (loadedId == p.id && loadedBackend.isNotEmpty() && (loadedBackend == want || want == "auto")) return ""
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 6).let { if (it > 4) 4 else it }
        val bank = if (ramGb >= 15) 128 else 64
        val experts = p.expertsDir?.let { File(dir(p), it).path } ?: ""
        val be = if (want == "auto") "cpu" else want
        emit(JSONObject().put("type", "loading").put("model", p.id))
        val err = nativeLoad(File(dir(p), p.mainFile).path, experts, be, nCtx, threads, bank)
        if (err.isEmpty()) { loadedId = p.id; loadedBackend = be } else { loadedId = null; loadedBackend = "" }
        return err
    }

    /** messagesJson: [{role, content}], options: {model, maxTokens, temperature, topP, topK, backend, nCtx}. */
    fun generate(requestId: String, messagesJson: String, optionsJson: String) {
        val opts = try { JSONObject(optionsJson.ifBlank { "{}" }) } catch (_: Exception) { JSONObject() }
        worker.execute {
            fun err(m: String) = emit(JSONObject().put("type", "error").put("requestId", requestId).put("message", m))
            try {
                val id = opts.optString("model", "").ifBlank { loadedId ?: presets.firstOrNull { installed(it) && (!it.isBig || Shepherd.enabled(app)) && modelJson(it).getBoolean("runnable") }?.id ?: "" }
                val p = preset(id) ?: return@execute err("No phone model downloaded yet.")
                if (!installed(p)) return@execute err("${p.name} is not downloaded yet.")
                if (p.isBig) {
                    if (!Shepherd.enabled(app)) return@execute err("Big model is turned off in Phone AI settings.")
                    busy = true
                    if (loadedId != p.id) {
                        try { if (libState == 1) nativeUnload() } catch (_: Throwable) {}
                        emit(JSONObject().put("type", "loading").put("model", p.id))
                        val le = ShepherdEngine.open(app, File(dir(p), p.mainFile).path, opts.optInt("nCtx", 4096))
                        if (le.isNotEmpty()) { loadedId = null; return@execute err(le) }
                        loadedId = p.id; loadedBackend = "shepherd"
                    }
                    val t0 = System.currentTimeMillis()
                    val e = ShepherdEngine.chat(messagesJson, opts.optInt("maxTokens", 768), opts.optDouble("temperature", 0.7).toFloat(),
                        opts.optDouble("topP", 0.9).toFloat(), opts.optInt("topK", 40)) { b ->
                        emit(JSONObject().put("type", "token").put("requestId", requestId).put("text", String(b, Charsets.UTF_8))); true
                    }
                    if (e.isNotEmpty()) return@execute err(e)
                    val st = ShepherdEngine.stats()
                    emit(JSONObject().put("type", "done").put("requestId", requestId).put("model", p.id).put("backend", "shepherd")
                        .put("promptTokens", st.optInt("prompt_tokens")).put("tokens", st.optInt("gen_tokens"))
                        .put("ms", System.currentTimeMillis() - t0).put("tokensPerSec", st.optDouble("tokens_per_sec")))
                    return@execute
                }
                if (!ensureLibs()) return@execute err(libError)
                if (loadedBackend == "shepherd") { ShepherdEngine.close(); loadedId = null; loadedBackend = "" }
                busy = true
                val le = loadIfNeeded(p, opts.optString("backend", "cpu"), opts.optInt("nCtx", 4096))
                if (le.isNotEmpty()) return@execute err(le)
                val arr = JSONArray(messagesJson)
                val roles = Array(arr.length()) { arr.getJSONObject(it).optString("role", "user") }
                val contents = Array(arr.length()) { arr.getJSONObject(it).optString("content", "") }
                val counts = IntArray(2); val t0 = System.currentTimeMillis()
                var firstMs = 0L
                val e = nativeGenerate(roles, contents, opts.optInt("maxTokens", 768), opts.optDouble("temperature", 0.7).toFloat(),
                    opts.optDouble("topP", 0.9).toFloat(), opts.optInt("topK", 40), object : PieceCb {
                        override fun onPiece(b: ByteArray): Boolean {
                            if (firstMs == 0L) firstMs = System.currentTimeMillis() - t0
                            emit(JSONObject().put("type", "token").put("requestId", requestId).put("text", String(b, Charsets.UTF_8)))
                            return true
                        }
                    }, counts)
                if (e.isNotEmpty()) return@execute err(e)
                val ms = System.currentTimeMillis() - t0
                val genMs = (ms - firstMs).coerceAtLeast(1)
                emit(JSONObject().put("type", "done").put("requestId", requestId).put("model", p.id).put("backend", loadedBackend)
                    .put("promptTokens", counts[0]).put("tokens", counts[1]).put("ms", ms)
                    .put("tokensPerSec", if (counts[1] > 1) (counts[1] - 1) * 1000.0 / genMs else 0.0))
            } catch (t: Throwable) {
                err(t.message ?: "Generation failed")
            } finally { busy = false }
        }
    }
}
