package com.bibley.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.webkit.JavascriptInterface
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * window.BibleyNativeSpeech: backs the shim's SpeechRecognition polyfill with Android's
 * SpeechRecognizer, because WebView has no Web Speech API. Used by Notebook dictation and call captions.
 */
class SpeechBridge(a: MainActivity) : Bridge(a) {
    private var rec: SpeechRecognizer? = null
    private var id: String? = null
    private var lang = "en-US"
    private var continuous = false
    private var interim = false
    private var stopping = false
    private var started = false

    @JavascriptInterface fun available(): Boolean = SpeechRecognizer.isRecognitionAvailable(a)

    @JavascriptInterface fun start(sid: String, language: String?, cont: Boolean, interimResults: Boolean) {
        if (!ok()) return
        ui {
            if (id != null) finish("aborted")
            id = sid; lang = language?.ifBlank { null } ?: "en-US"; continuous = cont; interim = interimResults; stopping = false; started = false
            if (ContextCompat.checkSelfPermission(a, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                a.requestMic { granted -> if (id == sid) { if (granted) begin() else { emit("error", JSONObject().put("error", "not-allowed")); end() } } }
            } else begin()
        }
    }

    @JavascriptInterface fun stop(sid: String) { ui { if (sid == id) { stopping = true; rec?.stopListening() ?: end() } } }
    @JavascriptInterface fun abort(sid: String) { ui { if (sid == id) finish("aborted") } }

    private fun begin() {
        if (!SpeechRecognizer.isRecognitionAvailable(a)) {
            emit("error", JSONObject().put("error", "service-not-allowed")); end(); return
        }
        if (rec == null) rec = SpeechRecognizer.createSpeechRecognizer(a).apply { setRecognitionListener(listener) }
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
            .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, interim)
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.packageName)
        if (continuous) {
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 2500L)
        }
        try { rec!!.startListening(i) } catch (e: Exception) { emit("error", JSONObject().put("error", "audio-capture")); end() }
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {
            if (!started) { started = true; emit("start"); emit("audiostart") }
        }
        override fun onBeginningOfSpeech() { emit("soundstart"); emit("speechstart") }
        override fun onRmsChanged(rmsdB: Float) {}
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() { emit("speechend") }
        override fun onPartialResults(b: Bundle?) {
            val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
            if (t.isNotBlank()) emit("result", JSONObject().put("partial", t))
        }
        override fun onResults(b: Bundle?) {
            val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            val c = b?.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)?.firstOrNull() ?: 0.9f
            if (!t.isNullOrBlank()) emit("result", JSONObject().put("finals", JSONArray().put(JSONObject().put("t", t).put("c", c.toDouble()))))
            else if (!continuous) emit("nomatch")
            if (continuous && !stopping) begin() else end()
        }
        override fun onError(error: Int) {
            val quietRetry = continuous && !stopping && (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
            if (quietRetry) { begin(); return }
            if (stopping && (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT || error == SpeechRecognizer.ERROR_CLIENT)) { end(); return }
            val name = when (error) {
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech"
                SpeechRecognizer.ERROR_AUDIO -> "audio-capture"
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> "network"
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed"
                SpeechRecognizer.ERROR_CLIENT -> "aborted"
                12, 13 -> "language-not-supported" // ERROR_LANGUAGE_NOT_SUPPORTED / UNAVAILABLE (API 31)
                else -> "service-not-allowed"
            }
            emit("error", JSONObject().put("error", name)); end()
        }
        override fun onEvent(eventType: Int, params: Bundle?) {}
    }

    private fun finish(err: String?) {
        try { rec?.cancel() } catch (e: Exception) {}
        if (err != null && id != null) emit("error", JSONObject().put("error", err))
        end()
    }

    private fun end() {
        val sid = id ?: return
        if (started) emit("audioend")
        a.js("window.__bibleySR&&window.__bibleySR.on(" + JSONObject.quote(sid) + ",'end')")
        id = null; started = false; stopping = false
    }

    private fun emit(type: String, data: JSONObject? = null) {
        val sid = id ?: return
        a.js("window.__bibleySR&&window.__bibleySR.on(" + JSONObject.quote(sid) + "," + JSONObject.quote(type) + "," + JSONObject.quote(data?.toString() ?: "") + ")")
    }

    fun destroy() { try { rec?.destroy() } catch (e: Exception) {}; rec = null }
}
