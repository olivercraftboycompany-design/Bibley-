package com.bibley.core.bible

import com.bibley.core.model.TextSource
import com.bibley.core.network.Http
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class BibleRepositoryTest {
    /** The repo's bibles/ folder (tests run in android/core/bible). */
    private val biblesDir = File("../../../bibles")
    private val noNetwork = object : Http {
        override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray = throw AssertionError("no network in tests: $url")
        override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String = throw AssertionError("no network in tests")
    }
    private val repo = BibleRepository(noNetwork, BundledBibles { id -> File(biblesDir, "$id.json.gz").takeIf { it.isFile }?.readBytes() },
        object : BibleFileCache { override fun read(id: String) = null; override fun write(id: String, bytes: ByteArray) {} })

    @Test fun catalogMatchesTheWeb() {
        val c = repo.catalog
        assertEquals("Original languages", c.groups.first().name)
        assertTrue("every web version is listed", c.all.size >= 72)
        assertEquals(TextSource.BUNDLED, c["kjv"]!!.source)
        assertEquals(TextSource.BOLLS, c["nkjv"]!!.source)
        assertEquals("KJV", c.shortName("kjv"))
        val bundledIds = biblesDir.listFiles()!!.filter { it.name.endsWith(".json.gz") }.map { it.name.removeSuffix(".json.gz") }.toSet()
        assertEquals(bundledIds, c.all.filter { it.source == TextSource.BUNDLED }.map { it.id }.toSet())
    }

    @Test fun readsBundledChapterOffline() = runTest {
        val ch = repo.chapter("kjv", 42, 3)
        assertEquals(36, ch.verses.size)
        assertTrue(ch.verses[15].text.startsWith("For God so loved the world"))
        val ps = repo.chapter("kjv", 18, 3)
        assertEquals("A Psalm of David, when he fled from Absalom his son.", ps.verses[0].title)
        val ps119 = repo.chapter("kjv", 18, 119)
        assertTrue(ps119.verses[0].headings.any { it.kind == "acr" })
    }

    @Test fun cleansBollsMarkup() {
        assertEquals("In the beginning God created.", BibleRepository.cleanBollsText("In the <i>beginning</i><S>7225</S> God created<sup>a</sup>."))
    }
}
