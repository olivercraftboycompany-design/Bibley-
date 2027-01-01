package com.bibley.feature.notebook

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.feature.notebook.data.NoteLinks
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.filtered
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The notebook's data round-trips in the web's own JSON (bibley-study-notebook.js), unknown fields kept. */
class NotebookRepositoryTest {
    private val day = 86_400_000L
    private var now = 1_767_225_600_000L
    private fun kv(vararg pairs: Pair<String, String>) = InMemoryKvStore(mapOf(*pairs))
    private fun notes(kv: InMemoryKvStore) = runBlocking { BibleyJson.parseToJsonElement(kv.get(NotebookKeys.NOTES)!!) as JsonArray }
    private fun JsonArray.byId(id: String) = first { ((it as JsonObject)["id"] as JsonPrimitive).content == id } as JsonObject
    private fun JsonObject.s(k: String) = (this[k] as? JsonPrimitive)?.content

    @Test fun firstOpenMakesMyStudy() = runBlocking {
        val k = kv()
        val repo = StudyNotebookRepository(k) { now }
        assertEquals("nb_main", repo.ensureDefaultNotebook())
        val nb = (BibleyJson.parseToJsonElement(k.get(NotebookKeys.NOTEBOOKS)!!) as JsonArray)[0] as JsonObject
        assertEquals("My Study", nb.s("name")); assertEquals("gold", nb.s("color"))
    }

