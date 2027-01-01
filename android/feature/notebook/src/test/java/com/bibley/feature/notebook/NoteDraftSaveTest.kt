package com.bibley.feature.notebook

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.KvStore
import com.bibley.feature.notebook.data.NotebookKeys
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.ui.NoteDraft
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** When a note is written (the web's commit()), and that a cancelled autosave cannot write a new note twice. */
class NoteDraftSaveTest {
    private val now = 1_767_225_600_000L

    private fun draft(kv: KvStore, title: String, body: String, templateBody: String = body) =
        NoteDraft(StudyNotebookRepository(kv) { now }, null, "nb_main", title, body, "", false, "soap", null, null, templateBody)

    private suspend fun count(kv: KvStore) = StudyNotebookRepository(kv) { now }.state().notes.size

    @Test fun cancelledAutosaveDoesNotDuplicateANewNote() = runBlocking {
        val inner = InMemoryKvStore()
        val written = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        val slow = object : KvStore by inner {
            override suspend fun put(key: String, value: String?) {
                inner.put(key, value)
                if (key == NotebookKeys.NOTES && !written.isCompleted) { written.complete(Unit); release.await() }
            }
        }
        val d = draft(slow, "", "", templateBody = "")
        d.body = d.body.copy(text = "a")
        val autosave = launch { d.commit(null) }
        written.await()
        autosave.cancel() // the next keystroke
        release.complete(Unit)
        autosave.join()
        assertNotNull(d.id)
        d.body = d.body.copy(text = "ab")
        d.commit(null)
        assertEquals(1, count(inner))
    }

    @Test fun untouchedTitledNoteIsKeptOnLeaving() = runBlocking {
        val kv = InMemoryKvStore()
        assertNotNull(draft(kv, "SOAP \u00b7 John 3:16", "## Scripture\n").commit(null))
        assertEquals(1, count(kv))
    }

    @Test fun untouchedBlankNoteIsDropped() = runBlocking {
        val kv = InMemoryKvStore()
        assertNull(draft(kv, "", "").commit(null))
        assertEquals(0, count(kv))
    }

    @Test fun splitModeSurvivesReading() = runBlocking {
        val kv = InMemoryKvStore()
        val repo = StudyNotebookRepository(kv) { now }
        repo.setMode("split")
        assertEquals("split", repo.state().mode)
    }
}
