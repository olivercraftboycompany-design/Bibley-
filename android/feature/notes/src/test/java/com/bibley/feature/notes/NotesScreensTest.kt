package com.bibley.feature.notes

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.onNodeWithTag
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notes.data.MyBibleRepository
import com.bibley.feature.notes.data.SavedBible
import com.bibley.feature.notes.data.StudyNotebookRepository
import com.bibley.feature.notes.ui.MyBibleScreen
import com.bibley.feature.notes.ui.LegendContent
import com.bibley.feature.notes.data.HighlightColors
import com.bibley.feature.notes.ui.NoteEditorScreen
import com.bibley.feature.notes.ui.NotesScreen
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Screens on the web's data, light + dark at 411 dp; PNGs land in build/reports/tests/roborazzi (uploaded with the test report). */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [34])
class NotesScreensTest {
    @get:Rule val compose = createComposeRule()
    private val now = Fixtures.T + 10_000_000

    private fun shot(name: String) = compose.onRoot().captureRoboImage("build/reports/tests/roborazzi/$name.png")

    private fun show(look: BibleyLook, content: @Composable () -> Unit) = compose.setContent {
        BibleyTheme(look) { Box(Modifier.fillMaxSize().background(Bibley.colors.background)) { content() } }
    }

    @Test fun notesLight() { val kv = Fixtures.store(); show(BibleyLook.LIGHT) { NotesScreen(RecordingNavigator(), StudyNotebookRepository(kv) { now }, MyBibleRepository(kv), now) }; compose.waitForIdle(); shot("notes_list_light") }
    @Test fun notesDark() { val kv = Fixtures.store(); show(BibleyLook.DARK) { NotesScreen(RecordingNavigator(), StudyNotebookRepository(kv) { now }, MyBibleRepository(kv), now) }; compose.waitForIdle(); shot("notes_list_dark") }

    @Test fun highlightsPaneLightAndOpensReader() {
        val kv = Fixtures.store(); val nav = RecordingNavigator()
        show(BibleyLook.LIGHT) { NotesScreen(nav, StudyNotebookRepository(kv) { now }, MyBibleRepository(kv), now) }
        compose.onNodeWithText("Highlights").performClick(); compose.waitForIdle()
        shot("notes_highlights_light")
        compose.onNodeWithText("Romans 8:28").performClick()
        assertEquals(Routes.READER to mapOf("book" to "44", "chapter" to "8", "verse" to "28", "ref" to "Romans 8:28"), nav.opened.last())
    }

    @Test fun savedPaneDark() {
        val kv = Fixtures.store()
        show(BibleyLook.DARK) { NotesScreen(RecordingNavigator(), StudyNotebookRepository(kv) { now }, MyBibleRepository(kv), now) }
        compose.onNodeWithText("Saved").performClick(); compose.waitForIdle(); shot("notes_saved_dark")
    }

