package com.bibley.feature.audio

import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import java.util.Locale

/**
 * Android's TextToSpeech, the same engine and setup as the app's TtsBridge (the web's device voice): the best English
 * voice by the web's score, the reader's rate, one utterance per verse. Calls made before the engine is ready wait.
 */
class AndroidSpeaker(context: Context, private val onUnavailable: () -> Unit = {}) : Speaker {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ready = false
    private var failed = false
    private val waiting = ArrayDeque<() -> Unit>()
    override var listener: Speaker.Listener? = null

    private fun ensure() {
        if (tts != null || failed) return
        tts = TextToSpeech(app) { status ->
            main.post {
                if (status == TextToSpeech.SUCCESS) {
                    ready = true
                    tts?.setOnUtteranceProgressListener(progress)
                    pickVoice()
                    while (waiting.isNotEmpty()) waiting.removeFirst().invoke()
                } else {
                    failed = true; waiting.clear(); onUnavailable()
                }
            }
        }
    }

    private fun whenReady(block: () -> Unit) {
        ensure()
        if (failed) { onUnavailable(); return }
        if (ready) block() else waiting.addLast(block)
    }

    /** bestDeviceVoice() over the installed voices (not-yet-downloaded ones left out, as TtsBridge does). */
    private fun pickVoice() {
        val engine = tts ?: return
        val usable = runCatching { engine.voices.orEmpty() }.getOrDefault(emptySet<Voice>())
            .filterNot { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED in it.features.orEmpty() }
            .sortedWith(compareBy<Voice>({ it.locale.toLanguageTag() }, { it.isNetworkConnectionRequired }, { it.name }))
        val best = bestDeviceVoice(usable.map { DeviceVoiceInfo(it.name, it.locale.toLanguageTag(), !it.isNetworkConnectionRequired) })
        val chosen = best?.let { b -> usable.firstOrNull { it.name == b.name } }
        if (chosen != null) runCatching { engine.voice = chosen } else runCatching { engine.language = Locale.US }
        engine.setPitch(1f)
    }

    override fun speak(items: List<Pair<String, String>>, rate: Float) = whenReady {
        val engine = tts ?: return@whenReady
        engine.setSpeechRate(rate.coerceIn(0.1f, 10f))
        val params = Bundle()
        items.forEachIndexed { i, (id, text) ->
            val t = text.take(TextToSpeech.getMaxSpeechInputLength() - 1).ifBlank { " " }
            engine.speak(t, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, params, id)
        }
    }

    override fun sample(text: String, rate: Float) = whenReady {
        val engine = tts ?: return@whenReady
        engine.setSpeechRate(rate.coerceIn(0.1f, 10f))
        engine.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle(), "sample")
    }

    override fun stop() {
        val run = { waiting.clear(); tts?.stop(); Unit }
        if (Looper.myLooper() == Looper.getMainLooper()) run() else main.post { run() }
    }

    override fun release() {
        waiting.clear()
        tts?.run { stop(); shutdown() }
        tts = null; ready = false
    }

    private val progress = object : UtteranceProgressListener() {
        override fun onStart(id: String?) { id?.let { listener?.onStart(it) } }
        override fun onDone(id: String?) { id?.let { listener?.onDone(it) } }
        @Deprecated("Deprecated in Java")
        override fun onError(id: String?) { id?.let { listener?.onError(it) } }
        override fun onError(id: String?, errorCode: Int) { id?.let { listener?.onError(it) } }
    }
}
