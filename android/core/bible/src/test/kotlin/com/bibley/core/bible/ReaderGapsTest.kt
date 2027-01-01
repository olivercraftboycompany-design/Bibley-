package com.bibley.core.bible

import com.bibley.core.model.Chapter
import com.bibley.core.model.Verse
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.network.Http
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ReaderGapsTest {
    private val root = File("../../..")

    @Test fun historyWorksLikeABrowser() {
        val h = ChapterHistory()
        h.note(0, 1, 0); h.note(0, 2, 120); h.note(0, 2, 999); h.note(42, 3, 40)
        assertEquals(3, h.size)
        assertEquals(2, h.go(-1, 7)!!.chapter)
        assertEquals(40, h.current!!.y)
        assertEquals(120, h.go(-1, 0)!!.y)
        assertNull(h.go(-1, 0))
        assertEquals(2, h.go(1, 0)!!.chapter)
        h.note(18, 23, 0) // somewhere new drops the forward list
        assertNull(h.forward)
        assertEquals(3, h.size)
        repeat(150) { h.note(18, it + 1, 0) }
        assertEquals(ChapterHistory.MAX, h.size)
        assertEquals(ChapterHistory.MAX - 1, h.index)
    }

    private fun verses(vararg t: String) = t.mapIndexed { i, s -> Verse(i + 1, s) }

    @Test fun diffIgnoresCasePunctuationAccentsAndMarksRuns() {
        val a = verses("The LORD\u2019s caf\u00e9, is here.", "For God so loved the world")
        val b = verses("the Lord's cafe is here", "For God loved this whole world")
        val d = WordDiff.chapters(a, b)
        assertTrue(d.a[1]!!.ranges.isEmpty() && d.b[1]!!.ranges.isEmpty())
        assertEquals(listOf("so", "the"), d.a[2]!!.ranges.map { a[1].text.substring(it) })
        assertEquals(listOf("this whole"), d.b[2]!!.ranges.map { b[1].text.substring(it) })
        assertTrue(d.byVerse)
        assertEquals("0%", WordDiff.chapters(a, a).label)
    }

    @Test fun diffMarksMissingVersesAndCopesWithShiftedNumbering() {
        val a = verses("one two three", "four five six")
        val missing = WordDiff.chapters(a, a.take(1))
        assertTrue(missing.a[2]!!.only)
        // A psalm title counted as verse 1 shifts every number: compared as one passage instead.
        val shifted = WordDiff.chapters(a, verses("A psalm", "one two three", "four five six"))
        assertFalse(shifted.byVerse)
        assertTrue(shifted.a.values.all { it.ranges.isEmpty() })
    }

    @Test fun myersMatchesLongestCommonSubsequence() {
        val rnd = java.util.Random(7)
        repeat(500) {
            val a = List(rnd.nextInt(14)) { "w" + rnd.nextInt(4) }
            val b = List(rnd.nextInt(14)) { "w" + rnd.nextInt(4) }
            val lcs = Array(a.size + 1) { IntArray(b.size + 1) }
            for (i in a.indices.reversed()) for (j in b.indices.reversed())
                lcs[i][j] = if (a[i] == b[j]) lcs[i + 1][j + 1] + 1 else maxOf(lcs[i + 1][j], lcs[i][j + 1])
            val (ca, cb) = WordDiff.changes(a, b)
            val keptA = a.filterIndexed { i, _ -> !ca[i] }
            assertEquals(keptA, b.filterIndexed { i, _ -> !cb[i] })
            assertEquals(lcs[0][0], keptA.size)
        }
    }

    private class SiteHttp(private val root: File) : Http {
        var gets = 0
        override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray {
            gets++
            return File(root, url.removePrefix(BibleRepository.SITE)).readBytes()
        }
        override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String = error("unused")
    }

    private class MemCache : BibleFileCache {
        val map = HashMap<String, ByteArray>()
        override fun read(id: String) = map[id]
        override fun write(id: String, bytes: ByteArray) { map[id] = bytes }
    }

    @Test fun manuscriptsLoadFromTheWebsDataFilesOnceWithStrongsNumbers() = runBlocking {
        val http = SiteHttp(root)
        val cache = MemCache()
        val repo = BibleRepository(http, { null }, cache)
        val genesis = repo.chapter(Manuscripts.HEBREW, 0, 1)
        assertEquals(31, genesis.verses.size)
        val words = repo.originalWords(Manuscripts.HEBREW, 0, 1)[1]!!
        assertEquals(7225, words[0].strong)
        assertEquals(genesis.verses[0].text, words.joinToString(" ") { it.text })
        assertEquals("H430", Manuscripts.strongId(Manuscripts.HEBREW, words[2].strong))
        assertEquals(976, repo.originalWords(Manuscripts.GREEK, 39, 1)[1]!![0].strong)
        assertEquals(2, http.gets)
        // A new repository (next launch) reads the saved copy.
        BibleRepository(http, { null }, cache).chapter(Manuscripts.HEBREW, 0, 2)
        assertEquals(2, http.gets)
        assertTrue(runCatching { repo.chapter(Manuscripts.HEBREW, 39, 1) }.exceptionOrNull() is NotInTranslationException)
        assertTrue(runCatching { repo.chapter(Manuscripts.GREEK, 0, 1) }.exceptionOrNull() is NotInTranslationException)
    }

    @Test fun legendAndDiffSettingKeepUnknownFields() = runBlocking {
        val kv = InMemoryKvStore(mapOf(
            HighlightLegend.KEY to """{"green":{"name":"Hope","updated":1,"icon":"x"},"extra":{"a":1}}""",
            CompareDiffPrefs.KEY to """{"other":true}""",
        ))
        val legend = HighlightLegend(kv, clock = { 9L })
        assertEquals("Hope", legend.names()["green"])
        assertEquals("Favorite", legend.names()["yellow"])
        legend.rename("green", "  A name that is much longer than allowed  ")
        assertEquals("A name that is much long", legend.names()["green"])
        val raw = kv.get(HighlightLegend.KEY)!!
        assertTrue(raw.contains("\"icon\":\"x\"") && raw.contains("\"extra\"") && raw.contains("\"updated\":9"))
        legend.rename("green", "")
        assertEquals("Promise", legend.names()["green"])
        val diff = CompareDiffPrefs(kv)
        assertTrue(diff.get())
        diff.set(false)
        assertFalse(diff.get())
        assertTrue(kv.get(CompareDiffPrefs.KEY)!!.contains("\"other\":true"))
        assertEquals(mapOf("yellow" to 2, "green" to 0, "blue" to 1, "pink" to 0, "purple" to 0), HighlightLegend.counts(listOf("yellow", "blue", "yellow")))
    }

    @Test fun printPageHasHeadingsHighlightsNotesAndDifferences() {
        val a = PrintSide(Chapter("kjv", 42, 3, verses("For God <so> loved", "the world")), "KJV", "King James Version", "KJV \u2014 public domain")
        val b = PrintSide(Chapter("web", 42, 3, verses("For God loved", "the world")), "WEB", "World English Bible", null)
        val notes = VerseNote.forChapter("""{"John-3-1":{"bookIdx":42,"chapter":3,"verseNum":1,"text":"line one\nline <two>"},"John-4-1":{"bookIdx":42,"chapter":4,"verseNum":1,"text":"other"}}""", 42, 3)
        val one = PrintDocument.html(a, null, listOf(1 to "New birth"), mapOf(2 to "blue"), notes, null, "today")
        assertTrue(one.contains("<h1>John 3</h1>") && one.contains("<h3>New birth</h3>") && one.contains("bxp-hl-blue"))
        assertTrue(one.contains("&lt;so&gt;") && one.contains("line one<br>line &lt;two&gt;") && !one.contains("other"))
        assertTrue(one.contains("KJV \u2014 public domain") && !one.contains("<table"))
        val two = PrintDocument.html(a, b, emptyList(), emptyMap(), emptyList(), WordDiff.chapters(a.chapter.verses, b.chapter.verses), "today")
        assertTrue(two.contains("<table class=\"bxp-par\">") && two.contains("<mark>so</mark>") && two.contains("Underlined words"))
    }

    @Test fun aBadDownloadIsNotKeptAndOpenedChaptersWorkOffline() = runBlocking {
        var body = "not a bible".toByteArray()
        var online = true
        val http = object : Http {
            override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray =
                if (online) body else throw java.io.IOException("offline")
            override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String = error("unused")
        }
        val cache = MemCache()
        val repo = BibleRepository(http, { null }, cache)
        val remote = repo.catalog.all.first { it.source == com.bibley.core.model.TextSource.REMOTE_FILE }
        runCatching { repo.chapter(remote.id, 42, 3) }
        assertTrue(cache.map.keys.none { it.startsWith(remote.id) })

        body = """[{"verse":1,"text":"In the beginning"}]""".toByteArray()
        val live = repo.catalog.all.first { it.id == "nlt" || it.id == "nkjv" }.id
        repo.chapter(live, 0, 1)
        online = false
        assertEquals("In the beginning", BibleRepository(http, { null }, cache).chapter(live, 0, 1).verses[0].text)
        assertTrue(repo.catalog.notice(live)!!.contains("publisher"))
        assertNull(repo.catalog.notice("kjv"))
    }
}
