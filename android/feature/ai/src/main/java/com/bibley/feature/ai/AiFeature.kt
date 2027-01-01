package com.bibley.feature.ai

import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes

/**
 * Routes of the native AI features. Other modules open them by these strings (features never depend on each other),
 * e.g. the reader's verse actions: nav.open("ai-study", mapOf("tool" to "xref", "b" to "42", "c" to "3", "v" to "16")).
 */
object AiRoutes {
    const val CALL = Routes.AI_CALL
    const val MODELS = Routes.AI_MODELS
    /** tool = words | xref | fathers | comm, b (0-based book), c, v, version. */
    const val STUDY = Routes.AI_STUDY
    /** version = hebmss | grkmss, b, c. */
    const val DEEP_STUDY = Routes.AI_DEEP_STUDY
    /** mode = feedback | proverb, text, title, sel = "1" for a selection, where = notes | writings, noteId = the note that takes Insert. */
    const val WRITE = Routes.AI_WRITE
    /** [WRITE]: the Study Notebook note the helper was opened from; with it the helper shows Insert / Insert into note. */
    const val ARG_NOTE_ID = "noteId"

    /**
     * Insert into note: opens [Routes.NOTEBOOK] on note `id` with `insert` = the Markdown to add at the end of it (the web's
     * opts.onInsert: "> [!NOTE] Suggestion: …" or the proverb block). feature:notebook reads these two args.
     */
    const val NOTE_ARG_ID = "id"
    const val NOTE_ARG_INSERT = "insert"
    fun insertArgs(noteId: String, text: String) = mapOf(NOTE_ARG_ID to noteId, NOTE_ARG_INSERT to text)

    /** Web fallbacks (native shell off) for the routes that have a web screen of their own. */
    val webScripts: Map<String, String> = mapOf(
        CALL to "(function(){var B=window.BibleyCall;if(B&&B.open){B.open();return true}return false})()",
        MODELS to "(function(){var G=window.BibleyGemma;if(G&&G.open){G.open();return true}return false})()",
    )
}

/**
 * The native Study Assistant and the AI features around it: the chat (route [Routes.AI]), Call Bibley, the On-device
 * model manager, study tools, deep study and the writing helper. Nothing is removed: questions the native side can't
 * answer still go to the web chat in the same conversation.
 */
object AiFeature : Feature {
    @Volatile var host: AiHost = NoAiHost
        private set

    /** The app gives its host (Phone AI engine, voice, the live page) here, in Features.kt. */
    fun with(host: AiHost): AiFeature { this.host = host; return this }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.AI) { nav, _ -> AiRoute(nav) },
        NativeScreen(AiRoutes.CALL) { nav, _ -> CallRoute(nav) },
        NativeScreen(AiRoutes.MODELS) { nav, _ -> ModelsRoute(nav) },
        NativeScreen(AiRoutes.STUDY) { nav, a -> StudyRoute(nav, a) },
        NativeScreen(AiRoutes.DEEP_STUDY) { nav, a -> DeepStudyRoute(nav, a) },
        NativeScreen(AiRoutes.WRITE) { nav, a -> WriteRoute(nav, a) },
    )
}
