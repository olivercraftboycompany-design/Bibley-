package com.bibley.feature.ai

/*
 * Platform-free seams for round 2 of the native AI (Call Bibley, the On-device model manager, study data files).
 * Plain Kotlin: the Android versions live in the app (AppAiHost) and in AiPlatform.kt; a desktop build gives its own.
 */

/** Why listening stopped without words (the web's SpeechRecognition error names). */
enum class VoiceError(val code: String) {
    NOT_ALLOWED("not-allowed"), NO_SPEECH("no-speech"), NETWORK("network"), AUDIO("audio-capture"),
    UNAVAILABLE("service-not-allowed"), BUSY("busy"), ABORTED("aborted");
}

/** The phone's own speech recognition (Android SpeechRecognizer behind it). One utterance per [listen]. */
interface VoiceIn {
    fun available(): Boolean
    /** Listens for one turn. [onPartial] as words come in, then exactly one of [onResult] (null = nothing heard) or [onError]. */
    fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit)
    /** Stops listening and keeps what was heard so far. */
    fun stop()
    /** Stops listening and drops it. */
    fun cancel()
    fun release() {}
}

/** The device voice (feature:audio's Speaker behind it on Android). Speaks [chunks] in order, then calls [onDone] once. */
interface VoiceOut {
    fun speak(chunks: List<String>, onDone: () -> Unit)
    fun stop()
    fun release() {}
}

/** A download state of one On-device model, as the native engine reports it. */
data class EngineModelState(
    /** none | queued | downloading | verifying | paused | error | installed | loaded | cancelled | done */
    val state: String = "none",
    val downloadedBytes: Long = 0,
    val speedBps: Long = 0,
    val error: String = "",
) {
    val ready: Boolean get() = state == "installed" || state == "loaded"
    val busy: Boolean get() = state == "downloading" || state == "verifying" || state == "queued"
}

/** What the On-device manager shows about this device (the web's device() profile, from the native side). */
data class DeviceProfile(val ramGb: Int, val freeBytes: Long, val wifi: Boolean, val threads: Int)

/**
 * The native llama.cpp engine for the On-device models (the web's in-browser Gemma presets, downloaded and run natively).
 * On Android the app implements it with NativeLLM (same engine as Phone AI); a desktop llama.cpp binding implements it too.
 */
interface OnDeviceEngine {
    fun device(): DeviceProfile
    fun state(id: String): EngineModelState
    /** "" started, "wifi_required" (ask, then call again with allowCellular = true), or an error to show. */
    fun download(id: String, allowCellular: Boolean): String
    fun pause(id: String)
    fun cancel(id: String)
    fun delete(id: String)
    /** Called (on the main thread) whenever a download moves; returns the unsubscribe. */
    fun watch(onChange: () -> Unit): () -> Unit
    /** Streams one answer from the downloaded model [id] (onEvent on the main thread). */
    fun generate(requestId: String, id: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit)
    fun stop()
}

/** Downloaded data files from the live site (study tools, deep study, Bibley 3.0), cached on the device. */
interface AiFiles {
    /** The file's bytes (network or cache); throws when neither has it. */
    suspend fun bytes(name: String): ByteArray
}
