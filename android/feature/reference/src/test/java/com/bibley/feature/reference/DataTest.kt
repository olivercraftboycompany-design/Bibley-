package com.bibley.feature.reference

import com.bibley.feature.reference.data.EastonDictionary
import com.bibley.feature.reference.data.FamilyTree
import com.bibley.feature.reference.data.FathersLibrary
import com.bibley.feature.reference.data.Lexicon
import com.bibley.feature.reference.data.LostBooks
import com.bibley.feature.reference.data.RefUnavailable
import com.bibley.feature.reference.data.Span
import com.bibley.feature.reference.data.VerseRef
import com.bibley.feature.reference.data.WebsterDictionary
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File

class RefFilesTest {
    @Test fun networkThenDiskThenBundled() = runTest {
        val http = RepoHttp(); val disk = MemDisk()
        val f = repoFiles(http, disk)
        assertTrue(f.text("catena-aurea-index.json").contains("catena-mt"))
        assertEquals(1, http.requests.size)
        // Fresh disk copy: no second request.
        repoFiles(http, disk).text("catena-aurea-index.json")
        assertEquals(1, http.requests.size)
        // Stale copy offline: still served.
        disk.now = 30L * 24 * 3600 * 1000; http.online = false
        assertTrue(repoFiles(http, disk).text("catena-aurea-index.json").contains("catena-mt"))
        // Nothing cached, offline: the bundled index opens on first launch.
        assertTrue(repoFiles(RepoHttp(online = false), MemDisk()).text("eastons-dictionary-index.json").contains("Aaron"))
    }

    @Test fun offlineAndNotBundledFails() = runTest {
        try { repoFiles(RepoHttp(online = false), MemDisk()).text("eastons-dictionary-1.json"); fail() } catch (e: RefUnavailable) { assertEquals("eastons-dictionary-1.json", e.file) }
    }
}

class DictionaryTest {
    private val d = EastonDictionary(repoFiles())

    @Test fun searchRanksLikeTheWeb() = runTest {
        val hits = d.search("abra")
        assertEquals(listOf("Abram", "Abraham", "Abraham\u2019s bosom"), hits.take(3).map { it.term })
        assertEquals("Person", hits.first().kindLabel)
        assertTrue(d.byLetter('Z').all { it.term.startsWith("Z") })
    }

    @Test fun fullTextSearchFindsMentions() = runTest {
        val hits = d.search("Elisheba", full = true)
        assertTrue(hits.any { it.term == "Aaron" && it.inText })
    }

    @Test fun entryWithVerseLinks() = runTest {
        val e = d.entry("aaron")!!
        assertEquals("Aaron", e.term)
        val links = EastonDictionary.paragraphs(e.body).flatten().filterIsInstance<Span.Link>()
        assertEquals(VerseRef(1, 6, 20), links.first().ref)
        assertEquals("Ex. 6:20", links.first().text)
    }

    @Test fun webster() = runTest {
        assertEquals("webster-dictionary-1.json", WebsterDictionary.fileFor("abaddon"))
        assertEquals("webster-dictionary-3.json", WebsterDictionary.fileFor("mercy"))
        assertEquals("webster-dictionary-5.json", WebsterDictionary.fileFor("zeal"))
        val w = WebsterDictionary(repoFiles())
        assertTrue(w.define("Abaddon")!!.contains("bottomless pit"))
        assertEquals("grace", w.search("grace").first().word)
        assertEquals(2, WebsterDictionary.senses("1. The destroyer. 2. Hell; the pit.").size)
    }
}

class LexiconTest {
    private val lex = Lexicon(repoFiles())

    @Test fun strongsNumbers() = runTest {
        val h = lex.search("H430").single()
        assertEquals("H430", h.id); assertTrue(h.hebrew)
        assertEquals(listOf("G26"), lex.search("g0026").map { it.id })
        assertTrue(lex.search("430", lang = "G").all { it.pre == "G" })
    }

    @Test fun englishMeaning() = runTest {
        val hits = lex.search("agape")
        assertEquals("G26", hits.first().id)
        assertEquals("agape", com.bibley.feature.reference.data.fold(hits.first().xl))
        assertTrue(lex.search("shepherd", "H").isNotEmpty())
    }

