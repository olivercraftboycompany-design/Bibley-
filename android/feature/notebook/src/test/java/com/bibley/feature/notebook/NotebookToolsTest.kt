package com.bibley.feature.notebook

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.notebook.data.BooksRepository
import com.bibley.feature.notebook.data.Collab
import com.bibley.feature.notebook.data.FindReplace
import com.bibley.feature.notebook.data.Grammar
import com.bibley.feature.notebook.data.NoteExport
import com.bibley.feature.notebook.data.NoteLock
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.VerseQuotes
import com.bibley.feature.notebook.data.FoundVerse
import com.bibley.feature.notebook.data.WriteHelp
import com.bibley.feature.notebook.live.FellowshipNotes
import com.bibley.feature.notebook.live.LiveBase
import com.bibley.feature.notebook.live.LiveDoc
import com.bibley.feature.notebook.live.LiveText
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.util.zip.ZipInputStream

/** The ported tools, checked against values the web code produces (WebCrypto, bibley-collab.js) and against the web's JSON. */
class NotebookToolsTest {
    private val now = 1_767_225_600_000L

    // ---- passcode lock: byte-compatible with the web (vectors made with WebCrypto in Node, same calls as bibley-study-notebook.js)

    private val webLock = JsonObject(mapOf(
        "v" to JsonPrimitive(2), "kdf" to JsonPrimitive("PBKDF2-SHA256"), "iter" to JsonPrimitive(310000), "salt" to JsonPrimitive("ABEiM0RVZneImaq7zN3u/w=="),
        "iv" to JsonPrimitive("AQIDBAUGBwgJCgsM"), "ct" to JsonPrimitive("jcea1mbHpImGlK8CI9kWr0+FhUYaV4Ab6ArUmlE1aJ3wT49hllvdQRLYx4YSyOUlYLXI3hoAGx5W8p7f"), "links" to JsonArray(emptyList()),
    ))

    @Test fun opensANoteTheWebLocked() {
        val r = NoteLock.unlock("grace123", webLock, "sn_lock1", "")
        assertTrue(r is NoteLock.Unlocked.Opened)
        assertEquals("Psalm 23 \u2014 my secret prayer \u271d", r!!.body)
        assertNull(NoteLock.unlock("wrong-pass", webLock, "sn_lock1", ""))
        assertNull("the note id is bound in (AAD)", NoteLock.unlock("grace123", webLock, "sn_other", ""))
    }

    @Test fun legacyVerifierMatchesTheWeb() {
        assertEquals("a080b3054a7a6bb5c95f22800f3e17e889422208b97093732b3342ac92daa7fa", NoteLock.legacyHash("grace123", "legacysalt"))
        val v1 = JsonObject(mapOf("hash" to JsonPrimitive("a080b3054a7a6bb5c95f22800f3e17e889422208b97093732b3342ac92daa7fa"), "salt" to JsonPrimitive("legacysalt")))
        val r = NoteLock.unlock("grace123", v1, "sn_x", "old plain words")
        assertTrue(r is NoteLock.Unlocked.Upgrade)
        assertEquals("old plain words", r!!.body)
    }

    @Test fun lockSaveAndUnlockKeepTheWebShape() = runBlocking {
        val kv = InMemoryKvStore(mapOf(NotebookKeys.NOTES to """[{"id":"sn_1","nb":"nb_main","title":"Prayer list","body":"Pray for [[sn_2|Sam]]","tags":[],"created":1,"updated":2,"futureKeep":7}]"""))
        val repo = StudyNotebookRepository(kv) { now }
        val key = NoteLock.key("secret12", NoteLock.newSalt())
        repo.lockNote("sn_1", key, "Pray for [[sn_2|Sam]]", listOf("sn_2"))
        var raw = repo.rawNote("sn_1")!!
        assertEquals("", (raw["body"] as JsonPrimitive).content)
        assertEquals(7, (raw["futureKeep"] as JsonPrimitive).content.toInt())
        val lock = raw["lock"]!!.jsonObject
        assertEquals("2", (lock["v"] as JsonPrimitive).content)
        assertEquals("sn_2", ((lock["links"] as JsonArray)[0] as JsonPrimitive).content)
        assertEquals("Pray for [[sn_2|Sam]]", NoteLock.open(key, lock, "sn_1"))
        assertTrue(repo.state().note("sn_1")!!.locked)

        repo.saveLocked("sn_1", key, "nb_main", "Prayer list", "New secret words", emptyList(), false, emptyList())
        raw = repo.rawNote("sn_1")!!
        assertEquals("New secret words", NoteLock.unlock("secret12", raw["lock"]!!.jsonObject, "sn_1", "")!!.body)
        assertEquals("", (raw["body"] as JsonPrimitive).content)

        repo.unlockNote("sn_1", "New secret words")
        raw = repo.rawNote("sn_1")!!
        assertNull(raw["lock"])
        assertEquals("New secret words", (raw["body"] as JsonPrimitive).content)
    }

