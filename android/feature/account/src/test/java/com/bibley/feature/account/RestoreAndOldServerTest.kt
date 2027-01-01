package com.bibley.feature.account

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RestoreAndOldServerTest {
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private val now = 1_767_225_600_000L
    private val signedIn = """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""

    private fun TestScope.controller(kv: InMemoryKvStore) =
        AccountController(backgroundScope, AccountStore(kv), AccountClient(http, keyOf = fakeKey), nav::runWeb) { now }.also { it.start(); runCurrent() }

    private fun obj(s: String) = BibleyJson.parseToJsonElement(s) as JsonObject

    @Test fun restorePushesOnlyNewerBibleyKeys() {
        val out = AccountController.restoreItems(
            obj("""{"bibley_new":{"value":{"a":1},"updated_at":5},"bible_old":{"value":"x","updated_at":1},"bible_gone":{"value":null,"updated_at":9},"other":{"value":"x","updated_at":9}}"""),
            obj("""{"bible_old":{"value":"y","updated_at":2},"bible_gone":{"value":"z","updated_at":3}}"""),
        )
        assertEquals(setOf("bibley_new", "bible_gone"), out.keys)
        assertEquals("\"{\\\"a\\\":1}\"", out["bibley_new"]!!["value"].toString())
        assertEquals(JsonNull, out["bible_gone"]!!["value"])
    }

    @Test fun restoreAsksThenPushes() = runTest {
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"1","username":"abc"}}""")
        http.on("GET /api/sync", 200, """{"ok":true,"items":{}}""")
        http.on("POST /api/sync", 200, """{"ok":true,"items":{}}""")
        http.on("POST /api/migrate/writings", 200, """{"ok":true}""")
        val c = controller(InMemoryKvStore(mapOf(WebKeys.ACCOUNT to signedIn)))
        assertTrue(c.canRestore())
        c.restoreChosen("""{"kind":"bibley-backup","sync":{"bibley_prefs_v1":{"value":"{}","updated_at":1}},"writings":[{"id":"w1"}]}""")
        runCurrent()
        assertNotNull(c.pendingRestore)
        assertFalse(http.seen.any { it.url.endsWith("/api/sync") })
        c.restore(); runCurrent()
        assertEquals("Restored 1 items and 1 writings \u2713", c.notice)
        assertTrue(AccountWeb.AFTER_RESTORE in nav.ran)
    }

    @Test fun restoreRefusesSignedOutAndWrongFiles() = runTest {
        val c = controller(InMemoryKvStore())
        assertFalse(c.canRestore()); assertEquals("Sign in first", c.restoreAlert!!.title)
        c.restoreChosen("nope"); assertEquals("That file isn't a Bibley backup.", c.restoreAlert!!.message)
    }

    @Test fun refusedSignInGoesToTheWebForTheOldServer() = runTest {
        http.on("POST /api/auth/login", 401, """{"ok":false,"error":"Wrong username or password"}""")
        val kv = InMemoryKvStore()
        val c = controller(kv)
        c.submit("old_user", "pa\"ss'word", ""); runCurrent()
        assertEquals(AccountWeb.login("old_user", "pa\"ss'word"), nav.ran.last())
        assertTrue(c.busy)
        kv.applyWebSnapshot(mapOf(WebKeys.ACCOUNT to signedIn, AccountStore.LOGIN_STATUS_KEY to """{"state":"ok","error":"","t":$now}"""), true)
        runCurrent()
        assertEquals("Signed in", c.notice); assertNull(c.formError); assertFalse(c.busy)
    }

    @Test fun noAnswerFromThePageShowsTheServersWords() = runTest {
        http.on("POST /api/auth/login", 401, """{"ok":false,"error":"Wrong username or password"}""")
        val c = controller(InMemoryKvStore())
        c.submit("old_user", "secret1", ""); runCurrent()
        advanceTimeBy(AccountController.LOGIN_START_MS + 1); runCurrent()
        assertEquals("Wrong username or password", c.formError); assertFalse(c.busy)
    }
}
