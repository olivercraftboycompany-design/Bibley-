package com.bibley.core.bible

import com.bibley.core.model.Chapter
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

    @Test fun redRangesThatOvershootTheVerseByOneStillShow() {
        val extras = ReaderExtras { File(root, it).takeIf(File::exists)?.readBytes() }
        // John 3:3 in the data is [25, 6, 26]: red from "Verily" to the end.
        assertEquals(listOf(6 until 25), extras.redLetter(42, 3, 3)!!.ranges)
        assertEquals(listOf(2 until 27), extras.redLetter(42, 3, 5)!!.ranges)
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

    @Test fun aBadDownloadIsNotKeptAndNoticesShow() = runBlocking {
        val body = "not a bible".toByteArray()
        val http = object : Http {
            override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray =
                body
            override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String = error("unused")
        }
        val cache = MemCache()
        val repo = BibleRepository(http, { null }, cache)
        val remote = repo.catalog.all.first { it.source == com.bibley.core.model.TextSource.REMOTE_FILE }
        runCatching { repo.chapter(remote.id, 42, 3) }
        assertTrue(cache.map.keys.none { it.startsWith(remote.id) })

        val live = repo.catalog.all.first { it.id == "nlt" || it.id == "nkjv" }.id
        assertTrue(repo.catalog.notice(live)!!.contains("publisher"))
        assertNull(repo.catalog.notice("kjv"))
    }
}
