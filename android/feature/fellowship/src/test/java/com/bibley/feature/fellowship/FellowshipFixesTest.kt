package com.bibley.feature.fellowship

import androidx.compose.ui.text.input.TextFieldValue
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.network.Http
import com.bibley.core.ui.nav.CallGuard
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** [FakeHttp] whose answers to chosen paths wait until the test releases them, like a slow network. */
private class HeldHttp(val inner: FakeHttp) : Http {
    val held = HashMap<String, CompletableDeferred<Unit>>()
    fun hold(path: String) { held[path] = CompletableDeferred() }
    fun release(path: String) { held.remove(path)?.complete(Unit) }
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int) = inner.get(url, headers, timeoutMs)
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String {
        val path = url.substringAfter("/api/fs")
        held.entries.firstOrNull { path.substringBefore('?') == it.key }?.value?.await()
        return inner.send(method, url, body, headers, timeoutMs)
    }
}

private fun noteJson(id: String, body: String) =
    """{"ok":true,"id":"$id","title":"$id title","body":"$body","version":3,"kind":"direct","collaborators":[],"isOwner":true,"updated":1767200000000}"""

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FellowshipFixesTest {
    private val t0 = 1_767_200_900_000L
    private val live = FakeLive()
    private val fake = FakeHttp(workerRoutes { _, p, _ ->
        when {
            p == "/notes/a" -> noteJson("a", "Note A")
            p == "/notes/b" -> noteJson("b", "Note B")
            p.endsWith("/live") -> """{"ok":true,"saved":true,"version":4,"peers":[]}"""
            else -> null
        }
    })
    private val http = HeldHttp(fake)

    private fun TestScope.controller(kv: InMemoryKvStore = signedInKv()) =
        FellowshipController(backgroundScope, FsApi(http, kv, base = "https://api.test"), kv, live, clock = { t0 + testScheduler.currentTime }, jitter = { 0 })

    @Test fun aPollAskedForWhileOneIsInFlightDoesNotStopPolling() = runTest {
        val c = controller()
        http.hold("/poll")
        c.resume(); runCurrent()
        advanceTimeBy(301); runCurrent() // first poll is now waiting for its answer
        c.openChat("c-ruth"); runCurrent() // asks for another poll
        http.release("/poll"); runCurrent()
        val first = fake.paths("/poll").size
        assertEquals(1, first)
        advanceTimeBy(9_000); runCurrent()
        assertTrue("polling carries on", fake.paths("/poll").size > first + 1)
    }

    @Test fun theComposerStartsEmptyInAnotherRoom() = runTest {
        val c = controller()
        c.resume(); runCurrent()
        c.openChat("c-ruth"); runCurrent()
        c.startEdit("m2"); assertTrue(c.draft.isNotEmpty())
        c.openChat("c-sam"); runCurrent()
        assertEquals("", c.draft); assertNull(c.compose)
        c.updateDraft("for Sam"); c.closeRoom()
        assertEquals("", c.draft)
    }

    @Test fun aFailedSendNeverLandsInAnotherComposer() = runTest {
        fake.route = workerRoutes { _, p, _ -> if (p == "/chats/c-ruth/messages") httpError(500) else null }
        val c = controller()
        c.resume(); runCurrent()
        c.openChat("c-ruth"); runCurrent()
        http.hold("/chats/c-ruth/messages")
        c.updateDraft("for Ruth only"); c.send(); runCurrent()
        c.openChat("c-sam"); runCurrent()
        http.release("/chats/c-ruth/messages"); runCurrent()
        assertEquals("", c.draft); assertNull(c.sendError)
        assertTrue(c.ui.toastText!!.startsWith("Not sent to Ruth Abara"))
    }

    @Test fun aNoteThatLoadsLateNeverReplacesTheOpenOne() = runTest {
        val c = controller()
        c.start()
        http.hold("/notes/a")
        c.social.openNote("a"); runCurrent()
        c.social.openNote("b"); runCurrent()
        http.release("/notes/a"); advanceTimeBy(3_000); runCurrent()
        assertEquals("b", c.social.note!!.id); assertEquals("Note B", c.social.noteBody.text)
        assertTrue(fake.paths("/notes/a/live").isEmpty())
        c.ui.closeAll(); runCurrent() // the page goes without its back button
        assertNull(c.social.note)
    }

    @Test fun typingWhileANoteSaveIsInFlightDoesNotStopSaving() = runTest {
        val c = controller()
        c.start()
        c.social.openNote("b"); runCurrent()
        http.hold("/notes/b/live")
        c.social.editNote(body = TextFieldValue("Note B one")); advanceTimeBy(400); runCurrent() // save waits
        c.social.editNote(body = TextFieldValue("Note B one two")); advanceTimeBy(400); runCurrent()
        http.release("/notes/b/live"); advanceTimeBy(1_000); runCurrent()
        assertTrue(fake.paths("/notes/b/live").any { it.body!!.contains("Note B one two") })
    }

    @Test fun signingInAgainUsesTheNewTokenForTheLiveSocket() = runTest {
        val kv = signedInKv()
        val c = controller(kv)
        c.resume(); runCurrent()
        c.openChat("c-ruth"); runCurrent()
        val token = "f".repeat(64)
        c.pause()
        kv.put(WebKeys.ACCOUNT, ACCOUNT.replace(TOKEN, token))
        c.resume(); runCurrent()
        assertEquals(token, live.last.token)
    }

    @Test fun startingAFellowshipCallEndsCallBibley() = runTest {
        var ended = 0
        CallGuard.endAiCall = { ended++ }
        try {
            val c = controller()
            c.resume(); runCurrent()
            c.calls.start("ruth"); runCurrent()
            assertEquals(1, ended)
        } finally { CallGuard.endAiCall = null }
    }
}
