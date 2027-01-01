package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * The On-device models: the web's in-browser preset catalog (bibley-gemma.js CATALOG, same files, same SHA-256, same ids
 * so bibley_gemma_v1.model stays shared), downloaded and run by the native llama.cpp engine instead of WebAssembly.
 * Bibley names only in the UI; the model credits are in [ABOUT] (Settings > About).
 */

data class OnDeviceFile(val name: String, val bytes: Long, val sha256: String)

data class OnDeviceModel(
    val id: String, val tier: String, val name: String,
    /** Hugging Face repo and pinned revision the files are read from. */
    val repo: String, val rev: String, val files: List<OnDeviceFile>,
    val minRamGb: Int, val recRamGb: Int, val nCtx: Int, val maxNew: Int, val clip: Int,
    val speed: String, val quality: String, val desc: String, val params: String,
) {
    val totalBytes: Long get() = files.sumOf { it.bytes }
    val base: String get() = "https://huggingface.co/$repo/resolve/$rev/"
    val tiny: Boolean get() = tier == "Tiny"
}

/** bibley-gemma.js fit(): Fits your device / Tight fit / Too big / Not enough space. */
data class Fit(val key: String, val text: String, val why: String)

object OnDeviceCatalog {
    val models: List<OnDeviceModel> = listOf(
        OnDeviceModel("gemma3-270m", "Tiny", "Bibley Tiny", "Felladrin/gguf-sharded-Q4_K_S-gemma-3-270m-it", "df0fbd9ea87b660378368bf88c1aab3c165c0913",
            listOf(OnDeviceFile("model.shard-00001-of-00002.gguf", 185259104, "0abe6583f9b31f59981479a8ad51be3f34ec2ce22c0b995cfb54b19509a835c4"),
                OnDeviceFile("model.shard-00002-of-00002.gguf", 64630688, "b1fa18344ca715a8c0ac24f1e963c45a9df548433373cb13bee006a418358f72")),
            2, 3, 2048, 220, 700, "Fastest", "Short, simple answers",
            "The smallest model. Quick on any phone, but its answers are basic and often get facts wrong: best for quick questions about a verse in front of you.", "270M"),
        OnDeviceModel("gemma3-1b", "Small", "Bibley Small", "Felladrin/gguf-sharded-Q4_K_S-gemma-3-1b-it", "e48b9d7a3c543b7e33fd75271b3acf2527ce9bdb",
            listOf(OnDeviceFile("model.shard-00001-of-00003.gguf", 327382272, "cdff44ab79d76f22b8fa21cbba368442a7b16ed247633bc6aba282608b59542a"),
                OnDeviceFile("model.shard-00002-of-00003.gguf", 316867104, "531d5601b41a050244ead38ab51f0b688f2b267f593dcb5a2ec6109281267f13"),
                OnDeviceFile("model.shard-00003-of-00003.gguf", 136744224, "49bf12730642280df25ad5d8eea424080b3e05c0fbed494f267047477e4966ef")),
            3, 4, 3072, 320, 1500, "Fast", "Good everyday answers", "The best balance for phones and tablets: clear answers with verse references.", "1B"),
        OnDeviceModel("gemma2-2b", "Medium", "Bibley Medium 2B", "Felladrin/gguf-sharded-Q4_K_S-gemma-2-2b-it", "4b4a2cc881dc67c3dceab410a42fc91dd01a26c4",
            listOf(OnDeviceFile("model.shard-00001-of-00004.gguf", 489878752, "4a1055dd1c9d8f4da9796762b9386c1df3fb219d68c516041eaeff9ce9615576"),
                OnDeviceFile("model.shard-00002-of-00004.gguf", 489957472, "cfaf887355d451eef8aa96f26a552e9c3c3fd011bc21f95f00200ac3636da9ea"),
                OnDeviceFile("model.shard-00003-of-00004.gguf", 483450944, "5316b6297f1dfcf3cf28fb35efcb4aa422b4302adacf3acee66ad663b0f77c0e"),
                OnDeviceFile("model.shard-00004-of-00004.gguf", 175365024, "8272640e0f7ac680058792e35048bfcff7a075d3781a2b1ecaa0321015c546c2")),
            6, 8, 4096, 400, 2200, "Medium", "Fuller, more careful answers", "Much better answers; slower on older phones.", "2.6B"),
        OnDeviceModel("gemma3-4b", "Large", "Bibley Large 4B", "Felladrin/gguf-sharded-Q4_K_S-gemma-3-4b-it", "fe78e38a43a206ddd52a7457ae811d2928e49992",
            listOf(OnDeviceFile("model.shard-00001-of-00005.gguf", 557026144, "a91cf24ad26c254daca1ce37ce973ea4964722e92614bb126e173f80fd2d9d6e"),
                OnDeviceFile("model.shard-00002-of-00005.gguf", 550132544, "56488a5c874e3031a0534d024b158c572a08f42e4be73d384a2ce21ca4070787"),
                OnDeviceFile("model.shard-00003-of-00005.gguf", 550450112, "af054ffa4a44c9326461c01f2b84086c9c52d970141b6f2694665c15fcfde168"),
                OnDeviceFile("model.shard-00004-of-00005.gguf", 546035520, "db8354c51a856fbc21534973d9b3557ee482a200c654f1fa61b4a7b614a4fea7"),
                OnDeviceFile("model.shard-00005-of-00005.gguf", 174150208, "677449041b01bec935b302d7aa38ba78ba174f721f3917d0874d021addcf8050")),
            8, 8, 4096, 450, 2500, "Slower", "Best answers", "The strongest on-device model, for phones and tablets with 8 GB of memory or more.", "4B"),
    )

