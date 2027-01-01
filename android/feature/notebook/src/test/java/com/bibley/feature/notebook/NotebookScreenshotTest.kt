package com.bibley.feature.notebook

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.feature.notebook.data.NotebookKeys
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
import java.io.File

/** The Study Notebook and Writings at phone width (411 dp), light and dark, plus a note written end to end. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class NotebookScreenshotTest {
    @get:Rule val compose = createComposeRule()
    private val now = 1_767_225_600_000L
    private val day = 86_400_000L
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private val platform = FakePlatform()

    private fun data() = InMemoryKvStore(mapOf(
        WebKeys.ACCOUNT to SIGNED_IN,
        NotebookKeys.NOTEBOOKS to """[{"id":"nb_main","name":"My Study","color":"gold","created":1},{"id":"nb_rom","name":"Romans study","color":"sage","created":2},{"id":"nb_youth","name":"Youth group","color":"rose","created":3}]""",
        NotebookKeys.NOTES to """[
          {"id":"sn_1","nb":"nb_rom","title":"SOAP Study \u00b7 Romans 5:8","body":"## Scripture\n> \"But God commendeth his love toward us\" \u2014 Romans 5:8\n\n## Observation\nWhile we were **still sinners**, Christ died for us. See also John 3:16 and [[sn_2|Grace notes]].\n\n## Application\n- [x] Thank God this morning\n- [ ] Share this with Sam\n\n> [!PRAYER] Respond in prayer\nLord, help me love like this.","tags":["grace","love"],"pinned":true,"tpl":"soap","created":${now - 2 * day},"updated":${now - 3_600_000}},
          {"id":"sn_2","nb":"nb_main","title":"Grace notes","body":"Ephesians 2:8-9 \u2014 saved by grace through faith, not of works.","tags":["grace"],"pinned":false,"tpl":"blank","created":${now - 9 * day},"updated":${now - 5 * day}},
          {"id":"sn_3","nb":"nb_youth","title":"Sermon Notes \u00b7 Psalm 23","body":"# Sermon\nSpeaker: Pastor Dan\n\n## Main points\n1. The Lord is my shepherd\n2. I shall not want","tags":["psalms"],"pinned":false,"tpl":"sermon","created":${now - 20 * day},"updated":${now - 12 * day},"color":"sky"},
          {"id":"sn_4","nb":"nb_main","title":"Prayer list","body":"","tags":[],"created":1,"updated":${now - 40 * day},"lock":{"v":2,"salt":"x"}}
        ]""",
        NotebookKeys.META to """{"sort":"recent","mode":"write"}""",
    ))

    private fun notebook(look: BibleyLook, kv: InMemoryKvStore = data(), args: Map<String, String> = emptyMap()) {
        val deps = NotebookDeps(kv, http, platform) { now }
        compose.setContent { BibleyTheme(look) { NotebookRoute(nav, args, deps) } }
        compose.waitUntil(5_000) { compose.onAllNodesCount("Note: Grace notes") > 0 || compose.onAllNodesCount("Title") > 0 }
        compose.waitForIdle()
    }

    private fun shot(name: String) {
        compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }

    @Test fun libraryLight() { notebook(BibleyLook.LIGHT); compose.onNodeWithText("All Notes").assertIsDisplayed(); shot("notebook-library-light") }
    @Test fun libraryDark() { notebook(BibleyLook.DARK); shot("notebook-library-dark") }

    @Test fun navigationLight() { notebook(BibleyLook.LIGHT); compose.onNodeWithContentDescription("Navigation").performClick(); compose.waitForIdle(); compose.onNodeWithText("Your study").assertIsDisplayed(); shot("notebook-navigation-light") }
    @Test fun navigationDark() { notebook(BibleyLook.DARK); compose.onNodeWithContentDescription("Navigation").performClick(); compose.waitForIdle(); shot("notebook-navigation-dark") }

    private fun editor(look: BibleyLook, mode: String, name: String) {
        val kv = data()
        runBlocking { kv.put(NotebookKeys.META, """{"sort":"recent","mode":"$mode"}""") }
        notebook(look, kv)
        compose.onNodeWithContentDescription("Note: SOAP Study \u00b7 Romans 5:8").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesCount("More actions") > 0 }
        compose.waitForIdle()
        shot(name)
    }
    @Test fun editorLight() = editor(BibleyLook.LIGHT, "write", "notebook-editor-light")
    @Test fun editorDark() = editor(BibleyLook.DARK, "write", "notebook-editor-dark")
    @Test fun previewLight() = editor(BibleyLook.LIGHT, "preview", "notebook-preview-light")
    @Test fun previewDark() = editor(BibleyLook.DARK, "preview", "notebook-preview-dark")

    /** Same places as the website on a phone: Save by the status line, Post to Writings in the menu. */
    @Test fun phoneEditorPutsPostToWritingsInTheMenu() {
        notebook(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Note: Grace notes").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesCount("More actions") > 0 }
        compose.onNodeWithText("Save").assertIsDisplayed()
        compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle()
        shot("notebook-menu-light")
        assertTrue(http.seen.none { it.method == "POST" })
    }

    @Test fun templatesAndNotebookForm() {
        notebook(BibleyLook.LIGHT)
        compose.onNodeWithText("New note").performClick(); compose.waitForIdle()
        compose.onNodeWithText("SOAP Study").assertIsDisplayed()
        shot("notebook-templates-light")
    }

    @Test fun writeANoteFromATemplateEndToEnd() {
        val kv = data()
        notebook(BibleyLook.SEPIA, kv)
        compose.onNodeWithText("New note").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Prayer Notes").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesCount("Note") > 0 }
        compose.onNodeWithContentDescription("Tags").performTextInput("Prayer, #Family")
        compose.waitUntil(5_000) { runBlocking { kv.get(NotebookKeys.NOTES)!!.contains("\"tpl\":\"prayer\"") } }
        val raw = runBlocking { kv.get(NotebookKeys.NOTES)!! }
        assertTrue(raw.contains("\"tags\":[\"prayer\",\"family\"]"))
        assertTrue(raw.contains("## Praise"))
        assertTrue(raw.contains("\"futureKeep\"").not()) // sanity: nothing invented
        shot("notebook-new-prayer-sepia")
    }

    @Test fun lockedNotesAskForThePasscode() {
        notebook(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Note: Prayer list").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesCount("Enter note passcode") > 0 }
        assertTrue(nav.shown.isEmpty())
        shot("notebook-passcode-light")
    }

    @Test fun newNotebookIsCreatedAndOpened() {
        val kv = data()
        notebook(BibleyLook.LIGHT, kv)
        compose.onNodeWithContentDescription("Navigation").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("New notebook").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Notebook name").performTextInput("Acts")
        shot("notebook-new-notebook-light")
        compose.onNodeWithText("Create notebook").performClick()
        compose.waitUntil(5_000) { runBlocking { kv.get(NotebookKeys.NOTEBOOKS)!!.contains("\"Acts\"") } }
        compose.waitForIdle()
        compose.onNodeWithText("Acts").assertIsDisplayed()
    }

    // ---- Writings ----------------------------------------------------------------------------------------------

    private val list = """{"ok":true,"items":[
      {"id":"w1","title":"Walking through Romans 8","excerpt":"**No condemnation**: the chapter opens with freedom and ends with love that cannot be lost.","author":{"username":"ruth","display_name":"Ruth"},"updated_at":${now - 2 * 3_600_000},"comment_count":4},
      {"id":"w2","title":"Psalm 23 for anxious days","excerpt":"The Lord is my shepherd; I shall not want. A slow reading, one line a day.","author":{"username":"oliver_reads","display_name":"Oliver"},"updated_at":${now - 3 * day},"comment_count":1},
      {"id":"w3","title":"Questions for small group","excerpt":"1. What surprised you?\n2. Where do you see grace?","author":{"username":"boaz"},"can_edit":true,"updated_at":${now - 9 * day},"comment_count":0}
    ],"next_before":null}"""

    private fun writings(look: BibleyLook, open: String? = null) {
        http.on("GET /api/writings?scope=all&limit=20", 200, list)
        http.on("GET /api/writings/w1", 200, """{"ok":true,"writing":{"id":"w1","title":"Walking through Romans 8","body":"## No condemnation\nRomans 8:1 opens the chapter with freedom.\n\n> For I am persuaded \u2014 Romans 8:38\n\n- Spirit of adoption\n- Groaning and hope","author":{"username":"ruth","display_name":"Ruth"},"created_at":${now - 2 * day},"updated_at":${now - 2 * 3_600_000},"version":3,
           "comments":[{"id":"c1","body":"This helped me so much today.","author":{"username":"oliver_reads","display_name":"Oliver"},"created_at":${now - 3_600_000},"can_delete":true},{"id":"c2","body":"Amen!","author":{"username":"naomi","display_name":"Naomi"},"created_at":${now - 1_800_000}}],
           "editors":[{"username":"boaz","display_name":"Boaz"}],"can_edit":false}}""")
        val deps = NotebookDeps(data(), http, platform) { now }
        compose.setContent { BibleyTheme(look) { WritingsRoute(nav, open?.let { mapOf(NotebookRoutes.ARG_WRITING to it) } ?: emptyMap(), deps) } }
        compose.waitUntil(5_000) { compose.onAllNodesCount(if (open != null) "Back to Writings" else "Writing: Walking through Romans 8") > 0 }
        if (open != null) compose.waitUntil(5_000) { compose.onAllTextCount("Comments  2") > 0 }
        compose.waitForIdle()
    }
    @Test fun writingsLight() { writings(BibleyLook.LIGHT); shot("writings-list-light") }
    @Test fun writingsDark() { writings(BibleyLook.DARK); shot("writings-list-dark") }
    @Test fun readerLight() { writings(BibleyLook.LIGHT, "w1"); shot("writings-reader-light") }
    @Test fun readerDark() { writings(BibleyLook.DARK, "w1"); shot("writings-reader-dark") }

    @Test fun writingsSignedOut() {
        val deps = NotebookDeps(InMemoryKvStore(), http, platform) { now }
        compose.setContent { BibleyTheme(BibleyLook.LIGHT) { WritingsRoute(nav, emptyMap(), deps) } }
        compose.waitUntil(5_000) { compose.onAllTextCount("Sign in to read and share Writings") > 0 }
        compose.onNodeWithText("Sign in").performClick()
        assertEquals(com.bibley.core.ui.nav.Routes.web("account"), nav.opened.last().first)
        shot("writings-signed-out-light")
    }
}

private fun androidx.compose.ui.test.junit4.ComposeContentTestRule.onAllNodesCount(desc: String) =
    onAllNodes(androidx.compose.ui.test.hasContentDescription(desc), useUnmergedTree = true).fetchSemanticsNodes().size
private fun androidx.compose.ui.test.junit4.ComposeContentTestRule.onAllTextCount(text: String) =
    onAllNodes(androidx.compose.ui.test.hasText(text), useUnmergedTree = true).fetchSemanticsNodes().size
