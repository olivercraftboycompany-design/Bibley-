package com.bibley.app

import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import androidx.lifecycle.lifecycleScope
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import com.bibley.feature.ai.AiHost
import com.bibley.feature.ai.DeviceProfile
import com.bibley.feature.ai.EngineModelState
import com.bibley.feature.ai.OnDeviceCatalog
import com.bibley.feature.ai.OnDeviceEngine
import com.bibley.feature.ai.VoiceError
import com.bibley.feature.ai.VoiceIn
import com.bibley.feature.ai.VoiceOut
import com.bibley.feature.audio.AndroidSpeaker
import com.bibley.feature.audio.NativeAudio
import com.bibley.feature.audio.PlayStatus
import com.bibley.feature.ai.NeuralVoiceOut
import com.bibley.feature.audio.Speaker
import com.bibley.feature.ai.PhoneEngine
import com.bibley.feature.ai.PhoneEvent
import com.bibley.feature.ai.PhoneModel
import com.bibley.feature.ai.bibleyPhoneName
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import org.json.JSONTokener
import java.lang.ref.WeakReference
import java.util.concurrent.atomic.AtomicInteger
import kotlin.coroutines.resume

/**
 * The native Study Assistant's link to the app (feature:ai can't depend on the app module): the Phone AI engine
 * (NativeLLM, the same one window.BibleyNativeLLM drives), the live Bibley page for the chat history (the web's own
 * IndexedDB through BibleyCore.chatDB), and the web's "Chatbot" tab opening the native chat.
 */
object AppAiHost : AiHost {
    private const val OPEN_KEY = "bibley_native_open"
    private val ids = AtomicInteger()
    private var watching: WeakReference<MainActivity>? = null

    private tailrec fun Context.activity(): MainActivity? = when (this) {
        is MainActivity -> this
        is ContextWrapper -> baseContext.activity()
        else -> null
    }

    override fun phone(context: Context): PhoneEngine? {
        NativeLLM.init(context)
        return if (runCatching { NativeLLM.isAvailable() }.getOrDefault(false)) NativePhone(context.applicationContext) else null
    }

    override fun hasNativeScreen(route: String): Boolean = Features.all.any { f -> f.screens.any { it.route == route } }

    /** The Study Assistant's On-device models as engine presets (same files, SHA-256 and ids as the web's in-browser catalog). */
    fun onDevicePresets(): List<NativeLLM.Preset> = OnDeviceCatalog.models.map { m ->
        NativeLLM.Preset(m.id, m.name, m.desc, m.repo, m.files.first().name, null,
            m.files.map { NativeLLM.FileSpec(it.name, it.bytes, it.sha256) }, null, m.minRamGb, false, m.speed,
            engine = "mobi", base = m.base, group = "ondevice")
    }

    override fun onDevice(context: Context): OnDeviceEngine? {
        NativeLLM.init(context)
        return if (runCatching { NativeLLM.isAvailable() }.getOrDefault(false)) NativeOnDevice else null
    }

    override fun voiceIn(context: Context): VoiceIn? {
        val a = context.activity() ?: return null
        return if (SpeechRecognizer.isRecognitionAvailable(a)) AndroidVoiceIn(a) else null
    }

    override fun voiceOut(context: Context): VoiceOut = AndroidVoiceOut(context.applicationContext)

    override fun bibleyVoice(context: Context): NeuralVoiceOut? =
        if (NativeAudio.naturalSupported) BibleyVoiceOut(context.applicationContext) else null

    /**
     * Bibley Voice (feature:audio's on-device Kokoro, through its Speaker interface) for Call Bibley. It borrows the one
     * voice the reader uses (one model in memory), stopping any reading first, and gives the listener back on release.
     */
    private class BibleyVoiceOut(private val app: Context) : NeuralVoiceOut {
        private val main = Handler(Looper.getMainLooper())
        private val voice by lazy { NativeAudio.voice(app) }
        private var saved: Speaker.Listener? = null
        private var borrowed = false
        private var seq = 0
        private var items: List<Pair<String, String>> = emptyList()
        private var done: (() -> Unit)? = null
        private var fail: ((List<String>) -> Unit)? = null
        private val mine = object : Speaker.Listener {
            override fun onStart(id: String) {}
            override fun onDone(id: String) { main.post { if (id == items.lastOrNull()?.first) { val f = done; clear(); f?.invoke() } } }
            override fun onError(id: String) { main.post {
                val i = items.indexOfFirst { it.first == id }
                if (i < 0) return@post
                val f = fail; val left = items.drop(i).map { it.second }; clear(); f?.invoke(left)
            } }
        }

