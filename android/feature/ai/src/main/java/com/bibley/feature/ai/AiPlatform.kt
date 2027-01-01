package com.bibley.feature.ai

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.ui.nav.CallGuard
import com.bibley.core.data.BibleyData
import com.bibley.core.model.Books
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File

/*
 * The Android platform seam of feature:ai: the only file here that touches android.* (Context) or the app's
 * Android data layer. ChatController, CloudAi, Prompts, AnswerFormat, ChatStore, PhoneEngine, Call, OnDevice, StudyTools,
 * WriteHelp, Bibley3 and every screen are platform-free, so the planned Kotlin Multiplatform conversion moves them to
 * common code and gives desktop its own version of this file (a desktop AiHost with a llama.cpp engine and its own voice).
 */

/**
 * What the AI features need from the app shell, which a feature module cannot reach directly: the Phone AI and On-device
 * engines (NativeLLM / Shepherd live in the app module), the phone's speech recognition and voice, the live web page
 * (the chat history is the web's own IndexedDB) and which routes are native. The app gives one implementation
 * (AppAiHost) in Features.kt; tests and previews use their own.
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

    /** The native llama.cpp engine for the On-device models, or null when this device can't run it. */
    fun onDevice(context: Context): OnDeviceEngine? = null

    /** Speech recognition for Call Bibley (null: none on this phone). */
    fun voiceIn(context: Context): VoiceIn? = null

    /** The device voice for Call Bibley. */
    fun voiceOut(context: Context): VoiceOut? = null
}

/** Until the app gives a host: no Phone AI, history in memory only. */
internal object NoAiHost : AiHost {
    override fun phone(context: Context): PhoneEngine? = null
    override suspend fun runInPage(context: Context, promiseExpr: String): String? = null
    override fun hasNativeScreen(route: String) = false
}

/** Outlives the screens: the web chat is told which conversation is open after the native screen closes, and a call keeps going when minimized. */
private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

private class AndroidCacheDir(private val dir: File) : FileCacheDir {
    private fun f(name: String) = File(dir, name.replace('/', '_'))
    override fun read(name: String): ByteArray? = runCatching { f(name).takeIf { it.exists() }?.readBytes() }.getOrNull()
    override fun write(name: String, bytes: ByteArray) { dir.mkdirs(); val t = File(dir, f(name).name + ".tmp"); t.writeBytes(bytes); t.renameTo(f(name)) }
    override fun ageMs(name: String): Long? = f(name).takeIf { it.exists() }?.let { System.currentTimeMillis() - it.lastModified() }
}

/** The process-wide graph of round 2 (files, study data, a running call). */
internal object AiGraph {
    @Volatile private var files: JsonFiles? = null
    @Volatile var call: CallController? = null
    /** The chat that is still writing after its screen was left; the next visit picks it up. */
    @Volatile var chat: ChatController? = null

    fun files(ctx: Context): JsonFiles = files ?: synchronized(this) {
        files ?: JsonFiles(SiteFiles(BibleyData.get(ctx).http, AndroidCacheDir(File(ctx.applicationContext.cacheDir, "bibley-ai-data")))).also { files = it }
    }
}

private object NoEffects : ChatEffects {
    override fun openRef(ref: VerseRef) {}
    override fun askOnWeb(q: String, convoId: String?) {}
    override fun openPhoneManager() {}
    override fun openWebModels() {}
}

private suspend fun verseText(data: BibleyData, version: String, b: Int, c: Int, v: Int): String = runCatching {
    data.bible.chapter(version, b, c).verses.firstOrNull { it.number == v }?.text?.replace(Regex("\u00b6\\s*"), "")
}.getOrNull() ?: runCatching {
    data.bible.chapter("kjv", b, c).verses.firstOrNull { it.number == v }?.text?.replace(Regex("\u00b6\\s*"), "")
}.getOrNull().orEmpty()

