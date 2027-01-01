package com.bibley.feature.scroll

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.performClick
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.scroll.ui.LikedScreen
import com.bibley.feature.scroll.ui.ScrollScreen
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import kotlin.random.Random

private class RecordingNavigator : Navigator {
    val opened = mutableListOf<Pair<String, Map<String, String>>>()
    val web = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route to args }
    override fun openWeb(script: String) { web += script }
    override fun back(): Boolean = true
}

/** Screens on the web's data, light + dark at 411 dp; PNGs land in build/reports/tests/roborazzi. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [34])
class ScrollScreensTest {
    @get:Rule val compose = createComposeRule()

    private val likes = """{"John-3-16":{"ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"text":"For God so loved the world, that he gave his only begotten Son.","version":"kjv","added":2},"Psalm-23-1":{"ref":"Psalm 23:1","bookIdx":18,"chapter":23,"verseNum":1,"text":"The LORD is my shepherd; I shall not want.","version":"kjv","added":1}}"""

    private fun shot(name: String) = compose.onAllNodes(isRoot()).onLast().captureRoboImage("build/reports/tests/roborazzi/$name.png")

    private fun show(look: BibleyLook, content: @Composable () -> Unit) = compose.setContent {
        BibleyTheme(look) { Box(Modifier.fillMaxSize().background(Bibley.colors.background)) { content() } }
    }

    private fun controller(kv: InMemoryKvStore): ScrollController {
        val wisdom = Passage.parseList(File("src/main/assets/scroll/wisdom.json").readText())
        val feed = ScrollFeed(wisdom, { 20818L }, { _, _, _ -> (1..180).map { it to "Verse $it of the chapter." } }, Random(1))
        return ScrollController(feed, ScrollStore(kv) { 5 }, ReadingPositionRepository(kv), CoroutineScope(Dispatchers.Unconfined), { it.uppercase() })
    }

    @Test fun scrollLight() { show(BibleyLook.LIGHT) { ScrollScreen(RecordingNavigator(), controller(InMemoryKvStore())) }; compose.waitForIdle(); shot("scroll_light") }

    @Test fun scrollDarkLikeSaveAndExplain() {
        val kv = InMemoryKvStore()
        val nav = RecordingNavigator()
        val c = controller(kv)
        show(BibleyLook.DARK) { ScrollScreen(nav, c) }
        compose.waitForIdle()
        val key = c.cards[0].item!!.key
        compose.onNodeWithContentDescription("Like").performClick()
        compose.onNodeWithContentDescription("Bookmark").performClick()
        compose.waitForIdle()
        shot("scroll_dark")
        assertTrue(kv.dump().getValue(WebKeys.LIKES).contains(key))
        assertTrue(kv.dump().getValue(WebKeys.VERSE_BOOKMARKS).contains(key))
        compose.onNodeWithContentDescription("Explain").performClick()
        assertTrue(nav.web.single().contains("BibleyVerseAI"))
        compose.onNodeWithContentDescription("Liked verses").performClick()
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Close").assertExists()
        assertTrue(nav.opened.isEmpty())
    }

    @Test fun likedChipDark() {
        show(BibleyLook.DARK) { ScrollScreen(RecordingNavigator(), controller(InMemoryKvStore(mapOf(WebKeys.LIKES to likes)))) }
        compose.waitForIdle()
        compose.onNodeWithTag("chip-LIKED").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("John 3:16").assertExists()
        shot("scroll_liked_chip_dark")
    }

    @Test fun likedLightOpensReaderAndRemoves() {
        val kv = InMemoryKvStore(mapOf(WebKeys.LIKES to likes))
        val nav = RecordingNavigator()
        show(BibleyLook.LIGHT) { LikedScreen(nav, controller(kv)) }
        compose.waitForIdle()
        shot("liked_light")
        compose.onNodeWithText("John 3:16").performClick()
        compose.waitForIdle()
        assertEquals(Routes.READER, nav.opened.single().first)
        compose.onNodeWithContentDescription("Remove Psalm 23:1").performClick()
        compose.waitForIdle()
        assertTrue("Psalm-23-1" !in kv.dump().getValue(WebKeys.LIKES))
    }

    @Test fun likedDark() { show(BibleyLook.DARK) { LikedScreen(RecordingNavigator(), controller(InMemoryKvStore(mapOf(WebKeys.LIKES to likes)))) }; compose.waitForIdle(); shot("liked_dark") }

    @Test fun likedEmptyDark() { show(BibleyLook.DARK) { LikedScreen(RecordingNavigator(), controller(InMemoryKvStore())) }; compose.waitForIdle(); shot("liked_empty_dark") }
}
