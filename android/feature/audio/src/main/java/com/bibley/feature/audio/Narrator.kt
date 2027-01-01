package com.bibley.feature.audio

import com.bibley.core.model.Books
import com.bibley.core.model.Verse
import com.bibley.core.ui.nav.NowReading
import com.bibley.core.ui.nav.Playback
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** The device voice behind the player: speaks a queue of utterances and reports each start / end. */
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

enum class PlayStatus { STOPPED, LOADING, PLAYING, PAUSED }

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
) {
    val active: Boolean get() = version.isNotEmpty()
    val playing: Boolean get() = status == PlayStatus.PLAYING
    val book: String get() = Books[bookIdx].name
    /** The bar's reference, "John 3:16" (bibley-drama.js paintBar). */
    val ref: String get() = if (!active) "" else "$book $chapter:${if (verse > 0) verse else idx + 1}"
    /** The bar's progress line: verse n of count. */
    val progress: Float get() = if (count == 0) 0f else (idx + 1f) / count
}

/**
 * Native read-aloud of one chapter with the device voice: the logic of bibley-app.js ttsSpeakPane / ttsDevice /
 * ttsPause / ttsResume / ttsSeek / ttsChapter / ttsDone, without the WebView.
 *  - a pause starts the verse again on Play (the web's device-voice rule);
 *  - prev / next verse jump within the chapter (clamped), and only move the marker while paused;
 *  - a new speed starts the verse again at that speed;
 *  - at the end of a chapter it goes on to the next one when "Keep playing" is on (bibley_drama_v1.cont).
 */