/** Opens a verse in the reader: the native one when there is one, else the web's. */
private fun openInReader(nav: Navigator, data: BibleyData, host: AiHost, scope: CoroutineScope, b: Int, c: Int, v: Int, leaving: () -> Unit = {}) {
    scope.launch {
        if (host.hasNativeScreen(Routes.READER)) {
            val version = data.position.get()?.version ?: data.position.versionA() ?: "kjv"
            data.position.save(b, c, version, v.takeIf { it > 0 }, System.currentTimeMillis())
            nav.open(Routes.READER, mapOf("bookIdx" to "$b", "chapter" to "$c", "verse" to "$v"))
        } else { leaving(); nav.openWeb(WebScripts.goTo(VerseRef(b, c, v, v))) }
    }
}

private fun bibley3(data: BibleyData, study: StudyData): Bibley3 = Bibley3(object : Bibley3Data {
    override suspend fun verse(b: Int, c: Int, v: Int): B3Verse? = verseText(data, "kjv", b, c, v).takeIf { it.isNotEmpty() }?.let { B3Verse(b, c, v, it) }
    override suspend fun chapter(b: Int, c: Int): List<B3Verse> = runCatching { data.bible.chapter("kjv", b, c).verses.map { B3Verse(b, c, it.number, it.text.replace(Regex("\u00b6\\s*"), "")) } }.getOrDefault(emptyList())
    override suspend fun search(word: String): List<B3Verse> = runCatching { data.bible.search("kjv", word, 300).map { B3Verse(it.bookIdx, it.chapter, it.verse, it.text.replace(Regex("\u00b6\\s*"), "")) } }.getOrDefault(emptyList())
    override suspend fun lex(pre: String, n: Int): LexEntry? = runCatching { study.lex(pre, n) }.getOrNull()
    override suspend fun conc(pre: String, n: Int): Concordance? = runCatching { study.conc(pre, n) }.getOrNull()
})

/** KJV text of the verses a question names (bibley-gemma.js namedVerses), for the small On-device models. */
private suspend fun namedVerses(data: BibleyData, q: String): List<Pair<String, String>> =
    Refs.find(q).map { it.first }.filter { it.from > 0 }.take(4).mapNotNull { r ->
        val t = (r.from..minOf(r.to, r.from + 3)).map { verseText(data, "kjv", r.bookIdx, r.chapter, it) }.filter { it.isNotEmpty() }.joinToString(" ")
        if (t.isEmpty()) null else r.label to t
    }

@Composable
fun AiRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val scope = rememberCoroutineScope()
    val leaving = remember { java.util.concurrent.atomic.AtomicBoolean(false) }
    val store: ChatStore = remember { WebChatStore { js -> host.runInPage(ctx, js) } }
    val phone = remember { host.phone(ctx) }
    val onDevice = remember { host.onDevice(ctx) }
    val study = remember { StudyData(AiGraph.files(ctx)) }
    val controller = remember {
        AiGraph.chat?.takeIf { it.busy } ?: ChatController(
            scope = appScope, store = store, config = AiConfig(data.kv), cloud = CloudAi(JvmAiHttp("BibleyAndroid")), phone = phone,
            reading = {
                val p = data.position.get()
                if (p == null) ReadingContext(null, null) else ReadingContext("${Books[p.bookIdx].name} ${p.chapter}", p.version ?: data.position.versionA())
            },
            effects = NoEffects,
            onDevice = onDevice, onDeviceConfig = OnDeviceConfig(data.kv), bibley3 = bibley3(data, study),
            namedVerses = { q -> namedVerses(data, q) },
        )
    }
    // Taps always go to the screen that is showing now.
    SideEffect {
        AiGraph.chat = controller
        controller.effects = object : ChatEffects {
                override fun openRef(ref: VerseRef) = openInReader(nav, data, host, scope, ref.bookIdx, ref.chapter, ref.from) { leaving.set(true) }
                override fun askOnWeb(q: String, convoId: String?) { leaving.set(true); nav.openWeb(WebScripts.askInWebChat(q, convoId)) }
                override fun openPhoneManager() { phone?.openManager() }
                override fun openWebModels() { leaving.set(true); nav.openWeb(WebScripts.OPEN_MODELS) }
                override fun openOnDeviceModels() { nav.open(AiRoutes.MODELS) }
        }
    }
    LaunchedEffect(controller) {
        // Existing users' settings arrive with the one-time web import; don't wait long for it.
        withTimeoutOrNull(3000) { data.settings.webImportedAt.first { it > 0L } }
        if (!controller.ready) controller.start()
    }
    DisposableEffect(controller) {
        onDispose { if (!leaving.get()) appScope.launch { controller.awaitIdle(); store.syncWeb(controller.activeId) } }
    }
    AiScreen(controller, onBack = { nav.back() }, onModels = {
        if (controller.mode == ChatMode.PHONE) phone?.openManager() else nav.open(AiRoutes.MODELS)
    }, onCall = { nav.open(AiRoutes.CALL) })
}

