package com.bibley.feature.account

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AccountControllerTest {
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private var now = 1_767_225_600_000L // 2026-01-01T00:00Z

    private fun TestScope.controller(kv: InMemoryKvStore) =
        AccountController(backgroundScope, AccountStore(kv), AccountClient(http, keyOf = fakeKey), nav::runWeb) { now }.also { it.start(); runCurrent() }

    @Test fun formChecksMatchTheWeb() = runTest {
        val c = controller(InMemoryKvStore())
        c.submit("ab", "secret1", ""); assertEquals("Username must be 3-24 letters, numbers, _ or -", c.formError)
        c.submit("good_name", "12345", ""); assertEquals("Password must be at least 6 characters", c.formError)
        assertTrue(http.seen.isEmpty())
    }

    @Test fun signInSavesTheSessionAndHandsItToTheWebSync() = runTest {
        val kv = InMemoryKvStore(mapOf(AccountStore.SYNC_META_KEY to """{"keys":{},"lt":{},"user":"someone","last":0}"""))
        http.on("POST /api/auth/login", 200, """{"ok":true,"token":"t0k","user":{"id":"u1","username":"Oliver_Reads","display_name":"Oliver"}}""")
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"u1","username":"Oliver_Reads","display_name":"Oliver"},"synced_keys":12,"is_admin":true}""")
        val c = controller(kv)
        c.submit("Oliver_Reads", "secret123", "")
        runCurrent()
        assertEquals("Oliver_Reads", c.account!!.user.username)
        assertTrue(kv.pending().any { it.key == WebKeys.ACCOUNT })
        assertTrue(Json.parseToJsonElement(kv.get(AccountStore.SYNC_META_KEY)!!).jsonObject["user"].toString() == "null")
        assertTrue(nav.ran.contains(AccountWeb.ADOPT))
        assertEquals("Signed in", c.notice)
        assertEquals("syncing", c.sync.state)
        assertEquals(12, c.syncedKeys); assertTrue(c.isAdmin)

        // The bridge pushed the native writes; the page reports its first sync and the line shows the web's numbers.
        kv.pending().forEach { kv.markPushed(it) }
        now += 2000
        kv.applyWebSnapshot(kv.dump() + mapOf(AccountStore.SYNC_STATUS_KEY to """{"state":"ok","error":"","signedIn":true,"t":$now}""",
            AccountStore.SYNC_META_KEY to """{"keys":{"a":{"h":"1"}},"user":"u1","last":$now}"""), complete = true)
        runCurrent()
        assertEquals("ok", c.sync.state)
        assertEquals("12 items synced \u00b7 last synced just now", c.sync.line)
        assertEquals("Synced", c.sync.badge)
    }

    @Test fun wrongPasswordShowsTheServersWords() = runTest {
        http.on("POST /api/auth/login", 401, """{"ok":false,"error":"Wrong username or password"}""")
        val c = controller(InMemoryKvStore())
        c.submit("someone", "secret1", ""); runCurrent()
        advanceTimeBy(AccountController.LOGIN_START_MS + 1); runCurrent() // the page (old server) doesn't answer here
        assertEquals("Wrong username or password", c.formError); assertNull(c.account)
    }

    @Test fun syncNowAsksThePageAndReportsTheResult() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""))
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"1","username":"abc"},"synced_keys":3}""")
        val c = controller(kv)
        c.syncNow(); runCurrent()
        assertEquals(AccountWeb.SYNC, nav.ran.last())
        assertEquals("Syncing\u2026", c.sync.line)
        now += 500
        kv.applyWebSnapshot(kv.dump() + (AccountStore.SYNC_STATUS_KEY to """{"state":"error","error":"Server error 500","signedIn":true,"t":$now}"""), true)
        runCurrent()
        assertEquals("Couldn't sync: Server error 500", c.notice)
        assertEquals("Couldn't sync: Server error 500", c.sync.line)
        assertEquals("Sync paused", c.sync.badge)
    }

    @Test fun autoSyncSwitchWritesTheRecordAndTellsThePage() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""))
        val c = controller(kv)
        c.setAuto(false); runCurrent()
        assertTrue(kv.get(WebKeys.ACCOUNT)!!.contains("\"auto\":false"))
        assertEquals(AccountWeb.setAuto(false), nav.ran.last())
        assertEquals("Auto-sync off", c.sync.badge)
    }

    @Test fun signOutEndsTheSessionAndKeepsTheData() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":false,"srv":"cf"}""", WebKeys.BOOKMARKS to "[]"))
        http.on("POST /api/auth/logout", 200, """{"ok":true}""")
        val c = controller(kv)
        c.signOut(); runCurrent()
        assertTrue("final sync must be attempted before revoking the session", kv.get(WebKeys.ACCOUNT) != null)
        assertTrue(http.seen.none { it.url.endsWith("/api/auth/logout") })
        val script = nav.ran.last()
        assertTrue(script.contains("B.sync({reason:'signout'})"))
        val request = Regex("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}").find(script)!!.value
        kv.applyWebSnapshot(mapOf(AccountStore.FINAL_SYNC_KEY to "stale-response"), complete = false)
        runCurrent()
        assertTrue(kv.get(WebKeys.ACCOUNT) != null)
        kv.applyWebSnapshot(mapOf(AccountStore.FINAL_SYNC_KEY to request), complete = false)
        runCurrent()
        assertNull(kv.get(WebKeys.ACCOUNT)); assertEquals("[]", kv.get(WebKeys.BOOKMARKS))
        assertTrue(http.seen.any { it.url.endsWith("/api/auth/logout") && it.headers["Authorization"] == "Bearer t" })
        assertEquals(AccountWeb.NOTICE_SIGNOUT, nav.ran.last())
        assertEquals("Signed out", c.notice); assertNull(c.account)
    }

    @Test fun signOutStillWorksOffline() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":false,"srv":"cf"}"""))
        http.offline = true
        val c = controller(kv)
        c.signOut(); runCurrent()
        assertTrue(kv.get(WebKeys.ACCOUNT) != null)
        advanceTimeBy(AccountController.SIGNOUT_SYNC_MS); runCurrent()
        assertNull(kv.get(WebKeys.ACCOUNT))
    }

    @Test fun deleteAndPasswordChange() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""))
        val c = controller(kv)
        c.changePassword("old111", "123"); assertEquals("New password must be at least 6 characters", c.pwError)
        http.on("POST /api/auth/password", 401, """{"ok":false,"error":"Wrong username or password"}""")
        c.changePassword("bad111", "new222"); runCurrent(); assertEquals("Wrong username or password", c.pwError)
        http.on("DELETE /api/auth/account", 401, """{"ok":false,"error":"Wrong username or password"}""")
        c.deleteAccount("nope11"); runCurrent()
        assertEquals("Couldn't delete: Wrong username or password", c.notice); assertTrue(kv.get(WebKeys.ACCOUNT) != null)
        http.routes.remove("DELETE /api/auth/account"); http.on("DELETE /api/auth/account", 200, """{"ok":true}""")
        c.deleteAccount("right1"); runCurrent()
        assertEquals("Account deleted", c.notice); assertNull(kv.get(WebKeys.ACCOUNT))
    }

    @Test fun backupComesFromTheServerNamedLikeTheWeb() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""))
        http.on("GET /api/backup", 200, """{"ok":true,"kind":"bibley-backup","format":1,"user":{"id":"1","username":"abc"},
            "sync":{"bibley_prefs_v1":{"value":"{}","updated_at":1},"bible_gone":{"value":null,"updated_at":2}},"writings":[{"id":"w1"}]}""")
        val c = controller(kv)
        var web = false
        c.prepareBackup { web = true }; runCurrent()
        val b = c.pendingBackup!!
        assertEquals("bibley-backup-abc-2026-01-01.json", b.fileName)
        assertEquals(1, b.items); assertEquals(1, b.writings)
        assertTrue(!b.text.contains("\"ok\"") && b.text.contains("\"kind\": \"bibley-backup\""))
        assertTrue(!web)
        c.backupSaved(b)
        assertEquals("Saved bibley-backup-abc-2026-01-01.json \u00b7 1 items, 1 writings", c.notice)
    }

    @Test fun backupFallsBackToTheWebWhenNoServerAnswers() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","user":{"id":"1","username":"abc"},"auto":true,"srv":"cf"}"""))
        http.on("GET /api/backup", 503, """{"ok":false,"error":"down"}""")
        val c = controller(kv)
        var web = 0
        c.prepareBackup { web++ }; runCurrent()
        assertEquals(1, web)
        // Signed out: the web builds the backup from this device.
        val c2 = controller(InMemoryKvStore())
        c2.prepareBackup { web++ }
        assertEquals(2, web)
    }

    @Test fun agoWording() {
        val t = 1_000_000_000_000L
        assertEquals("never", AccountController.ago(0, t))
        assertEquals("just now", AccountController.ago(t - 40_000, t))
        assertEquals("5 min ago", AccountController.ago(t - 300_000, t))
        assertEquals("3 h ago", AccountController.ago(t - 3 * 3_600_000, t))
    }
}