    @Test fun lockedNoteOpensTheWebEditor() {
        val kv = Fixtures.store(); val nav = RecordingNavigator()
        show(BibleyLook.LIGHT) { NotesScreen(nav, StudyNotebookRepository(kv) { now }, MyBibleRepository(kv), now) }
        compose.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("Private prayer list"))
        compose.onNodeWithText("Private prayer list").performClick()
        assertTrue(nav.web.single().contains("sn_3"))
        compose.onNodeWithText("Romans 8 notes").performClick()
        assertEquals(NotesRoutes.NOTE to mapOf(NotesRoutes.ARG_ID to "sn_2"), nav.opened.last())
    }

    private fun editor(look: BibleyLook, name: String) {
        val kv = Fixtures.store()
        show(look) { NoteEditorScreen(RecordingNavigator(), StudyNotebookRepository(kv) { now }, mapOf(NotesRoutes.ARG_ID to "sn_1"), now) }
        compose.waitForIdle(); shot(name.replace("preview", "source"))
        compose.onNodeWithText("Preview").performClick(); compose.waitForIdle(); shot(name)
        // switching view is remembered for the web too (meta.mode), and opening/viewing a note never re-saves it
        assertTrue(runBlocking { kv.get(com.bibley.feature.notes.data.NotebookKeys.META) }!!.contains("\"mode\":\"preview\""))
        assertTrue(runBlocking { kv.get(com.bibley.feature.notes.data.NotebookKeys.NOTES) }!!.contains("\"updated\":${Fixtures.T + 3_600_000}"))
    }
    @Test fun editorPreviewLight() = editor(BibleyLook.LIGHT, "note_preview_light")
    @Test fun editorPreviewDark() = editor(BibleyLook.DARK, "note_preview_dark")

    @Test fun editorWriteAndSave() {
        val kv = Fixtures.store()
        show(BibleyLook.LIGHT) { NoteEditorScreen(RecordingNavigator(), StudyNotebookRepository(kv) { now }, mapOf(NotesRoutes.ARG_TEMPLATE to "soap", NotesRoutes.ARG_VERSE_REF to "John 3:16", NotesRoutes.ARG_VERSE_TEXT to "For God so loved the world"), now) }
        compose.waitForIdle(); shot("note_write_light")
        // an untouched template is not saved (the web's commit() rule)
        compose.mainClock.advanceTimeBy(2000); compose.waitForIdle()
        val before = runBlocking { StudyNotebookRepository(kv).state().notes.count { !it.imported } }
        assertEquals(4, before)
    }

    private val bibles = listOf(SavedBible("fra", "French (downloaded)", false), SavedBible("kjv", "KJV \u2014 King James Version", true))

    private fun offline(look: BibleyLook, name: String) {
        val kv = Fixtures.store()
        show(look) { MyBibleScreen(RecordingNavigator(), MyBibleRepository(kv), saved = bibles) }
        compose.waitForIdle()
        compose.onNodeWithTag("mybible-chip-offline").performScrollTo().performClick()
        compose.waitForIdle()
        compose.onNodeWithText("KJV \u2014 King James Version").assertExists()
        shot(name)
    }

    @Test fun myBibleOfflineLight() = offline(BibleyLook.LIGHT, "mybible_offline_light")
    @Test fun myBibleOfflineDark() = offline(BibleyLook.DARK, "mybible_offline_dark")

    @Test fun myBibleLight() { val kv = Fixtures.store(); show(BibleyLook.LIGHT) { MyBibleScreen(RecordingNavigator(), MyBibleRepository(kv)) }; compose.waitForIdle(); shot("mybible_all_light") }
    @Test fun myBibleDark() { val kv = Fixtures.store(); show(BibleyLook.DARK) { MyBibleScreen(RecordingNavigator(), MyBibleRepository(kv)) }; compose.waitForIdle(); shot("mybible_all_dark") }

    @Test fun myBibleHighlightsLegendAndRemove() {
        val kv = Fixtures.store(); val nav = RecordingNavigator()
        show(BibleyLook.LIGHT) { MyBibleScreen(nav, MyBibleRepository(kv), "hl") }
        compose.waitForIdle(); shot("mybible_highlights_light")
        compose.onNodeWithText("Rename").assertExists()
        compose.onNodeWithText("Psalm 23:1").performClick()
        assertEquals(Routes.READER, nav.opened.last().first)
        assertEquals("18", nav.opened.last().second["book"])
        assertTrue(runBlocking { kv.get(WebKeys.HIGHLIGHTS) }!!.contains("Psalms-23-1"))
    }

    /** The highlight-colour sheet's body (the dialog around it is BibleySheet). Renaming writes bibley_hl_labels_v1. */
    @Test fun legendSheetLight() {
        val kv = Fixtures.store(); val repo = MyBibleRepository(kv)
        val state = runBlocking { repo.state() }
        val names = androidx.compose.runtime.mutableStateMapOf<String, String>().apply { HighlightColors.ALL.forEach { put(it, state.label(it)) } }
        var shown: String? = null
        show(BibleyLook.LIGHT) { androidx.compose.material3.Surface(color = Bibley.colors.surface) { LegendContent(state, names, onShow = { shown = it }, onReset = {}, onDone = {}) } }
        compose.waitForIdle(); shot("mybible_legend_light")
        compose.onNodeWithText("2 verses").performClick()
        assertEquals("yellow", shown)
        assertEquals("Prayers answered", names["pink"])
    }

    /** The native reader follows bible_last_pos_v1, so a verse tap saves it there first (keeping the version) and then opens the route. */
    @Test fun openingAVerseMovesTheReadingPosition() {
        val kv = Fixtures.store()
        runBlocking { kv.put(WebKeys.VERSION_A, "web"); kv.put(WebKeys.LAST_POSITION, "{\"bookIdx\":0,\"chapter\":1,\"version\":\"web\",\"t\":1}") }
        val nav = RecordingNavigator()
        ReaderJump.position = com.bibley.core.model.store.ReadingPositionRepository(kv); ReaderJump.clock = { now }
        try {
            show(BibleyLook.LIGHT) { MyBibleScreen(nav, MyBibleRepository(kv), "hl") }
            compose.onNodeWithText("Romans 8:28").performClick()
            compose.waitUntil(5_000) { org.robolectric.shadows.ShadowLooper.idleMainLooper(); nav.opened.isNotEmpty() }
            assertEquals(Routes.READER, nav.opened.single().first)
            val pos = runBlocking { kv.get(WebKeys.LAST_POSITION) }!!
            assertTrue(pos, pos.contains("\"bookIdx\":44") && pos.contains("\"chapter\":8") && pos.contains("\"verse\":28") && pos.contains("\"version\":\"web\""))
        } finally { ReaderJump.position = null; ReaderJump.clock = System::currentTimeMillis }
    }

    @Test fun myBibleHighlightsDark() { val kv = Fixtures.store(); show(BibleyLook.DARK) { MyBibleScreen(RecordingNavigator(), MyBibleRepository(kv), "hl") }; compose.waitForIdle(); shot("mybible_highlights_dark") }
}
