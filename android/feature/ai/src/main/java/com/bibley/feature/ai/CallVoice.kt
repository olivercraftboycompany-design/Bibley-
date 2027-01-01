package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.sqrt

/*
 * Call Bibley's voices and hearing beyond the phone's own (bibley-call.js):
 *  - Hearing: the web records each turn and sends it to Bibley's server for transcription (the AI proxy's /transcribe),
 *    with the same voice-activity rules (calibrate 300 ms, speech after 150 ms above the floor, end after 1.2 s of
 *    silence, 25 s cap, start over after 15 s of nothing). When the server can't be reached the phone's own speech
 *    recognition listens for that turn, as the web's srTurn() does. [CallHearing]
 *  - Voice: Bibley Voice (the on-device Kokoro voice from feature:audio, when it is on this phone), then the web's server
 *    voice (/speak, with the same back-off key bibley_call_tts_off), then the device voice. [CallVoice]
 * Platform-free: the microphone, audio playback and Bibley Voice come through small seams ([MicCapture], [AudioBytesOut],
 * [NeuralVoiceOut]); the Android versions are in AiPlatform.kt and the app's AppAiHost.
 */

/** Raw microphone audio for server transcription: 16-bit mono PCM frames (AudioRecord on Android). */
interface MicCapture {
    val sampleRate: Int
    /** Starts recording; frames arrive on any thread until [stop]. [onError] once if the mic can't start. */
    fun start(onFrame: (ShortArray) -> Unit, onError: (VoiceError) -> Unit)
    fun stop()
}

/** Plays one audio file's bytes (the server voice's WAV/MP3); [onDone] true when it played to the end. */
interface AudioBytesOut {
    fun play(bytes: ByteArray, onDone: (Boolean) -> Unit)
    fun stop()
    fun release() {}
}

/** Bibley Voice (on-device Kokoro): speaks [chunks]; [onFail] with what is left when it can't. */
interface NeuralVoiceOut {
    /** The voice is downloaded on this phone (it never downloads for a call). */
    fun ready(): Boolean
    fun speak(chunks: List<String>, onDone: () -> Unit, onFail: (left: List<String>) -> Unit)
    fun stop()
    fun release() {}
}

/** Binary POST for the AI proxy's /transcribe and /speak. */
interface CallHttp {
    /** (status, body). Throws on no connection. */
    suspend fun post(url: String, headers: Map<String, String>, body: ByteArray, timeoutMs: Int): Pair<Int, ByteArray>
}

class JvmCallHttp(private val userAgent: String = "Bibley") : CallHttp {
    override suspend fun post(url: String, headers: Map<String, String>, body: ByteArray, timeoutMs: Int): Pair<Int, ByteArray> = withContext(Dispatchers.IO) {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"; connectTimeout = timeoutMs; readTimeout = timeoutMs; doOutput = true; useCaches = false
            setRequestProperty("User-Agent", userAgent); headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            c.outputStream.use { it.write(body) }
            val code = c.responseCode
            val s = if (code in 200..299) c.inputStream else c.errorStream
            code to (s?.use { it.readBytes() } ?: ByteArray(0))
        } finally { c.disconnect() }
    }
}

/** A failed proxy call, with the web's error codes (offline, network, timeout, rate_limited, tts_unavailable …). */
class CallNetError(val code: String, val status: Int = 0) : Exception(code)