    @Test fun saveKeepsUnknownFieldsAndNormalisesTags() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"sn_1","nb":"nb_main","title":"Old","body":"x","tags":[],"pinned":false,"tpl":"soap","created":5,"updated":6,"futureField":{"a":1},"color":"sage"}]""")
        val repo = StudyNotebookRepository(k) { now }
        repo.save("sn_1", "nb_main", " New title ", "Body  \n", listOf("#Faith", "faith", " Prayer "), true, "soap", 5)
        val n = notes(k).byId("sn_1")
        assertEquals("New title", n.s("title")); assertEquals("Body", n.s("body"))
        assertEquals(listOf("faith", "prayer"), (n["tags"] as JsonArray).map { (it as JsonPrimitive).content })
        assertEquals("""{"a":1}""", n["futureField"].toString()); assertEquals("sage", n.s("color"))
        assertEquals(now.toString(), n.s("updated"))
    }

    @Test fun newNoteGoesFirst() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"sn_old","nb":"","title":"a","body":"","tags":[],"created":1,"updated":1}]""")
        val id = StudyNotebookRepository(k) { now }.save(null, "nb_main", "Fresh", "hello", emptyList(), false, "blank", null)
        assertEquals(id, notes(k)[0].let { (it as JsonObject).s("id") })
        assertTrue(id.startsWith("sn_"))
    }

    @Test fun purgeLeavesTombstonesThatExpireAfter400Days() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"a","nb":"","title":"A","body":"","tags":[],"created":1,"updated":1,"trash":true,"trashedAt":1},
            {"id":"old","purged":true,"updated":${now - 401 * day}},{"id":"recent","purged":true,"updated":${now - 10 * day}}]""")
        val repo = StudyNotebookRepository(k) { now }
        repo.purge(listOf("a"))
        val raw = notes(k)
        assertEquals("true", raw.byId("a").s("purged")); assertNull(raw.byId("a")["title"])
        assertFalse(raw.any { (it as JsonObject).s("id") == "old" })
        assertTrue(raw.any { (it as JsonObject).s("id") == "recent" })
        assertTrue(repo.state().notes.none { it.id == "a" })
        assertEquals(setOf("a", "recent"), NoteLinks.purgedIds(k.get(NotebookKeys.NOTES)))
    }

    @Test fun trashOlderThan30DaysIsPurgedOnOpen() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"t1","nb":"","title":"Old","body":"","tags":[],"created":1,"updated":1,"trash":true,"trashedAt":${now - 31 * day}},
            {"id":"t2","nb":"","title":"New","body":"","tags":[],"created":1,"updated":1,"trash":true,"trashedAt":${now - 2 * day}}]""")
        val repo = StudyNotebookRepository(k) { now }
        assertEquals(1, repo.purgeOld())
        val s = repo.state()
        assertEquals(listOf("t2"), s.notes.map { it.id })
        assertEquals(28, StudyNotebookRepository.daysLeft(s.notes[0], now))
    }

    @Test fun deletingANotebookKeepsItsNotesUnderNoNotebook() = runBlocking {
        val k = kv(NotebookKeys.NOTEBOOKS to """[{"id":"nb_main","name":"My Study","color":"gold","created":1},{"id":"nb_r","name":"Romans","color":"sage","created":2,"extra":true}]""",
            NotebookKeys.NOTES to """[{"id":"n1","nb":"nb_r","title":"R","body":"","tags":[],"created":1,"updated":1}]""")
        val repo = StudyNotebookRepository(k) { now }
        repo.editNotebook("nb_r", "Romans study", "rose")
        assertTrue(k.get(NotebookKeys.NOTEBOOKS)!!.contains("\"extra\":true"))
        assertEquals("Romans study", repo.state().notebook("nb_r")!!.name)
        repo.deleteNotebook("nb_r")
        val s = repo.state()
        assertEquals(listOf("nb_main"), s.notebooks.map { it.id })
        assertEquals("", s.note("n1")!!.notebook)
    }

    @Test fun duplicateArchiveTrashRestore() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"n1","nb":"nb_main","title":"Psalm 23","body":"The Lord","tags":["psalms"],"pinned":true,"tpl":"verse","created":1,"updated":1,"color":"sky"}]""")
        val repo = StudyNotebookRepository(k) { now }
        val copy = repo.duplicate(repo.state().note("n1")!!)!!
        val c = repo.state().note(copy)!!
        assertEquals("Psalm 23 (copy)", c.title); assertFalse(c.pinned); assertEquals("sky", c.color); assertEquals(listOf("psalms"), c.tags)
        repo.moveToTrash("n1")
        assertTrue(repo.state().note("n1")!!.trash)
        assertEquals(now.toString(), notes(k).byId("n1").s("trashedAt"))
        repo.restore("n1")
        assertFalse(repo.state().note("n1")!!.trash)
        assertNull(notes(k).byId("n1")["trashedAt"])
    }

    @Test fun manualOrderWritesRanks() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"a","nb":"","title":"A","body":"","tags":[],"created":1,"updated":30},
            {"id":"b","nb":"","title":"B","body":"","tags":[],"created":1,"updated":20},{"id":"c","nb":"","title":"C","body":"","tags":[],"created":1,"updated":10}]""",
            NotebookKeys.META to """{"sort":"manual"}""")
        val repo = StudyNotebookRepository(k) { now }
        assertEquals(listOf("a", "b", "c"), repo.state().filtered("all", "").map { it.id })
        repo.reorder("c", "a")
        assertEquals(listOf("c", "a", "b"), repo.state().filtered("all", "").map { it.id })
        repo.setSort("title")
        assertTrue(k.get(NotebookKeys.META)!!.contains("\"sort\":\"title\""))
    }

    @Test fun filtersByNotebookTagAndVerse() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"a","nb":"nb_main","title":"Love","body":"Paul: 1 Cor 13:4-7 patience","tags":["love"],"created":1,"updated":3},
            {"id":"b","nb":"nb_r","title":"Grace","body":"Romans 5:8","tags":["grace"],"created":1,"updated":2,"archive":true}]""")
        val s = StudyNotebookRepository(k) { now }.state()
        assertEquals(listOf("a"), s.filtered("all", "").map { it.id })
        assertEquals(listOf("b"), s.filtered("archive", "").map { it.id })
        assertEquals(listOf("a"), s.filtered("all", "1 corinthians 13").map { it.id })
        assertEquals(listOf("a"), s.filtered("all", "", "love").map { it.id })
    }

    @Test fun noteLinksResolveAndBacklinks() = runBlocking {
        val k = kv(NotebookKeys.NOTES to """[{"id":"a","nb":"","title":"Faith","body":"See [[b|Hope]] and [[Nobody]]","tags":[],"created":1,"updated":3},
            {"id":"b","nb":"","title":"Hope","body":"","tags":[],"created":1,"updated":2},{"id":"gone","purged":true,"updated":$now}]""")
        val s = StudyNotebookRepository(k) { now }.state()
        val purged = NoteLinks.purgedIds(k.get(NotebookKeys.NOTES))
        assertEquals(NoteLinks.State.OK, NoteLinks.resolve(s, purged, "b", "Old title").state)
        assertEquals("Hope", NoteLinks.resolve(s, purged, "b", "Old title").title)
        assertEquals(NoteLinks.State.UNRESOLVED, NoteLinks.resolve(s, purged, "Nobody", null).state)
        assertEquals(NoteLinks.State.OK, NoteLinks.resolve(s, purged, "faith", null).state)
        assertEquals(NoteLinks.State.GONE, NoteLinks.resolve(s, purged, "gone", "x").state)
        assertEquals(listOf("a"), NoteLinks.backlinks(s, "b", "Hope").map { it.note.id })
        assertEquals("See [[n9|Nobody]] and x", NoteLinks.bindTitle("See [[Nobody]] and x", "Nobody", "n9"))
    }
}