    fun byId(id: String?): OnDeviceModel? = models.firstOrNull { it.id == id }

    /** Credits, shown in Settings > About (web). */
    const val ABOUT = "On-device models are Google's Gemma (Gemma 3 270M, Gemma 3 1B, Gemma 2 2B, Gemma 3 4B), 4-bit GGUF files by Felladrin, " +
        "run by llama.cpp (MIT). Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms."

    /** bibley-gemma.js recommend(): Small everywhere, Tiny where memory is short. */
    fun recommend(d: DeviceProfile): String = if (d.ramGb >= 4) "gemma3-1b" else "gemma3-270m"

    /** bibley-gemma.js fit(), for the native engine (multi-threaded on the processor, so no WebGPU rule). */
    fun fit(m: OnDeviceModel, d: DeviceProfile, downloaded: Long): Fit {
        val remaining = (m.totalBytes - downloaded).coerceAtLeast(0)
        if (d.ramGb in 1 until m.minRamGb) return Fit("big", "Too big", "Needs about ${m.minRamGb} GB of memory; this phone has ${d.ramGb} GB")
        if (remaining > 0 && d.freeBytes in 0 until remaining + MARGIN) return Fit("big", "Not enough space", "Free up about " + fmtBytes(remaining + MARGIN - d.freeBytes) + " of storage")
        if (d.ramGb in 1 until m.recRamGb) return Fit("tight", "Tight fit", "It runs, but slowly and may close other apps")
        return Fit("fits", "Fits your device", "")
    }

    const val MARGIN = 256L * 1024 * 1024

    fun fmtBytes(b: Long): String = when {
        b >= 1_000_000_000 -> if (b >= 10_000_000_000) "${b / 1_000_000_000} GB" else String.format(java.util.Locale.US, "%.2f GB", b / 1e9)
        b >= 1_000_000 -> "${Math.round(b / 1e6)} MB"
        b >= 1_000 -> "${Math.round(b / 1e3)} KB"
        else -> "$b B"
    }

    /** The web's status line for one model. */
    fun status(m: OnDeviceModel, s: EngineModelState): String {
        val pc = if (m.totalBytes > 0) minOf(100, (s.downloadedBytes * 100 / m.totalBytes).toInt()) else 0
        return when {
            s.ready -> "\u2713 Downloaded \u00b7 SHA-256 verified \u00b7 works offline"
            s.state == "downloading" || s.state == "queued" -> "Downloading\u2026 ${fmtBytes(s.downloadedBytes)} of ${fmtBytes(m.totalBytes)} ($pc%)" + if (s.speedBps > 0) " \u00b7 ${fmtBytes(s.speedBps)}/s" else ""
            s.state == "verifying" -> "Checking SHA-256\u2026"
            s.state == "paused" -> "Paused at ${fmtBytes(s.downloadedBytes)} of ${fmtBytes(m.totalBytes)} ($pc%)"
            s.state == "error" -> "Stopped: " + s.error.take(140)
            else -> "Not downloaded"
        }
    }

