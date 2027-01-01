package com.bibley.feature.reader

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import com.bibley.core.bible.BibleFileCache
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.BundledBibles
import com.bibley.core.bible.Manuscripts
import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.network.Http
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Reader and Compare bug fixes: manuscripts, tapped pane, verse jumps. */
@OptIn(ExperimentalRoborazziApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ReaderGapsTest {
    @get:Rule val compose = createComposeRule()

    private val nav = RecordingNav()
    private lateinit var rc: ReaderController

    /** The manuscript files come from the repo root, standing in for the site. */
    private val site = object : Http {
        override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray =
            if (url.startsWith(BibleRepository.SITE)) File(repoRoot, url.removePrefix(BibleRepository.SITE)).readBytes() else throw java.io.IOException("offline test")
        override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String =
            throw java.io.IOException("offline test")
    }

    private fun open(look: BibleyLook, versionB: String = "bsb") {
        val kv = InMemoryKvStore(mapOf(
            WebKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv"}""",
            WebKeys.VERSION_A to "kjv", WebKeys.VERSION_B to versionB,
        ))
        val bible = BibleRepository(site, BundledBibles { File(repoRoot, "bibles/$it.json.gz").takeIf { f -> f.isFile }?.readBytes() },
            object : BibleFileCache { override fun read(id: String): ByteArray? = null; override fun write(id: String, bytes: ByteArray) {} })
        rc = ReaderController(CoroutineScope(SupervisorJob() + Dispatchers.Main), bible, testExtras(), kv,
            HighlightsRepository(kv), BookmarksRepository(kv), ReadingPositionRepository(kv), clock = { 0L })
        compose.setContent { BibleyTheme(look) { ReaderScreen(rc, nav) } }
        rc.start()
        ready()
    }

    private fun ready() {
        compose.await { rc.paneA !is Pane.Loading && (!rc.compare || rc.paneB !is Pane.Loading) }
        compose.waitForIdle()
    }

    private fun shot(name: String) = captureScreenRoboImage(File(repoRoot, "android/build/shots/$name.png").path)

    private fun hebrewShot(look: BibleyLook, name: String) {
        open(look, versionB = Manuscripts.HEBREW)
        compose.runOnIdle { rc.go(0, 1); rc.toggleCompare() }
        ready()
        val pane = rc.paneB as Pane.Ready
        assertEquals(7225, pane.words[1]!![0].strong)
        compose.onNodeWithText("Tap a word for its full dictionary entry.").assertExists()
        shot(name)
    }

    @Test fun hebrewBesideKjvLight() = hebrewShot(BibleyLook.LIGHT, "reader-hebrew-light")
    @Test fun hebrewBesideKjvDark() = hebrewShot(BibleyLook.DARK, "reader-hebrew-dark")

    @Test fun versesInTheSecondTranslationUseItsTextAndVersion() {
        open(BibleyLook.LIGHT)
        compose.runOnIdle { rc.toggleCompare() }
        ready()
        compose.runOnIdle { rc.select(16, inB = true) }
        assertEquals("bsb", rc.selectedVersion)
        assertTrue(rc.verseText(16) != (rc.paneA as Pane.Ready).chapter.verses[15].text)
        assertTrue(webVerseScript(42, 3, 16, "bsb").contains("s.value='bsb'"))
    }

    @Test fun routeArgumentsJumpToTheVerseOnce() {
        open(BibleyLook.LIGHT)
        val args = mapOf("bookIdx" to "18", "chapter" to "119", "verse" to "105")
        compose.runOnIdle { rc.open(args) }
        ready()
        assertEquals(18 to 119, rc.bookIdx to rc.chapter)
        compose.await { rc.focusVerse == null }
        assertTrue(rc.scrollY > 0)
        shot("reader-jump-psalm119-light")
        compose.runOnIdle { rc.go(0, 1) }
        ready()
        compose.runOnIdle { rc.open(args) } // the same screen coming back must not jump again
        assertEquals(0 to 1, rc.bookIdx to rc.chapter)
    }
}
