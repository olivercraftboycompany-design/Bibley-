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
import com.bibley.feature.notebook.data.NoteLock
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.StudyNotebookRepository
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

/**
 * Round 2 of the native notebook at phone width (411 dp), light and dark: Books, a book page, the full note menu, find and
 * replace, Insert verse, the Bible side view, dictation, grammar, a locked note opened with its passcode, and live editing.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class NotebookToolsScreenshotTest {
    @get:Rule val compose = createComposeRule()
    private val now = 1_767_225_600_000L
    private val day = 86_400_000L
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private val platform = FakePlatform()
    private val speaker = FakeSpeaker()

    private fun data() = InMemoryKvStore(mapOf(
        WebKeys.ACCOUNT to SIGNED_IN,
        NotebookKeys.NOTEBOOKS to """[{"id":"nb_main","name":"My Study","color":"gold","created":1},{"id":"nb_rom","name":"Romans study","color":"sage","created":2}]""",
        NotebookKeys.NOTES to """[
          {"id":"sn_1","nb":"nb_rom","title":"SOAP Study \u00b7 John 3:16","body":"## Scripture\n> \"For God so loved the world\" \u2014 John 3:16\n\n## Observation\nGod's love is **for the world**. teh gift is free.\n\n## Prayer\nLord, thank you.","tags":["love"],"pinned":true,"tpl":"soap","created":${now - 2 * day},"updated":${now - 3_600_000}},
          {"id":"sn_sh","nb":"nb_shared","title":"Youth group plan","body":"Week 1: Psalm 23","tags":[],"tpl":"blank","created":${now - day},"updated":${now - day},"shared":{"id":"s1","v":3,"base":{"title":"Youth group plan","body":"Week 1: Psalm 23"}}}
        ]""",
        NotebookKeys.META to """{"sort":"recent","mode":"write","paper":"clean"}""",
        NotebookKeys.BOOKS to """[{"id":"bk_1","title":"Walking with God","subtitle":"A year of letters","author":"Oliver","cover":"sky","created":1,"updated":1,"pages":[
            {"id":"pg_1","chapter":"Chapter 1","title":"Morning","body":"My voice shalt thou hear in the morning, O LORD. Psalm 5:3","created":1,"updated":1},
            {"id":"pg_2","chapter":"","title":"Noon","body":"Rest in the middle of the day.","created":1,"updated":1},
            {"id":"pg_3","chapter":"Chapter 2","title":"Evening","body":"","created":1,"updated":1}]}]""",
    ))

    private val ai = FakeAi { system, user ->
        if (system.startsWith("You are a careful proofreader")) "<corrected>\n" + user.substringAfter("<text>\n").substringBefore("\n</text>").replace("teh", "the") + "\n</corrected>" else "OVERALL:\nGood."
    }

    private fun notebook(look: BibleyLook, kv: InMemoryKvStore = data(), args: Map<String, String> = emptyMap()) {
        val deps = NotebookDeps(kv, http, platform, speaker = speaker, dictation = FakeDictation(), verses = FakeVerses(), ai = ai) { now }
        compose.setContent { BibleyTheme(look) { NotebookRoute(nav, args, deps) } }
        compose.waitUntil(5_000) { count("Note: Youth group plan") > 0 || count("Title") > 0 || count("Cover: Walking with God") > 0 }
        compose.waitForIdle()
    }

    private fun count(desc: String) = compose.onAllNodes(androidx.compose.ui.test.hasContentDescription(desc), useUnmergedTree = true).fetchSemanticsNodes().size
    private fun countText(t: String) = compose.onAllNodes(androidx.compose.ui.test.hasText(t, substring = true), useUnmergedTree = true).fetchSemanticsNodes().size
    private fun shot(name: String) { compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path) }

    private fun openSoap() {
        compose.onNodeWithContentDescription("Note: SOAP Study \u00b7 John 3:16").performClick()
        compose.waitUntil(5_000) { count("More actions") > 0 }
        compose.waitForIdle()
    }

    // ---- Books -----------------------------------------------------------------------------------------------------

    private fun book(look: BibleyLook, name: String) {
        notebook(look, args = mapOf(NotebookRoutes.ARG_BOOK to "bk_1"))
        compose.waitUntil(5_000) { count("Page 1: Morning") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun bookLight() = book(BibleyLook.LIGHT, "notebook-book-light")
    @Test fun bookDark() = book(BibleyLook.DARK, "notebook-book-dark")

    private fun page(look: BibleyLook, name: String) {
        val kv = data()
        notebook(look, kv, mapOf(NotebookRoutes.ARG_BOOK to "bk_1"))
        compose.waitUntil(5_000) { count("Page 2: Noon") > 0 }
        compose.onNodeWithContentDescription("Page 2: Noon").performClick()
        compose.waitUntil(5_000) { count("Chapter title") > 0 }
        compose.onNodeWithContentDescription("Note").performTextInput(" Selah.")
        compose.waitUntil(5_000) { runBlocking { kv.get(NotebookKeys.BOOKS)!!.contains("Selah.") } }
        compose.waitForIdle(); shot(name)
    }
    @Test fun pageLight() = page(BibleyLook.LIGHT, "notebook-book-page-light")
    @Test fun pageDark() = page(BibleyLook.DARK, "notebook-book-page-dark")

    @Test fun newBookForm() {
        val kv = data()
        notebook(BibleyLook.LIGHT, kv)
        compose.onNodeWithContentDescription("Navigation").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("New book").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Book title").performTextInput("Letters to my son")
        shot("notebook-book-form-light")
        compose.onNodeWithText("Create book").performClick()
        compose.waitUntil(5_000) { runBlocking { kv.get(NotebookKeys.BOOKS)!!.contains("Letters to my son") } }
    }

    // ---- The note menu and its tools ---------------------------------------------------------------------------------

    private fun menu(look: BibleyLook, name: String) { notebook(look); openSoap(); compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle(); shot(name) }
    @Test fun noteMenuLight() = menu(BibleyLook.LIGHT, "notebook-note-menu-light")
    @Test fun noteMenuDark() = menu(BibleyLook.DARK, "notebook-note-menu-dark")

    @Test fun exportsAndReadAloud() {
        notebook(BibleyLook.LIGHT); openSoap()
        compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Export as Markdown (.md)").performScrollTo().performClick()
        compose.waitUntil(5_000) { platform.saved.isNotEmpty() }
        assertEquals("SOAP-Study-John-316.md", platform.saved.last().first)
        assertTrue(String(platform.saved.last().second).startsWith("# SOAP Study \u00b7 John 3:16"))
        compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Export to Word (.docx)").performScrollTo().performClick()
        compose.waitUntil(5_000) { platform.saved.size == 2 }
        assertEquals("SOAP-Study-John-316.docx", platform.saved.last().first)
        compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Read note aloud").performScrollTo().performClick()
        compose.waitUntil(5_000) { speaker.spoken.isNotEmpty() }
        assertTrue(speaker.spoken.first().startsWith("SOAP Study"))
    }

    private fun findReplace(look: BibleyLook, name: String) {
        notebook(look); openSoap()
        compose.onNodeWithContentDescription("More actions").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Find and replace").performScrollTo().performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Find in note").performTextInput("world")
        compose.waitForIdle(); shot(name)
    }
    @Test fun findReplaceLight() = findReplace(BibleyLook.LIGHT, "notebook-find-replace-light")
    @Test fun findReplaceDark() = findReplace(BibleyLook.DARK, "notebook-find-replace-dark")

    private fun insertVerse(look: BibleyLook, name: String) {
        notebook(look); openSoap()
        compose.onNodeWithText("Verse").performClick(); compose.waitForIdle()
        compose.onNodeWithContentDescription("Insert verse").assertExists()
        compose.onNodeWithText("John 3:16, Psalm 23:1-3 or a word like peace").assertExists()
        compose.onAllNodes(androidx.compose.ui.test.hasSetTextAction())[0].performTextInput("Psalm 23:1-2")
        compose.waitUntil(5_000) { count("Insert Psalm 23:1\u20132") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun insertVerseLight() = insertVerse(BibleyLook.LIGHT, "notebook-insert-verse-light")
    @Test fun insertVerseDark() = insertVerse(BibleyLook.DARK, "notebook-insert-verse-dark")

    private fun bible(look: BibleyLook, name: String) {
        notebook(look); openSoap()
        compose.onNodeWithContentDescription("Bible").performClick()
        compose.waitUntil(5_000) { countText("The LORD is my shepherd") > 0 || countText("In the beginning") > 0 || countText("For God so loved the world, that") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun bibleSideLight() = bible(BibleyLook.LIGHT, "notebook-bible-side-light")
    @Test fun bibleSideDark() = bible(BibleyLook.DARK, "notebook-bible-side-dark")

    private fun dictation(look: BibleyLook, name: String) {
        notebook(look); openSoap()
        compose.onNodeWithContentDescription("Dictate").performClick(); compose.waitForIdle()
        compose.onNodeWithText("Start mic").performClick()
        compose.waitUntil(5_000) { countText("The Lord is my shepherd") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun dictationLight() = dictation(BibleyLook.LIGHT, "notebook-dictation-light")
    @Test fun dictationDark() = dictation(BibleyLook.DARK, "notebook-dictation-dark")

    private fun grammar(look: BibleyLook, name: String) {
        notebook(look); openSoap()
        compose.onNodeWithContentDescription("Grammar").performScrollTo().performClick()
        compose.waitUntil(5_000) { countText("change suggested") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun grammarLight() = grammar(BibleyLook.LIGHT, "notebook-grammar-light")
    @Test fun grammarDark() = grammar(BibleyLook.DARK, "notebook-grammar-dark")

    // ---- Locked notes and live editing ---------------------------------------------------------------------------

    @Test fun lockedNoteOpensWithItsPasscode() {
        val kv = data()
        runBlocking {
            val repo = StudyNotebookRepository(kv) { now }
            repo.lockNote("sn_1", NoteLock.key("grace123", NoteLock.newSalt()), "Secret words: God's love is for the world.", emptyList())
        }
        notebook(BibleyLook.DARK, kv)
        compose.onNodeWithContentDescription("Note: SOAP Study \u00b7 John 3:16").performClick()
        compose.waitUntil(5_000) { count("Passcode") > 0 }
        compose.onNodeWithContentDescription("Passcode").performTextInput("grace123")
        shot("notebook-passcode-dark")
        compose.onNodeWithText("Continue").performClick()
        compose.waitUntil(20_000) { countText("Encrypted on this device") > 0 }
        compose.waitForIdle()
        shot("notebook-locked-open-dark")
    }

    private fun live(look: BibleyLook, name: String) {
        http.on("POST /api/fs/notes/s1/live", 200, """{"ok":true,"saved":false,"version":3,"peers":[{"username":"ruth","name":"Ruth","caret":[3,3],"typing":true}]}""")
        notebook(look)
        compose.onNodeWithContentDescription("Note: Youth group plan").performClick()
        compose.waitUntil(5_000) { countText("Ruth is typing") > 0 }
        compose.waitForIdle(); shot(name)
    }
    @Test fun liveLight() = live(BibleyLook.LIGHT, "notebook-live-light")
    @Test fun liveDark() = live(BibleyLook.DARK, "notebook-live-dark")
}