        private fun clear() { done = null; fail = null; items = emptyList() }

        override fun ready(): Boolean = runCatching { val m = voice.model.value; m.ready || m.cached }.getOrDefault(false)

        override fun speak(chunks: List<String>, onDone: () -> Unit, onFail: (List<String>) -> Unit) {
            if (chunks.isEmpty()) { onDone(); return }
            NativeAudio.peek()?.let { n -> if (n.state.value.status != PlayStatus.STOPPED) n.stop() }
            if (!borrowed) { saved = voice.listener; voice.listener = mine; borrowed = true }
            val n = ++seq
            items = chunks.mapIndexed { i, t -> "call-bv-$n-$i" to t }; done = onDone; fail = onFail
            voice.speak(items, 1.0f)
        }

        override fun stop() { clear(); if (borrowed) voice.stop() }

        override fun release() {
            stop()
            if (borrowed) { voice.listener = saved; saved = null; borrowed = false }
        }
    }

    /** Runs one generation on NativeLLM and turns its events into [PhoneEvent]s (on the main thread). */
    private fun runGen(requestId: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) {
        lateinit var l: (JSONObject) -> Unit
        l = { o ->
            if (o.optString("requestId") == requestId || (o.optString("type") == "loading")) {
                when (o.optString("type")) {
                    "loading" -> onEvent(PhoneEvent.Loading(o.optString("model")))
                    "token" -> onEvent(PhoneEvent.Token(o.optString("text")))
                    "done" -> { NativeLLM.listeners.remove(l); onEvent(PhoneEvent.Done(o.optString("backend"), o.optDouble("tokensPerSec", 0.0))) }
                    "error" -> { NativeLLM.listeners.remove(l); onEvent(PhoneEvent.Failed(o.optString("message", "The on-device engine stopped"))) }
                }
            }
        }
        NativeLLM.listeners.add(l)
        NativeLLM.generate(requestId, messagesJson, optionsJson)
    }

    /** The On-device models on NativeLLM (group "ondevice"): downloads, state and generation. */
    private object NativeOnDevice : OnDeviceEngine {
        override fun device() = DeviceProfile(NativeLLM.ramClassGb, NativeLLM.freeBytes(), NativeLLM.onWifi(),
            Runtime.getRuntime().availableProcessors().coerceIn(2, 4))

        override fun state(id: String): EngineModelState {
            val p = NativeLLM.preset(id) ?: return EngineModelState()
            val j = NativeLLM.modelJson(p)
            return EngineModelState(j.optString("state", "none"), j.optLong("downloadedBytes"), j.optLong("speedBps"), j.optString("error"))
        }

        override fun download(id: String, allowCellular: Boolean): String = NativeLLM.download(id, allowCellular)
        override fun pause(id: String) = NativeLLM.pause(id)
        override fun cancel(id: String) = NativeLLM.cancel(id)
        override fun delete(id: String) { NativeLLM.delete(id) }

        override fun watch(onChange: () -> Unit): () -> Unit {
            val l: (JSONObject) -> Unit = { o -> if (o.optString("type") == "download") onChange() }
            NativeLLM.listeners.add(l)
            return { NativeLLM.listeners.remove(l) }
        }

        override fun generate(requestId: String, id: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) {
            val o = runCatching { JSONObject(optionsJson.ifBlank { "{}" }) }.getOrDefault(JSONObject()).put("model", id).put("backend", "cpu")
            AppAiHost.runGen(requestId, messagesJson, o.toString(), onEvent)
        }

        override fun stop() = NativeLLM.stop()
    }