/** bibley-call.js postProxy(): the AI proxy, then its backup, remembering which one answered for a day. */
class CallServer(private val http: CallHttp, private val kv: KvStore, private val provider: suspend () -> String, private val clock: () -> Long = System::currentTimeMillis,
                 /** The account's Cloud AI block ([CloudAi.blocked]): then no audio or text is sent for hearing or voice. */
                 private val blocked: suspend () -> Boolean = { false }) {
    /** Known blocked; asked once a call. */
    @Volatile var refused = false
        private set
    private var asked = false

    suspend fun allowed(): Boolean {
        if (!asked) { refused = blocked(); asked = true }
        return !refused
    }

    companion object {
        val PROXIES = listOf("https://bibley-ai-proxy.vercel.app/", "https://bibley-ai.sites.tab.bot/")
        const val K_PROXY = "bibley_call_proxy_v1"
        const val K_TTS_OFF = "bibley_call_tts_off"
        const val T_HEAR_MS = 25_000
        private val HEADERS = mapOf("Origin" to CloudAi.ORIGIN)
        fun isBusy(code: String) = code == "rate_limited" || code == "daily_cap" || code == "upstream_busy" || code.startsWith("http_429") || code == "http_503"
    }

    private suspend fun proxyPref(): Int = runCatching {
        val o = BibleyJson.parseToJsonElement(kv.get(K_PROXY) ?: "null") as? JsonObject ?: return 0
        val i = (o["i"] as? JsonPrimitive)?.content?.toIntOrNull() ?: 0; val until = (o["until"] as? JsonPrimitive)?.longOrNull ?: 0
        if (until > clock() && i in PROXIES.indices) i else 0
    }.getOrDefault(0)

    private suspend fun setProxyPref(i: Int) {
        kv.put(K_PROXY, if (i == 0) null else BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(mapOf("i" to JsonPrimitive(i), "until" to JsonPrimitive(clock() + 86_400_000)))))
    }

    private fun errCode(status: Int, body: ByteArray): String = runCatching {
        ((BibleyJson.parseToJsonElement(String(body)) as JsonObject)["error"] as JsonObject)["code"]!!.let { (it as JsonPrimitive).content }
    }.getOrNull() ?: "http_$status"

    /** One POST through the proxies; the response bytes on success. */
    suspend fun post(path: String, body: ByteArray, contentType: String, timeoutMs: Int): ByteArray {
        if (!allowed()) throw CallNetError("blocked")
        val first = proxyPref()
        val order = listOf(first, if (first == 0) 1 else 0)
        val errs = ArrayList<CallNetError>()
        for ((k, i) in order.withIndex()) {
            try {
                val (status, bytes) = try { http.post(PROXIES[i] + path, HEADERS + ("Content-Type" to contentType), body, timeoutMs) }
                    catch (e: CancellationException) { throw e } catch (e: java.net.SocketTimeoutException) { throw CallNetError("timeout") } catch (e: Exception) { throw CallNetError("network") }
                if (status !in 200..299) throw CallNetError(errCode(status, bytes), status)
                if (i == 0 && first != 0) setProxyPref(0) else if (i != 0 && (k == 0 || errs.firstOrNull()?.code == "network" || errs.firstOrNull()?.status == 403)) setProxyPref(i)
                return bytes
            } catch (e: CallNetError) {
                errs += e
                if (e.code == "offline" || e.code == "audio_too_large") break
            }
        }
        throw errs.firstOrNull { isBusy(it.code) } ?: errs.firstOrNull { it.code == "audio_too_large" || it.code == "offline" } ?: errs.firstOrNull() ?: CallNetError("network")
    }

    /** transcribe(): the turn's audio to text (the web's "John 3.16" → "John 3:16" fix). */
    suspend fun transcribe(audio: ByteArray, type: String): String {
        val d = post("transcribe?provider=" + provider(), audio, type, T_HEAR_MS)
        val text = runCatching { ((BibleyJson.parseToJsonElement(String(d)) as JsonObject)["text"] as? JsonPrimitive)?.content }.getOrNull() ?: throw CallNetError("bad_json")
        return text.trim().replace(Regex("\\b([1-3]?\\s?[A-Z][a-z]+) (\\d{1,3})\\.(\\d{1,3})\\b"), "$1 $2:$3")
    }

    /** /speak {text, provider}: one sentence as audio. */
    suspend fun speak(text: String): ByteArray {
        val body = BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(mapOf("text" to JsonPrimitive(text), "provider" to JsonPrimitive(provider()))))
        return post("speak", body.toByteArray(), "application/json", 12_000)
    }

    suspend fun neuralOn(): Boolean = clock() > (kv.get(K_TTS_OFF)?.trim('"')?.toLongOrNull() ?: 0L)
    suspend fun neuralOff(ms: Long) = kv.put(K_TTS_OFF, (clock() + ms).toString())
}

