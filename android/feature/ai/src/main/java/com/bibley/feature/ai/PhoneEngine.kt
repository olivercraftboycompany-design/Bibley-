package com.bibley.feature.ai

/** A Phone AI model as the engine lists it. [name] is already the Bibley name (never a vendor's). */
data class PhoneModel(val id: String, val name: String, val recommended: Boolean)

sealed interface PhoneEvent {
    data class Loading(val model: String) : PhoneEvent
    data class Token(val text: String) : PhoneEvent
    data class Done(val backend: String, val tokensPerSec: Double) : PhoneEvent
    data class Failed(val message: String) : PhoneEvent
}

/**
 * The on-device engine seam. Everything in this module talks to the engine only through this interface, so the
 * chat logic and UI stay free of platform code. On Android the app module implements it with the bundled llama.cpp
 * engine (NativeLLM, the same one window.BibleyNativeLLM drives); a desktop build (Windows / Mac / Linux) plugs in its
 * own llama.cpp binding by implementing it too. Pure Kotlin: no android.* types.
 */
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
