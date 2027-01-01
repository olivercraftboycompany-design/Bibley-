package com.bibley.feature.audio.kokoro

import com.bibley.feature.audio.DEFAULT_VOICE
import com.bibley.feature.audio.KokoroRate
import com.bibley.feature.audio.NaturalVoice
import com.bibley.feature.audio.Narrator
import com.bibley.feature.audio.Speaker
import com.bibley.feature.audio.VoiceModelState
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.StateFlow

/** Where Bibley Voice's samples are heard (AudioTrack on Android): plays one buffer and returns when it has been heard. */
interface PcmOut {
    suspend fun play(samples: FloatArray, sampleRate: Int)
    /** Holds the sound where it is (play() waits); [resume] goes on. */
    fun pause()
    fun resume()
    /** Drops what is queued; a play() in progress returns. */
    fun stop()
    fun release() {}
}

/**
 * Bibley Voice reading a queue (bibley-voice.js read()): each line cut into pieces ([KokoroText.queue]), two pieces made
 * ahead while one plays, onStart when a line's first piece starts to sound and onDone when its last piece ends. The
 * model downloads on first use; that download goes on in the background even if reading stops.
 */
class KokoroSpeaker(
    private val voiceModel: BibleyVoiceModel,
    private val pcm: PcmOut,
    /** A scope that outlives one reading (the model's download and loading live here). */
    private val scope: CoroutineScope,
    private val ahead: Int = 2,
) : NaturalVoice {
    override var listener: Speaker.Listener? = null
    override val model: StateFlow<VoiceModelState> get() = voiceModel.state
    override var voice: String = DEFAULT_VOICE

    private var job: Job? = null
    private var ready: Deferred<Unit>? = null
    @Volatile private var paused = false

    private fun ensure(): Deferred<Unit> {
        val r = ready
        if (r != null && (!r.isCompleted || r.getCompletionExceptionOrNull() == null)) return r
        return scope.async { voiceModel.ensure() }.also { ready = it }
    }

    override fun download() { ensure() }

    override fun speak(items: List<Pair<String, String>>, rate: Float) {
        stop()
        val v = voice
        val speed = KokoroRate.of(rate.toDouble())
        job = scope.launch { read(items, v, speed) }
    }

    private suspend fun read(items: List<Pair<String, String>>, v: String, speed: Float) {
        if (items.isEmpty()) return
        try { ensure().await() } catch (e: CancellationException) { throw e } catch (e: Throwable) { listener?.onError(items[0].first); return }
        val q = KokoroText.queue(items.map { it.second })
        if (q.isEmpty()) { items.forEach { listener?.onStart(it.first); listener?.onDone(it.first) }; return }
        val lastOf = IntArray(items.size) { -1 }.also { a -> q.forEachIndexed { k, p -> a[p.first] = k } }
        coroutineScope {
            val made = HashMap<Int, Deferred<FloatArray>>()
            fun want(k: Int) { if (k < q.size && k !in made) made[k] = async { voiceModel.synth(q[k].third, v, speed) } }
            var prevItem = -1
            for (k in q.indices) {
                for (n in 0..ahead) want(k + n)
                val audio = try { made.remove(k)!!.await() } catch (e: CancellationException) { throw e } catch (e: Throwable) { listener?.onError(items[q[k].first].first); return@coroutineScope }
                val item = q[k].first
                // a line with no speakable text still starts and ends, so the reader's marker moves past it
                for (skipped in prevItem + 1 until item) { listener?.onStart(items[skipped].first); listener?.onDone(items[skipped].first) }
                if (q[k].second && item != prevItem) listener?.onStart(items[item].first)
                prevItem = item
                pcm.play(audio, BibleyVoiceModel.SAMPLE_RATE)
                if (lastOf[item] == k) listener?.onDone(items[item].first)
            }
            for (skipped in prevItem + 1 until items.size) { listener?.onStart(items[skipped].first); listener?.onDone(items[skipped].first) }
        }
    }

    override fun stop() {
        job?.cancel(); job = null
        paused = false
        pcm.stop()
    }

    override fun pauseAudio(): Boolean {
        if (job?.isActive != true || paused) return false
        paused = true; pcm.pause(); return true
    }

    override fun resumeAudio(): Boolean {
        if (!paused || job?.isActive != true) { paused = false; return false }
        paused = false; pcm.resume(); return true
    }

    override fun preview(voice: String, rate: Float, done: () -> Unit) {
        stop()
        job = scope.launch {
            try {
                ensure().await()
                pcm.play(voiceModel.synth(Narrator.SAMPLE, voice, rate), BibleyVoiceModel.SAMPLE_RATE)
            } catch (e: CancellationException) { done(); throw e } catch (_: Throwable) {}
            done()
        }
    }

    override fun sample(text: String, rate: Float) = preview(voice, KokoroRate.of(rate.toDouble())) {}

    override fun release() { stop(); pcm.release(); voiceModel.close() }
}