/** The call's voice-activity detector (bibley-call.js listen() VAD), fed 16-bit frames; times come from the sample count. */
class CallVad(private val sampleRate: Int) {
    companion object { const val SILENCE_MS = 1200L; const val MIN_SPEECH_MS = 250L; const val MAX_TURN_MS = 25_000L; const val IDLE_RESTART_MS = 15_000L; const val TICK_MS = 50L }
    enum class Event { NONE, HEARING, END, IDLE }

    private var now = 0L
    private var floor = 0.01
    private val calib = ArrayList<Double>()
    private var above = 0L
    var speechStart = -1L; private set
    private var lastVoice = 0L
    var speechMs = 0L; private set
    private var pending = ShortArray(0)
    private var pendingN = 0
    private val tick = (sampleRate * TICK_MS / 1000).toInt().coerceAtLeast(1)
    /** The last level (0..1) for the avatar's ring. */
    var level = 0.0; private set

    /** Feeds a frame; returns the strongest event it caused. */
    fun feed(frame: ShortArray): Event {
        var ev = Event.NONE
        var i = 0
        if (pending.size < tick) pending = ShortArray(tick)
        while (i < frame.size) {
            val take = minOf(tick - pendingN, frame.size - i)
            System.arraycopy(frame, i, pending, pendingN, take)
            pendingN += take; i += take
            if (pendingN == tick) { val e = step(pending); pendingN = 0; if (e.ordinal > ev.ordinal) ev = e; if (e == Event.END || e == Event.IDLE) return e }
        }
        return ev
    }

    private fun step(buf: ShortArray): Event {
        now += TICK_MS
        var sum = 0.0
        for (s in buf) { val f = s / 32768.0; sum += f * f }
        val lv = sqrt(sum / buf.size); level = lv
        if (now <= 300) { calib += lv; return Event.NONE }
        if (calib.isNotEmpty()) { floor = (calib.average()).coerceIn(0.002, 0.03); calib.clear() }
        val thr = maxOf(0.012, floor * 2.8)
        var ev = Event.NONE
        if (lv > thr) {
            above += TICK_MS
            if (above >= 150 && speechStart < 0) { speechStart = now - above; ev = Event.HEARING }
            lastVoice = now
        } else {
            above = 0
            if (speechStart < 0) floor = floor * 0.97 + lv * 0.03
        }
        if (speechStart >= 0) {
            speechMs = (if (lastVoice > 0) lastVoice else now) - speechStart
            if (now - lastVoice > SILENCE_MS || now - speechStart > MAX_TURN_MS) {
                if (speechMs >= MIN_SPEECH_MS) return Event.END
                speechStart = -1; lastVoice = 0
            }
        } else if (now > IDLE_RESTART_MS) return Event.IDLE
        return ev
    }
}

/** 16-bit mono PCM → a WAV file. */
fun pcmToWav(pcm: ShortArray, sampleRate: Int): ByteArray {
    val data = pcm.size * 2
    val out = ByteArrayOutputStream(44 + data)
    fun i32(v: Int) { out.write(v and 0xff); out.write((v shr 8) and 0xff); out.write((v shr 16) and 0xff); out.write((v shr 24) and 0xff) }
    fun i16(v: Int) { out.write(v and 0xff); out.write((v shr 8) and 0xff) }
    out.write("RIFF".toByteArray()); i32(36 + data); out.write("WAVE".toByteArray())
    out.write("fmt ".toByteArray()); i32(16); i16(1); i16(1); i32(sampleRate); i32(sampleRate * 2); i16(2); i16(16)
    out.write("data".toByteArray()); i32(data)
    for (s in pcm) i16(s.toInt())
    return out.toByteArray()
}

