package com.bibley.feature.reader

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.click
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextInput
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.SearchRow
import com.bibley.core.ui.nav.SearchSources
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Search with its filter chips, and the docked verse panel. */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class SearchAndPanelTest {
    @get:Rule val compose = createComposeRule()
    private val nav = RecordingNav()

    @After fun unregister() { SearchSources.notes = null; SearchSources.dictionary = null }

    private fun show(look: BibleyLook, book: Int = 42, chapter: Int = 3): ReaderController {
        val kv = InMemoryKvStore(mapOf(
            WebKeys.LAST_POSITION to """{"bookIdx":$book,"chapter":$chapter,"version":"kjv"}""", WebKeys.VERSION_A to "kjv",
            "bibley_hl_labels_v1" to """{"green":"Hope"}""",
        ))
        val rc = testController(CoroutineScope(SupervisorJob() + Dispatchers.Main), kv)
        compose.setContent { BibleyTheme(look) { ReaderScreen(rc, nav) } }
        rc.start()
        compose.await { rc.paneA is Pane.Ready }
        compose.waitForIdle()
        return rc
    }

    private fun shot(name: String) { compose.waitForIdle(); captureScreenRoboImage(File(repoRoot, "android/build/shots/$name.png").path) }
    private fun page(name: String) { compose.waitForIdle(); compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path) }

    private fun search(look: BibleyLook, name: String) {
        SearchSources.notes = { _, q -> listOf(SearchRow("Sunday sermon", "The light of the world, notes on $q", "notes-note", mapOf("id" to "n1"))) }
        SearchSources.dictionary = { _, _ -> listOf(SearchRow("Light", "Easton's Bible Dictionary", "dict"), SearchRow("Lightning", "Easton's Bible Dictionary", "dict")) }
        val rc = show(look)
        compose.onNodeWithContentDescription("Search verses").performClick()
        compose.onNode(hasSetTextAction()).performTextInput("light")
        compose.onNode(hasSetTextAction()).performImeAction()
        fun done() = compose.await(60_000) { !rc.searching && rc.searchResults != null }
        done()
        assertTrue(rc.searchResults!!.first().bookIdx == 0 && rc.noteResults.size == 1 && rc.dictionaryResults.size == 2)
        shot("search-all-$name")

        // NT searches the New Testament itself, not just the NT part of the first 300 hits.
        compose.onNodeWithText("NT").performClick(); done()
        assertTrue(rc.searchResults!!.isNotEmpty() && rc.searchResults!!.all { it.bookIdx >= 39 })
        assertTrue(rc.noteResults.isEmpty() && rc.dictionaryResults.isEmpty())
        shot("search-nt-$name")
        compose.onNodeWithText("OT").performClick(); done()
        assertTrue(rc.searchResults!!.isNotEmpty() && rc.searchResults!!.all { it.bookIdx < 39 })
        compose.onNodeWithText("Dictionary").performClick(); done()
        assertTrue(rc.searchResults!!.isEmpty() && rc.dictionaryResults.size == 2)
        compose.onNodeWithText("Notes").performClick(); done()
        compose.onNodeWithText("Sunday sermon").performClick()
        compose.waitForIdle()
        assertEquals("notes-note", nav.opened.single())
    }

    @Test fun searchLight() = search(BibleyLook.LIGHT, "light")
    @Test fun searchDark() = search(BibleyLook.DARK, "dark")

    private fun panel(look: BibleyLook, name: String) {
        val rc = show(look)
        compose.onNode(hasText("For God so loved", substring = true)).performClick()
        compose.await(5_000) { rc.selected != null }
        compose.waitForIdle()
        compose.onNodeWithText("Hope").assertIsDisplayed()
        compose.onNode(hasText("Commentary") and hasAnyAncestor(hasTestTag("versePanel"))).assertIsDisplayed()
        page("verse-panel-$name")
        // Not a takeover: the header still works while the panel is up.
        compose.onNodeWithContentDescription("Close").performClick()
        compose.waitForIdle()
        assertTrue(compose.onAllNodesWithText("Commentary").fetchSemanticsNodes().isEmpty())
    }

    @Test fun panelLight() = panel(BibleyLook.LIGHT, "light")
    @Test fun panelDark() = panel(BibleyLook.DARK, "dark")

    /** A verse tapped at the foot of the page moves up above the panel. */
    @Test fun aLowVerseScrollsAboveThePanel() {
        val rc = show(BibleyLook.DARK, 18, 119)
        // The first line of text found from the foot of the page upwards.
        var y = 0.92f
        while (rc.selected == null && y > 0.75f) {
            compose.onRoot().performTouchInput { click(androidx.compose.ui.geometry.Offset(width * 0.4f, height * y)) }
            compose.waitForIdle()
            y -= 0.015f
        }
        assertTrue(rc.selected != null)
        compose.await(5_000) { rc.scrollY > 0 }
        compose.waitForIdle()
        page("verse-panel-low")
    }
}
