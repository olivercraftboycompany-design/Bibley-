package com.bibley.app

import android.content.Intent
import android.webkit.JavascriptInterface
import org.json.JSONObject

/**
 * window.BibleyNativeLLM — on-device big-model engine for the Study Assistant. See android/NATIVE_AI.md.
 * Calls return JSON strings; progress and tokens arrive as
 * window.dispatchEvent(new CustomEvent('bibley-native-llm', {detail})).
 */
class LLMBridge(a: MainActivity) : Bridge(a) {
    private val listener: (JSONObject) -> Unit = { o ->
        if (a.onBibley) a.js("window.dispatchEvent(new CustomEvent('bibley-native-llm',{detail:${o}}))")
    }
    init { NativeLLM.init(a); NativeLLM.listeners.add(listener) }
    fun detach() { NativeLLM.listeners.remove(listener) }

    @JavascriptInterface fun isAvailable(): Boolean = ok() && NativeLLM.isAvailable()
    @JavascriptInterface fun getStatus(): String = if (ok()) NativeLLM.status().toString() else "{}"
    @JavascriptInterface fun listModels(): String = if (ok()) NativeLLM.listModels().toString() else "[]"
    /** Returns "" when started, "wifi_required" (call again with allowCellular=true after asking), or an error. */
    @JavascriptInterface fun download(id: String, allowCellular: Boolean): String = if (ok()) NativeLLM.download(id, allowCellular) else "denied"
    @JavascriptInterface fun download(id: String): String = download(id, false)
    @JavascriptInterface fun pause(id: String) { if (ok()) NativeLLM.pause(id) }
    @JavascriptInterface fun cancel(id: String) { if (ok()) NativeLLM.cancel(id) }
    @JavascriptInterface fun delete(id: String): Boolean = ok() && NativeLLM.delete(id)
    @JavascriptInterface fun generate(requestId: String, messagesJson: String, optionsJson: String) {
        if (ok()) NativeLLM.generate(requestId, messagesJson, optionsJson)
    }
    @JavascriptInterface fun stop() { if (ok()) NativeLLM.stop() }
    @JavascriptInterface fun unload() { if (ok()) NativeLLM.unload() }
    /** Big model (opt-in): turn on/off and read or re-run the device check. */
    @JavascriptInterface fun setBigModel(on: Boolean) { if (ok()) Shepherd.setEnabled(a, on) }
    @JavascriptInterface fun runDeviceCheck(): String = if (ok()) Shepherd.runCheck(a).toString() else "{}"
    @JavascriptInterface fun openManager() { if (ok()) ui { a.startActivity(Intent(a, NativeAiActivity::class.java)) } }
}
