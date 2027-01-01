package com.bibley.feature.notebook

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import com.bibley.core.model.store.KvStore
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.VerseQuote
import com.bibley.feature.notebook.ui.NotebookController
import com.bibley.feature.notebook.live.CloudNotebookAi
import com.bibley.feature.notebook.live.FellowshipNotes
import com.bibley.feature.notebook.live.NotebookAi
import com.bibley.feature.notebook.ui.Dictation
import com.bibley.feature.notebook.ui.NoteSpeaker
import com.bibley.feature.notebook.ui.NotebookPlatform
import com.bibley.feature.notebook.ui.VerseSource
import com.bibley.feature.notebook.ui.NotebookScreen
import com.bibley.feature.notebook.ui.WritingsScreen
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsController
import com.bibley.feature.notebook.writings.WritingsHttp
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.filterNotNull

/**
 * Routes of this module. They are web routes on purpose: the shell opens the web notebook / Writings for them when the
 * native feature is off, and this module's screens win when it is on (NATIVE.md "Add a native screen", step 6).
 */
object NotebookRoutes {
    val NOTEBOOK = Routes.web("notebook")
    val WRITINGS = Routes.web("writings")
    /** Notebook: open on this notebook ("all", "pinned", "archive", "trash" or an id). */
    const val ARG_NB = "nb"
    /** Notebook: open this note. */
    const val ARG_NOTE = "id"
    /** Notebook: start a note from this template (with ARG_VERSE_REF / ARG_VERSE_TEXT, like the web's newFromVerse). */
    const val ARG_TEMPLATE = "tpl"
    const val ARG_VERSE_REF = "verseRef"
    const val ARG_VERSE_TEXT = "verseText"
    /** Notebook: open this Fellowship shared note (the web's openShared, from "Open in Notebook"). */
    const val ARG_SHARED = "shared"
    /** Notebook: open this book ("Books" in the library). */
    const val ARG_BOOK = "book"
    /** Writings: open this writing. */
    const val ARG_WRITING = "writing"
}

/** What the screens need, made once per app by [NotebookFeature] (Android) or by a test. */
class NotebookDeps(
    val kv: KvStore,
    val http: WritingsHttp,
    val platform: NotebookPlatform,
    val speaker: NoteSpeaker? = null,
    val dictation: Dictation? = null,
    val verses: VerseSource? = null,
    val ai: NotebookAi? = CloudNotebookAi(http),
    val clock: () -> Long = System::currentTimeMillis,
)

/** The full Study Notebook and Writings (see NATIVE.md ownership table: feature:notebook). */
object NotebookFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(NotebookRoutes.NOTEBOOK) { nav, args -> NotebookRoute(nav, args, rememberNotebookDeps()) },
        // As on the website, the Notes tab (and Notes under More) is the Notebook, opened on its list.
        NativeScreen(Routes.NOTES) { nav, _ -> NotebookRoute(nav, emptyMap(), rememberNotebookDeps()) },
        NativeScreen(NotebookRoutes.WRITINGS) { nav, args -> WritingsRoute(nav, args, rememberNotebookDeps()) },
    )
}

@Composable
fun NotebookRoute(nav: Navigator, args: Map<String, String>, deps: NotebookDeps) {
    val scope = rememberCoroutineScope()
    val c = remember(deps) {
        val repo = StudyNotebookRepository(deps.kv, deps.clock)
        NotebookController(scope, repo, WritingsController(scope, WritingsClient(deps.http, deps.kv), deps.clock), deps.clock,
            fellowship = FellowshipNotes(deps.http, deps.kv), ai = deps.ai, speaker = deps.speaker, dictation = deps.dictation, verses = deps.verses,
        ).also { it.start(args[NotebookRoutes.ARG_NB]) }
    }
    LaunchedEffect(args) {
        args[NotebookRoutes.ARG_NOTE]?.let { id ->
            snapshotState(c).let { s -> s.note(id)?.let { c.open(it) } }
        }
        args[NotebookRoutes.ARG_SHARED]?.let { id -> snapshotState(c); c.openShared(id) }
        args[NotebookRoutes.ARG_BOOK]?.let { id -> snapshotState(c); c.openBook(id) }
        args[NotebookRoutes.ARG_TEMPLATE]?.let { t ->
            snapshotState(c)
            c.startTemplate(t, args[NotebookRoutes.ARG_VERSE_REF]?.let { VerseQuote(it, args[NotebookRoutes.ARG_VERSE_TEXT]) })
        }
    }
    androidx.compose.runtime.DisposableEffect(c) { onDispose { c.dispose() } }
    NotebookScreen(c, nav, deps.platform)
}

private suspend fun snapshotState(c: NotebookController) = androidx.compose.runtime.snapshotFlow { c.state }.filterNotNull().first()

@Composable
fun WritingsRoute(nav: Navigator, args: Map<String, String>, deps: NotebookDeps) {
    val scope = rememberCoroutineScope()
    val w = remember(deps) { WritingsController(scope, WritingsClient(deps.http, deps.kv), deps.clock).also { it.start() } }
    val repo = remember(deps) { StudyNotebookRepository(deps.kv, deps.clock) }
    WritingsScreen(w, nav, deps.platform, args[NotebookRoutes.ARG_WRITING],
        onWrite = { nav.open(NotebookRoutes.NOTEBOOK, mapOf(NotebookRoutes.ARG_NB to "all")) },
        onEditInNotebook = { x ->
            // the web's editInNotebook → openWritingDraft: the note already posted as this writing, or a new one with its text
            scope.launch {
                val ids = w.client.notesFor(x.id)
                val id = repo.noteForWriting(ids, x.title, x.body)
                if (id !in ids) w.client.mapPut(id, x, deps.clock())
                w.say("Edit in Notebook, then tap Post to update the writing.")
                nav.open(NotebookRoutes.NOTEBOOK, mapOf(NotebookRoutes.ARG_NOTE to id))
            }
        })
}