/**
 * The web's hearing: a turn recorded from the mic, cut by [CallVad], transcribed by Bibley's server. Failures that the
 * phone's recognizer can cover ([VoiceError.UNAVAILABLE] for server trouble) let [CallHearing] hand the turn over.
 */
class ServerVoiceIn(private val mic: MicCapture, private val server: CallServer, private val scope: CoroutineScope, private val online: () -> Boolean = { true }) : VoiceIn {
    @Volatile private var turn = 0
    private var job: Job? = null

    override fun available() = true

    override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) {
        val my = ++turn
        if (server.refused) { onError(VoiceError.UNAVAILABLE); return } // the phone's recognizer takes the turn
        if (!online()) { onError(VoiceError.NETWORK); return }
        val vad = CallVad(mic.sampleRate)
        val buf = ShortArrayBuilder()
        var done = false
        fun finish(f: () -> Unit) { if (done || my != turn) return; done = true; mic.stop(); scope.launch { f() } }
        mic.start(onFrame = { frame ->
            if (done || my != turn) return@start
            buf.add(frame)
            when (vad.feed(frame)) {
                CallVad.Event.HEARING -> scope.launch { if (my == turn && !done) onPartial("\u2026") }
                CallVad.Event.IDLE -> finish { onResult(null) }
                CallVad.Event.END -> finish {
                    // keep 300 ms before the speech so the first word isn't clipped
                    val from = ((vad.speechStart - 300).coerceAtLeast(0) * mic.sampleRate / 1000).toInt().coerceAtMost(buf.size)
                    val wav = pcmToWav(buf.slice(from), mic.sampleRate)
                    if (wav.size > 2 * 1024 * 1024) { onResult(null); return@finish }
                    job = scope.launch {
                        val text = try { server.transcribe(wav, "audio/wav") } catch (e: CancellationException) { throw e } catch (e: CallNetError) {
                            if (my == turn) onError(if (e.code == "offline") VoiceError.NETWORK else VoiceError.UNAVAILABLE); return@launch
                        }
                        if (my == turn) onResult(text.ifBlank { null })
                    }
                }
                CallVad.Event.NONE -> Unit
            }
        }, onError = { e -> if (my == turn && !done) { done = true; scope.launch { onError(e) } } })
    }

    override fun stop() { mic.stop() }
    override fun cancel() { turn++; job?.cancel(); mic.stop() }
    override fun release() { cancel() }
}

internal class ShortArrayBuilder {
    private var a = ShortArray(16_000)
    var size = 0; private set
    fun add(f: ShortArray) { if (size + f.size > a.size) a = a.copyOf(maxOf(a.size * 2, size + f.size)); System.arraycopy(f, 0, a, size, f.size); size += f.size }
    fun slice(from: Int): ShortArray = a.copyOfRange(from, size)
}

/**
 * The call's hearing: Bibley's server transcription (the web's way) with the phone's speech recognition for a turn the
 * server can't take (no mic permission yet, the server unreachable), as the web's srTurn().
 */
class CallHearing(private val server: VoiceIn?, private val phone: VoiceIn?) : VoiceIn {
    /** After the phone's recognizer took over for a permission problem, server hearing is tried again next turn. */
    override fun available() = (server?.available() == true) || (phone?.available() == true)

    override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) {
        val s = server
        val p = phone?.takeIf { it.available() }
        if (s == null) { (p ?: run { onError(VoiceError.UNAVAILABLE); return }).listen(onPartial, onResult, onError); return }
        s.listen(onPartial, onResult) { e ->
            if (p != null && (e == VoiceError.UNAVAILABLE || e == VoiceError.NOT_ALLOWED || e == VoiceError.AUDIO)) p.listen(onPartial, onResult, onError) else onError(e)
        }
    }

    override fun stop() { server?.stop(); phone?.stop() }
    override fun cancel() { server?.cancel(); phone?.cancel() }
    override fun release() { server?.release(); phone?.release() }
}

