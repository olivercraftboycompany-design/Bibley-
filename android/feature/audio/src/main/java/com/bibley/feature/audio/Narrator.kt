package com.bibley.feature.audio

import com.bibley.core.model.Books
import com.bibley.core.model.Verse
import com.bibley.core.ui.nav.NowReading
import com.bibley.core.ui.nav.Playback
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** A voice behind the player: speaks a queue of utterances and reports each start / end. */
interface Speaker {
    interface Listener {
        fun onStart(id: String)
        fun onDone(id: String)
        fun onError(id: String)
    }
    var listener: Listener?

    /** Replaces whatever is speaking with [items] (id to text), one after another. */
    fun speak(items: List<Pair<String, String>>, rate: Float)
    fun stop()
    /** The Voice sheet's sample line, outside the queue. */
    fun sample(text: String, rate: Float)
    fun release() {}
}

/** Bibley Voice's model on this device, as the web's BibleyVoice.state(). */
enum class VoiceStage { IDLE, DOWNLOADING, LOADING, READY, ERROR }
data class VoiceModelState(val stage: VoiceStage = VoiceStage.IDLE, val pct: Int = 0, val cached: Boolean = false, val error: String = "") {
    val ready: Boolean get() = stage == VoiceStage.READY
}

/**
 * Bibley Voice (on-device Kokoro) as a [Speaker]: it downloads / loads its model on first use, speaks with the chosen
 * [voice], and can hold its sound on pause and go on mid-sentence (the web suspends its AudioContext the same way).
 */
interface NaturalVoice : Speaker {
    val model: StateFlow<VoiceModelState>
    var voice: String
    /** Holds the sound where it is; false when nothing is playing. */
    fun pauseAudio(): Boolean
    fun resumeAudio(): Boolean
    /** The sheet's Play: the sample line in [voice]; [done] when it ends or fails. */
    fun preview(voice: String, rate: Float, done: () -> Unit)
    /** Downloads (or loads) the model without speaking. */
    fun download()
}

enum class PlayStatus {
    STOPPED, LOADING, PLAYING, PAUSED;
    internal val wantsAudio: Boolean get() = this == PLAYING || this == LOADING
}

/** Which voice is reading (the web's engLabel): the recorded human narration, Bibley Voice, or the device voice. */
enum class Engine { DEVICE, NATURAL, RECORDED }

/** What the bar, the notification and the reader's highlight show. [idx] is the verse's index in the chapter. */
data class PlayerState(
    val status: PlayStatus = PlayStatus.STOPPED,
    val version: String = "",
    val bookIdx: Int = 0,
    val chapter: Int = 0,
    val idx: Int = 0,
    val count: Int = 0,
    val verse: Int = 0,
    val rate: Double = DEFAULT_RATE,
    val error: String? = null,
    val engine: Engine = Engine.DEVICE,
    /** Who is speaking the line being read (bibley-drama.js), "" for the narrator. */
    val speaker: String = "",
    /** The recording's reader ("Barry Hays"). */
    val reader: String = "",
    /** The recording has started to sound. */
    val started: Boolean = true,
    /** Bibley Voice getting ready: "Downloading voice 40%" (the web's ui.status). */
    val wait: String? = null,
    /** A short note in place of the status line ("the recorded reading couldn't play…"), the web's toast. */
    val notice: String? = null,
    /** Asking once before the Bibley Voice download (bibley-voice.js askNatural). */
    val ask: Boolean = false,
    /** The Bibley Voice reading ("Heart"). */
    val voiceName: String = "",
) {
    val active: Boolean get() = version.isNotEmpty()
    val playing: Boolean get() = status == PlayStatus.PLAYING
    val book: String get() = Books[bookIdx].name
    /** The bar's reference, "John 3:16" (bibley-drama.js paintBar). */
    val ref: String get() = if (!active) "" else "$book $chapter:${if (verse > 0) verse else idx + 1}"
    /** The bar's progress line: verse n of count. */
    val progress: Float get() = if (count == 0) 0f else (idx + 1f) / count
    /** The bar's name line: a recording starting, Bibley Voice getting ready, or who is speaking. */
    val name: String get() = when {
        engine == Engine.RECORDED -> if (status == PlayStatus.PLAYING && !started) "Starting the recording\u2026" else "Narrator"
        else -> wait ?: speaker.ifEmpty { "Narrator" }
    }
}