    /** Android's SpeechRecognizer for Call Bibley: one utterance per listen(), the mic permission asked the app's way. */
    private class AndroidVoiceIn(private val a: MainActivity) : VoiceIn {
        private val main = Handler(Looper.getMainLooper())
        private var rec: SpeechRecognizer? = null
        private var turn = 0
        private var partial: ((String) -> Unit)? = null
        private var result: ((String?) -> Unit)? = null
        private var error: ((VoiceError) -> Unit)? = null

        override fun available() = SpeechRecognizer.isRecognitionAvailable(a)

        override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) {
            main.post {
                val my = ++turn
                partial = onPartial; result = onResult; error = onError
                if (ContextCompat.checkSelfPermission(a, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    a.requestMic { ok -> if (my == turn) { if (ok) begin() else fail(VoiceError.NOT_ALLOWED) } }
                } else begin()
            }
        }

        private fun begin() {
            val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US")
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, a.packageName)
                .putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
            val r = rec ?: SpeechRecognizer.createSpeechRecognizer(a).apply { setRecognitionListener(listener) }.also { rec = it }
            runCatching { r.startListening(i) }.onFailure { fail(VoiceError.AUDIO) }
        }

        private fun clear() { partial = null; result = null; error = null }
        private fun fail(e: VoiceError) { val f = error; clear(); f?.invoke(e) }

