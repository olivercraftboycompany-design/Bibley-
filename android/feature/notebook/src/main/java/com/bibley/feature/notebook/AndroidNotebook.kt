package com.bibley.feature.notebook

// The one Android-only file of this module (the KMP seam): Context, Intents, the clipboard, the system back button, the
// "Save to" picker (Storage Access Framework), the share sheet with files, printing (Save as PDF), the verse-card bitmap,
// the file picker (Import file), TextToSpeech (read aloud), SpeechRecognizer (dictation) and core:bible's Android wiring. Everything else in the module uses
// Compose / Kotlin / JVM APIs that exist on every Compose Multiplatform JVM target.

import android.Manifest
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.print.PrintAttributes
import android.provider.OpenableColumns
import android.print.PrintManager
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContract
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.bibley.core.data.BibleyData
import com.bibley.feature.notebook.data.FoundVerse
import com.bibley.feature.notebook.data.NoteExport
import com.bibley.feature.notebook.ui.Dictation
import com.bibley.feature.notebook.ui.NoteSpeaker
import com.bibley.feature.notebook.ui.NotebookPlatform
import com.bibley.feature.notebook.ui.PickedFile
import com.bibley.feature.notebook.ui.VerseSource
import com.bibley.feature.notebook.writings.JvmWritingsHttp
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Locale

/** ACTION_CREATE_DOCUMENT with the file's name and type (the "Save to" picker). */
private class CreateFile : ActivityResultContract<Pair<String, String>, Uri?>() {
    override fun createIntent(context: Context, input: Pair<String, String>): Intent =
        Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(input.second).putExtra(Intent.EXTRA_TITLE, input.first)
    override fun parseResult(resultCode: Int, intent: Intent?): Uri? = if (resultCode == Activity.RESULT_OK) intent?.data else null
}

private class AndroidNotebookPlatform(private val context: Context) : NotebookPlatform {
    var saver: ((Pair<String, String>) -> Unit)? = null
    var pending: Pair<ByteArray, (Boolean) -> Unit>? = null