/** Route [AiRoutes.MODELS]: the native On-device model manager. */
@Composable
fun ModelsRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val engine = remember { host.onDevice(ctx) }
    val phone = remember { host.phone(ctx) }
    ModelsScreen(engine, OnDeviceConfig(data.kv), phone?.let { p -> { p.openManager() } }, onBack = { nav.back() })
}

/** Route [AiRoutes.CALL]: Call Bibley. Minimizing keeps the call going (the chat's Call button returns to it). */
@Composable
fun CallRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val c = remember {
        AiGraph.call?.takeIf { it.active } ?: run {
            val study = StudyData(AiGraph.files(ctx))
            val onDevice = host.onDevice(ctx)
            val b3 = bibley3(data, study)
            val brain = DefaultCallBrain(CloudAi(JvmAiHttp("BibleyAndroid")), AiConfig(data.kv), LocalLlm(onDevice, OnDeviceConfig(data.kv), host.phone(ctx)), b3)
            val app = object : CallApp {
                override suspend fun position(): Triple<Int, Int, String> {
                    val p = data.position.get()
                    return Triple(p?.bookIdx ?: 42, p?.chapter ?: 3, p?.version ?: data.position.versionA() ?: "kjv")
                }
                override suspend fun verses(version: String, b: Int, c: Int): List<Pair<Int, String>> =
                    runCatching { data.bible.chapter(version, b, c).verses.map { it.number to it.text.replace(Regex("\u00b6\\s*"), "") } }.getOrNull()
                        ?: runCatching { data.bible.chapter("kjv", b, c).verses.map { it.number to it.text } }.getOrDefault(emptyList())
                override fun openChapter(b: Int, c: Int, v: Int) = openInReader(nav, data, host, appScope, b, c, v)
                override fun runWeb(script: String) = nav.runWeb(script)
                override fun openWeb(script: String) = nav.openWeb(script)
                override fun back() { nav.back() }
                override suspend fun setHighlight(b: Int, c: Int, v: Int, color: String?, text: String) = data.highlights.set(b, c, v, color, text, System.currentTimeMillis())
                override suspend fun memoryBlock(): String = withTimeoutOrNull(1500) {
                    host.runInPage(ctx, "(window.BibleyMemory&&window.BibleyMemory.block?window.BibleyMemory.block():'')")
                }.orEmpty()
                override fun saveCall(logJson: String, started: Long) =
                    nav.runWeb("(function(){var M=window.BibleyMemory;if(M&&M.noteCall)M.noteCall($logJson,$started)})()")
            }
            CallController(appScope, host.voiceIn(ctx), host.voiceOut(ctx), brain, app).also {
                AiGraph.call = it
                CallGuard.endFellowshipCall?.invoke() // one call at a time, as on the web
                CallGuard.endAiCall = { AiGraph.call?.release(); AiGraph.call = null }
                it.open()
            }
        }
    }
    CallScreen(c, onMinimize = { nav.back() }, onEnded = { c.release(); if (AiGraph.call === c) AiGraph.call = null; nav.back() })
}

