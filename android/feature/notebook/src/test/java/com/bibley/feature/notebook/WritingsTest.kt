package com.bibley.feature.notebook

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.notebook.writings.PostStep
import com.bibley.feature.notebook.writings.WKind
import com.bibley.feature.notebook.writings.WState
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsController
import com.bibley.feature.notebook.writings.WritingsError
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** Writings' API calls, error kinds and posting flow match bibley-writings.js. */
@OptIn(ExperimentalCoroutinesApi::class)
class WritingsTest {
    private val now = 1_767_225_600_000L
    private fun signedIn(extra: Map<String, String> = emptyMap()) = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to SIGNED_IN) + extra)

    @Test fun listUsesTheAccountsServerTokenAndPaging() = runBlocking {
        val http = FakeHttp()
        http.on("GET /api/writings?scope=mine&q=grace%20alone&limit=20", 200, """{"ok":true,"items":[{"id":"w1","title":"Grace","excerpt":"**Saved** by grace","author":{"username":"ruth"},"comment_count":2}],"next_before":1700}""")
        val page = WritingsClient(http, signedIn()).list("mine", "grace alone", null)
        assertEquals(listOf("w1"), page.items.map { it.id }); assertEquals("1700", page.nextBefore); assertEquals(2, page.items[0].commentCount)
        assertTrue(http.seen[0].url.startsWith(WritingsClient.NEW_BASE))
        assertEquals("Bearer tok", http.seen[0].headers["Authorization"])
        val old = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t2","user":{"username":"x"}}"""))
        runCatching { WritingsClient(http, old).list("all", "", null) }
        assertTrue(http.seen.last().url.startsWith(WritingsClient.OLD_BASE))
    }

    @Test fun errorKinds() = runBlocking {
        val http = FakeHttp()
        val c = WritingsClient(http, signedIn())
        try { c.list("all", "", null); fail() } catch (e: WritingsError) { assertEquals(WKind.NOT_READY, e.kind) }
        assertEquals(false, c.ready)
        http.on("GET /api/writings/w9", 429, """{"ok":false}""")
        try { c.get("w9"); fail() } catch (e: WritingsError) { assertEquals(WKind.LIMIT, e.kind); assertEquals("Too many posts for now. Try again in a little while.", e.text) }
        http.offline = true
        try { c.get("w9"); fail() } catch (e: WritingsError) { assertEquals(WKind.OFFLINE, e.kind) }
        try { WritingsClient(http, InMemoryKvStore()).get("x"); fail() } catch (e: WritingsError) { assertEquals(WKind.SIGNED_OUT, e.kind) }
    }

    @Test fun postsMapIsPerUser() = runBlocking {
        val kv = signedIn(mapOf(WritingsClient.POSTS_KEY to """{"sn_a":{"id":"w1","user":"oliver_reads","at":1,"v":3,"first":1},"sn_b":{"id":"w2","user":"someone_else","at":1}}"""))
        val c = WritingsClient(FakeHttp(), kv)
        assertEquals("w1", c.postedFor("sn_a")!!.id)
        assertNull(c.postedFor("sn_b"))
        assertEquals(listOf("sn_a"), c.notesFor("w1"))
        c.mapDropWriting("w1")
        assertNull(c.postedFor("sn_a"))
        assertTrue(kv.get(WritingsClient.POSTS_KEY)!!.contains("someone_else"))
    }

    @Test fun validateAndTitles() {
        assertEquals("Give this note a title first.", WritingsClient.validate(" ", "x"))
        assertEquals("Write something first", WritingsClient.validate("T", "  "))
        assertNull(WritingsClient.validate("T", "body"))
        assertEquals("First line", WritingsClient.noteTitle("", "## First line\nmore"))
        assertEquals("3h ago", WritingsClient.ago(now - 3 * 3_600_000, now))
    }

    @Test fun postNewNoteThenUpdateWithConflict() = runTest(UnconfinedTestDispatcher()) {
        val http = FakeHttp()
        val kv = signedIn()
        val w = WritingsController(this, WritingsClient(http, kv)) { now }
        http.on("POST /api/writings", 200, """{"ok":true,"writing":{"id":"w5","title":"Hope","body":"Romans 5","version":1}}""")
        w.postFromNote(WritingsController.NoteToPost("sn_1", "Hope", "Romans 5"))
        advanceUntilIdle()
        assertEquals(PostStep.Ask(null, null), w.post)
        w.confirmPost(); advanceUntilIdle()
        assertTrue(w.post is PostStep.Done)
        assertEquals(mapOf("title" to "\"Hope\"", "body" to "\"Romans 5\""), http.seen.last().body!!.mapValues { it.value.toString() })
        assertEquals("w5", WritingsClient(http, kv).postedFor("sn_1")!!.id)

        // Second Post: the web fetches the writing, then PATCHes with its version; a 409 brings the newer copy back.
        http.on("GET /api/writings/w5", 200, """{"ok":true,"writing":{"id":"w5","title":"Hope","body":"Romans 5","version":2,"updated_by":{"username":"ruth","display_name":"Ruth"},"updated_at":${now - 60_000}}}""")
        http.on("PATCH /api/writings/w5", 409, """{"ok":false,"error":"Version conflict","writing":{"id":"w5","version":3,"updated_by":{"username":"ruth","display_name":"Ruth"}}}""")
        http.on("PATCH /api/writings/w5", 200, """{"ok":true,"writing":{"id":"w5","title":"Hope","body":"Romans 5:5","version":4}}""")
        w.postFromNote(WritingsController.NoteToPost("sn_1", "Hope", "Romans 5:5"))
        advanceUntilIdle()
        val ask = w.post as PostStep.Ask
        assertEquals(2L, ask.existing!!.version)
        assertTrue(ask.warn!!.startsWith("Ruth (@ruth) edited this post"))
        w.confirmPost(); advanceUntilIdle()
        val again = w.post as PostStep.Ask
        assertEquals(3L, again.existing!!.version)
        assertTrue(again.error!!.startsWith("Ruth just edited this post."))
        w.confirmPost(); advanceUntilIdle()
        assertEquals(true, (w.post as PostStep.Done).updated)
        assertEquals("3", http.seen.last().body!!["version"].toString())
    }

    @Test fun signedOutListAndComments() = runTest(UnconfinedTestDispatcher()) {
        val out = WritingsController(this, WritingsClient(FakeHttp(), InMemoryKvStore())) { now }
        out.reset(); advanceUntilIdle()
        assertEquals(WState.SIGNED_OUT, out.state)

        val http = FakeHttp()
        http.on("GET /api/writings?scope=all&limit=20", 200, """{"ok":true,"items":[{"id":"w1","title":"A"}],"next_before":null}""")
        http.on("GET /api/writings/w1", 200, """{"ok":true,"writing":{"id":"w1","title":"A","body":"John 3:16","comments":[],"editors":[],"can_edit":true,"is_author":true,"author":{"username":"oliver_reads"}}}""")
        http.on("POST /api/writings/w1/comments", 200, """{"ok":true,"comment":{"id":"c1","body":"Amen","author":{"username":"oliver_reads"},"created_at":$now}}""")
        val w = WritingsController(this, WritingsClient(http, signedIn())) { now }
        w.start(); advanceUntilIdle()
        assertEquals(WState.OK, w.state); assertTrue(w.done)
        w.fetch("w1"); advanceUntilIdle()
        val x = (w.cache["w1"] as com.bibley.feature.notebook.writings.Loaded.Ok).w
        assertTrue(w.comment(x, " Amen "))
        assertEquals(1, (w.cache["w1"] as com.bibley.feature.notebook.writings.Loaded.Ok).w.comments.size)
        assertEquals("That's you. You can always edit your own writing.", w.addEditor(x, "@oliver_reads"))
        assertEquals("Usernames are 3-24 letters, numbers, _ or -", w.addEditor(x, "a"))
    }
}
