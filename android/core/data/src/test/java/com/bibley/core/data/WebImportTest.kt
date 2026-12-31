package com.bibley.core.data

import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Existing users' data: a localStorage snapshot from the WebView is imported into Room through the same bridge the
 * app uses, native screens read it, native writes go back into localStorage, and nothing else changes.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class WebImportTest {
    private val ctx = ApplicationProvider.getApplicationContext<android.content.Context>()

    /** Plays the WebView: holds a localStorage and runs the bridge's push scripts against it. */
    private class FakePage(val storage: MutableMap<String, String>) {
        val scripts = ArrayList<String>()
        fun eval(js: String, done: (String?) -> Unit) {
            scripts += js
            Regex("""localStorage\.setItem\(("(?:[^"\\]|\\.)*"),("(?:[^"\\]|\\.)*")\)""").findAll(js).forEach {
                storage[unquote(it.groupValues[1])] = unquote(it.groupValues[2])
            }
            done(if (js.contains("bibley-native-store")) "\"ok\"" else null)
        }
        private fun unquote(s: String) = JSONObject("{\"v\":$s}").getString("v")
        fun snapshotJson() = JSONObject(storage as Map<*, *>).toString()
    }

    @Test fun importsReadsWritesBackAndLosesNothing() = runBlocking {
        val db = Room.inMemoryDatabaseBuilder(ctx, BibleyDatabase::class.java).allowMainThreadQueries().build()
        val kv = RoomKvStore(db.kv())
        val settings = NativeSettings(ctx)
        val page = FakePage(linkedMapOf(
            WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","text":"For God so loved","bookIdx":42,"chapter":3,"verseNum":16,"note":"keep me"}}""",
            WebKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1}""",
            "bibley_memverses_v1" to """[{"ref":"Psalm 23:1","ease":2.5}]""",
            "bibley_settings_v2" to """{"theme":"dark","fontSize":19}""",
        ))
        val before = HashMap(page.storage)
        val bridge = WebStorageBridge(kv, settings, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined), page::eval, clock = { 42L })

        // 1. One-time import (the page calls snapshot() after load).
        bridge.snapshot(page.snapshotJson(), complete = true)
        waitFor { kv.get("bibley_settings_v2") != null }
        before.forEach { (k, v) -> assertEquals("imported $k", v, kv.get(k)) }
        assertEquals(42L, settings.webImportedAt.first())

        // 2. Native screens read the same data.
        val hl = HighlightsRepository(kv)
        assertEquals("yellow", hl.all()["John-3-16"]!!.color)
        assertEquals(42, ReadingPositionRepository(kv).get()!!.bookIdx)

        // 3. A native write reaches the page's localStorage; the web's own fields stay.
        hl.set(42, 3, 17, "green", "For God sent not", now = 9)
        bridge.pushPending()
        val webHl = JSONObject(page.storage[WebKeys.HIGHLIGHTS]!!)
        assertEquals("green", webHl.getJSONObject("John-3-17").getString("color"))
        assertEquals("keep me", webHl.getJSONObject("John-3-16").getString("note"))
        assertTrue(kv.pending().isEmpty())

        // 4. Every other key is byte-for-byte what the web had.
        before.filterKeys { it != WebKeys.HIGHLIGHTS }.forEach { (k, v) -> assertEquals(k, v, page.storage[k]) }

        // 5. A later web change comes back to native.
        page.storage[WebKeys.VERSION_A] = "bsb"
        bridge.snapshot(page.snapshotJson(), complete = true)
        waitFor { kv.get(WebKeys.VERSION_A) == "bsb" }
        assertEquals("green", JSONObject(kv.get(WebKeys.HIGHLIGHTS)!!).getJSONObject("John-3-17").getString("color"))
        db.close()
    }

    private suspend fun waitFor(cond: suspend () -> Boolean) {
        repeat(100) { if (cond()) return; delay(20) }
        throw AssertionError("timed out")
    }
}