    // ---- books ---------------------------------------------------------------------------------------------------

    @Test fun booksRoundTripAndKeepUnknownFields() = runBlocking {
        val kv = InMemoryKvStore(mapOf(NotebookKeys.BOOKS to """[{"id":"bk_1","title":"Walking with God","subtitle":"","author":"Oliver","cover":"sky","created":1,"updated":1,"extra":"keep","pages":[
            {"id":"pg_1","chapter":"Chapter 1","title":"Morning","body":"Psalm 5:3","created":1,"updated":1,"inkColor":"x"},
            {"id":"pg_2","chapter":"","title":"","body":"Second page words here","created":1,"updated":1},
            {"id":"pg_3","chapter":"Chapter 2","title":"Evening","body":"","created":1,"updated":1}]}]"""))
        val repo = BooksRepository(kv) { now }
        val b = repo.book("bk_1")!!
        assertEquals(listOf("Chapter 1", "Chapter 2"), b.chapters().map { it.title })
        assertEquals("Chapter 1", b.chapterAt(1))
        assertEquals("Second page words here", b.pages[1].label)

        // moving the chapter's first page later keeps the chapter title where the chapter starts (the web's movePage)
        assertEquals(1, repo.movePage("bk_1", "pg_1", 1))
        var nb = repo.book("bk_1")!!
        assertEquals(listOf("pg_2", "pg_1", "pg_3"), nb.pages.map { it.id })
        assertEquals("Chapter 1", nb.pages[0].chapter); assertEquals("", nb.pages[1].chapter)

        // deleting a page that starts a chapter hands the title to the next page
        repo.deletePage("bk_1", "pg_2")
        nb = repo.book("bk_1")!!
        assertEquals("Chapter 1", nb.pages[0].chapter)

        val pid = repo.addPage("bk_1", "", afterPage = "pg_1")!!
        assertTrue(repo.savePage("bk_1", pid, "Noon", "Midday words", ""))
        nb = repo.book("bk_1")!!
        assertEquals(listOf("pg_1", pid, "pg_3"), nb.pages.map { it.id })
        val raw = kv.get(NotebookKeys.BOOKS)!!
        assertTrue(raw.contains("\"extra\":\"keep\"")); assertTrue(raw.contains("\"inkColor\":\"x\""))
        assertEquals(now, nb.updated)

        val md = BooksRepository.markdown(nb)
        assertTrue(md.startsWith("# Walking with God\n\nby Oliver\n\n## Contents"))
        assertTrue(md.contains("- Chapter 1 \u00b7 p. 1")); assertTrue(md.contains("### Noon")); assertTrue(md.contains("_\u2014 2 \u2014_"))

        val id = repo.create("New book", "Sub", "Me", "aurora")
        val made = repo.book(id)!!
        assertEquals("Chapter 1", made.pages.single().chapter)
        repo.delete(id)
        assertNull(repo.book(id))
    }

    // ---- find and replace, exports, verses -------------------------------------------------------------------------

    @Test fun findSkipsHiddenMarkdown() {
        val t = "Grace <u>grace</u> [[sn_grace|Grace notes]] and [grace](https://grace.example)"
        val hits = FindReplace.hits(t, "grace", false)
        assertEquals(4, hits.size) // not inside [[sn_grace| nor the link target
        assertTrue(hits.none { t.substring(0, it.first).endsWith("[[sn_") || t.substring(0, it.first).endsWith("https://") })
        val (out, n) = FindReplace.replaceAll("Love is patient, love is kind", "love", "charity", false)
        assertEquals("charity is patient, charity is kind", out); assertEquals(2, n)
        assertEquals(1, FindReplace.hits("Love love", "love", true).size)
    }

    @Test fun exportsMatchTheWeb() {
        assertEquals("SOAP-Study-Romans-58.md", NoteExport.fileName("SOAP Study \u00b7 Romans 5:8", "md"))
        val md = NoteExport.markdown("Grace", "My Study", "Jan 1", "See [[sn_2|old]]", listOf("faith")) { _, _ -> "Grace notes" }
        assertEquals("# Grace\n\n_My Study \u00b7 Jan 1_\n\nSee [[Grace notes]]\n\n#faith\n", md)
        assertEquals(listOf(2 to "Point one", 1 to "Big idea"), NoteExport.headings("## Point **one**\n```\n# not this\n```\n# Big idea"))
        val docx = NoteExport.docx("Title", "# Head\n- **bold** item\n| a | b |\n|---|---|\n| 1 | 2 |")
        val names = ArrayList<String>(); var doc = ""
        ZipInputStream(ByteArrayInputStream(docx)).use { z -> while (true) { val e = z.nextEntry ?: break; names += e.name; if (e.name == "word/document.xml") doc = String(z.readBytes()) } }
        assertEquals(listOf("[Content_Types].xml", "_rels/.rels", "word/document.xml"), names)
        assertTrue(doc.contains("<w:b/>")); assertTrue(doc.contains("<w:tbl>")); assertTrue(doc.contains(">Title<"))
        val q = VerseQuotes.quote(listOf(FoundVerse(42, 3, 16, "John 3:16", "For God so loved"), FoundVerse(42, 3, 17, "John 3:17", "For God sent")), "asv")
        assertEquals("> \"For God so loved For God sent\" \u2014 John 3:16\u201317 (ASV)", q)
        assertEquals("Intro\n\n> q\n\nrest" to 12, VerseQuotes.insertBlock("Intro\nrest", 6, 6, "> q"))
    }

