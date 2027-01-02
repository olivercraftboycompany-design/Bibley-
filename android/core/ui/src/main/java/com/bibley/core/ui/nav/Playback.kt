package com.bibley.core.ui.nav

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyPalettes
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** The verse read aloud right now (the web's `span.tts-current`). */
data class NowReading(val version: String, val bookIdx: Int, val chapter: Int, val verse: Int, val playing: Boolean)

/**
 * Read-aloud as a contract, so the reader and feature:audio never depend on each other: feature:audio registers its
 * [PlaybackUi] and publishes [reading]; the reader shows [ListenButton] and [Bar] and highlights [verseIn].
 * With no audio module registered (tests, classic shell) every call here draws nothing.
 */
interface PlaybackUi {
    @Composable fun ListenButton(version: String, bookIdx: Int, chapter: Int, modifier: Modifier)
    @Composable fun Bar(nav: Navigator)
    /** Recap's hymn music row (bibley-hymns.js mount), for the Recap screen when it is native. */
    @Composable fun Hymns(modifier: Modifier) {}
    /** Pauses Bible reading (Play goes on from the same verse). Called when other read-aloud starts, see [Playback.otherSpeech]. */
    fun pause() {}
}

object Playback {
    private val now = MutableStateFlow<NowReading?>(null)
    val reading: StateFlow<NowReading?> = now

    @Volatile var ui: PlaybackUi? = null

    /**
     * "Keep playing" goes on to the next reading in today's plan when the chapter just read is one of them
     * (bibley-drama.js nextTarget). feature:plans sets this; null (or a null answer) means the next chapter.
     */
    @Volatile var nextReading: (suspend (bookIdx: Int, chapter: Int) -> Pair<Int, Int>?)? = null

    /** For feature:audio only. */
    fun publish(r: NowReading?) { now.value = r; if (r?.playing == true) bibleStarting() }

    /**
     * One voice at a time: other read-aloud (the notebook's "Read note aloud") calls this before it speaks, which pauses
     * Bible playback, and registers [stop] so Bible playback starting again ends it. [stop] is dropped by [otherSpeechDone].
     */
    fun otherSpeech(stop: () -> Unit) {
        other = stop
        ui?.pause()
    }

    /** The other read-aloud finished or was stopped. */
    fun otherSpeechDone(stop: () -> Unit) { if (other === stop) other = null }

    @Volatile private var other: (() -> Unit)? = null

    /** For feature:audio (and the reading flow): Bible playback is starting, so other read-aloud stops. */
    fun bibleStarting() { other?.let { other = null; it() } }

    @Composable fun ListenButton(version: String, bookIdx: Int, chapter: Int, modifier: Modifier = Modifier) {
        ui?.ListenButton(version, bookIdx, chapter, modifier)
    }

    @Composable fun Bar(nav: Navigator) { ui?.Bar(nav) }

    @Composable fun Hymns(modifier: Modifier = Modifier) { ui?.Hymns(modifier) }

    /** The verse being read in this chapter of this version, or null. */
    @Composable fun verseIn(version: String, bookIdx: Int, chapter: Int): Int? {
        val r by reading.collectAsState()
        return r?.takeIf { it.version == version && it.bookIdx == bookIdx && it.chapter == chapter }?.verse
    }

    /** The web's --bd-hl fill for the verse being read (bibley-drama.css), per look. */
    fun readingColor(c: BibleyColors): Color = when (c) {
        BibleyPalettes.Light -> Color(0xFFF1E2BB)
        BibleyPalettes.Sepia -> Color(0xFFE6CF98)
        else -> if (c.isDark) Color(0xFF3A3424) else Color(0xFFF1E2BB)
    }
}
