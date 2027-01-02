package com.bibley.feature.account

import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class AccountClientTest {
    private val http = FakeHttp()
    private val client = AccountClient(http, keyOf = fakeKey)
    private val okLogin = """{"ok":true,"token":"t0k","user":{"id":"u1","username":"Oliver_Reads","display_name":"Oliver"}}"""

    @Test fun loginSendsTheKeyNotThePassword() = runTest {
        http.on("POST /api/auth/login", 200, okLogin)
        val r = client.login(" Oliver_Reads ", "secret123")
        assertEquals("t0k", r.str("token"))
        val q = http.seen.single()
        assertEquals("https://bibley-api.bibley.workers.dev/api/auth/login", q.url)
        assertEquals(JsonPrimitive("Oliver_Reads"), q.body!!["username"])
        assertEquals(JsonPrimitive("K(oliver_reads:secret123)"), q.body["key"])
        assertEquals(JsonPrimitive(2), q.body["kv"])
        assertNull(q.body["password"])
        assertFalse(q.headers.containsKey("Authorization"))
    }

    @Test fun upgradeNeededRetriesOnceWithThePassword() = runTest {
        http.on("POST /api/auth/login", 409, """{"ok":false,"error":"One moment - Bibley is updating your sign-in","code":"upgrade_needed"}""")
        http.on("POST /api/auth/login", 200, okLogin)
        client.login("old_friend", "pw1234")
        assertEquals(2, http.seen.size)
        val retry = http.seen[1].body!!
        assertEquals(JsonPrimitive("pw1234"), retry["password"])
        assertEquals(JsonPrimitive("K(old_friend:pw1234)"), retry["key"])
    }

    @Test fun serverWordsComeThrough() = runTest {
        http.on("POST /api/auth/login", 401, """{"ok":false,"error":"Wrong username or password","code":"wrong_password"}""")
        try { client.login("a_b", "nope12"); fail() } catch (e: AccountError) {
            assertEquals("Wrong username or password", e.message); assertEquals(401, e.status); assertEquals("wrong_password", e.code)
        }
        http.on("GET /api/auth/me", 502, "<html>bad gateway</html>")
        try { client.me("t"); fail() } catch (e: AccountError) { assertEquals("Server error 502", e.message) }
    }

    @Test fun offlineSaysSo() = runTest {
        http.offline = true
        try { client.login("a_b", "secret1"); fail() } catch (e: AccountError) { assertTrue(e.offline); assertEquals(AccountClient.OFFLINE_SYNC, e.message) }
        try { client.friends("t"); fail() } catch (e: AccountError) { assertEquals("You're offline. Friends needs a connection.", e.message) }
    }

    @Test fun registerChangePasswordDeleteAndBackupShapes() = runTest {
        http.on("POST /api/auth/register", 200, okLogin)
        client.register("New_One", "secret1", "Newbie")
        http.seen.last().let { assertEquals(JsonPrimitive("Newbie"), it.body!!["display_name"]); assertEquals(JsonPrimitive("K(new_one:secret1)"), it.body["key"]) }

        http.on("POST /api/auth/password", 200, """{"ok":true}""")
        client.changePassword("tok", "Oliver_Reads", "old111", "new222")
        http.seen.last().let {
            assertEquals("Bearer tok", it.headers["Authorization"])
            assertEquals(JsonPrimitive("K(oliver_reads:old111)"), it.body!!["current_key"])
            assertEquals(JsonPrimitive("K(oliver_reads:new222)"), it.body["new_key"])
            assertEquals(JsonPrimitive(2), it.body["kv"])
            assertNull(it.body["current_password"])
        }

        http.on("DELETE /api/auth/account", 200, """{"ok":true}""")
        client.deleteAccount("tok", "Oliver_Reads", "pw9999")
        http.seen.last().let { assertEquals("DELETE", it.method); assertEquals(JsonPrimitive("K(oliver_reads:pw9999)"), it.body!!["key"]) }

        http.on("GET /api/backup", 200, """{"ok":true,"kind":"bibley-backup","sync":{}}""")
        assertEquals("bibley-backup", client.backup("tok").str("kind"))
    }

    @Test fun friendsUseSupabaseWithTheSameToken() = runTest {
        http.on("GET /api/social/friends", 200, """{"ok":true,"incoming":[],"outgoing":[],"friends":[]}""")
        client.friends("tok")
        http.seen.last().let {
            assertEquals("https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley/api/social/friends", it.url)
            assertEquals("Bearer tok", it.headers["Authorization"])
        }
        http.on("DELETE /api/social/friends/sam%20b", 200, """{"ok":true}""")
        client.removeFriend("tok", "sam b")
        http.on("POST /api/social/friends/requests", 200, """{"ok":true,"status":"pending","user":{"username":"sam"}}""")
        client.sendFriendRequest("tok", " @sam ")
        assertEquals(JsonPrimitive("sam"), http.seen.last().body!!["username"])
        http.on("POST /api/social/friends/requests/7/accept", 401, """{"ok":false,"error":"Unauthorized"}""")
        try { client.acceptFriendRequest("tok", "7"); fail() } catch (e: AccountError) { assertEquals(AccountClient.FRIENDS_ENDED, e.message); assertTrue(e.signedOut) }
    }
}