    // ---- live editing merge: same results as bibley-collab.js (vectors from Node) -----------------------------------

    @Test fun merge3MatchesTheWeb() {
        assertEquals("The LORD is my good shepherd; I shall not want", Collab.merge3("The Lord is my shepherd", "The Lord is my good shepherd", "The LORD is my shepherd; I shall not want"))
        assertEquals("a y x c", Collab.merge3("a b c", "a x c", "a y c"))
        assertEquals("zero one two three", Collab.merge3("one two", "one two three", "zero one two"))
        assertEquals("Pray [[sn_2|Hope]] every day", Collab.merge3("Pray [[sn_1|Grace]] daily", "Pray [[sn_1|Grace]] every day", "Pray [[sn_2|Hope]] daily"))
        assertEquals("worldhello", Collab.merge3("", "hello", "world"))
        assertEquals(22, Collab.mapPos("The Lord is my shepherd", "The LORD is my good shepherd", 17))
    }

    @Test fun liveDocSendsEditsAndMergesRemoteText() = runBlocking {
        val http = FakeHttp()
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to SIGNED_IN))
        http.on("POST /api/fs/notes/s1/live", 200, """{"ok":true,"saved":true,"version":4,"note":{"id":"s1","title":"Shared","body":"Line one\nLine two from Ruth","version":4},"peers":[{"username":"ruth","name":"Ruth","caret":[10,10],"typing":true}]}""")
        var text = LiveText("Shared", "Line one mine")
        var peers = emptyList<com.bibley.feature.notebook.live.LivePeer>()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
        val doc = LiveDoc(FellowshipNotes(http, kv), "s1", scope, get = { text }, caret = { 0 to 0 }, set = { v, _ -> text = v }, onBase = {}, onPeers = { peers = it },
            onStatus = { _, _ -> }, onGone = {}, clock = { System.currentTimeMillis() })
        doc.start(LiveBase(3, "Shared", "Line one"))
        withTimeout(5_000) { while (peers.isEmpty()) delay(20) }
        doc.stop(scope); delay(50); scope.cancel()
        val sent = http.seen.first().body!!
        assertEquals("Line one mine", (sent["body"] as JsonPrimitive).content)
        assertEquals("3", (sent["base"] as JsonPrimitive).content)
        assertEquals("Ruth", peers.single().name)
        assertTrue(http.seen.first().headers["Authorization"] == "Bearer tok")
    }

    // ---- AI tools: answer parsing like the web ------------------------------------------------------------------

    @Test fun grammarHelpersMatchTheWeb() {
        assertEquals("Fixed text.", Grammar.clean("<think>hmm</think>Sure!\n<corrected>\nFixed text.\n</corrected>"))
        val (masked, q) = Grammar.mask("My note\n> \"For God so loved\" \u2014 John 3:16\nend")
        assertEquals("My note\n[[Q1]]\nend", masked)
        assertEquals("My note\n> \"For God so loved\" \u2014 John 3:16\nend", Grammar.unmask(masked, q))
        assertTrue(Grammar.ok("teh cat [[Q1]]", "the cat [[Q1]]")); assertFalse(Grammar.ok("teh cat [[Q1]]", "the cat"))
        val d = Grammar.diff("teh cat sat", "the cat sat")
        assertEquals(1, Grammar.changes(d))
    }

    @Test fun writeHelpParsesFeedbackAndProverbs() {
        val fb = WriteHelp.parseFeedback("OVERALL:\nA warm note.\nUNCLEAR:\n- \"grace\" needs context\nSUGGESTIONS:\n- Add an example\nSCRIPTURE:\n- Ephesians 2:8 | supports | saved by grace\n- NONE")
        assertTrue(fb.ok)
        assertEquals("A warm note.", fb.overall)
        assertEquals(listOf("Add an example"), fb.suggestions)
        assertEquals("Ephesians 2:8", fb.scripture.single().r.label); assertEquals("supports", fb.scripture.single().how)
        assertEquals(listOf("The humble heart is a quiet well,", "but pride is a storm that scatters."), WriteHelp.parseProverb("<proverb>\nThe humble heart is a quiet well,\nbut pride is a storm that scatters.\n</proverb>"))
        assertNull(WriteHelp.parseProverb("only one line"))
        val p = WriteHelp.paragraphAt("First para.\n\nSecond para here.\n\nThird.", 15, 15)
        assertEquals("Second para here.", p.text); assertEquals(30, p.end)
    }
}
