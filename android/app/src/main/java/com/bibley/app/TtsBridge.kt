package com.bibley.app

import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * window.BibleyNativeTts: Android's TextToSpeech behind the shim's speechSynthesis polyfill. WebView has no
 * speechSynthesis at all, so read-aloud with the device voice, Drama voices and word pronunciation need this.
 * The shim keeps the utterance queue; this speaks one utterance at a time and reports start, word and end.
 */
class TtsBridge(a: MainActivity) : Bridge(a) {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var failed = false
    private val waiting = ArrayDeque<() -> Unit>()
    @Volatile private var voiceList = "[]"

    /** Start offsets of the chunks now speaking: Android caps one speak() call at about 4000 characters. */
    @Volatile private var chunks: List<Int> = emptyList()

    @JavascriptInterface fun voices(): String {
        if (ok()) ui { ensure() }
        return voiceList
    }

    @JavascriptInterface fun speak(id: String, text: String, lang: String?, voice: String?, rate: Float, pitch: Float, volume: Float) {
        if (!ok()) return
        ui {
            ensure()
            if (failed) emit(id, "error", error = "synthesis-unavailable")
            else whenReady { start(id, text, lang, voice, rate, pitch, volume) }
        }
    }

    @JavascriptInterface fun cancel() {
        ui {
            waiting.clear()
            tts?.stop()
        }
    }

    fun destroy() {
        waiting.clear()
        tts?.run { stop(); shutdown() }
        tts = null
        ready = false
    }

    private fun ensure() {
        if (tts != null || failed) return
        tts = TextToSpeech(a.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                ready = true
                tts?.setOnUtteranceProgressListener(progress)
                refreshVoices()
                while (waiting.isNotEmpty()) waiting.removeFirst().invoke()
            } else {
                failed = true
                waiting.clear()
            }
        }
    }

    private fun whenReady(block: () -> Unit) { if (ready) block() else waiting.addLast(block) }

    private fun refreshVoices() {
        val engine = tts ?: return
        val default = runCatching { engine.defaultVoice?.name }.getOrNull()
        val usable = runCatching { engine.voices.orEmpty() }.getOrDefault(emptySet<Voice>())
            .filterNot { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED in it.features.orEmpty() }
            .sortedWith(compareBy<Voice>({ it.locale.toLanguageTag() }, { it.isNetworkConnectionRequired }, { it.name }))
        voiceList = JSONArray().apply {
            usable.forEach { v ->
                put(JSONObject().put("name", v.name).put("lang", v.locale.toLanguageTag())
                    .put("local", !v.isNetworkConnectionRequired).put("default", v.name == default))
            }
        }.toString()
        a.js("window.__bibleyTTS&&window.__bibleyTTS.voices()")
    }

    private fun start(id: String, text: String, lang: String?, voice: String?, rate: Float, pitch: Float, volume: Float) {
        val engine = tts ?: return
        val chosen = voice?.let { name -> runCatching { engine.voices?.firstOrNull { it.name == name } }.getOrNull() }
        when {
            chosen != null -> engine.voice = chosen
            !lang.isNullOrBlank() -> engine.language = Locale.forLanguageTag(lang)
        }
        engine.setSpeechRate(rate.coerceIn(0.1f, 10f))
        engine.setPitch(pitch.coerceIn(0.1f, 2f))
        val params = Bundle().apply { putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.coerceIn(0f, 1f)) }

        if (text.isBlank()) { emit(id, "start"); emit(id, "end"); return }
        val starts = split(text, TextToSpeech.getMaxSpeechInputLength() - 100)
        chunks = starts
        starts.forEachIndexed { i, from ->
            val to = starts.getOrNull(i + 1) ?: text.length
            val mode = if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
            engine.speak(text.substring(from, to), mode, params, "$id#$i")
        }
    }

    /** Start offsets of chunks no longer than [max], cut after a sentence or at a space where possible. */
    private fun split(text: String, max: Int): List<Int> {
        val starts = mutableListOf(0)
        var from = 0
        while (text.length - from > max) {
            val window = text.substring(from, from + max)
            val cut = listOf(". ", "! ", "? ", "; ", ", ", " ").firstNotNullOfOrNull { sep ->
                window.lastIndexOf(sep).takeIf { it > max / 2 }?.plus(sep.length)
            } ?: max
            from += cut
            starts += from
        }
        return starts
    }

    private val progress = object : UtteranceProgressListener() {
        private fun parse(uid: String?): Pair<String, Int>? {
            val hash = uid?.lastIndexOf('#') ?: return null
            if (hash < 0) return null
            return uid.substring(0, hash) to (uid.substring(hash + 1).toIntOrNull() ?: return null)
        }

        override fun onStart(uid: String?) {
            val (id, part) = parse(uid) ?: return
            if (part == 0) emit(id, "start")
        }

        override fun onRangeStart(uid: String?, start: Int, end: Int, frame: Int) {
            val (id, part) = parse(uid) ?: return
            val offset = chunks.getOrElse(part) { 0 }
            emit(id, "boundary", charIndex = offset + start, charLength = end - start)
        }

        override fun onDone(uid: String?) {
            val (id, part) = parse(uid) ?: return
            if (part == chunks.lastIndex) emit(id, "end")
        }

        @Deprecated("Deprecated in Java")
        override fun onError(uid: String?) = onError(uid, TextToSpeech.ERROR)

        override fun onError(uid: String?, errorCode: Int) {
            val (id, _) = parse(uid) ?: return
            val name = when (errorCode) {
                TextToSpeech.ERROR_NETWORK, TextToSpeech.ERROR_NETWORK_TIMEOUT -> "network"
                TextToSpeech.ERROR_NOT_INSTALLED_YET -> "voice-unavailable"
                TextToSpeech.ERROR_INVALID_REQUEST -> "invalid-argument"
                TextToSpeech.ERROR_OUTPUT -> "audio-hardware"
                else -> "synthesis-failed"
            }
            emit(id, "error", error = name)
        }
    }

    /** The shim ignores events for an utterance it has already cancelled or paused. */
    private fun emit(id: String, type: String, charIndex: Int = 0, charLength: Int = 0, error: String = "") {
        a.js("window.__bibleyTTS&&window.__bibleyTTS.on(${JSONObject.quote(id)},'$type',$charIndex,$charLength,${JSONObject.quote(error)})")
    }
}