    override fun copy(text: String) {
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager)?.setPrimaryClip(ClipData.newPlainText("Bibley", text))
    }

    override fun share(title: String, text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    override fun saveFile(name: String, mime: String, bytes: ByteArray, done: (Boolean) -> Unit) {
        val launch = saver ?: return done(false)
        pending = bytes to done
        runCatching { launch(name to mime) }.onFailure { pending = null; done(false) }
    }

    fun written(uri: Uri?) {
        val (bytes, done) = pending ?: return
        pending = null
        if (uri == null) return done(false)
        done(runCatching { context.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }; true }.getOrDefault(false))
    }

    override fun shareFile(name: String, mime: String, bytes: ByteArray, title: String) {
        val dir = File(context.cacheDir, "share").apply { mkdirs() }
        val f = File(dir, name).apply { writeBytes(bytes) }
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", f)
        val send = Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_SUBJECT, title)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION))
    }

    /** The system print dialog on a WebView of the page; its printer list has "Save as PDF". Needs an Activity. */
    override fun print(title: String, html: String): Boolean {
        val pm = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return false
        if (context !is Activity) return false
        val wv = WebView(context)
        wv.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                runCatching { pm.print(title, view.createPrintDocumentAdapter(title), PrintAttributes.Builder().build()) }
            }
        }
        wv.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        keep = wv
        return true
    }
    private var keep: WebView? = null

    /** The web's imageNote(): 1080 px wide, dark ink, gold frame, Georgia-like serif. */
    override fun renderCard(card: NoteExport.Card): ByteArray? = runCatching {
        val serif = Typeface.create(Typeface.SERIF, Typeface.NORMAL); val serifB = Typeface.create(Typeface.SERIF, Typeface.BOLD)
        val pHead = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serifB; textSize = 62f; color = 0xFFC9A867.toInt() }
        val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = serif; textSize = 42f; color = 0xFFF2E9D7.toInt() }
        val pSmall = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = Typeface.SANS_SERIF; textSize = 26f; color = 0xFFC9A867.toInt() }
        fun wrap(value: String, p: Paint): MutableList<String> {
            val out = ArrayList<String>()
            for (para in value.split("\n")) {
                var l = ""
                for (w0 in para.trim().split(Regex("\\s+"))) {
                    if (l.isNotEmpty() && p.measureText("$l $w0") > 894) { out += l; l = "" }
                    var w = w0
                    while (p.measureText(w) > 894) { var j = 1; while (j < w.length && p.measureText(w.substring(0, j + 1)) < 894) j++; out += w.substring(0, j); w = w.substring(j) }
                    l += (if (l.isNotEmpty()) " " else "") + w
                }
                out += l
            }
            return out
        }
        val heading = wrap(card.title, pHead); val lines = wrap(card.text, pText)
        if (lines.size > 24 || card.text.length >= 2500) { while (lines.size > 23) lines.removeAt(lines.size - 1); lines += "\u2026 (excerpt)" }
        val h = maxOf(760, 310 + heading.size * 75 + lines.size * 58)
        val bmp = Bitmap.createBitmap(1080, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        cv.drawColor(0xFF1D2437.toInt())
        cv.drawRect(38f, 38f, 1042f, (h - 38).toFloat(), Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2f; color = 0xFFC9A867.toInt() })
        cv.drawText("BIBLEY STUDY NOTE", 92f, 116f, pSmall)
        var y = 208f
        heading.forEach { cv.drawText(it, 92f, y, pHead); y += 75 }
        y += 18
        lines.forEach { cv.drawText(it, 92f, y, pText); y += 58 }
        card.ref?.let { cv.drawText(it, 92f, (h - 80).toFloat(), pSmall.apply { textSize = 32f }) }
        ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
    }.getOrNull()

    override fun openUrl(url: String) {
        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    var opener: ((Array<String>) -> Unit)? = null
    private var picking: Pair<Int, (PickedFile?) -> Unit>? = null

    /** Import file: the system picker (ACTION_OPEN_DOCUMENT), then the file's display name and up to [maxBytes] + 1 bytes. */
    override fun pickFile(mimes: List<String>, maxBytes: Int, done: (PickedFile?) -> Unit) {
        val launch = opener ?: return done(null)
        picking = maxBytes to done
        runCatching { launch(mimes.toTypedArray()) }.onFailure { picking = null; done(null) }
    }

    fun picked(uri: Uri?) {
        val (max, done) = picking ?: return
        picking = null
        if (uri == null) return done(null)
        val name = runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
        }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/') ?: "note.txt"
        val bytes = runCatching {
            context.contentResolver.openInputStream(uri)!!.use { input ->
                val out = ByteArrayOutputStream(); val buf = ByteArray(16384); var total = 0
                while (total <= max) { val n = input.read(buf); if (n < 0) break; out.write(buf, 0, n); total += n }
                out.toByteArray()
            }
        }.getOrNull()
        done(bytes?.let { PickedFile(name, it) })
    }
}

/** Read aloud on the device's TextToSpeech (the web's speechSynthesis path with an on-device voice). */
private class AndroidNoteSpeaker(private val context: Context) : NoteSpeaker {
    private var tts: TextToSpeech? = null
    private var ready = false
    private var queued: (() -> Unit)? = null
    private var listener: NoteSpeaker.Listener? = null
    private var last: String? = null
    override val available: Boolean get() = true

    private fun ensure() {
        if (tts != null) return
        tts = TextToSpeech(context.applicationContext) { status ->
            ready = status == TextToSpeech.SUCCESS
            if (ready) {
                tts?.setLanguage(Locale.getDefault().takeIf { it.language == "en" } ?: Locale.US)
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String?) {}
                    override fun onDone(id: String?) { if (id == last) listener?.onDone() }
                    @Deprecated("Deprecated in Java") override fun onError(id: String?) { listener?.onError() }
                    override fun onError(id: String?, errorCode: Int) { listener?.onError() }
                })
                queued?.invoke(); queued = null
            } else { listener?.onError(); queued = null }
        }
    }

    override fun speak(parts: List<String>, listener: NoteSpeaker.Listener) {
        this.listener = listener
        ensure()
        val go = {
            val t = tts!!
            t.stop()
            parts.forEachIndexed { i, s -> val id = "nb$i"; if (i == parts.size - 1) last = id; t.speak(s, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, Bundle(), id) }
        }
        if (ready) go() else queued = go
    }

    override fun stop() { queued = null; listener = null; tts?.stop() }
}

