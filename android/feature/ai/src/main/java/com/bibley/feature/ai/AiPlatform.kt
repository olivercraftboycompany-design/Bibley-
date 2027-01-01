package com.bibley.feature.ai

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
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

/*
 * The Android platform seam of feature:ai: the only file here that touches android.* (Context) or the app's
 * Android data layer. ChatController, CloudAi, Prompts, AnswerFormat, ChatStore, PhoneEngine and AiScreen are
 * platform-free, so the planned Kotlin Multiplatform conversion moves them to common code and gives desktop its own
 * version of this file (a desktop AiHost with a llama.cpp PhoneEngine).
 */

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

/** Until the app gives a host: no Phone AI, history in memory only. */
internal object NoAiHost : AiHost {
    override fun phone(context: Context): PhoneEngine? = null
    override suspend fun runInPage(context: Context, promiseExpr: String): String? = null
    override fun hasNativeScreen(route: String) = false
}

/** Outlives the screen: the web chat is told which conversation is open after the native screen closes. */
private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

@Composable
fun AiRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val scope = rememberCoroutineScope()
    val leaving = remember { java.util.concurrent.atomic.AtomicBoolean(false) }
    val store: ChatStore = remember { WebChatStore { js -> host.runInPage(ctx, js) } }
    val phone = remember { host.phone(ctx) }
    val controller = remember {
        ChatController(
            scope = scope, store = store, config = AiConfig(data.kv), cloud = CloudAi(JvmAiHttp("BibleyAndroid")), phone = phone,
            reading = {
                val p = data.position.get()
                if (p == null) ReadingContext(null, null) else ReadingContext("${Books[p.bookIdx].name} ${p.chapter}", p.version ?: data.position.versionA())
            },
            effects = object : ChatEffects {
                override fun openRef(ref: VerseRef) {
                    scope.launch {
                        if (host.hasNativeScreen(Routes.READER)) {
                            val version = data.position.get()?.version ?: data.position.versionA() ?: "kjv"
                            data.position.save(ref.bookIdx, ref.chapter, version, ref.from.takeIf { it > 0 }, System.currentTimeMillis())
                            nav.open(Routes.READER, mapOf("bookIdx" to "${ref.bookIdx}", "chapter" to "${ref.chapter}", "verse" to "${ref.from}"))
                        } else {
                            leaving.set(true)
                            nav.openWeb(WebScripts.goTo(ref))
                        }
                    }
                }
                override fun askOnWeb(q: String, convoId: String?) { leaving.set(true); nav.openWeb(WebScripts.askInWebChat(q, convoId)) }
                override fun openPhoneManager() { phone?.openManager() }
                override fun openWebModels() { leaving.set(true); nav.openWeb(WebScripts.OPEN_MODELS) }
            },
        )
    }
    LaunchedEffect(controller) {
        // Existing users' settings arrive with the one-time web import; don't wait long for it.
        withTimeoutOrNull(3000) { data.settings.webImportedAt.first { it > 0L } }
        controller.start()
    }
    DisposableEffect(controller) {
        onDispose { if (!leaving.get()) appScope.launch { store.syncWeb(controller.activeId) } }
    }
    AiScreen(controller, onBack = { nav.back() }, onModels = {
        if (controller.mode == ChatMode.PHONE) phone?.openManager() else { leaving.set(true); nav.openWeb(WebScripts.OPEN_MODELS) }
    })
}