/**
 * Native read-aloud of one chapter: the logic of bibley-app.js ttsSpeakPane / ttsRecorded / ttsPause / ttsResume /
 * ttsSeek / ttsChapter / ttsDone and bibley-drama.js read(), without the WebView.
 *  - BSB and WEB play their recorded human narration while online and "Recorded narration" is on; the verse follows
 *    the recording by each verse's share of the text; pause keeps the exact spot and speed changes in place. If a
 *    recording fails, Bibley Voice (or the device voice) reads on from that verse.
 *  - Otherwise Bibley Voice (on-device Kokoro) reads when Settings > Audio is on Bibley Voice, asking once before its
 *    download; a pause holds the sound mid-sentence. If it can't run, the device voice reads instead.
 *  - The device voice starts the verse again after a pause.
 *  - Every voice reads the chapter as lines, and the bar shows who is speaking (the dramatised Audio Bible).
 *  - prev / next verse jump within the chapter (clamped), and only move the marker while paused;
 *  - at the end of a chapter it goes on to the next one (or the next reading in today's plan) when "Keep playing" is on.
 */
class Narrator(
    private val scope: CoroutineScope,
    private val speaker: Speaker,
    private val prefs: AudioPrefs,
    private val loadChapter: suspend (version: String, bookIdx: Int, chapter: Int) -> List<Verse>,
    /** The reader follows the chapter being read (saves bible_last_pos_v1). */
    private val onChapter: suspend (version: String, bookIdx: Int, chapter: Int) -> Unit = { _, _, _ -> },
    private val natural: NaturalVoice? = null,
    private val recorded: RecordedAudio? = null,
    private val online: () -> Boolean = { true },
    private val preparePlayback: suspend () -> Boolean = { true },
) {
    private val _state = MutableStateFlow(PlayerState())
    val state: StateFlow<PlayerState> = _state

    private var verses: List<Verse> = emptyList()
    private var lines: List<DramaLine> = emptyList()
    private var token = 0
    private var loading: Job? = null
    private var moveReader = false
    /** Where a paused recording goes on from (seconds), null to start at the verse. */
    private var recAt: Double? = null
    /** Bibley Voice holds its sound (pause that goes on mid-sentence). */
    private var soft = false
    private var noticeJob: Job? = null
    /** Recordings that failed this session (the web's pool[k].failed), tried again when the app next starts. */
    private val failedRec = HashSet<String>()

    init {
        val l = object : Speaker.Listener {
            override fun onStart(id: String) { scope.launch { started(id) } }
            override fun onDone(id: String) { scope.launch { done(id) } }
            override fun onError(id: String) { scope.launch { failed(id) } }
        }
        speaker.listener = l
        natural?.listener = l
        scope.launch { val r = prefs.rateNow(); set { copy(rate = r) } }
        natural?.let { nv -> scope.launch { nv.model.collect { waitLine(it) } } }
    }

    private inline fun set(f: PlayerState.() -> PlayerState) {
        val s = _state.value.f()
        _state.value = s
        Playback.publish(if (s.active && (s.status == PlayStatus.PLAYING || s.status == PlayStatus.PAUSED) && s.verse > 0)
            NowReading(s.version, s.bookIdx, s.chapter, s.verse, s.playing) else null)
    }

    private fun recKey(v: String, b: Int, c: Int) = "$v/$b/$c"

    private suspend fun recordingFor(v: String, b: Int, c: Int): String? {
        if (recorded == null || !prefs.recordingsOn() || !online()) return null
        if (recKey(v, b, c) in failedRec) return null
        return Recordings.url(v, b, c)
    }

    /** bibley-voice.js needsAsk(): Bibley Voice is chosen but not downloaded, and we haven't asked yet. */
    private suspend fun needsAsk(): Boolean {
        val nv = natural ?: return false
        val p = prefs.voiceNow(); val m = nv.model.value
        return p.natural && !(m.ready || m.cached || p.asked)
    }

    /** bibley-drama.js kokoroOk(): Bibley Voice reads this version. ESV stays on the device voice (its licence). */
    private suspend fun naturalOk(version: String): Boolean {
        val nv = natural ?: return false
        val p = prefs.voiceNow(); val m = nv.model.value
        return p.natural && (m.ready || m.cached || p.asked) && m.stage != VoiceStage.ERROR && version.lowercase() != "esv"
    }

    /** Listen: reads this chapter from verse index [from]. */
    fun play(version: String, bookIdx: Int, chapter: Int, from: Int = 0) = start(version, bookIdx, chapter, from)

    private fun start(version: String, bookIdx: Int, chapter: Int, from: Int, move: Boolean = false) {
        val t = ++token
        loading?.cancel()
        halt()
        verses = emptyList(); lines = emptyList()
        recAt = null; soft = false; moveReader = move
        set { PlayerState(PlayStatus.LOADING, version, bookIdx, chapter, from, 0, 0, rate, null) }
        loading = scope.launch {
            val ready = preparePlayback()
            if (t != token) return@launch
            if (!ready) { pause(); return@launch }
            if (move) {
                onChapter(version, bookIdx, chapter)
                if (t != token) return@launch
                moveReader = false
            }
            val r = prefs.rateNow()
            val vs = try { loadChapter(version, bookIdx, chapter) }
                catch (e: CancellationException) { throw e }
                catch (_: Exception) { emptyList() }
            if (t != token) return@launch
            if (vs.isEmpty()) {
                set { copy(status = PlayStatus.STOPPED, rate = r, error = "This chapter couldn't load, so it can't be read aloud right now") }
                return@launch
            }
            val i = from.coerceIn(0, vs.lastIndex)
            val url = recordingFor(version, bookIdx, chapter)
            val ask = url == null && needsAsk()
            val engine = if (url == null && !ask && naturalOk(version)) Engine.NATURAL else Engine.DEVICE
            if (t != token) return@launch
            when {
                ask -> { verses = vs; set { copy(status = PlayStatus.STOPPED, count = vs.size, rate = r, idx = i, ask = true) } }
                else -> {
                    verses = vs
                    set { copy(count = vs.size, rate = r) }
                    if (t != token) return@launch
                    if (url != null) playRecording(url, i, null) else speakFrom(i, engine)
                }
            }
        }
    }

    /** The answer to "Use Bibley Voice?": download it, or keep the device voice (saved for the web too). */
    fun answerAsk(download: Boolean) {
        val s = _state.value
        val t = token
        set { copy(ask = false) }
        scope.launch {
            prefs.setVoicePrefs(asked = true, device = !download)
            if (s.active && t == token) play(s.version, s.bookIdx, s.chapter, s.idx)
        }
    }

    // ---- the recording ----

    private fun playRecording(url: String, i: Int, at: Double?) {
        val rec = recorded ?: return
        val t = ++token
        rec.listener = RecListener(t)
        recFrom = i
        starts = Recordings.starts(verses.map { it.text })
        val s = _state.value
        set { copy(status = PlayStatus.PLAYING, engine = Engine.RECORDED, reader = Recordings.reader(s.version), started = false, speaker = "", wait = null,
            idx = i, verse = verses[i].number, error = null) }
        if (t != token) return
        rec.play(url, at, if (i > 0) starts[i] else 0.0, Recordings.playbackRate(s.rate))
    }

    private var recFrom = 0
    private var starts = DoubleArray(0)

    private inner class RecListener(private val t: Int) : RecordedAudio.Listener {
        private fun live(): Boolean = t == token && _state.value.engine == Engine.RECORDED && _state.value.status == PlayStatus.PLAYING
        override fun onStart() { scope.launch {
            if (!live()) return@launch
            set { copy(started = true) }
            val s = _state.value
            val nx = if (prefs.keepPlaying()) nextTarget(s.bookIdx, s.chapter) else null
            if (nx != null && prefs.recordingsOn() && online() && live()) Recordings.url(s.version, nx.first, nx.second)?.let { recorded?.prefetch(it) }
        } }
        override fun onTime(frac: Double) { scope.launch {
            if (!live() || verses.isEmpty()) return@launch
            val i = maxOf(recFrom, Recordings.verseAt(starts, frac)).coerceIn(0, verses.lastIndex)
            if (i != _state.value.idx) set { copy(idx = i, verse = verses[i].number) }
        } }
        override fun onEnd() { scope.launch { if (live()) chapterDone(t) } }
        override fun onFail(message: String, frac: Double) { scope.launch {
            if (!live()) return@launch
            val s = _state.value
            failedRec += recKey(s.version, s.bookIdx, s.chapter)
            val from = if (frac > 0) Recordings.verseAt(starts, frac) else recFrom
            val useNatural = naturalOk(s.version)
            if (!live()) return@launch
            notice("The recorded reading couldn't play, so ${if (useNatural) "Bibley Voice" else "your device's voice"} is reading instead")
            speakFrom(from.coerceIn(0, verses.lastIndex), if (useNatural) Engine.NATURAL else Engine.DEVICE)
        } }
        override fun onSystemPause(atSec: Double?) { scope.launch {
            if (!live()) return@launch
            token++
            recAt = atSec
            set { copy(status = PlayStatus.PAUSED) }
        } }
    }

    // ---- the voices ----

    private fun voiceFor(e: Engine): Speaker = if (e == Engine.NATURAL && natural != null) natural else speaker

    private fun speakFrom(i: Int, engine: Engine = _state.value.engine.let { if (it == Engine.RECORDED) Engine.DEVICE else it }) {
        val t = ++token
        soft = false; recAt = null
        val s = _state.value
        if (engine != s.engine) halt()
        lines = Drama.linesOf(verses, s.bookIdx, i)
        val first = lines.firstOrNull()
        set { copy(status = PlayStatus.PLAYING, engine = engine, idx = i, verse = verses[i].number, error = null, reader = "", started = true,
            speaker = first?.speaker ?: "", wait = if (engine == Engine.NATURAL) waitText(natural?.model?.value) else null,
            voiceName = BibleyVoices.firstOrNull { it.id == currentVoice }?.name ?: "Heart") }
        if (t != token || _state.value.status != PlayStatus.PLAYING) return
        if (lines.isEmpty()) { scope.launch { chapterDone(t) }; return }
        val rate = s.rate.toFloat()
        if (engine == Engine.NATURAL) { natural!!.voice = currentVoice; scope.launch { prefs.markUsed() } }
        voiceFor(engine).speak(lines.mapIndexed { k, l -> "$t:$k" to l.text }, rate)
    }

    /** The chosen Bibley Voice, kept current from the web's key. */
    private var currentVoice = DEFAULT_VOICE
    init { scope.launch { prefs.voice().collect { currentVoice = it.voice } } }

    private fun waitText(m: VoiceModelState?): String? = when (m?.stage) {
        VoiceStage.DOWNLOADING -> "Downloading voice ${m.pct}%"
        VoiceStage.LOADING -> "Getting the voice ready\u2026"
        VoiceStage.IDLE -> if (m.cached) "Getting the voice ready\u2026" else "Downloading voice\u2026"
        else -> null
    }

    private fun waitLine(m: VoiceModelState) {
        val s = _state.value
        if (s.engine != Engine.NATURAL || s.status != PlayStatus.PLAYING || s.wait == null) return
        set { copy(wait = waitText(m)) }
    }

    /** The download pill's "Use device voice": stop waiting for Bibley Voice and read on with the device voice. */
    fun useDeviceVoice() {
        val s = _state.value
        if (s.status != PlayStatus.PLAYING || s.engine != Engine.NATURAL || verses.isEmpty()) return
        natural?.stop()
        speakFrom(s.idx.coerceIn(0, verses.lastIndex), Engine.DEVICE)
    }

    private fun parse(id: String): Pair<Int, Int>? {
        val c = id.indexOf(':'); if (c < 0) return null
        return (id.substring(0, c).toIntOrNull() ?: return null) to (id.substring(c + 1).toIntOrNull() ?: return null)
    }

    private fun started(id: String) {
        val (t, k) = parse(id) ?: return
        if (t != token || _state.value.status != PlayStatus.PLAYING || k !in lines.indices) return
        val l = lines[k]
        set { copy(idx = l.verseIdx, verse = l.verse, speaker = l.speaker, wait = null) }
    }

    private fun done(id: String) {
        val (t, k) = parse(id) ?: return
        if (t != token || _state.value.status != PlayStatus.PLAYING || k != lines.lastIndex) return
        scope.launch { chapterDone(t) }
    }

    private fun failed(id: String) {
        val (t, k) = parse(id) ?: return
        if (t != token) return
        val s = _state.value
        if (s.engine == Engine.NATURAL) {
            // Bibley Voice couldn't play: the device voice reads on from that line (bibley-drama.js fallback)
            natural?.stop()
            if (s.status != PlayStatus.PLAYING) {
                soft = false
                set { copy(engine = Engine.DEVICE, wait = null) }
                return
            }
            notice("Bibley Voice couldn't play here, so your device's voice is reading")
            val from = lines.getOrNull(k)?.verseIdx ?: s.idx
            speakFrom(from.coerceIn(0, verses.lastIndex), Engine.DEVICE)
            return
        }
        token++
        speaker.stop()
        set { copy(status = PlayStatus.STOPPED, error = "Read-aloud isn't available on this device") }
    }

    /** The voice could not start at all (no text-to-speech engine on the device). */
    fun unavailable() {
        val s = _state.value
        if (s.status != PlayStatus.PLAYING || s.engine != Engine.DEVICE) return
        token++
        set { copy(status = PlayStatus.STOPPED, error = "Read-aloud isn't available on this device") }
    }

    private fun notice(text: String) {
        noticeJob?.cancel()
        set { copy(notice = text) }
        noticeJob = scope.launch { delay(4500); set { copy(notice = null) } }
    }

    /** The next chapter, or the next reading in today's plan when this chapter is one of them (bibley-drama.js nextTarget). */
    private suspend fun nextTarget(b: Int, c: Int): Pair<Int, Int>? = Playback.nextReading?.invoke(b, c) ?: nextChapter(b, c)

    private suspend fun chapterDone(t: Int) {
        if (t != token || _state.value.status != PlayStatus.PLAYING) return
        val s = _state.value
        val nx = if (prefs.keepPlaying()) nextTarget(s.bookIdx, s.chapter) else null
        if (t != token || _state.value.status != PlayStatus.PLAYING) return
        if (nx == null) stop() else start(s.version, nx.first, nx.second, 0, move = true)
    }

    /** Silences every engine (the web's ttsStop). */
    private fun halt() {
        speaker.stop(); natural?.stop(); recorded?.stop()
    }

    fun pause() {
        val s = _state.value
        if (s.status == PlayStatus.LOADING) {
            token++
            loading?.cancel()
            halt()
            soft = false
            set { copy(status = PlayStatus.PAUSED) }
            return
        }
        if (s.status != PlayStatus.PLAYING) return
        if (s.engine == Engine.NATURAL && natural?.pauseAudio() == true) {
            // the sound is held, so its callbacks stay valid for Play (a held line can't start or end)
            soft = true
            set { copy(status = PlayStatus.PAUSED) }
            return
        }
        token++
        if (s.engine == Engine.RECORDED) recAt = recorded?.pause() else halt()
        set { copy(status = PlayStatus.PAUSED) }
    }

    fun resume(): Boolean {
        val s = _state.value
        if (s.status != PlayStatus.PAUSED) return false
        if (verses.isEmpty()) {
            start(s.version, s.bookIdx, s.chapter, s.idx, moveReader)
        } else if (s.engine == Engine.RECORDED) {
            restartRecording(s, s.idx, recAt)
        } else {
            val t = token
            set { copy(status = PlayStatus.LOADING) }
            loading = scope.launch {
                val ready = preparePlayback()
                if (t != token) return@launch
                if (!ready) { pause(); return@launch }
                if (soft && natural?.resumeAudio() == true) {
                    soft = false
                    set { copy(status = PlayStatus.PLAYING) }
                } else speakFrom(s.idx, _state.value.engine)
            }
        }
        return true
    }

    /** Resolve the recording and fallback before launching either, and only if this request is still current. */
    private fun restartRecording(s: PlayerState, i: Int, at: Double?) {
        val t = ++token
        loading?.cancel()
        recorded?.stop()
        recAt = at
        set { copy(status = PlayStatus.LOADING, idx = i, verse = verses[i].number) }
        loading = scope.launch {
            val ready = preparePlayback()
            if (t != token) return@launch
            if (!ready) { pause(); return@launch }
            val url = recordingFor(s.version, s.bookIdx, s.chapter)
            val engine = if (url == null && naturalOk(s.version)) Engine.NATURAL else Engine.DEVICE
            if (t != token) return@launch
            if (url != null) playRecording(url, i, at) else speakFrom(i, engine)
        }
    }

    /** The big button: pause, go on, or start the chapter again. */
    fun toggle() {
        val s = _state.value
        when (s.status) {
            PlayStatus.PLAYING -> pause()
            PlayStatus.PAUSED -> resume()
            PlayStatus.STOPPED -> if (s.active) play(s.version, s.bookIdx, s.chapter, if (s.ask) s.idx else 0)
            PlayStatus.LOADING -> pause()
        }
    }

    fun seek(i: Int) {
        val s = _state.value
        if (verses.isEmpty() || s.status == PlayStatus.STOPPED ||
            (s.status == PlayStatus.LOADING && s.engine != Engine.RECORDED)) return
        val n = i.coerceIn(0, verses.lastIndex)
        if (s.status == PlayStatus.PAUSED) {
            if (soft) { natural?.stop(); soft = false }
            recAt = null
            set { copy(idx = n, verse = verses[n].number) }
            return
        }
        if (s.engine == Engine.RECORDED) restartRecording(s, n, null) else speakFrom(n, s.engine)
    }

    fun prevVerse() = seek(_state.value.idx - 1)
    fun nextVerse() = seek(_state.value.idx + 1)

    /** Previous / next chapter (the lock screen's skip buttons): the reader goes there and reading starts at verse 1. */
    fun chapter(dir: Int) {
        val s = _state.value; if (!s.active) return
        val to = if (dir < 0) prevChapter(s.bookIdx, s.chapter) else nextChapter(s.bookIdx, s.chapter)
        if (to == null) return
        start(s.version, to.first, to.second, 0, move = true)
    }

    /** The speed button: next speed, saved for the web too. A recording changes speed in place; a voice starts the verse again. */
    fun cycleSpeed() = setRate(nextSpeed(_state.value.rate))

    fun setRate(rate: Double) {
        set { copy(rate = rate) }
        scope.launch { prefs.setRate(rate) }
        val s = _state.value
        if (s.engine == Engine.RECORDED) { recorded?.setRate(Recordings.playbackRate(rate)); return }
        if (s.status == PlayStatus.PLAYING) speakFrom(s.idx, s.engine)
    }

    /** A new voice chosen in the sheet: Bibley Voice starts the verse again in it (bibley-drama.js data-pick). */
    fun voiceChanged() {
        val s = _state.value
        if (s.status == PlayStatus.PLAYING && s.engine == Engine.NATURAL) speakFrom(s.idx, Engine.NATURAL)
    }

    /** Stops and keeps the bar (Play starts the chapter again). */
    fun stop() {
        token++
        loading?.cancel()
        halt()
        soft = false; recAt = null
        set { copy(status = PlayStatus.STOPPED, wait = null) }
    }

    /** The bar's close button: stop reading and hide the bar. */
    fun dismiss() {
        stop()
        verses = emptyList(); lines = emptyList()
        set { PlayerState(rate = rate) }
    }

    /** The sheet's Play: Bibley Voice's sample in [voice] when it can run here, else the device voice's. */
    fun sample(text: String = SAMPLE, voice: String? = null, done: () -> Unit = {}) {
        pause()
        val nv = natural
        val s = _state.value
        scope.launch {
            val p = prefs.voiceNow()
            val m = nv?.model?.value
            if (nv != null && m != null && voice != null && p.natural && (m.ready || m.cached || p.asked) && m.stage != VoiceStage.ERROR) nv.preview(voice, KokoroRate.of(s.rate), done)
            else { speaker.sample(if (voice != null) SHORT_SAMPLE else text, s.rate.toFloat()); done() }
        }
    }

    companion object {
        /** The web's preview line (bibley-voice.js SAMPLE). */
        const val SAMPLE = "The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures."
        /** The device voice's sample in the sheet (bibley-drama.js renderVoices). */
        const val SHORT_SAMPLE = "The Lord is my shepherd; I shall not want."

        fun nextChapter(b: Int, c: Int): Pair<Int, Int>? = when {
            c < Books[b].chapters -> b to c + 1
            b < Books.all.lastIndex -> b + 1 to 1
            else -> null
        }

        fun prevChapter(b: Int, c: Int): Pair<Int, Int>? = when {
            c > 1 -> b to c - 1
            b > 0 -> b - 1 to Books[b - 1].chapters
            else -> null
        }
    }
}

/** Bibley Voice's speed for the reader's rate (bibley-voice.js speed()). */
object KokoroRate { fun of(rate: Double): Float = (rate / 0.95).coerceIn(0.7, 1.5).toFloat() }
