package com.bibley.feature.audio

import com.bibley.core.model.Books

/**
 * Recorded human narration for BSB (Barry Hays) and WEB (David Williams): the same chapter mp3 files the web streams
 * (bibley-narration.js url()), and the web's verse sync for them (bibley-app.js ttsRecorded: each verse's share of the
 * chapter is its text length + 10, since the recordings carry no timings).
 */
object Recordings {
    private const val REL = "https://github.com/cubancorona/bibletext-audio/releases/download/"
    private val ABBR = listOf("Gen", "Exo", "Lev", "Num", "Deu", "Jos", "Jdg", "Rut", "1Sa", "2Sa", "1Ki", "2Ki", "1Ch", "2Ch", "Ezr", "Neh", "Est", "Job", "Psa", "Pro", "Ecc", "Sng", "Isa", "Jer", "Lam", "Ezk", "Dan", "Hos", "Jol", "Amo", "Oba", "Jon", "Mic", "Nam", "Hab", "Zep", "Hag", "Zec", "Mal",
        "Mat", "Mrk", "Luk", "Jhn", "Act", "Rom", "1Co", "2Co", "Gal", "Eph", "Php", "Col", "1Th", "2Th", "1Ti", "2Ti", "Tts", "Phm", "Heb", "Jas", "1Pe", "2Pe", "1Jn", "2Jn", "3Jn", "Jud", "Rev")
    private val READERS = mapOf("bsb" to "Barry Hays", "web" to "David Williams")

    private fun pad(n: Int, w: Int) = n.toString().padStart(w, '0')

    /** The chapter's recording, or null when this version / chapter has none. */
    fun url(version: String, bookIdx: Int, chapter: Int): String? {
        val b = bookIdx + 1
        if (b < 1 || b > 66 || chapter < 1 || chapter > Books[bookIdx].chapters) return null
        val nt = b >= 40
        return when (version) {
            "bsb" -> REL + (if (nt) "bsb-hays-nt-v1/" else "bsb-hays-ot-v1/") + "BSB_" + pad(b, 2) + "_" + ABBR[b - 1] + "_" + pad(chapter, 3) + "_H.mp3"
            "web" -> REL + (if (nt) "web-williams-nt-v1/" else "web-williams-ot-v1/") + "WEB_" + pad(b, 2) + "_" + pad(chapter, 3) + ".mp3"
            else -> null
        }
    }

    fun reader(version: String): String = READERS[version] ?: ""

    /** The recording's playback rate for the reader's speed (bibley-narration.js rate()): 0.95 plays at 1x. */
    fun playbackRate(rate: Double): Float = (rate / 0.95).coerceIn(0.5, 2.0).toFloat()

    /** Where each verse starts as a fraction of the chapter. */
    fun starts(texts: List<String>): DoubleArray {
        val lens = texts.map { it.length + 10 }
        val tot = lens.sum().takeIf { it > 0 }?.toDouble() ?: 1.0
        val out = DoubleArray(texts.size)
        var acc = 0
        lens.forEachIndexed { i, l -> out[i] = acc / tot; acc += l }
        return out
    }

    /** The verse index being read at fraction [f] of the chapter. */
    fun verseAt(starts: DoubleArray, f: Double): Int {
        var i = 0
        while (i + 1 < starts.size && starts[i + 1] <= f) i++
        return i
    }
}

/**
 * The recording player behind the read-aloud bar (Media3 on Android). One chapter file at a time; [play] starts it at
 * [atSec] (a paused spot) or [frac] of the way in (a verse), less 1.5 s of lead-in, as the web's seekTo().
 */
interface RecordedAudio {
    interface Listener {
        /** Sound has started. */
        fun onStart()
        /** The playing position as a fraction of the file, a few times a second. */
        fun onTime(frac: Double)
        fun onEnd()
        /** The file could not load or play; [frac] is how far it got. */
        fun onFail(message: String, frac: Double)
        /** Paused by the system (audio focus, headphones out): [atSec] is where to go on from. */
        fun onSystemPause(atSec: Double?)
    }
    var listener: Listener?
    fun play(url: String, atSec: Double?, frac: Double, rate: Float)
    /** Pauses and returns the exact spot in seconds (null when the requested verse position has not been set yet). */
    fun pause(): Double?
    fun stop()
    fun setRate(rate: Float)
    /** Fetches the next chapter's file ahead of time so the next chapter starts at once. */
    fun prefetch(url: String) {}
    fun release() {}
}