    @Test fun usageFromTheConcordance() = runTest {
        val w = lex.word("G", 26)!!
        val u = lex.usage(w)!!
        assertEquals(117, u.count)
        assertTrue(u.verses.all { it.book in 39..65 })
        assertEquals(listOf(VerseRef(0, 1, 1), VerseRef(0, 1, 2)), Lexicon.decodeVerses("lgdl,1"))
    }
}

class FamilyTreeTest {
    private val tree = FamilyTree.parse(File(Repo.assets, "reference/family-tree.json").readText())

    @Test fun layoutAndFind() {
        assertEquals("boaz", tree.find("Boaz")!!.id)
        assertEquals("joseph0", tree.find("joseph")!!.id) // first Joseph off the Luke line, as on the web
        assertEquals("abraham", tree.find("Abra")!!.id)
        val j = tree.pos.getValue("jesus"); val jo = tree.pos.getValue("joseph")
        assertTrue(j.y > jo.y)
        assertEquals(jo.y, tree.pos.getValue("mary").y)
        assertEquals("nathan", tree.at(tree.pos.getValue("nathan").x + 5, tree.pos.getValue("nathan").y + 5)!!.id)
        assertTrue(tree.people.getValue("jacob").kids.last().kind == "b")
        assertEquals("Heli", tree.people.getValue("lkjoseph").let { tree.people.getValue(it.parent).name })
    }

    @Test fun refsParse() {
        assertEquals(VerseRef(7, 4, 13, 17), VerseRef.parse("Ruth 4:13-17"))
        assertEquals(VerseRef(8, 16, 1, 13), VerseRef.parse("1 Sam 16:1-13"))
        assertEquals(VerseRef(41, 3, 23), VerseRef.parse("Luke 3:23"))
    }
}

class FathersTest {
    private val lib = FathersLibrary(repoFiles())

    @Test fun indexAndSearch() = runTest {
        val ix = lib.index()
        assertTrue(ix.fathers.size >= 18)
        assertNotNull(ix.father("augustine"))
        val hit = FathersLibrary.search(ix, "I q2 a3").first() as FathersLibrary.Hit.ArticleHit
        assertEquals(Triple("I", "2", 2), Triple(hit.p, hit.q, hit.a))
        assertTrue(FathersLibrary.search(ix, "confessions").any { it is FathersLibrary.Hit.WorkHit && it.id == "confessions" })
        assertEquals("Thomas Aquinas", ix.work("catena-mt")!!.second.name)
    }

    @Test fun readWorkAndArticle() = runTest {
        val ix = lib.index()
        val (w, _) = ix.work("confessions")!!
        val sec = lib.section(w, 0)!!
        assertTrue(sec.paras.first().let { it is FathersLibrary.Para.Text && it.text.startsWith("1. Great are You, O Lord") })
        val p = ix.part("I")!!
        val art = lib.article(p, p.questions[0], 0)!!
        assertEquals("Objection 1.", (art.first() as FathersLibrary.Para.Text).label)
        assertTrue(art.any { it is FathersLibrary.Para.Text && it.label == "I answer that," })
    }
}

class LostBooksTest {
    private val lb = LostBooks(repoFiles())

    @Test fun catalogMatchesTheWeb() = runTest {
        val cat = lb.catalog()
        assertEquals(157, cat.books.size)
        assertEquals(39, cat.lost)
        val js = File(Repo.root, "lostbooks.js").readText()
        cat.books.forEach { assertTrue(it.id, js.contains("\"id\":\"${it.id}\"")) }
        assertEquals(listOf("Deuterocanon / Apocrypha"), cat.filter("tobias raphael").map { it.first })
        assertTrue(cat.filter("", "Apocalypses").single().second.isNotEmpty())
    }

    @Test fun readChapter() = runTest {
        val cat = lb.catalog()
        val ch = lb.chapter(cat.book("gospelpeter")!!, 0)!!
        assertTrue(ch.verses.first().text.startsWith("But of the Jews none washed"))
        val lost = cat.book("ref-jasher")!!
        assertTrue(lost.lost); assertEquals("Reference entry", lost.partsLabel)
        assertEquals("Where the Bible cites it", lb.chapter(lost, 0)!!.verses.first().heading)
    }
}