private fun studyHost(nav: Navigator, data: BibleyData, host: AiHost, scope: CoroutineScope, files: JsonFiles) = StudyHost(
    data = StudyData(files), prefs = StudyPrefs(data.kv),
    verseText = { ver, b, c, v -> verseText(data, ver, b, c, v) },
    openRef = { b, c, v -> openInReader(nav, data, host, scope, b, c, v) },
    openFather = { f ->
        if (f.kind == "f") nav.open(Routes.web("reference-fathers-read"), mapOf("w" to f.work, "s" to "${f.section}"))
        else nav.open(Routes.web("reference-fathers-article"), mapOf("p" to f.part, "q" to f.question, "a" to "${f.article}"))
    },
    openInKjv = { v -> nav.open(AiRoutes.STUDY, mapOf("tool" to "words", "b" to "${v.bookIdx}", "c" to "${v.chapter}", "v" to "${v.verse}", "version" to "kjv")) },
)

/** Route [AiRoutes.STUDY]: args tool (words | xref | fathers | comm), b (0-based), c, v, version. */
@Composable
fun StudyRoute(nav: Navigator, args: Map<String, String>) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val scope = rememberCoroutineScope()
    val h = remember { studyHost(nav, data, AiFeature.host, scope, AiGraph.files(ctx)) }
    val v = StudyVerse(args["b"]?.toIntOrNull()?.coerceIn(0, Books.all.size - 1) ?: 42, args["c"]?.toIntOrNull() ?: 1, args["v"]?.toIntOrNull() ?: 1, args["version"] ?: "kjv")
    StudyToolsScreen(StudyTool.of(args["tool"]), v, h, onBack = { nav.back() })
}

/** Route [AiRoutes.DEEP_STUDY]: args version (hebmss | grkmss), b, c. */
@Composable
fun DeepStudyRoute(nav: Navigator, args: Map<String, String>) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val scope = rememberCoroutineScope()
    val files = remember { AiGraph.files(ctx) }
    val h = remember { studyHost(nav, data, AiFeature.host, scope, files) }
    DeepStudyScreen(args["version"], args["b"]?.toIntOrNull() ?: 0, args["c"]?.toIntOrNull() ?: 1, files, h, onBack = { nav.back() })
}

/** Route [AiRoutes.WRITE]: args mode (feedback | proverb), text, title, sel ("1" = a selection), where (notes | writings). */
@Composable
fun WriteRoute(nav: Navigator, args: Map<String, String>) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val scope = rememberCoroutineScope()
    val h = remember {
        val config = AiConfig(data.kv)
        val local = LocalLlm(host.onDevice(ctx), OnDeviceConfig(data.kv), host.phone(ctx))
        WriteHost(
            ai = TextAi(CloudAi(JvmAiHttp("BibleyAndroid")), config) { sys, user, max -> local.chat(listOf(Turn("system", sys), Turn("user", user)), max) },
            prefs = WritePrefs(data.kv),
            kjv = { r ->
                val vs = (r.v1..r.v2).map { verseText(data, "kjv", r.b, r.c, it) }
                if (vs.firstOrNull().isNullOrEmpty()) null else vs.filter { it.isNotEmpty() }.joinToString(" ")
            },
            search = { w -> runCatching { data.bible.search("kjv", w, 50).map { WRef(it.bookIdx, it.chapter, it.verse, it.verse, it.text.replace(Regex("\u00b6\\s*"), "")) } }.getOrDefault(emptyList()) },
            readerVersion = { data.position.get()?.version ?: data.position.versionA() ?: "kjv" },
            textIn = { ver, r -> (r.v1..r.v2).map { verseText(data, ver, r.b, r.c, it) }.joinToString(" ").ifBlank { r.text } },
            openRef = { r -> openInReader(nav, data, host, scope, r.b, r.c, r.v1) },
        )
    }
    WriteHelpScreen(if (args["mode"] == "proverb") WriteMode.PROVERB else WriteMode.FEEDBACK, args["text"].orEmpty(), args["title"],
        args["sel"] == "1", args["where"] ?: "notes", h, onBack = { nav.back() })
}
