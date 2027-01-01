package com.bibley.feature.audio

import com.bibley.feature.audio.kokoro.PcmOut
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/** One of Recap's hymn tunes (bibley-hymns.js TRACKS): melody and bass as "note:beats" steps. */
data class Hymn(val id: String, val title: String, val sub: String, val composer: String, val license: String, val bpm: Int, val seq: String, val bass: String)

/**
 * Recap's hymn music, made on the device like the web's (bibley-hymns.js): each note a sine + a slightly detuned
 * triangle + a soft octave, with the web's envelope, through a 2.4 kHz low-pass and a hall reverb, the three tunes in
 * turn. Public-domain tunes, CC0 arrangements.
 */
object Hymns {
    val TRACKS = listOf(
        Hymn("oldhundredth", "Old Hundredth", "Praise God, from whom all blessings flow", "Louis Bourgeois, 1551", "Tune public domain; arrangement CC0", 66,
            "G4:2 G4:1 F#4:1 E4:1 D4:1 G4:1 A4:1 B4:2 -:1 B4:1 B4:1 B4:1 A4:1 G4:1 C5:1 B4:1 A4:2 -:1 G4:1 A4:1 B4:1 A4:1 G4:1 E4:1 F#4:1 G4:2 -:1 D5:1 B4:1 G4:1 A4:1 C5:1 B4:1 A4:1 G4:3 -:2",
            "G2:4 D3:4 G2:4 D3:4 C3:4 G2:4 E3:4 D3:4 G2:4 C3:4 D3:4 G2:5"),
        Hymn("newbritain", "New Britain", "Amazing Grace", "American folk tune, 1829", "Tune public domain; arrangement CC0", 76,
            "D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 G4:2 E4:1 D4:2 D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 D5:3 -:2 B4:1 D5:1.5 B4:0.5 G4:0.5 B4:0.5 B4:2 A4:1 G4:2 E4:1 D4:2 D4:1 G4:2 B4:0.5 G4:0.5 B4:2 A4:1 G4:3 -:3",
            "G2:3 G2:3 C3:3 G2:3 G2:3 G2:3 D3:3 D3:3 G2:3 G2:3 C3:3 G2:3 G2:3 D3:3 G2:6"),
        Hymn("hymntojoy", "Hymn to Joy", "Joyful, Joyful, We Adore Thee", "Ludwig van Beethoven, 1824", "Tune public domain; arrangement CC0", 84,
            "E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 E4:1.5 D4:0.5 D4:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2 D4:1 D4:1 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 D4:1 C4:1 D4:1 G3:2 E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 D4:1.5 C4:0.5 C4:2 -:2",
            "C3:4 G2:4 C3:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:2 G2:4 G2:4 G2:4 G2:4 C3:4 G2:4 C3:4 G2:2 C3:4"),
    )
    const val RATE = 22_050
    private val NOTE = mapOf("C" to -9, "C#" to -8, "D" to -7, "D#" to -6, "E" to -5, "F" to -4, "F#" to -3, "G" to -2, "G#" to -1, "A" to 0, "A#" to 1, "B" to 2)
    private val NOTE_RE = Regex("^([A-G]#?)(\\d)$")

    fun freq(n: String): Double {
        val m = NOTE_RE.find(n) ?: return 0.0
        return 440.0 * 2.0.pow((NOTE.getValue(m.groupValues[1]) + (m.groupValues[2].toInt() - 4) * 12) / 12.0)
    }

    /** (frequency, beats) steps; a rest is frequency 0. */
    fun parse(s: String): List<Pair<Double, Double>> = s.trim().split(Regex("\\s+")).map { t ->
        val (n, b) = (t.split(":") + "1").let { it[0] to it[1] }
        (if (n == "-") 0.0 else freq(n)) to (b.toDoubleOrNull()?.takeIf { it != 0.0 } ?: 1.0)
    }

    /** The track's length in seconds as the web plays it (notes + 1.2 s tail). */
    fun seconds(h: Hymn): Double = 0.15 + parse(h.seq).sumOf { it.second } * 60.0 / h.bpm + 1.2

    /** Renders one tune to mono samples at [RATE] (the web's schedule() + its Web Audio graph). */
    fun render(h: Hymn): FloatArray {
        val beat = 60.0 / h.bpm
        val start = 0.15
        val out = FloatArray((seconds(h) * RATE).toInt() + RATE / 2)
        var t = start
        parse(h.seq).forEach { (f, b) -> note(out, f, t, b * beat * 0.98, 0.16, false); t += b * beat }
        var tb = start
        parse(h.bass).forEach { (f, b) -> note(out, f, tb, b * beat, 0.07, true); note(out, f * 1.5, tb, b * beat, 0.035, true); tb += b * beat }
        // master: fades in over 0.6 s to 0.9
        for (i in out.indices) { val s = i.toDouble() / RATE; out[i] *= (0.9 * min(1.0, s / 0.6)).toFloat() }
        lowpass(out, 2400.0)
        val wet = reverb(out)
        for (i in out.indices) out[i] = (out[i] + 0.35f * wet[i]).coerceIn(-1f, 1f)
        return out
    }

