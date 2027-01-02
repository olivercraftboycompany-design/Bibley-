package com.bibley.feature.notebook.ui

import com.bibley.feature.notebook.data.FoundVerse
import com.bibley.feature.notebook.data.NoteExport

/**
 * What the notebook needs from the platform. Android's is in AndroidNotebook.kt (the module's one Android file); tests use
 * fakes; the Compose Desktop port gives its own. Everything here has a harmless default so a platform can add them one by one.
 */
interface NotebookPlatform {
    fun copy(text: String)
    fun share(title: String, text: String)

    /** Saves a file where the person picks (Android: the system "Save to" picker). [done] gets true when it was written. */
    fun saveFile(name: String, mime: String, bytes: ByteArray, done: (Boolean) -> Unit) { done(false) }

    /** Shares a file (Android: the share sheet with the file attached). */
    fun shareFile(name: String, mime: String, bytes: ByteArray, title: String) {}

    /** Print / Save as PDF of a whole HTML page (Android: the system print dialog, which has "Save as PDF"). */
    fun print(title: String, html: String): Boolean = false

    /** The verse card image as PNG bytes (the web's imageNote canvas), or null when this platform can't draw one. */
    fun renderCard(card: NoteExport.Card): ByteArray? = null

    /** Opens a link in the browser. */
    fun openUrl(url: String) {}

    /**
     * Lets the person pick a file to read (Android: the system file picker). [done] gets its name and bytes (read up to
     * [maxBytes] + 1, so a caller can tell it is too big), or null when nothing was picked or it couldn't be read.
     */
    fun pickFile(mimes: List<String>, maxBytes: Int, done: (PickedFile?) -> Unit) { done(null) }
}

/** A file the person picked: its display name and bytes. */
class PickedFile(val name: String, val bytes: ByteArray)

/** Read aloud (Android: TextToSpeech). Same shape as feature:audio's Speaker, so the KMP move can fold them into one. */
interface NoteSpeaker {
    interface Listener { fun onDone(); fun onError() }
    val available: Boolean
    fun speak(parts: List<String>, listener: Listener)
    fun stop()
}

/**
 * Voice dictation (the web's bibley-notebook-dictation.js on the browser's speech recognition; Android: SpeechRecognizer).
 * [start] streams partial words and the final text; [level] is the input level 0..1.
 */
interface Dictation {
    interface Listener {
        fun onPartial(text: String)
        fun onFinal(text: String)
        fun onLevel(level: Float) {}
        fun onError(message: String)
        fun onEnd()
    }
    val available: Boolean
    /** Asks for the microphone when needed, then listens. [granted] false means the person said no. */
    fun start(phrases: List<String>, listener: Listener)
    fun stop()
}

/** Bible text for Insert verse, the verse pop-up, the Bible side view and the Proverb maker (Android: core:bible). */
interface VerseSource {
    /** The version the reader shows (the side view reads in it), e.g. "kjv". */
    suspend fun readerVersion(): String = "kjv"
    suspend fun versionName(version: String): String = version.uppercase()
    suspend fun chapter(version: String, b: Int, c: Int): List<Pair<Int, String>>
    suspend fun search(version: String, query: String, limit: Int): List<FoundVerse> = emptyList()
}

/** System back for the notebook's own layers (Android: BackHandler; see AndroidNotebook.kt). */
@androidx.compose.runtime.Composable
internal fun NotebookBackHandler(enabled: Boolean, onBack: () -> Unit) = com.bibley.feature.notebook.NotebookBackHandlerImpl(enabled, onBack)