        private val listener = object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onPartialResults(b: Bundle?) {
                val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull() ?: return
                if (t.isNotBlank()) partial?.invoke(t)
            }
            override fun onResults(b: Bundle?) {
                val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                val f = result; clear(); f?.invoke(t?.takeIf { it.isNotBlank() })
            }
            override fun onError(code: Int) {
                fail(when (code) {
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> VoiceError.NO_SPEECH
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> VoiceError.BUSY
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> VoiceError.NOT_ALLOWED
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER -> VoiceError.NETWORK
                    SpeechRecognizer.ERROR_AUDIO -> VoiceError.AUDIO
                    SpeechRecognizer.ERROR_CLIENT -> VoiceError.ABORTED
                    else -> VoiceError.UNAVAILABLE
                })
            }
            override fun onEvent(eventType: Int, params: Bundle?) {}
        }

        override fun stop() { main.post { runCatching { rec?.stopListening() } } }
        override fun cancel() { main.post { turn++; clear(); runCatching { rec?.cancel() } } }
        override fun release() { main.post { clear(); runCatching { rec?.destroy() }; rec = null } }
    }

    /** feature:audio's device voice (AndroidSpeaker, the web's best English voice) for Call Bibley. */
    private class AndroidVoiceOut(app: Context) : VoiceOut {
        private val main = Handler(Looper.getMainLooper())
        private var seq = 0
        private var lastId: String? = null
        private var done: (() -> Unit)? = null
        private val speaker = AndroidSpeaker(app) { main.post { finish(lastId) } }

        init {
            speaker.listener = object : Speaker.Listener {
                override fun onStart(id: String) {}
                override fun onDone(id: String) { main.post { finish(id) } }
                override fun onError(id: String) { main.post { finish(id) } }
            }
        }

        private fun finish(id: String?) {
            if (id == null || id != lastId) return
            val f = done; done = null; lastId = null; f?.invoke()
        }

        override fun speak(chunks: List<String>, onDone: () -> Unit) {
            val n = ++seq
            val items = chunks.mapIndexed { i, t -> "call-$n-$i" to t }
            lastId = items.lastOrNull()?.first; done = onDone
            if (items.isEmpty()) { finish(lastId); onDone(); return }
            speaker.speak(items, 1.0f)
        }

        override fun stop() { done = null; lastId = null; speaker.stop() }
        override fun release() { stop(); speaker.release() }
    }

    private suspend fun eval(a: MainActivity, js: String): String? = suspendCancellableCoroutine { k ->
        a.evalOnBibley(js) { if (k.isActive) k.resume(it) }
    }

    override suspend fun runInPage(context: Context, promiseExpr: String): String? {
        val a = context.activity() ?: return null
        val id = "q" + ids.incrementAndGet()
        val start = "(function(){var W=window;W.__bAi=W.__bAi||{};Promise.resolve().then(function(){return $promiseExpr})" +
            ".then(function(r){W.__bAi['$id']={ok:1,v:String(r)}},function(e){W.__bAi['$id']={ok:0,v:String(e&&e.message||e)}});return 'started'})()"
        if (eval(a, start)?.contains("started") != true) return null
        val poll = "(function(){var o=window.__bAi&&window.__bAi['$id'];if(!o)return null;delete window.__bAi['$id'];return JSON.stringify(o)})()"
        repeat(400) {
            val raw = eval(a, poll) ?: return null
            if (raw != "null") {
                val o = JSONObject(JSONTokener(raw).nextValue() as String)
                if (o.optInt("ok") != 1) throw IllegalStateException(o.optString("v"))
                return o.optString("v")
            }
            delay(if (it < 20) 25L else 75L)
        }
        throw IllegalStateException("Bibley's page didn't answer")
    }

    /**
     * After each page load (native shell on): the web's "Chatbot" tab, and its Study button when the chat was the last
     * tab, open the native chat instead. The page leaves a key that reaches Room through the storage mirror.
     */
    fun onPageLoaded(a: MainActivity, nav: Navigator, data: BibleyData) {
        a.js(INTERCEPT_JS)
        if (watching?.get() === a) return
        watching = WeakReference(a)
        var last = System.currentTimeMillis()
        a.lifecycleScope.launch {
            data.kv.observe(OPEN_KEY).collect { v ->
                val ts = v?.substringAfter("ai:", "")?.toLongOrNull() ?: return@collect
                if (ts <= last) return@collect
                last = ts
                nav.open(Routes.AI)
            }
        }
    }

    private const val INTERCEPT_JS = "(function(){if(window.__bibleyAiNative)return;window.__bibleyAiNative=1;" +
        "function go(e){try{e.preventDefault();e.stopImmediatePropagation()}catch(x){}try{var C=window.BibleyCore;if(C&&C.closeAi)C.closeAi()}catch(x){}" +
        "try{localStorage.setItem('$OPEN_KEY','ai:'+Date.now())}catch(x){}}" +
        "document.addEventListener('click',function(e){var t=e.target;if(!t||!t.closest)return;" +
        "if(t.closest('.ai-tab[data-tab=\"chat\"]')){go(e);return}" +
        "if(t.closest('#openAiBtn')){var C=window.BibleyCore,p=document.getElementById('aiPanel');" +
        "if(C&&C.currentTab&&C.currentTab()==='chat'&&!(p&&p.classList.contains('open')))go(e)}},true)})()"

    /** NativeLLM behind the feature's PhoneEngine. Events arrive on the main thread (NativeLLM.emit posts there). */
    private class NativePhone(private val app: Context) : PhoneEngine {
        override fun available() = NativeLLM.isAvailable()

        override fun readyModels(): List<PhoneModel> {
            val arr = runCatching { NativeLLM.listModels() }.getOrNull() ?: return emptyList()
            return (0 until arr.length()).map { arr.getJSONObject(it) }
                .filter { it.optString("state") == "installed" || it.optString("state") == "loaded" }
                .map { PhoneModel(it.optString("id"), bibleyPhoneName(it.optString("name")), it.optBoolean("recommended")) }
        }

        override fun generate(requestId: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) {
            lateinit var l: (JSONObject) -> Unit
            l = { o ->
                if (o.optString("requestId") == requestId || (o.optString("type") == "loading")) {
                    when (o.optString("type")) {
                        "loading" -> onEvent(PhoneEvent.Loading(o.optString("model")))
                        "token" -> onEvent(PhoneEvent.Token(o.optString("text")))
                        "done" -> { NativeLLM.listeners.remove(l); onEvent(PhoneEvent.Done(o.optString("backend"), o.optDouble("tokensPerSec", 0.0))) }
                        "error" -> { NativeLLM.listeners.remove(l); onEvent(PhoneEvent.Failed(o.optString("message", "Phone AI stopped"))) }
                    }
                }
            }
            NativeLLM.listeners.add(l)
            NativeLLM.generate(requestId, messagesJson, optionsJson)
        }

        override fun stop() = NativeLLM.stop()

        override fun openManager() {
            app.startActivity(Intent(app, NativeAiActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
}