    private fun note(out: FloatArray, f: Double, t0: Double, dur: Double, vol: Double, soft: Boolean) {
        if (f <= 0) return
        val a = 0.06; val r = min(0.5, dur * 0.4)
        val holdEnd = t0 + max(a, dur - r); val end = t0 + dur + 0.25; val stop = t0 + dur + 0.35
        val h3 = if (soft) 0.05 else 0.18
        val i0 = (t0 * RATE).toInt(); val i1 = min(out.size, (stop * RATE).toInt())
        val w1 = 2 * PI * f / RATE; val f2 = f * 1.002; val w3 = 2 * PI * 2 * f / RATE
        val lnLo = ln(0.0001); val lnV = ln(vol)
        for (i in max(0, i0) until i1) {
            val s = i.toDouble() / RATE
            val g = when {
                s < t0 + a -> exp(lnLo + (lnV - lnLo) * (s - t0) / a)
                s < holdEnd -> vol
                s < end -> exp(lnV + (lnLo - lnV) * (s - holdEnd) / (end - holdEnd))
                else -> 0.0001
            }
            val k = (i - i0).toDouble()
            val ph2 = (f2 * k / RATE) % 1.0
            val tri = 4 * abs(ph2 - 0.5) - 1 // triangle, -1..1
            out[i] += (g * (sin(w1 * k) + tri + h3 * sin(w3 * k))).toFloat()
        }
    }

    /** A Web Audio-style low-pass (biquad, Q 1). */
    private fun lowpass(x: FloatArray, fc: Double) {
        val w = 2 * PI * fc / RATE; val q = 1.0; val alpha = sin(w) / (2 * q); val cw = cos(w)
        val a0 = 1 + alpha
        val b0 = (1 - cw) / 2 / a0; val b1 = (1 - cw) / a0; val b2 = b0; val a1 = -2 * cw / a0; val a2 = (1 - alpha) / a0
        var x1 = 0.0; var x2 = 0.0; var y1 = 0.0; var y2 = 0.0
        for (i in x.indices) {
            val xi = x[i].toDouble()
            val y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
            x2 = x1; x1 = xi; y2 = y1; y1 = y; x[i] = y.toFloat()
        }
    }

    /** A hall reverb (Schroeder: four combs + two all-passes), about the web's 2.2 s decaying-noise room. */
    private fun reverb(x: FloatArray): FloatArray {
        val out = FloatArray(x.size)
        val combs = intArrayOf(1557, 1617, 1491, 1422).map { (it * RATE / 44100.0).toInt() }
        val fb = 0.84
        combs.forEach { d ->
            val buf = FloatArray(d); var p = 0; var lp = 0.0
            for (i in x.indices) {
                val y = buf[p]
                lp = y * 0.8 + lp * 0.2
                buf[p] = (x[i] + lp * fb).toFloat()
                out[i] += y * 0.25f
                p = (p + 1) % d
            }
        }
        intArrayOf(556, 441).map { (it * RATE / 44100.0).toInt() }.forEach { d ->
            val buf = FloatArray(d); var p = 0
            for (i in out.indices) {
                val b = buf[p]; val y = -out[i] + b
                buf[p] = out[i] + b * 0.5f
                out[i] = y; p = (p + 1) % d
            }
        }
        return out
    }
}

/** What Recap's music row shows (the web's bibley:hymn event). */
data class HymnState(val playing: Boolean = false, val idx: Int = 0, val engaged: Boolean = false) {
    val track: Hymn get() = Hymns.TRACKS[idx]
}

/** Recap's music: plays the tunes in turn until stopped; next / previous move along (bibley-hymns.js play/stop/next/prev). */
class HymnPlayer(private val scope: CoroutineScope, private val pcm: PcmOut, private val render: (Hymn) -> FloatArray = Hymns::render) {
    private val _state = MutableStateFlow(HymnState())
    val state: StateFlow<HymnState> = _state
    private var job: Job? = null
    private val rendered = HashMap<String, FloatArray>()
    /** Called when music starts, so read-aloud pauses (bibley-media.js: one sound at a time). */
    var onStart: () -> Unit = {}
    internal var preparePlayback: suspend () -> Boolean = { true }

    fun play() {
        if (!_state.value.playing) start(_state.value.idx)
    }

    private fun start(idx: Int) {
        job?.cancel(); pcm.stop()
        _state.value = HymnState(playing = true, idx = idx, engaged = true)
        onStart()
        job = scope.launch {
            try {
                if (!preparePlayback()) { _state.value = _state.value.copy(playing = false); return@launch }
                while (true) {
                    val h = _state.value.track
                    val pcmData = rendered[h.id] ?: withContext(Dispatchers.Default) { render(h) }.also { rendered[h.id] = it }
                    pcm.play(pcmData, Hymns.RATE)
                    ensureActive()
                    _state.value = _state.value.copy(idx = (_state.value.idx + 1) % Hymns.TRACKS.size)
                }
            } catch (e: CancellationException) { throw e } catch (_: Exception) {
                pcm.stop(); _state.value = _state.value.copy(playing = false)
            }
        }
    }

    private fun silence(engaged: Boolean) {
        job?.cancel(); job = null
        pcm.stop()
        _state.value = _state.value.copy(playing = false, engaged = engaged)
    }

    fun pause() { if (_state.value.playing) silence(engaged = true) }
    fun stop() = silence(engaged = false)
    fun toggle() = if (_state.value.playing) pause() else play()

    private fun move(d: Int) {
        val s = _state.value
        val idx = (s.idx + d + Hymns.TRACKS.size) % Hymns.TRACKS.size
        if (s.playing) start(idx) else _state.value = s.copy(idx = idx)
    }

    fun next() = move(1)
    fun prev() = move(-1)
}
