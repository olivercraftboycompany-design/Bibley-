package com.bibley.feature.ai

import android.content.Context

/**
 * What the Study Assistant needs from the app shell, which a feature module cannot reach directly:
 * the Phone AI engine (NativeLLM / Shepherd live in the app module), the live web page (the conversation history is
 * the web's own IndexedDB, read and written through the page's BibleyCore.chatDB) and which routes are native.
 * The app gives one implementation (AppAiHost) in Features.kt; tests and previews use their own.
 */
interface AiHost {
    /** The phone's own engine, or null when this device can't run it (not arm64, no engine). */
    fun phone(context: Context): PhoneEngine?

    /**
     * Runs an async script in the Bibley page and returns what it resolved to (a string), or null when the page is
     * not there. The script is an expression that evaluates to a Promise of a string.
     */
    suspend fun runInPage(context: Context, promiseExpr: String): String?

    /** True when a feature module provides [route] natively (otherwise it is the web's screen). */
    fun hasNativeScreen(route: String): Boolean
}

/** A Phone AI model as the engine lists it. [name] is already the Bibley name (never a vendor's). */
data class PhoneModel(val id: String, val name: String, val recommended: Boolean)

sealed interface PhoneEvent {
    data class Loading(val model: String) : PhoneEvent
    data class Token(val text: String) : PhoneEvent
    data class Done(val backend: String, val tokensPerSec: Double) : PhoneEvent
    data class Failed(val message: String) : PhoneEvent
}

/** The app's on-device engine (window.BibleyNativeLLM on the web side). */
interface PhoneEngine {
    fun available(): Boolean
    /** Downloaded models that can answer now (installed or loaded). */
    fun readyModels(): List<PhoneModel>
    /** Streams one answer; [onEvent] is called on the main thread. */
    fun generate(requestId: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit)
    fun stop()
    /** The Phone AI model manager (download / delete models). */
    fun openManager()
}

/**
 * The Bibley name for an engine model. The app's presets are already Bibley-named ("Bibley Medium"); anything else
 * (an older "Size — vendor model" name) becomes "Bibley <Size>" so no vendor name reaches the chat.
 */
fun bibleyPhoneName(engineName: String): String {
    val n = engineName.trim()
    if (n.startsWith("Bibley")) return n
    val size = n.substringBefore(" \u2014 ", "").trim()
    return if (size.isNotEmpty() && !size.contains(' ')) "Bibley $size" else "Bibley Phone AI"
}
