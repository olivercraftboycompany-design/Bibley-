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
import kotlinx.coroutines.launch
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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
        var quotaKey: String? = null
        var paused = false
        fun eval(js: String, done: (String?) -> Unit) {
            scripts += js
            if (paused) { done(null); return }
            if (js == WebStorageBridge.INSTALL_AND_SNAPSHOT_JS) {
                done(JSONObject.quote(snapshotJson()))
                return
            }
            val key = Regex("""localStorage\.getItem\(("(?:[^"\\]|\\.)*")\)""").find(js)?.groupValues?.get(1)?.let(::unquote)
            if (key == null) { done(null); return }
            if (!js.contains("bibley-native-store")) {
                done("[" + (storage[key]?.let(JSONObject::quote) ?: "null") + "]")
                return
            }
            if (key == quotaKey) { done("\"failed\""); return }
            val expected = (storage[key]?.let(JSONObject::quote) ?: "null")
            if (!js.contains("!==$expected)return 'changed'")) { done("\"changed\""); return }
            val set = Regex("""localStorage\.setItem\(("(?:[^"\\]|\\.)*"),("(?:[^"\\]|\\.)*")\)""").find(js)
            if (set != null) storage[key] = unquote(set.groupValues[2]) else storage.remove(key)
            done("\"ok\"")
        }
        private fun unquote(s: String) = JSONObject("{\"v\":$s}").getString("v")
        fun snapshotJson() = JSONObject(storage as Map<*, *>).toString()
    }

    @Test fun importsReadsWritesBackAndLosesNothing() = runBlocking {
        val db = Room.inMemoryDatabaseBuilder(ctx, BibleyDatabase::class.java).allowMainThreadQueries().build()
        val settings = NativeSettings(ctx)
        val kv = RoomKvStore(db.kv(), settings)
        val page = FakePage(linkedMapOf(
            WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","text":"For God so loved","bookIdx":42,"chapter":3,"verseNum":16,"note":"keep me"}}""",
            WebKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1}""",
            "bibley_memverses_v1" to """[{"ref":"Psalm 23:1","ease":2.5}]""",
            "bibley_settings_v2" to """{"theme":"dark","fontSize":19}""",
        ))
        val before = HashMap(page.storage)
        val bridge = WebStorageBridge(kv, settings, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined), page::eval, clock = { 42L })

        // 1. One-time import (the page returns its snapshot after load).
        bridge.sync().join()
        waitFor { kv.get("bibley_settings_v2") != null && settings.webImportedAt.first() == 42L }
        before.forEach { (k, v) -> assertEquals("imported $k", v, kv.get(k)) }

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
        bridge.sync().join()
        waitFor { kv.get(WebKeys.VERSION_A) == "bsb" }
        assertEquals("green", JSONObject(kv.get(WebKeys.HIGHLIGHTS)!!).getJSONObject("John-3-17").getString("color"))
        db.close()
    }

    @Test fun noNativeEditBeforeFirstImport() = runBlocking {
        withBridge { kv, page, bridge ->
            val highlights = HighlightsRepository(kv)
            val edit = launch { highlights.set(42, 3, 17, "green", "New", now = 9) }
            delay(100)
            assertFalse("an edit must wait until it can read the imported data", edit.isCompleted)
            bridge.sync().join()
            edit.join()
            bridge.pushPending()
            assertTrue(JSONObject(page.storage.getValue(WebKeys.HIGHLIGHTS)).has("John-3-16"))
            assertTrue(JSONObject(page.storage.getValue(WebKeys.HIGHLIGHTS)).has("John-3-17"))
        }
    }

    @Test fun nativePushKeepsAWebPullThatHasNotReachedRoomYet() = runBlocking {
        withBridge { kv, page, bridge ->
            bridge.sync().join()
            waitFor { kv.get(WebKeys.HIGHLIGHTS) != null }
            page.paused = true
            HighlightsRepository(kv).set(42, 3, 17, "green", "New", now = 9)
            val key = WebKeys.HIGHLIGHTS
            // The hidden page applies Cloud Sync before its debounced mirror snapshot reaches Android.
            page.storage[key] = JSONObject(page.storage.getValue(key)).put("John-3-18", JSONObject("{\"color\":\"blue\",\"future\":1}")).toString()
            page.paused = false
            bridge.pushPending()
            val written = JSONObject(page.storage.getValue(key))
            assertEquals(1, written.getJSONObject("John-3-18").getInt("future"))
            assertTrue(written.has("John-3-17"))
            assertTrue(JSONObject(kv.get(key)!!).has("John-3-18"))
        }
    }

    @Test fun nativeWriteIsFlushedWithoutNavigation() = runBlocking {
        withBridge { kv, page, bridge ->
            bridge.sync().join()
            waitFor { kv.get(WebKeys.HIGHLIGHTS) != null }
            kv.put(WebKeys.VERSION_A, "bsb")
            waitFor { page.storage[WebKeys.VERSION_A] == "bsb" }
        }
    }

    @Test fun emptySnapshotRestoresHighlightsWithoutRestoringAnOldAccount() = runBlocking {
        withBridge { kv, page, bridge ->
            page.storage[WebKeys.ACCOUNT] = "old account"
            bridge.sync().join()
            waitFor { kv.get(WebKeys.ACCOUNT) != null }
            page.storage.clear()
            bridge.sync().join()
            waitFor { page.storage[WebKeys.HIGHLIGHTS] != null }
            assertEquals(null, page.storage[WebKeys.ACCOUNT])
            assertEquals(null, kv.get(WebKeys.ACCOUNT))
        }
    }

    @Test fun quotaErrorDoesNotKeepAnIndependentKeyDirty() = runBlocking {
        withBridge { kv, page, bridge ->
            bridge.sync().join()
            waitFor { kv.get(WebKeys.HIGHLIGHTS) != null }
            page.quotaKey = WebKeys.HIGHLIGHTS
            HighlightsRepository(kv).set(42, 3, 17, "green", "New", now = 9)
            kv.put(WebKeys.VERSION_A, "bsb")
            bridge.pushPending()
            assertEquals("bsb", page.storage[WebKeys.VERSION_A])
            assertEquals(listOf(WebKeys.HIGHLIGHTS), kv.pending().map { it.key })
        }
    }

    private suspend fun withBridge(block: suspend (RoomKvStore, FakePage, WebStorageBridge) -> Unit) {
        val db = Room.inMemoryDatabaseBuilder(ctx, BibleyDatabase::class.java).allowMainThreadQueries().build()
        val settings = NativeSettings(ctx)
        val kv = RoomKvStore(db.kv(), settings)
        val page = FakePage(linkedMapOf(WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow"}}"""))
        val job = SupervisorJob()
        val bridge = WebStorageBridge(kv, settings, CoroutineScope(job + Dispatchers.Unconfined), page::eval)
        try { block(kv, page, bridge) } finally { job.cancel(); db.close() }
    }

    private suspend fun waitFor(cond: suspend () -> Boolean) {
        repeat(100) { if (cond()) return; delay(20) }
        throw AssertionError("timed out")
    }
}
