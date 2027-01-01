package com.bibley.feature.notes

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.notes.data.Markdown
import com.bibley.feature.notes.data.MyBibleRepository
import com.bibley.feature.notes.data.NoteSource
import com.bibley.feature.notes.data.NotebookKeys
import com.bibley.feature.notes.data.Ref
import com.bibley.feature.notes.data.Refs
import com.bibley.feature.notes.data.StudyNotebookRepository
import com.bibley.feature.notes.data.filtered
import com.bibley.feature.notes.ui.MdEdit
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NotesDataTest {
    private val now = Fixtures.T + 10_000_000

    @Test fun readsTheWebNotebook() = runTest {
        val s = StudyNotebookRepository(Fixtures.store()) { now }.state()
        assertEquals(listOf("nb_main", "nb_rom"), s.notebooks.map { it.id })
        assertNull("purged tombstones are not notes", s.note("sn_gone"))
        assertTrue(s.note("sn_3")!!.locked && s.note("sn_3")!!.needsWeb && s.note("sn_3")!!.body.isEmpty())
        val leg = s.note("leg:John-3-16")!!
        assertEquals(NoteSource.LEGACY, leg.source); assertEquals("leg", leg.notebook); assertEquals(Ref(42, 3, 16), leg.ref0)
        assertEquals("Verse notes", s.notebook("leg")!!.name)
        // the web's list: pinned first, then newest; trash and archive hidden
        assertEquals(listOf("sn_1", "leg:John-3-16", "sn_2", "sn_3"), s.filtered("all", "").map { it.id })
        assertEquals(listOf("sn_4"), s.filtered("trash", "").map { it.id })
        assertEquals(listOf("sn_2"), s.filtered("nb_rom", "").map { it.id })
        // search by text, by tag and by verse (Rom 8 matches "Romans 8:1")
        assertEquals(listOf("sn_1"), s.filtered("all", "patient").map { it.id })
        assertEquals(listOf("sn_2"), s.filtered("all", "romans 8").map { it.id })
        assertEquals(listOf("sn_1"), s.filtered("all", "", tag = "love").map { it.id })
    }

    @Test fun savingAnExistingNoteKeepsUnknownFieldsTombstonesAndOrder() = runTest {
        val kv = Fixtures.store()
        val repo = StudyNotebookRepository(kv) { now }
        repo.save("sn_1", "nb_rom", "  New title ", "Body\n\n", listOf("#Love", "faith", "love"), true, "sermon", null)
        val raw = BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!).jsonArray
        assertEquals(5, raw.size)
        val n = raw[0].jsonObject
        assertEquals("sn_1", n["id"]!!.jsonPrimitive.content)
        assertEquals("New title", n["title"]!!.jsonPrimitive.content)
        assertEquals("Body", n["body"]!!.jsonPrimitive.content)
        assertEquals("nb_rom", n["nb"]!!.jsonPrimitive.content)
        assertEquals(listOf("love", "faith"), n["tags"]!!.jsonArray.map { it.jsonPrimitive.content })
        assertEquals(now.toString(), n["updated"]!!.jsonPrimitive.content)
        assertEquals(Fixtures.T.toString(), n["created"]!!.jsonPrimitive.content)
        assertEquals("1", n["futureField"]!!.jsonObject["keep"]!!.jsonPrimitive.content)
        assertTrue(raw.any { (it as JsonObject)["purged"] != null })
    }

    @Test fun newNoteGoesFirstAndConvertingMarksTheOriginal() = runTest {
        val kv = Fixtures.store()
        val repo = StudyNotebookRepository(kv) { now }
        val s0 = repo.state()
        val leg = s0.note("leg:John-3-16")!!
        assertEquals("> \"For God so loved the world, that he gave his only begotten Son\" \u2014 John 3:16\n\nThe heart of the gospel.", repo.convertBody(leg))
        val id = repo.save(null, "nb_main", leg.title, repo.convertBody(leg), emptyList(), false, "blank", leg.created, from = leg.id)
        val raw = BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!).jsonArray
        assertEquals(id, raw[0].jsonObject["id"]!!.jsonPrimitive.content)
        assertTrue(id.startsWith("sn_"))
        assertEquals("leg:John-3-16", raw[0].jsonObject["from"]!!.jsonPrimitive.content)
        val s = repo.state()
        assertNull("a converted note is no longer listed as imported", s.note("leg:John-3-16"))
        assertNotNull(s.note(id))
        // the web's meta kept its other fields
        val meta = BibleyJson.parseToJsonElement(kv.get(NotebookKeys.META)!!).jsonObject
        assertEquals("clean", meta["paper"]!!.jsonPrimitive.content)
        assertEquals(id, meta["converted"]!!.jsonObject["leg:John-3-16"]!!.jsonObject["to"]!!.jsonPrimitive.content)
        // the reader's verse note itself is untouched
        assertTrue(kv.get(NotebookKeys.VERSE_NOTES)!!.contains("The heart of the gospel."))
    }

    @Test fun firstNoteMakesTheDefaultNotebookAndTrashRestoreWork() = runTest {
        val kv = com.bibley.core.model.store.InMemoryKvStore()
        val repo = StudyNotebookRepository(kv) { now }
        assertEquals("nb_main", repo.ensureDefaultNotebook())
        val id = repo.save(null, "nb_main", "Hello", "World", emptyList(), false, "blank", null)
        repo.moveToTrash(id)
        var n = BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!).jsonArray[0].jsonObject
        assertEquals("true", n["trash"]!!.jsonPrimitive.content); assertNotNull(n["trashedAt"])
        repo.restore(id)
        n = BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!).jsonArray[0].jsonObject
        assertNull(n["trash"]); assertNull(n["trashedAt"])
        val s = repo.state()
        assertFalse(repo.changed(s.note(id), "nb_main", "Hello", "World", emptyList(), false))
        assertTrue(repo.changed(s.note(id), "nb_main", "Hello", "World!", emptyList(), false))
    }

    @Test fun myBibleMatchesTheWeb() = runTest {
        val kv = Fixtures.store()
        val repo = MyBibleRepository(kv) { now }
        val s = repo.state()
        assertEquals(mapOf("all" to 6, "hl" to 4, "notes" to 1, "bm" to 2), s.counts)
        assertEquals("Prayers answered", s.label("pink")); assertEquals("Favorite", s.label("yellow"))
        assertEquals(mapOf("yellow" to 2, "green" to 1, "blue" to 1, "pink" to 0, "purple" to 0), s.colorCounts)
        val john = s.items.first { it.key == "John-3-16" }
        assertEquals("yellow", john.color); assertEquals("The heart of the gospel.", john.note)
        assertEquals(listOf("John 3:16", "Philippians 4:13"), s.filtered("hl", "yellow", "").map { it.ref })
        assertEquals(listOf("Psalm 23"), s.filtered("bm", null, "psalm 23").filter { it.chapterOnly }.map { it.ref })
        // remove = highlight + note + bookmark of that verse, other keys untouched
        repo.remove(john)
        assertFalse(kv.get(WebKeys.HIGHLIGHTS)!!.contains("John-3-16")); assertFalse(kv.get(NotebookKeys.VERSE_NOTES)!!.contains("John-3-16"))
        assertTrue(kv.get(WebKeys.HIGHLIGHTS)!!.contains("Psalms-23-1"))
        repo.remove(repo.state().items.first { it.chapterOnly })
        assertEquals(0, (BibleyJson.parseToJsonElement(kv.get(WebKeys.BOOKMARKS)!!) as JsonArray).size)
        repo.setLabel("blue", "  Teaching of Jesus that is long  ")
        assertEquals("Teaching of Jesus that i", repo.state().label("blue"))
        assertEquals("Prayers answered", repo.state().label("pink"))
        repo.resetLabels(); assertEquals("Prayer", repo.state().label("pink"))
    }

    @Test fun refsAndJumpLikeTheWeb() {
        val f = Refs.find("See John 3:16, 1 Cor 13:4-7 and Psalm 23. Not Ps 2, ion 3 or Jo 2.")
        assertEquals(listOf("John 3:16", "1 Corinthians 13:4\u20137", "Psalm 23"), f.map { it.ref.label })
        assertEquals(listOf(4, 5, 6, 7), f[1].ref.verses)
        assertEquals(Ref(42, 3, null), Refs.parseJump("john 3"))
        assertEquals(Ref(45, 13, 4), Refs.parseJump("1 cor 13:4"))
        assertNull(Refs.parseJump("love"))
        assertEquals(mapOf("book" to "45", "chapter" to "13", "verse" to "4", "verses" to "4,5,6,7", "ref" to "1 Corinthians 13:4\u20137"), ReaderArgs.of(f[1].ref))
    }

    @Test fun markdownParsesLikeTheWebPreview() {
        val b = Markdown.parse(BibleyJson.parseToJsonElement(Fixtures.notes).jsonArray[0].jsonObject["body"]!!.jsonPrimitive.content)
        assertEquals(Markdown.Heading(1, "Sermon"), b[0])
        assertTrue(b.any { it is Markdown.Numbered && it.n == 2 })
        val q = b.filterIsInstance<Markdown.Quote>().single()
        assertEquals(listOf("\"Love never fails.\""), q.lines); assertEquals(listOf("1 Corinthians 13:8"), q.cites)
        assertEquals("Prayer", b.filterIsInstance<Markdown.Callout>().single().label)
        assertEquals(listOf(true, false), b.filterIsInstance<Markdown.Check>().map { it.done })
        assertEquals("Love is patient", Markdown.plain("Love is **patient**"))
        assertEquals("\u2611 done \u2022 item", Markdown.snippet("- [x] done\n- item"))
        val spans = Markdown.inline("Read **John 3:16** and [[sn_2|Romans]]", { id, l -> if (id == "sn_2") "Romans 8 notes" else l })
        assertEquals(Ref(42, 3, 16), spans.first { it.ref != null }.ref); assertTrue(spans.first { it.ref != null }.bold)
        assertEquals("Romans 8 notes", spans.first { it.noteId == "sn_2" }.text)
        assertEquals("- [x] a\n- [ ] b", Markdown.toggleCheck("- [ ] a\n- [ ] b", 0))
        assertTrue(Markdown.parse("| a | b |\n|---|---|\n| 1 | 2 |").single() is Markdown.Table)
    }

    @Test fun formattingEditsTheMarkdownSource() {
        assertEquals("a **bc** d", MdEdit.wrap(TextFieldValue("a bc d", TextRange(2, 4)), "**").text)
        assertEquals("a bc d", MdEdit.wrap(TextFieldValue("a **bc** d", TextRange(4, 6)), "**").text)
        assertEquals("one\n- two", MdEdit.linePrefix(TextFieldValue("one\ntwo", TextRange(6)), "- ").text)
        assertEquals("one\n- [ ] two", MdEdit.linePrefix(TextFieldValue("one\n- two", TextRange(8)), "- [ ] ").text)
        assertEquals("one\ntwo", MdEdit.linePrefix(TextFieldValue("one\n## two", TextRange(9)), "## ").text)
    }

    @Test fun offlineListIsBuiltInPlusDownloadedBibles() {
        fun v(id: String, source: com.bibley.core.model.TextSource) = com.bibley.core.model.BibleVersion(id, id.uppercase(), "g", "en", false, source, null)
        val dir = java.nio.file.Files.createTempDirectory("bibles").toFile()
        java.io.File(dir, "fra.json.gz").writeBytes(ByteArray(1))
        java.io.File(dir, "deu.json.gz.part").writeBytes(ByteArray(1))
        val catalog = listOf(v("kjv", com.bibley.core.model.TextSource.BUNDLED), v("fra", com.bibley.core.model.TextSource.REMOTE_FILE),
            v("deu", com.bibley.core.model.TextSource.REMOTE_FILE))
        assertEquals(
            listOf(com.bibley.feature.notes.data.SavedBible("fra", "FRA", false), com.bibley.feature.notes.data.SavedBible("kjv", "KJV", true)),
            com.bibley.feature.notes.data.savedBibles(catalog, dir),
        )
    }
}