    private val EXAMPLE = listOf(Turn("user", "What is prayer?"), Turn("assistant", "Prayer is talking with God and listening to him. Jesus taught his followers how to pray in the Lord's Prayer (Matthew 6:9-13), and Paul says to pray about everything instead of worrying (Philippians 4:6)."))

    /** bibley-gemma.js systemPrompt(m). */
    fun systemPrompt(m: OnDeviceModel, depth: String): String {
        var s = "You are Bibley, a warm and careful Bible study helper. Answer in plain words" + (if (m.tiny) ", in 2 or 3 short sentences." else ", in 3 to 6 short sentences.") +
            " Base your answer on the Bible and name references like John 3:16. Only quote verses you are sure of; never invent verses, quotes, Hebrew or Greek words. If Christians disagree, say so kindly. If you don't know, say so."
        if (depth == "simple") s += " Use very simple words." else if (depth == "deep" && !m.tiny) s += " Add brief background and one or two cross-references."
        return s
    }

    /** bibley-gemma.js buildMessages(q, ctx, m, retry), with the named verses from the on-device KJV. */
    fun buildMessages(q: String, history: List<Turn>, r: ReadingContext, verses: List<Pair<String, String>>, m: OnDeviceModel, depth: String, retry: Boolean = false): List<Turn> {
        val msgs = mutableListOf<Turn>()
        if (!retry) msgs += Turn("system", if (m.tiny) "You are a kind Bible study helper. Answer in 2 or 3 plain sentences and name a Bible verse." else systemPrompt(m, depth))
        if (m.tiny || retry) msgs += EXAMPLE
        history.takeLast(if (m.tiny) 2 else 4).filter { it.content.isNotBlank() }.forEach { h ->
            msgs += Turn(if (h.role == "user") "user" else "assistant", Prompts.clip(h.content, if (m.tiny) 200 else 360))
        }
        val s0 = if (msgs.firstOrNull()?.role == "system") 1 else 0
        // After the worked example the history must start on a user turn; then merge repeated roles.
        val exampleEnd = s0 + if (m.tiny || retry) EXAMPLE.size else 0
        while (msgs.size > exampleEnd && msgs[exampleEnd].role != "user") msgs.removeAt(exampleEnd)
        var i = s0 + 1
        while (i < msgs.size) { if (msgs[i].role == msgs[i - 1].role) { msgs[i - 1] = msgs[i - 1].copy(content = msgs[i - 1].content + "\n" + msgs[i].content); msgs.removeAt(i) } else i++ }
        var p = ""
        val vs = verses.take(if (m.tiny) 2 else 4)
        val named = vs.isNotEmpty() && r.chapterRef != null && vs.none { it.first.startsWith(r.chapterRef + ":") }
        if (vs.isNotEmpty()) p += "Verses the question names (KJV):\n" + vs.joinToString("\n") { it.first + " " + Prompts.clip(it.second, 320) }
        if (r.chapterRef != null && !named) p += (if (p.isNotEmpty()) "\n" else "") + "The reader has ${r.chapterRef}" + (r.version?.let { " ($it)" } ?: "") + " open."
        val u = (if (p.isNotEmpty()) "$p\n\n" else "") + (if (m.tiny || retry) "" else "Question: ") + q.trim()
        if (msgs.size > 1 && msgs.last().role == "user") msgs[msgs.size - 1] = msgs.last().copy(content = msgs.last().content + "\n\n" + u) else msgs += Turn("user", u)
        return msgs
    }
}

/** bibley_gemma_v1.model: which On-device model the chat uses (edited in place, like the web's setCfg). */
class OnDeviceConfig(private val kv: KvStore) {
    private suspend fun obj(): JsonObject = runCatching { BibleyJson.parseToJsonElement(kv.get(AiKeys.CHAT_MODE) ?: "{}") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
    suspend fun model(): String = (obj()["model"] as? JsonPrimitive)?.content?.takeIf { OnDeviceCatalog.byId(it) != null }.orEmpty()
    suspend fun set(model: String? = null, mode: ChatMode? = null) {
        val o = obj().toMutableMap()
        model?.let { o["model"] = JsonPrimitive(it) }
        mode?.let { o["mode"] = JsonPrimitive(it.web) }
        if (o["mode"] == null) o["mode"] = JsonPrimitive("cloud")
        if (o["engine"] == null) o["engine"] = JsonPrimitive("auto")
        kv.put(AiKeys.CHAT_MODE, BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(o)))
    }
}
