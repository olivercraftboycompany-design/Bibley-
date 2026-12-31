package com.bibley.feature.account

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class FriendsControllerTest {
    private val http = FakeHttp()
    private val now = 1_767_225_600_000L
    private val signedIn = mapOf(WebKeys.ACCOUNT to """{"token":"tok","user":{"id":"1","username":"abc"},"srv":"cf"}""")
    private val list = """{"ok":true,
      "incoming":[{"id":11,"user":{"username":"ruth","display_name":"Ruth"},"created_at":${now - 7_200_000}}],
      "outgoing":[{"id":"12","user":{"username":"boaz"},"created_at":${now - 30_000}}],
      "friends":[{"username":"naomi","display_name":"Naomi","avatar":"dove"},{"username":"obed"}]}"""

    private fun TestScope.controller(kv: InMemoryKvStore) =
        FriendsController(backgroundScope, AccountStore(kv), AccountClient(http, keyOf = fakeKey)) { now }.also { it.start(); runCurrent() }

    @Test fun loadsTheListWithTheAccountToken() = runTest {
        http.on("GET /api/social/friends", 200, list)
        http.on("GET /api/social/me", 200, """{"ok":true,"counts":{"requests":1,"invites":2,"encouragements":0}}""")
        val c = controller(InMemoryKvStore(signedIn))
        val f = c.list!!
        assertEquals(listOf("11"), f.incoming.map { it.id }); assertEquals("Ruth", f.incoming[0].user.name)
        assertEquals("boaz", f.outgoing[0].user.name); assertEquals(listOf("Naomi", "obed"), f.friends.map { it.name })
        assertEquals("2h ago", c.ago(f.incoming[0].createdAt)); assertEquals("just now", c.ago(f.outgoing[0].createdAt))
        assertEquals(2, c.counts["invites"])
        assertTrue(http.seen.all { it.headers["Authorization"] == "Bearer tok" })
    }

    @Test fun signedOutAndSwitchedOff() = runTest {
        val c = controller(InMemoryKvStore(mapOf("bibley_explore_v1" to """{"friends":false}""")))
        assertNull(c.account); assertFalse(c.friendsOn); assertTrue(http.seen.isEmpty())
    }

    @Test fun addAcceptDeclineCancelRemove() = runTest {
        http.on("GET /api/social/friends", 200, list)
        http.on("GET /api/social/me", 200, """{"ok":true,"counts":{"requests":1}}""")
        http.on("POST /api/social/friends/requests", 200, """{"ok":true,"status":"accepted","user":{"username":"jesse"}}""")
        http.on("POST /api/social/friends/requests/11/accept", 200, """{"ok":true,"user":{"username":"ruth","display_name":"Ruth"}}""")
        http.on("POST /api/social/friends/requests/11/decline", 200, """{"ok":true}""")
        http.on("DELETE /api/social/friends/requests/12", 200, """{"ok":true}""")
        http.on("DELETE /api/social/friends/naomi", 200, """{"ok":true}""")
        val c = controller(InMemoryKvStore(signedIn))
        var cleared = false
        c.add("@jesse") { cleared = true }; runCurrent()
        assertTrue(cleared); assertEquals("You and @jesse are now friends", c.notice)
        c.accept(c.list!!.incoming[0]); runCurrent()
        assertEquals("You and Ruth are now friends", c.notice); assertEquals(0, c.counts["requests"])
        c.decline(c.list!!.incoming[0]); runCurrent()
        c.cancel(c.list!!.outgoing[0]); runCurrent()
        c.remove("naomi"); runCurrent()
        assertEquals("Removed @naomi", c.notice)
        assertTrue(http.seen.any { it.method == "DELETE" && it.url.endsWith("/friends/requests/12") })
    }

    @Test fun errorsAreWordedLikeTheWeb() = runTest {
        http.on("GET /api/social/friends", 401, """{"ok":false,"error":"bad token"}""")
        val c = controller(InMemoryKvStore(signedIn))
        assertEquals(AccountClient.FRIENDS_ENDED, c.error!!.message); assertTrue(c.error!!.signedOut)
        http.on("POST /api/social/friends/requests", 404, """{"ok":false,"error":"No Bibley user with that username"}""")
        c.add("ghost") {}; runCurrent()
        assertEquals("No Bibley user with that username", c.notice)
    }
}
