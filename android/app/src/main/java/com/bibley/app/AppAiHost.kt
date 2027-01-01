package com.bibley.app

import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import androidx.lifecycle.lifecycleScope
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.ai.AiHost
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
