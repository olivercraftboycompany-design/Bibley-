package com.bibley.feature.audio.kokoro

import com.bibley.feature.audio.BibleyVoices
import com.bibley.feature.audio.VoiceModelState
import com.bibley.feature.audio.VoiceStage
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Runs Kokoro: input ids + a 256-value voice style + speed in, 24 kHz samples out (ONNX Runtime on Android / desktop). */
interface KokoroRuntime {
    fun run(ids: LongArray, style: FloatArray, speed: Float): FloatArray
    fun close() {}
}

/** Fetches a file to [dest], reporting bytes as they arrive (total -1 when unknown). */
fun interface Fetcher {
    fun fetch(url: String, dest: File, progress: (read: Long, total: Long) -> Unit)
}

/** Plain HTTPS download, following redirects (Hugging Face and GitHub send the file from a CDN). */
object HttpFetcher : Fetcher {
    override fun fetch(url: String, dest: File, progress: (Long, Long) -> Unit) {
        var u = URL(url)
        var hops = 0
        while (true) {
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 20_000; c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", "Bibley")
            val code = c.responseCode
            if (code in 300..399 && hops++ < 8) { u = URL(u, c.getHeaderField("Location")); c.disconnect(); continue }
            if (code != 200) { c.disconnect(); throw java.io.IOException("HTTP $code") }
            val total = c.contentLengthLong
            dest.parentFile?.mkdirs()
            c.inputStream.use { input ->
                dest.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    var read = 0L
                    while (true) {
                        if (Thread.currentThread().isInterrupted) throw InterruptedException()
                        val n = input.read(buf); if (n < 0) break
                        out.write(buf, 0, n); read += n; progress(read, total)
                    }
                }
            }
            c.disconnect(); return
        }
    }
}

/**
 * Bibley Voice's files on this device and the model that speaks with them: the same Kokoro v1.0 q8 model and voice
 * files the web downloads (Hugging Face, onnx-community/Kokoro-82M-v1.0-ONNX), plus misaki's pronouncing
 * dictionaries for [Phonemizer]. One download, then it works offline. The web keeps its copy in the browser's cache;
 * the app keeps its own in [dir].
 */
@OptIn(ExperimentalCoroutinesApi::class)
class BibleyVoiceModel(
    private val dir: File,
    private val fetcher: Fetcher = HttpFetcher,
    private val runtime: (File) -> KokoroRuntime,
    private val io: CoroutineDispatcher = Dispatchers.IO,
) {
    data class Part(val url: String, val path: String, val approxBytes: Long)

    companion object {
        const val SAMPLE_RATE = 24_000
        private const val HF = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/"
        private const val MISAKI = "https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data/"
        const val MODEL = "model_quantized.onnx"
        val PARTS: List<Part> = listOf(Part(HF + "onnx/$MODEL", MODEL, 92_361_116)) +
            BibleyVoices.map { Part(HF + "voices/${it.id}.bin", "voices/${it.id}.bin", 522_240) } +
            listOf("us_silver" to 3_099_517L, "us_gold" to 3_000_469L, "gb_silver" to 3_663_898L, "gb_gold" to 2_838_552L).map { (n, b) -> Part("$MISAKI$n.json", "misaki/$n.json", b) }
        /** About how big the one download is, for the ask ("about 110 MB"). */
        val TOTAL_MB: Int get() = (PARTS.sumOf { it.approxBytes } / 1_000_000).toInt()
        private const val DONE = ".complete"
    }

    private val _state = MutableStateFlow(VoiceModelState(cached = isCached()))
    val state: StateFlow<VoiceModelState> = _state

    /** One thread runs the model (as the web's one worker), so pieces come out in order. */
    private val worker = io.limitedParallelism(1)
    private val lock = Mutex()
    private var rt: KokoroRuntime? = null
    private val phonemizers = HashMap<Boolean, Phonemizer>()
    private val styles = HashMap<String, FloatArray>()

    fun isCached(): Boolean = File(dir, DONE).exists() && PARTS.all { File(dir, it.path).length() > 0 }

    private fun set(s: VoiceModelState) { _state.value = s }

    /** Downloads what is missing, then loads the model (bibley-voice.js ensure()). */
    suspend fun ensure() {
        if (rt != null) return
        lock.withLock {
            if (rt != null) return
            try {
                if (!isCached()) download()
                set(_state.value.copy(stage = VoiceStage.LOADING, cached = true, error = ""))
                rt = withContext(worker) { runtime(File(dir, MODEL)) }
                set(VoiceModelState(VoiceStage.READY, 100, cached = true))
            } catch (e: Throwable) {
                if (e is kotlinx.coroutines.CancellationException) { set(_state.value.copy(stage = VoiceStage.IDLE, cached = isCached())); throw e }
                set(VoiceModelState(VoiceStage.ERROR, 0, isCached(), e.message ?: "Bibley Voice failed to start"))
                throw e
            }
        }
    }

    private suspend fun download() = withContext(io) {
        val total = PARTS.sumOf { it.approxBytes }.toDouble()
        var doneBytes = 0L
        var last = -1
        set(VoiceModelState(VoiceStage.DOWNLOADING, 0, false))
        for (p in PARTS) {
            val f = File(dir, p.path)
            if (f.length() > 0) { doneBytes += p.approxBytes; continue }
            val tmp = File(dir, p.path + ".part")
            fetcher.fetch(p.url, tmp) { read, _ ->
                val pct = ((doneBytes + minOf(read, p.approxBytes)) * 100 / total).toInt().coerceIn(0, 99)
                if (pct != last) { last = pct; set(VoiceModelState(VoiceStage.DOWNLOADING, pct, false)) }
            }
            if (tmp.length() == 0L) throw java.io.IOException("empty download")
            if (!tmp.renameTo(f)) { tmp.copyTo(f, overwrite = true); tmp.delete() }
            doneBytes += p.approxBytes
        }
        File(dir, DONE).writeText("kokoro-82m-v1.0 q8\n")
    }

    private fun phonemizer(british: Boolean): Phonemizer = phonemizers.getOrPut(british) {
        val p = if (british) "gb" else "us"
        Phonemizer(Lexicon.load(listOf(File(dir, "misaki/${p}_silver.json"), File(dir, "misaki/${p}_gold.json"))), british)
    }

    private fun style(voice: String): FloatArray = styles.getOrPut(voice) {
        val bytes = File(dir, "voices/$voice.bin").readBytes()
        val fb = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer()
        FloatArray(fb.remaining()).also { fb.get(it) }
    }

    /** The phonemes Kokoro will read for [text] (for tests and the Voice sheet). */
    suspend fun phonemes(text: String, voice: String): String = withContext(worker) { phonemizer(voice.startsWith("b")).phonemize(text) }

    /** One piece of text in [voice] at [speed]: 24 kHz mono samples (kokoro.js generate()). */
    suspend fun synth(text: String, voice: String, speed: Float): FloatArray {
        ensure()
        return withContext(worker) {
            val r = rt ?: error("Bibley Voice is not loaded")
            val ids = KokoroVocab.ids(phonemizer(voice.startsWith("b")).phonemize(text))
            val all = style(if (File(dir, "voices/$voice.bin").exists()) voice else "af_heart")
            val row = minOf(maxOf(ids.size - 2, 0), 509) * 256
            r.run(ids, all.copyOfRange(row, row + 256), speed)
        }
    }

    fun close() { rt?.close(); rt = null }
}
