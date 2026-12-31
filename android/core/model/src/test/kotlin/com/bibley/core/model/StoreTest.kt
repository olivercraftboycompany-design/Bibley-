package com.bibley.core.model

import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.KvEntry
import com.bibley.core.model.store.MirrorMerge
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.model.store.verseKey
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class StoreTest {
    /** A real-looking localStorage dump from the web app (fields as bibley-app.js / bibley-features.js write them). */
    private val webDump = mapOf(
        WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","text":"For God so loved the world","ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"bookName":"John","added":1735000000000,"futureField":{"x":1}}}""",
        WebKeys.BOOKMARKS to """[{"bookIdx":18,"chapter":23,"bookName":"Psalm","added":1735000000001}]""",
        WebKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1735000000002,"verse":16}""",
        "bibley_notebook_v1" to """{"books":[{"id":"a","title":"My notes"}]}""",
        "bible_search_index_v1" to "{}",
        "unrelated_key" to "x",
    )

    @Test fun verseKeysMatchTheWeb() {
        assertEquals("Genesis-1-1", verseKey(0, 1, 1))
        assertEquals("Song of Solomon-2-4", verseKey(21, 2, 4))
        assertEquals("Psalms-23-1", verseKey(18, 23, 1))
        assertEquals(66, Books.all.size)
        assertEquals(1189, Books.totalChapters)
        assertEquals(61, Books.indexOf("1 John"))
        assertEquals(61, Books.indexOf("First John"))
        assertEquals(18, Books.indexOf("Ps"))
    }

    @Test fun importKeepsEveryBibleyKeyAndSkipsCaches() = runTest {
        val kv = InMemoryKvStore()
        kv.applyWebSnapshot(webDump, complete = true)
        assertEquals(webDump[WebKeys.HIGHLIGHTS], kv.get(WebKeys.HIGHLIGHTS))
        assertEquals(webDump["bibley_notebook_v1"], kv.get("bibley_notebook_v1"))
        assertEquals(null, kv.get("bible_search_index_v1"))
        assertEquals(null, kv.get("unrelated_key"))
        assertTrue(kv.pending().isEmpty())
    }

    @Test fun nativeWritesKeepUnknownFieldsAndOtherEntries() = runTest {
        val kv = InMemoryKvStore()
        kv.applyWebSnapshot(webDump, complete = true)
        val hl = HighlightsRepository(kv)
        assertEquals("yellow", hl.all()["John-3-16"]!!.color)
        hl.set(0, 1, 1, "blue", "In the beginning", now = 5)
        val after = hl.all()
        assertEquals("yellow", after["John-3-16"]!!.color)
        assertTrue("unknown web fields survive a native write", after["John-3-16"]!!.raw.containsKey("futureField"))
        assertEquals("blue", after["Genesis-1-1"]!!.color)
        assertEquals(listOf(WebKeys.HIGHLIGHTS), kv.pending().map { it.key })

        val bm = BookmarksRepository(kv)
        assertTrue(bm.toggle(42, 3, now = 6))
        assertEquals(listOf(18 to 23, 42 to 3), bm.all().map { it.bookIdx to it.chapter })
    }

    @Test fun positionFollowsTheWebRule() = runTest {
        val kv = InMemoryKvStore(webDump)
        val pos = ReadingPositionRepository(kv)
        assertEquals(16, pos.get()!!.verse)
        pos.save(42, 3, "kjv", null, now = 7)
        assertEquals("same chapter keeps the verse", 16, pos.get()!!.verse)
        pos.save(42, 4, "kjv", null, now = 8)
        assertEquals("new chapter drops it", null, pos.get()!!.verse)
    }

    @Test fun unpushedNativeChangeWinsOverAnOlderWebSnapshot() {
        val cur = mapOf(WebKeys.HIGHLIGHTS to KvEntry(WebKeys.HIGHLIGHTS, "native", 3, dirty = true),
            WebKeys.BOOKMARKS to KvEntry(WebKeys.BOOKMARKS, "[]", 1, dirty = false),
            WebKeys.VERSION_A to KvEntry(WebKeys.VERSION_A, "kjv", 1, dirty = false))
        val plan = MirrorMerge.plan(cur, mapOf(WebKeys.HIGHLIGHTS to "web", WebKeys.BOOKMARKS to "[1]"), complete = true)
        assertEquals(listOf(MirrorMerge.Change.Set(WebKeys.BOOKMARKS, "[1]"), MirrorMerge.Change.Remove(WebKeys.VERSION_A)), plan)
    }

    @Test fun pushedChangesAreCleanAndTheWebMayThenChangeThem() = runTest {
        val kv = InMemoryKvStore(webDump)
        kv.put(WebKeys.VERSION_A, "bsb")
        kv.pending().forEach { kv.markPushed(it) }
        kv.applyWebSnapshot(mapOf(WebKeys.VERSION_A to "web"), complete = false)
        assertEquals("web", kv.get(WebKeys.VERSION_A))
    }
}
