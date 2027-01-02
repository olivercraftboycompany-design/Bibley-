package com.bibley.feature.reader

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyBottomBar
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.ListenPill
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.PlaybackUi
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The native reader at phone width (411 dp), light and dark, on the real bundled KJV and the web's data files. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ReaderScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private fun controller(position: String, version: String): ReaderController {
        val kv = InMemoryKvStore(mapOf(
            WebKeys.LAST_POSITION to position,
            WebKeys.VERSION_A to version,
            WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","bookIdx":42,"chapter":3,"verseNum":16},"John-3-17":{"color":"blue","bookIdx":42,"chapter":3,"verseNum":17}}""",
            WebKeys.BOOKMARKS to """[{"bookIdx":42,"chapter":3}]""",
        ))
        return testController(CoroutineScope(SupervisorJob() + Dispatchers.Main), kv)
    }

    private fun shot(name: String, look: BibleyLook, position: String, version: String) {
        val rc = controller(position, version)
        compose.setContent { BibleyTheme(look) { ReaderScreen(rc, RecordingNav()) } }
        rc.start()
        compose.await(20_000) { rc.paneA !is Pane.Loading }
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }

    /** The whole page as on the phone (reader, speaker button, dock), at the size the website was captured. */
    private fun page(name: String, look: BibleyLook, position: String, tap: Int? = null) {
        Playback.ui = object : PlaybackUi {
            @Composable override fun ListenButton(version: String, bookIdx: Int, chapter: Int, modifier: Modifier) = ListenPill({}, modifier)
            @Composable override fun Bar(nav: Navigator) {}
        }
        try {
            val rc = testController(CoroutineScope(SupervisorJob() + Dispatchers.Main), InMemoryKvStore(mapOf(WebKeys.LAST_POSITION to position, WebKeys.VERSION_A to "web")))
            compose.setContent {
                BibleyTheme(look) {
                    Column(Modifier.fillMaxSize()) {
                        Box(Modifier.weight(1f)) { ReaderScreen(rc, RecordingNav()) }
                        BibleyBottomBar(selected = null, onSelect = {})
                    }
                }
            }
            rc.start()
            compose.await(20_000) { rc.paneA !is Pane.Loading }
            compose.waitForIdle()
            if (tap != null) { rc.select(tap, false); compose.waitForIdle() }
            compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
        } finally {
            Playback.ui = null
        }
    }

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webGenesisDark() = page("web-match-genesis-dark", BibleyLook.DARK, """{"bookIdx":0,"chapter":1,"version":"web"}""")

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webJohnDark() = page("web-match-john3-dark", BibleyLook.DARK, """{"bookIdx":42,"chapter":3,"version":"web"}""")

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webGenesisLight() = page("web-match-genesis-light", BibleyLook.LIGHT, """{"bookIdx":0,"chapter":1,"version":"web"}""")

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webVerseDark() = page("web-match-verse-dark", BibleyLook.DARK, """{"bookIdx":42,"chapter":3,"version":"web"}""", tap = 4)

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webBooksDark() = books("web-match-books-dark", null)

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webChaptersDark() = books("web-match-chapters-dark", "Exodus")

    @OptIn(com.github.takahirom.roborazzi.ExperimentalRoborazziApi::class)
    /** The Books drawer over Genesis 1, then optionally one book's chapters. The drawer is a window, so the screen is captured. */
    private fun books(name: String, book: String?, menu: Boolean = false) {
        val kv = InMemoryKvStore(mapOf(
            WebKeys.LAST_POSITION to """{"bookIdx":0,"chapter":1,"version":"web"}""", WebKeys.VERSION_A to "web",
        ))
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
        try {
            val rc = testController(scope, kv)
            compose.setContent {
                BibleyTheme(BibleyLook.DARK) {
                    Column(Modifier.fillMaxSize()) {
                        Box(Modifier.weight(1f)) { ReaderScreen(rc, RecordingNav()) }
                        BibleyBottomBar(selected = null, onSelect = {})
                    }
                }
            }
            rc.start()
            compose.await { rc.paneA is Pane.Ready }
            compose.waitForIdle()
            compose.onNodeWithContentDescription(if (menu) "More options" else "Books").performClick()
            compose.waitForIdle()
            compose.onNodeWithText(if (menu) "Scroll verses" else "Reading Genesis 1").assertIsDisplayed()
            if (book != null) { compose.onNodeWithText(book).performClick(); compose.waitForIdle() }
            captureScreenRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
        } finally {
            scope.cancel()
        }
    }

    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webMenuDark() = books("web-match-menu-dark", null, menu = true)

    @Test fun johnLight() = shot("reader-john3-kjv-light", BibleyLook.LIGHT, """{"bookIdx":42,"chapter":3,"version":"kjv"}""", "kjv")
    @Test fun johnDark() = shot("reader-john3-kjv-dark", BibleyLook.DARK, """{"bookIdx":42,"chapter":3,"version":"kjv"}""", "kjv")
    @Test fun psalmSepiaBsb() = shot("reader-psalm23-bsb-sepia", BibleyLook.SEPIA, """{"bookIdx":18,"chapter":23,"version":"bsb"}""", "bsb")
    @Test fun matthewRedLetterDark() = shot("reader-matthew5-web-dark", BibleyLook.DARK, """{"bookIdx":39,"chapter":5,"version":"web"}""", "web")
}