class Narrator(
    private val scope: CoroutineScope,
    private val speaker: Speaker,
    private val prefs: AudioPrefs,
    private val loadChapter: suspend (version: String, bookIdx: Int, chapter: Int) -> List<Verse>,
    /** The reader follows the chapter being read (saves bible_last_pos_v1). */
    private val onChapter: suspend (version: String, bookIdx: Int, chapter: Int) -> Unit = { _, _, _ -> },
) {
    private val _state = MutableStateFlow(PlayerState())
    val state: StateFlow<PlayerState> = _state

    private var verses: List<Verse> = emptyList()
    private var token = 0
    private var loading: Job? = null

    init {
        speaker.listener = object : Speaker.Listener {
            override fun onStart(id: String) { scope.launch { started(id) } }
            override fun onDone(id: String) { scope.launch { done(id) } }
            override fun onError(id: String) { scope.launch { failed(id) } }
        }
        scope.launch { val r = prefs.rateNow(); set { copy(rate = r) } }
    }

    private inline fun set(f: PlayerState.() -> PlayerState) {
        val s = _state.value.f()
        _state.value = s
        Playback.publish(if (s.active && (s.status == PlayStatus.PLAYING || s.status == PlayStatus.PAUSED) && s.verse > 0)
            NowReading(s.version, s.bookIdx, s.chapter, s.verse, s.playing) else null)
    }

    /** Listen: reads this chapter from verse index [from]. */
    fun play(version: String, bookIdx: Int, chapter: Int, from: Int = 0) {
        val t = ++token
        speaker.stop()
        loading?.cancel()
        set { PlayerState(PlayStatus.LOADING, version, bookIdx, chapter, from, 0, 0, rate, null) }
        loading = scope.launch {
            val r = prefs.rateNow()
            val vs = runCatching { loadChapter(version, bookIdx, chapter) }.getOrDefault(emptyList())
            if (t != token) return@launch
            verses = vs
            if (vs.isEmpty()) {
                set { copy(status = PlayStatus.STOPPED, rate = r, error = "This chapter couldn't load, so it can't be read aloud right now") }
                return@launch
            }
            set { copy(count = vs.size, rate = r) }
            speakFrom(from.coerceIn(0, vs.size - 1))
        }
    }

    private fun speakFrom(i: Int) {
        val t = ++token
        val s = _state.value
        set { copy(status = PlayStatus.PLAYING, idx = i, verse = verses[i].number, error = null) }
        speaker.speak(verses.drop(i).mapIndexed { k, v -> "$t:${i + k}" to v.text }, s.rate.toFloat())
    }

    private fun parse(id: String): Pair<Int, Int>? {
        val c = id.indexOf(':'); if (c < 0) return null
        return (id.substring(0, c).toIntOrNull() ?: return null) to (id.substring(c + 1).toIntOrNull() ?: return null)
    }

    private fun started(id: String) {
        val (t, i) = parse(id) ?: return
        if (t != token || _state.value.status != PlayStatus.PLAYING || i !in verses.indices) return
        set { copy(idx = i, verse = verses[i].number) }
    }

    private fun done(id: String) {
        val (t, i) = parse(id) ?: return
        if (t != token || _state.value.status != PlayStatus.PLAYING || i != verses.lastIndex) return
        scope.launch { chapterDone() }
    }

    private fun failed(id: String) {
        val (t, _) = parse(id) ?: return
        if (t != token) return
        token++
        speaker.stop()
        set { copy(status = PlayStatus.STOPPED, error = "Read-aloud isn't available on this device") }
    }

    /** The voice could not start at all (no text-to-speech engine on the device). */
    fun unavailable() {
        token++
        set { copy(status = PlayStatus.STOPPED, error = "Read-aloud isn't available on this device") }
    }

    private suspend fun chapterDone() {
        val s = _state.value
        val nx = if (prefs.keepPlaying()) nextChapter(s.bookIdx, s.chapter) else null
        if (nx == null) { stop(); return }
        onChapter(s.version, nx.first, nx.second)
        play(s.version, nx.first, nx.second, 0)
    }

    fun pause() {
        if (_state.value.status != PlayStatus.PLAYING) return
        token++
        speaker.stop()
        set { copy(status = PlayStatus.PAUSED) }
    }

    fun resume(): Boolean {
        if (_state.value.status != PlayStatus.PAUSED || verses.isEmpty()) return false
        speakFrom(_state.value.idx.coerceIn(0, verses.lastIndex)); return true
    }

    /** The big button: pause, go on, or start the chapter again. */
    fun toggle() {
        val s = _state.value
        when (s.status) {
            PlayStatus.PLAYING -> pause()
            PlayStatus.PAUSED -> resume()
            PlayStatus.STOPPED -> if (s.active) play(s.version, s.bookIdx, s.chapter, 0)
            PlayStatus.LOADING -> Unit
        }
    }

    fun seek(i: Int) {
        val s = _state.value
        if (verses.isEmpty() || s.status == PlayStatus.LOADING || s.status == PlayStatus.STOPPED) return
        val n = i.coerceIn(0, verses.lastIndex)
        if (s.status == PlayStatus.PAUSED) set { copy(idx = n, verse = verses[n].number) } else speakFrom(n)
    }

    fun prevVerse() = seek(_state.value.idx - 1)
    fun nextVerse() = seek(_state.value.idx + 1)

    /** Previous / next chapter (the lock screen's skip buttons): the reader goes there and reading starts at verse 1. */
    fun chapter(dir: Int) {
        val s = _state.value; if (!s.active) return
        val to = if (dir < 0) prevChapter(s.bookIdx, s.chapter) else nextChapter(s.bookIdx, s.chapter)
        if (to == null) return
        scope.launch { onChapter(s.version, to.first, to.second) }
        play(s.version, to.first, to.second, 0)
    }

    /** The speed button: next speed, saved for the web too; the verse starts again at the new speed. */
    fun cycleSpeed() = setRate(nextSpeed(_state.value.rate))

    fun setRate(rate: Double) {
        set { copy(rate = rate) }
        scope.launch { prefs.setRate(rate) }
        if (_state.value.status == PlayStatus.PLAYING) speakFrom(_state.value.idx)
    }

    /** Stops and keeps the bar (Play starts the chapter again). */
    fun stop() {
        token++
        loading?.cancel()
        speaker.stop()
        set { copy(status = PlayStatus.STOPPED) }
    }

    /** The bar's close button: stop reading and hide the bar. */
    fun dismiss() {
        stop()
        verses = emptyList()
        set { PlayerState(rate = rate) }
    }

    fun sample(text: String = SAMPLE) {
        pause()
        speaker.sample(text, _state.value.rate.toFloat())
    }

    companion object {
        /** The web's preview line (bibley-voice.js SAMPLE). */
        const val SAMPLE = "The Lord is my shepherd; I shall not want. He maketh me to lie down in green pastures."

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
