package com.bibley.feature.notebook

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.NoteEditor
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.ui.PickedFile
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Round 3 at phone width (411 dp), light and dark: Select notes with the bulk bar, the rich text tools (font menu, a note
 * using colour / size / font / a table in Preview), the editor's back label at full width, Import file, and the hook that
 * lets the AI writing helper insert into the open note.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class NotebookRound3ScreenshotTest {
    @get:Rule val compose = createComposeRule()
    private val now = 1_767_225_600_000L
    private val day = 86_400_000L
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private val platform = FakePlatform()

    private val rich = "## Rich text\\nGod's love is <color:red>red hot</color>, <size:large>big</size> and <font:caveat>handwritten</font>.\\n\\n" +
        "| Book | Theme |\\n| --- | --- |\\n| Romans | Grace |\\n| James | Works |"

    private fun data() = InMemoryKvStore(mapOf(
        WebKeys.ACCOUNT to SIGNED_IN,
        NotebookKeys.NOTEBOOKS to """[{"id":"nb_main","name":"My Study","color":"gold","created":1},{"id":"nb_rom","name":"Romans study","color":"sage","created":2}]""",
        NotebookKeys.NOTES to """[
          {"id":"sn_1","nb":"nb_rom","title":"Grace and works","body":"$rich","tags":["grace"],"pinned":false,"tpl":"blank","created":${now - 2 * day},"updated":${now - 3_600_000}},
          {"id":"sn_2","nb":"nb_main","title":"Prayer list","body":"- Mum\\n- Youth group","tags":[],"pinned":false,"tpl":"blank","created":${now - day},"updated":${now - 7_200_000}},
          {"id":"sn_3","nb":"nb_main","title":"Psalm 23","body":"The LORD is my shepherd","tags":[],"pinned":false,"tpl":"blank","created":${now - day},"updated":${now - 9_000_000}}
        ]""",
        NotebookKeys.META to """{"sort":"recent","mode":"write","paper":"clean"}""",
    ))

    private fun notebook(look: BibleyLook, kv: InMemoryKvStore = data()) {
        val deps = NotebookDeps(kv, http, platform, speaker = FakeSpeaker(), verses = FakeVerses(), ai = null) { now }
        compose.setContent { BibleyTheme(look) { NotebookRoute(nav, emptyMap(), deps) } }
        compose.waitUntil(5_000) { count("Note: Prayer list") > 0 }
        compose.waitForIdle()
    }

    private fun count(desc: String) = compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(desc, substring = true), useUnmergedTree = true).fetchSemanticsNodes().size
    private fun shot(name: String) { compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path) }

    private fun open(title: String) {
        compose.onNodeWithContentDescription("Note: $title").performClick()
        compose.waitUntil(5_000) { count("More actions") > 0 }
        compose.waitForIdle()
    }

    // ---- Select notes ----------------------------------------------------------------------------------------------

    private fun selecting(look: BibleyLook, name: String) {
        notebook(look)
        compose.onNodeWithText("Select notes").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Note: Prayer list").performClick()
        compose.onNodeWithContentDescription("Note: Psalm 23").performClick(); compose.waitForIdle()
        assertEquals(1, compose.onAllNodes(androidx.compose.ui.test.hasText("2 selected"), useUnmergedTree = true).fetchSemanticsNodes().size)
        shot(name)
    }
    @Test fun selectLight() = selecting(BibleyLook.LIGHT, "notebook-select-light")
    @Test fun selectDark() = selecting(BibleyLook.DARK, "notebook-select-dark")

    @Test fun bulkMoveTagAndTrash() {
        val kv = data()
        notebook(BibleyLook.LIGHT, kv)
        val repo = StudyNotebookRepository(kv) { now }
        compose.onNodeWithText("Select notes").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Note: Prayer list").performClick()
        compose.onNodeWithContentDescription("Note: Psalm 23").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Move").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Move notes to Romans study").performClick()
        compose.waitUntil(5_000) { runBlocking { repo.state().note("sn_3")?.notebook == "nb_rom" } }
        assertEquals("nb_rom", runBlocking { repo.state().note("sn_2")!!.notebook })
        // tag
        compose.onNodeWithText("Select notes").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Note: Prayer list").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Tag").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Add tags").performTextInput("prayer, Family")
        compose.onNodeWithText("Add tags").performClick()
        compose.waitUntil(5_000) { runBlocking { repo.state().note("sn_2")?.tags == listOf("prayer", "family") } }
        // trash asks first
        compose.onNodeWithText("Select notes").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Note: Psalm 23").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Trash").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Move to Trash").performClick()
        compose.waitUntil(5_000) { runBlocking { repo.state().note("sn_3")?.trash == true } }
    }

    // ---- Import file -----------------------------------------------------------------------------------------------

    @Test fun importFileOpensTheNewNote() {
        val kv = data()
        platform.pick = PickedFile("Sermon notes.txt", "Faith comes by hearing.\r\nRomans 10:17".toByteArray())
        notebook(BibleyLook.LIGHT, kv)
        compose.onNodeWithText("Import file").performClick()
        compose.waitUntil(5_000) { count("More actions") > 0 }
        val n = runBlocking { StudyNotebookRepository(kv) { now }.state().notes.first { it.title == "Sermon notes" } }
        assertEquals("Faith comes by hearing.\nRomans 10:17", n.body)
        assertEquals("nb_main", n.notebook)
    }

    // ---- rich text tools -------------------------------------------------------------------------------------------

    private fun fontMenu(look: BibleyLook, name: String) {
        notebook(look); open("Prayer list")
        compose.onNodeWithContentDescription("Font").performScrollTo().performClick(); compose.waitForIdle()
        shot(name)
    }
    @Test fun fontMenuLight() = fontMenu(BibleyLook.LIGHT, "notebook-font-menu-light")
    @Test fun fontMenuDark() = fontMenu(BibleyLook.DARK, "notebook-font-menu-dark")

    private fun preview(look: BibleyLook, name: String) {
        notebook(look); open("Grace and works")
        compose.onNodeWithText("Preview").performClick(); compose.waitForIdle()
        shot(name)
    }
    @Test fun richPreviewLight() = preview(BibleyLook.LIGHT, "notebook-rich-preview-light")
    @Test fun richPreviewDark() = preview(BibleyLook.DARK, "notebook-rich-preview-dark")

    private fun editor(look: BibleyLook, name: String) {
        notebook(look); open("Prayer list")
        // the back label reads "Notes" in full on a phone (it used to squeeze to "N…")
        val label = compose.onAllNodes(androidx.compose.ui.test.hasText("Notes"), useUnmergedTree = true).fetchSemanticsNodes().single()
        val textLayout = ArrayList<androidx.compose.ui.text.TextLayoutResult>()
        label.config[androidx.compose.ui.semantics.SemanticsActions.GetTextLayoutResult].action?.invoke(textLayout)
        assertTrue("no text layout for the back label", textLayout.isNotEmpty())
        val tl = textLayout[0]
        // multiParagraph.width (and so didOverflowWidth) is the most the label MAY take, not what its text needs
        val needs = tl.multiParagraph.maxIntrinsicWidth.toInt()
        assertTrue("back label must not ellipsize (width ${tl.size.width}, needs $needs)", !tl.isLineEllipsized(0) && tl.size.width >= needs)
        compose.onNodeWithContentDescription("Text color").performScrollTo().performClick(); compose.waitForIdle()
        shot(name)
    }
    @Test fun editorToolsLight() = editor(BibleyLook.LIGHT, "notebook-editor-tools-light")
    @Test fun editorToolsDark() = editor(BibleyLook.DARK, "notebook-editor-tools-dark")

    @Test fun colorToolWritesTheWebMark() {
        val kv = data()
        notebook(BibleyLook.LIGHT, kv); open("Psalm 23")
        compose.onNodeWithContentDescription("Text color").performScrollTo().performClick(); compose.waitForIdle()
        compose.onNodeWithText("Blue").performClick()
        compose.waitUntil(5_000) { runBlocking { StudyNotebookRepository(kv) { now }.state().note("sn_3")!!.body.contains("<color:blue>") } }
    }

    // ---- the AI writing helper's Insert (core's NoteEditor) ---------------------------------------------------------

    @Test fun openNoteTakesWritingHelperInserts() {
        val kv = data()
        NoteEditor.target = null
        notebook(BibleyLook.LIGHT, kv)
        assertNull(NoteEditor.target)
        open("Psalm 23")
        val t = NoteEditor.target
        assertNotNull(t)
        assertEquals("sn_3", t!!.noteId)
        compose.runOnIdle { assertTrue(t.insert("> [!NOTE] Suggestion: add verse 4.")) }
        compose.waitUntil(5_000) { runBlocking { StudyNotebookRepository(kv) { now }.state().note("sn_3")!!.body.endsWith("> [!NOTE] Suggestion: add verse 4.") } }
        compose.onNodeWithContentDescription("Back to notes").performClick()
        compose.waitUntil(5_000) { NoteEditor.target == null }
    }
}
