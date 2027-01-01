package com.bibley.feature.reader

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.NowReading
import com.bibley.core.ui.nav.Playback
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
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

/** Reading progress the web's way, and scrolling to jumped-to and read-aloud verses. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ReadingProgressTest {
    @get:Rule val compose = createComposeRule()

    private var now = 1_798_740_000_000L
    private val today get() = localDay(now)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private fun controller(kv: InMemoryKvStore, session: ReaderSession = ReaderSession()) = ReaderController(
        scope, testBible(), testExtras(), kv, HighlightsRepository(kv), BookmarksRepository(kv), ReadingPositionRepository(kv),
        clock = { now }, session = session,
    )

    private fun position(book: Int, chapter: Int, extra: String = "") =
        """{"bookIdx":$book,"chapter":$chapter,"version":"kjv"$extra}"""

    private fun show(rc: ReaderController, look: BibleyLook = BibleyLook.LIGHT) {
        compose.setContent { BibleyTheme(look) { ReaderScreen(rc, RecordingNav()) } }
        rc.start()
        compose.await { rc.paneA is Pane.Ready }
        compose.waitForIdle()
    }

    private fun shot(name: String) = compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)

    @Test fun markAndUnmarkWriteTheWebsKeys() = runBlocking {
        val kv = InMemoryKvStore(mapOf(
            "bibley_read_v1" to """{"John-1":"2026-01-02"}""",
            "bibley_activity_v1" to """["2026-01-02"]""",
            "bibley_progress_v1" to """{"v":1,"c":{"Psalms-117":1},"x":{},"g":{"mine":["Psalms-117"]},"t":5,"later":true}""",
        ))
        val log = ReadingLog(kv) { now }
        assertEquals(DoneState(false, "Counts toward your reading streak"), log.state(0, 1))
        assertEquals("Chapter read ✓ · 1-day streak", log.toggle(0, 1))
        assertEquals("""{"John-1":"2026-01-02","Genesis-1":"$today"}""", kv.get("bibley_read_v1"))
        assertEquals("""["2026-01-02","$today"]""", kv.get("bibley_activity_v1"))
        assertEquals(DoneState(true, "Tap again to un-mark"), log.state(0, 1))

        // Read through a Progress group only: un-marking excludes it from the group and keeps fields it does not know.
        assertTrue(log.isRead(18, 117))
        assertNull(log.toggle(18, 117))
        assertEquals("""{"v":1,"c":{},"x":{"Psalms-117":1},"g":{"mine":["Psalms-117"]},"t":$now,"later":true}""", kv.get("bibley_progress_v1"))
        assertEquals(false, log.isRead(18, 117))

        assertNull(log.toggle(0, 1))
        assertEquals("""{"John-1":"2026-01-02"}""", kv.get("bibley_read_v1"))
        assertEquals("un-marking keeps the day", """["2026-01-02","$today"]""", kv.get("bibley_activity_v1"))
    }

    @Test fun readingTimeGoesIntoTheDayLog() = runBlocking {
        val day = today
        val kv = InMemoryKvStore(mapOf(
            "bibley_recap_device_v1" to "dweb12345",
            "bibley_daylog_v1" to """{"v":1,"d":{"$day":{"other":{"s":60,"o":["John-1"]},"dweb12345":{"s":10,"o":["John-2"],"im":2}}}}""",
        ))
        val log = DayLog(kv) { now }
        log.chapter(42, 3)
        suspend fun run(seconds: Int) = repeat(seconds / 5) { now += 5000; log.tick() }
        run(25)
        assertTrue("not opened before 30 s", "John-3" !in kv.get("bibley_daylog_v1")!!)
        run(5)
        assertTrue("John-3" in kv.get("bibley_daylog_v1")!!)
        // Untouched for two minutes: counting stops (ticks up to 115 s after the last touch), then flushes at 120 s.
        log.poke()
        run(600)
        log.flush()
        assertEquals("""{"v":1,"d":{"$day":{"other":{"s":60,"o":["John-1"]},"dweb12345":{"s":155,"o":["John-2","John-3"],"im":2}}}}""", kv.get("bibley_daylog_v1"))
    }

    @Test fun aNewPhoneGetsADeviceIdTheWebAccepts() = runBlocking {
        val kv = InMemoryKvStore()
        val log = DayLog(kv) { now }
        repeat(25) { now += 5000; log.poke(); log.tick() }
        val id = kv.get("bibley_recap_device_v1")!!
        assertTrue(id, Regex("^[a-z0-9]{4,24}$").matches(id))
        assertTrue(kv.get("bibley_daylog_v1")!!.contains(""""$id":{"s":120"""))
    }

    private fun markButton(look: BibleyLook, name: String) {
        val kv = InMemoryKvStore(mapOf(WebKeys.LAST_POSITION to position(18, 117)))
        show(controller(kv), look)
        compose.onNodeWithText("✓ Mark chapter read").assertIsDisplayed()
        compose.onNodeWithText("Counts toward your reading streak").assertIsDisplayed()
        shot("reader-mark-$name")
        compose.onNodeWithText("✓ Mark chapter read").performClick()
        compose.await { runBlocking { kv.get("bibley_read_v1") }?.contains("Psalms-117") == true }
        compose.await { compose.onNodeWithText("Tap again to un-mark", useUnmergedTree = true).let { runCatching { it.assertIsDisplayed() }.isSuccess } }
        compose.onNodeWithText("Chapter read ✓ · 1-day streak").assertIsDisplayed()
        shot("reader-marked-$name")
    }

    @Test fun markButtonLight() = markButton(BibleyLook.LIGHT, "light")
    @Test fun markButtonDark() = markButton(BibleyLook.DARK, "dark")

    /** Today's "Read chapter" saves a verse and opens the reader, which has already been on that chapter. */
    private fun jump(look: BibleyLook, name: String) {
        val kv = InMemoryKvStore(mapOf(WebKeys.LAST_POSITION to position(18, 119, ""","t":1""")))
        val session = ReaderSession()
        session.seenAt = 1
        session.place = ReaderSession.Place(18, 119, 0)
        runBlocking { ReadingPositionRepository(kv).save(18, 119, "kjv", 50, 2) }
        val rc = controller(kv, session)
        show(rc, look)
        compose.await { rc.scrollY > 0 }
        compose.waitForIdle()
        assertTrue(rc.flash == setOf(50) || rc.flash.isEmpty())
        shot("reader-jump-$name")
    }

    @Test fun jumpToVerseLight() = jump(BibleyLook.LIGHT, "light")
    @Test fun jumpToVerseDark() = jump(BibleyLook.DARK, "dark")

    @Test fun comingBackWithoutAJumpKeepsThePlace() {
        val kv = InMemoryKvStore(mapOf(WebKeys.LAST_POSITION to position(18, 119, ""","t":2,"verse":50""")))
        val session = ReaderSession()
        session.seenAt = 2
        session.place = ReaderSession.Place(18, 119, 300)
        val rc = controller(kv, session)
        show(rc)
        compose.await { rc.scrollY == 300 }
        assertNull(rc.focusVerse)
    }

    private fun follow(look: BibleyLook, name: String) {
        val rc = controller(InMemoryKvStore(mapOf(WebKeys.LAST_POSITION to position(18, 119))))
        show(rc, look)
        try {
            Playback.publish(NowReading("kjv", 18, 119, 60, true))
            compose.await { rc.scrollY > 0 }
            compose.waitForIdle()
            val at60 = rc.scrollY
            shot("reader-follow-$name")
            Playback.publish(NowReading("kjv", 18, 119, 120, true))
            compose.await { rc.scrollY > at60 }
            compose.waitForIdle()
            Playback.publish(NowReading("kjv", 18, 119, 1, true))
            compose.await { rc.scrollY < at60 }
        } finally {
            Playback.publish(null)
        }
    }

    @Test fun readAloudFollowsLight() = follow(BibleyLook.LIGHT, "light")
    @Test fun readAloudFollowsDark() = follow(BibleyLook.DARK, "dark")
}