/**
 * The call's voice: Bibley Voice (on-device) when downloaded, else the web's server voice (speakNeural(): sentences
 * fetched two ahead and played in turn), else the device voice. A failure part-way hands the rest to the next one, and a
 * server refusal backs the server voice off like the web (6 h when unavailable, 10 min when busy).
 */
class CallVoice(
    private val scope: CoroutineScope,
    private val natural: NeuralVoiceOut?,
    private val server: CallServer?,
    private val audio: AudioBytesOut?,
    private val device: VoiceOut?,
    private val online: () -> Boolean = { true },
) : VoiceOut {
    private var gen = 0
    private var job: Job? = null
    /** Which voice spoke last ("bibley-voice", "server", "device"), for tests and the caption. */
    var last: String = ""; private set

    override fun speak(chunks: List<String>, onDone: () -> Unit) {
        stopAll()
        val my = ++gen
        val alive = { my == gen }
        val nv = natural
        if (nv != null && nv.ready()) {
            last = "bibley-voice"
            nv.speak(chunks, onDone = { if (alive()) onDone() }, onFail = { left -> if (alive()) viaServer(left, my, onDone) })
            return
        }
        viaServer(chunks, my, onDone)
    }

    private fun viaServer(chunks: List<String>, my: Int, onDone: () -> Unit) {
        val srv = server; val out = audio
        if (srv == null || out == null || !online()) { viaDevice(chunks, my, onDone); return }
        job = scope.launch {
            if (!srv.neuralOn()) { viaDevice(chunks, my, onDone); return@launch }
            last = "server"
            val q = chunks.flatMap { c -> splitLong(c) }
            val jobs = HashMap<Int, Deferred<ByteArray>>()
            fun load(k: Int): Deferred<ByteArray>? = if (k >= q.size) null else jobs.getOrPut(k) { scope.async { srv.speak(q[k]) } }
            load(0); load(1)
            var k = 0
            while (k < q.size) {
                if (my != gen) return@launch
                val bytes = try { load(k)!!.await() } catch (e: CancellationException) { throw e } catch (e: Throwable) {
                    val c = (e as? CallNetError)
                    if (c != null && (c.code == "tts_unavailable" || c.status == 403 || c.status == 404)) srv.neuralOff(6 * 3_600_000L)
                    else if (c != null && CallServer.isBusy(c.code)) srv.neuralOff(10 * 60_000L)
                    viaDevice(q.drop(k), my, onDone); return@launch
                }
                load(k + 1)
                val ok = kotlinx.coroutines.suspendCancellableCoroutine<Boolean> { cont ->
                    out.play(bytes) { r -> if (cont.isActive) cont.resumeWith(Result.success(r)) }
                    cont.invokeOnCancellation { out.stop() }
                }
                if (my != gen) return@launch
                if (!ok) { viaDevice(q.drop(k), my, onDone); return@launch }
                k++
            }
            if (my == gen) onDone()
        }
    }

    private fun viaDevice(chunks: List<String>, my: Int, onDone: () -> Unit) {
        if (my != gen) return
        last = "device"
        val d = device
        if (d == null) { onDone(); return }
        d.speak(chunks) { if (my == gen) onDone() }
    }

    private fun splitLong(c0: String): List<String> {
        var c = c0; val out = ArrayList<String>()
        while (c.length > 550) {
            var cut = c.lastIndexOf(", ", 550); if (cut < 200) cut = c.lastIndexOf(" ", 550); if (cut < 100) cut = 550
            out += c.substring(0, minOf(cut + 1, c.length)).trim(); c = c.substring(minOf(cut + 1, c.length)).trim()
        }
        if (c.isNotEmpty()) out += c
        return out
    }

    private fun stopAll() { job?.cancel(); job = null; natural?.stop(); audio?.stop(); device?.stop() }

    override fun stop() { gen++; stopAll() }
    override fun release() { stop(); natural?.release(); audio?.release(); device?.release() }
}
