package com.bibley.feature.notes

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notes.data.MyBibleRepository
import com.bibley.feature.notes.data.StudyNotebookRepository
import com.bibley.feature.notes.data.savedBibles
import com.bibley.feature.notes.ui.MyBibleScreen
import com.bibley.feature.notes.ui.NoteEditorScreen
import com.bibley.feature.notes.ui.NotesScreen
import java.io.File

/** This module's own routes (opened from its screens only). */
object NotesRoutes {
    /** One note in the native editor. */
    const val NOTE = "notes-note"
    const val ARG_ID = "id"
    const val ARG_TEMPLATE = "tpl"
    const val ARG_NOTEBOOK = "nb"
    const val ARG_VERSE_REF = "verseRef"
    const val ARG_VERSE_TEXT = "verseText"
    /** An imported note to turn into a study note ("Edit as study note"). */
    const val ARG_FROM = "from"
    /** My Bible opened on a filter ("hl", "notes", "bm") and colour, like the web's myBible({filter, color}). */
    const val ARG_FILTER = "filter"
    const val ARG_COLOR = "color"
}

/** Notes, My Bible, highlights and bookmarks (Phase 2). Books, locked/shared notes, dictation and Writings open the web. */
object NotesFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.NOTES) { nav, _ -> val r = repos(); NotesScreen(nav, r.first, r.second) },
        NativeScreen(NotesRoutes.NOTE) { nav, args -> NoteEditorScreen(nav, repos().first, args) },
        NativeScreen(Routes.MY_BIBLE) { nav, args ->
            val context = LocalContext.current
            val repo = repos().second
            // Looked up on every visit, so a Bible downloaded since the last one shows up.
            val saved = remember { savedBibles(BibleyData.get(context).bible.catalog.all, File(context.filesDir, "bibles")) }
            MyBibleScreen(nav, repo, args[NotesRoutes.ARG_FILTER] ?: "all", args[NotesRoutes.ARG_COLOR], saved)
        },
    )

    @Composable
    private fun repos(): Pair<StudyNotebookRepository, MyBibleRepository> {
        val data = BibleyData.get(LocalContext.current)
        return remember(data) {
            ReaderJump.position = data.position
            StudyNotebookRepository(data.kv) to MyBibleRepository(data.kv)
        }
    }
}