/** Voice dictation on Android's SpeechRecognizer, asking for the microphone the first time. */
private class AndroidDictation(private val context: Context) : Dictation {
    var askMic: ((Boolean) -> Unit) -> Unit = { it(false) }
    private var rec: SpeechRecognizer? = null
    override val available: Boolean get() = SpeechRecognizer.isRecognitionAvailable(context)

    override fun start(phrases: List<String>, listener: Dictation.Listener) {
        val go = {
            stop()
            val r = SpeechRecognizer.createSpeechRecognizer(context)
            rec = r
            r.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) { listener.onLevel(((rmsdB + 2f) / 12f).coerceIn(0f, 1f)) }
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(error: Int) {
                    listener.onError(when (error) {
                        SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "I didn't catch that. Tap Start mic and try again."
                        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Dictation needs a connection on this device."
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is off for Bibley."
                        else -> "Dictation stopped. Tap Start mic to try again."
                    })
                    listener.onEnd()
                }
                override fun onResults(results: Bundle?) {
                    results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { listener.onFinal(it) }
                    listener.onEnd()
                }
                override fun onPartialResults(partial: Bundle?) { partial?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.let { listener.onPartial(it) } }
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true).putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
            if (Build.VERSION.SDK_INT >= 33) i.putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, ArrayList(phrases.take(100)))
            r.startListening(i)
        }
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) go()
        else askMic { ok -> if (ok) go() else { listener.onError("Bibley needs the microphone for dictation. You can allow it in Settings."); listener.onEnd() } }
    }

    override fun stop() { rec?.let { runCatching { it.cancel(); it.destroy() } }; rec = null }
}

/** core:bible for the notebook's verse tools. */
private class AndroidVerses(private val data: BibleyData) : VerseSource {
    override suspend fun readerVersion(): String = runCatching { data.position.versionA() ?: data.position.get()?.version }.getOrNull() ?: "kjv"
    override suspend fun versionName(version: String): String = data.bible.catalog.shortName(version)
    override suspend fun chapter(version: String, b: Int, c: Int): List<Pair<Int, String>> = data.bible.chapter(version, b, c).verses.map { it.number to it.text }
    override suspend fun search(version: String, query: String, limit: Int): List<FoundVerse> =
        data.bible.search(version, query, limit).map { FoundVerse(it.bookIdx, it.chapter, it.verse, com.bibley.core.model.Books[it.bookIdx].name + " ${it.chapter}:${it.verse}", it.text) }
}

@Composable
internal fun rememberNotebookDeps(): NotebookDeps {
    val ctx = LocalContext.current
    val platform = remember(ctx) { AndroidNotebookPlatform(ctx) }
    val dictation = remember(ctx) { AndroidDictation(ctx.applicationContext) }
    val saveLauncher = rememberLauncherForActivityResult(CreateFile()) { uri -> platform.written(uri) }
    val openLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> platform.picked(uri) }
    val micAnswer = remember { arrayOfNulls<(Boolean) -> Unit>(1) }
    val micLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> micAnswer[0]?.invoke(ok); micAnswer[0] = null }
    SideEffect {
        platform.saver = { saveLauncher.launch(it) }
        platform.opener = { openLauncher.launch(it) }
        dictation.askMic = { answer -> micAnswer[0] = answer; micLauncher.launch(Manifest.permission.RECORD_AUDIO) }
    }
    return remember(ctx) {
        val data = BibleyData.get(ctx)
        ReaderJump.position = data.position
        val http = JvmWritingsHttp("BibleyAndroid")
        NotebookDeps(data.kv, http, platform, speaker = AndroidNoteSpeaker(ctx.applicationContext), dictation = dictation, verses = AndroidVerses(data))
    }
}

/** System back closes the notebook's own layers first (sheet, drawer, editor, reader). */
@Composable
internal fun NotebookBackHandlerImpl(enabled: Boolean, onBack: () -> Unit) = BackHandler(enabled, onBack)
