package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.IOException

/**
 * The controller against a fake Worker and a fake socket, on virtual time: cache first, bootstrap, live messages over
 * the room socket (hello → catch-up poll, msg, edit, delete, react), reconnect back-off, keepalive, the 2.5 s poll
 * fallback, sending, unread/read pointers, sign-out. No real chat is touched.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class FellowshipControllerTest {
    private val t0 = 1_767_200_900_000L
    private val live = FakeLive()

    private fun TestScope.controller(kv: InMemoryKvStore, http: FakeHttp) =
        FellowshipController(backgroundScope, FsApi(http, kv, base = "https://api.test"), kv, live, clock = { t0 + testScheduler.currentTime }, jitter = { 0 })

    private fun polls(http: FakeHttp) = http.paths("/poll")

    @Test fun cacheFirstThenBootstrap() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.start()
        assertEquals("drawn from the web's cache before any request", listOf("c-ruth", "c-sam"), c.chats!!.map { it.id })
        assertEquals(2, c.unread); assertEquals(1, c.requests); assertEquals(2, c.servers.size); assertEquals("Reading John", c.status)
        assertEquals(listOf("ruth", "ana"), c.friendsOnline.map { it.username })
        assertTrue(http.requests.isEmpty())
        c.resume(); runCurrent()
        assertEquals(1, http.paths("/bootstrap").size)
        assertEquals("Bearer $TOKEN", http.requests.first().headers["Authorization"])
        assertEquals(3, c.mentions.total); assertEquals(3, c.mentionCounts.value!!.total)
        assertEquals("1", kv.get(FsKeys.SHARE_READING))
        assertEquals("""{"on":1}""", kv.get(FsKeys.ON))
        advanceTimeBy(301); runCurrent()
        assertEquals(1, polls(http).size)
        advanceTimeBy(600); runCurrent()
        val saved = BibleyJson.parseToJsonElement(kv.get(FsKeys.CACHE)!!).jsonObject
        assertEquals(ME_ID, saved["acct"]!!.jsonPrimitive.content)
        assertTrue(saved["d"]!!.jsonObject["x-web-only"] != null)
        assertEquals("no room open: 8 s like the web", 8000L, c.pollDelay())
    }

    @Test fun liveChatMessagesEditsDeletesReactions() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent()
        c.openChat("c-ruth"); runCurrent()
        val sock = live.last
        assertEquals("chat:c-ruth", sock.room); assertEquals(TOKEN, sock.token)
        assertEquals(5, c.room!!.messages.size)
        assertEquals(0, c.chats!!.first { it.id == "c-ruth" }.unread)
        val read = http.paths("/chats/c-ruth/read").single()
        assertEquals("""{"n":5}""", read.body)
        assertEquals("not live until the room says hello", 2500L, c.pollDelay())

        sock.push("""{"t":"hello","room":"chat:c-ruth","at":1}"""); runCurrent()
        assertTrue(c.isLive)
        val before = polls(http).size
        advanceTimeBy(301); runCurrent()
        val catchUp = polls(http).drop(before).first()
        assertTrue(catchUp.url, catchUp.url.contains("chat=c-ruth") && catchUp.url.contains("m=5"))
        assertEquals("live: the poll only carries calls and badges", 8000L, c.pollDelay())

        val m6 = msg(6, "ruth", "Ruth Abara", "Psalm 23 is next")
        sock.push("""{"t":"msg","room":"chat:c-ruth","message":$m6}"""); runCurrent()
        sock.push("""{"t":"msg","room":"chat:c-ruth","message":$m6}"""); runCurrent()
        sock.push("""{"t":"msg","room":"chat:someone-else","message":${msg(7, "x", "X", "not here")}}"""); runCurrent()
        assertEquals(listOf(1L, 2L, 3L, 4L, 5L, 6L), c.room!!.messages.map { it.n })
        assertEquals("Psalm 23 is next", c.room!!.messages.last().text)
        assertTrue(http.paths("/chats/c-ruth/read").any { it.body == """{"n":6}""" })
        assertTrue("someone else's message refreshes the chat list", http.requests.any { it.path == "/chats" })
        val cached = BibleyJson.parseToJsonElement(c.cacheJson().toString()).jsonObject["d"]!!.jsonObject["chat:c-ruth"]!!.jsonObject["messages"]!!.jsonArray
        assertEquals(6L, cached.last().jsonObject["n"]!!.jsonPrimitive.long)

        sock.push("""{"t":"edit","room":"chat:c-ruth","message":${msg(3, "ruth", "Ruth Abara", "This one (edited)", extra = ""","edited":5""")}}"""); runCurrent()
        sock.push("""{"t":"delete","room":"chat:c-ruth","id":"m1","n":1}"""); runCurrent()
        sock.push("""{"t":"react","room":"chat:c-ruth","id":"m6","n":6,"reactions":[{"e":"❤️","n":1,"users":["oliver"]}]}"""); runCurrent()
        val ms = c.room!!.messages
        assertEquals("This one (edited)", ms[2].text); assertEquals(5L, ms[2].edited)
        assertTrue(ms[0].deleted); assertEquals("", ms[0].text)
        assertEquals("❤️", ms[5].reactions.single().emoji)
        assertEquals("pong is ignored", 6, run { sock.push("pong"); runCurrent(); c.room!!.messages.size })
    }

    @Test fun reconnectBacksOffAndCatchesUp() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent()
        live.last.push("""{"t":"hello","room":"chat:c-ruth"}"""); runCurrent()
        live.last.drop(); runCurrent()
        assertFalse(c.isLive); assertEquals(2500L, c.pollDelay())
        assertEquals(1, live.opened.size)
        advanceTimeBy(999); runCurrent(); assertEquals(1, live.opened.size)
        advanceTimeBy(2); runCurrent(); assertEquals("redialled after 1 s", 2, live.opened.size)
        live.last.drop(); runCurrent()
        advanceTimeBy(1999); runCurrent(); assertEquals(2, live.opened.size)
        advanceTimeBy(2); runCurrent(); assertEquals("then 2 s", 3, live.opened.size)
        val before = polls(http).size
        live.last.push("""{"t":"hello","room":"chat:c-ruth"}"""); runCurrent()
        advanceTimeBy(1); runCurrent()
        assertEquals("a reconnect catches up at once over REST", before + 1, polls(http).size)
        assertTrue(c.isLive)
        live.opened.dropLast(1).forEach { assertTrue(it.room == "chat:c-ruth") }
    }

    @Test fun keepaliveAndSilentSocketIsRedialled() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent()
        val first = live.last
        advanceTimeBy(25_001); runCurrent()
        assertEquals(listOf("ping"), first.sent)
        advanceTimeBy(50_000); runCurrent()
        assertTrue("silent for 65 s: dropped", first.closed)
        advanceTimeBy(1_001); runCurrent()
        assertEquals(2, live.opened.size)
    }

    @Test fun sendingAndFailureKeepsTheText() = runTest {
        val kv = signedInKv(); var offline = false
        val http = FakeHttp(workerRoutes { m, p, _ -> if (offline && m == "POST" && p.endsWith("/messages")) throw IOException("down") else null })
        val c = controller(kv, http)
        c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent()
        c.draft = "Amen to that"; c.send(); runCurrent()
        val post = http.paths("/chats/c-ruth/messages").single()
        assertEquals("""{"text":"Amen to that","verse":null}""", post.body)
        assertEquals("", c.draft)
        assertEquals("Amen to that", c.room!!.messages.last().text)
        assertNull(c.sendError)
        offline = true
        c.draft = "  second  "; c.send(); runCurrent()
        assertEquals("second", c.draft); assertEquals("You're offline. Fellowship needs a connection.", c.sendError)
        c.draft = "   "; c.send(); runCurrent()
        assertEquals("blank is never sent", 2, http.paths("/chats/c-ruth/messages").size)
    }

    @Test fun withoutALiveTokenItPollsEvery2500ms() = runTest {
        val acct = ACCOUNT.replace(TOKEN, "legacy-token")
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to acct, FsKeys.CACHE to webCache()))
        var n = 5L
        val http = FakeHttp(workerRoutes { _, p, _ ->
            if (p.startsWith("/poll") && p.contains("chat=c-ruth")) {
                n++
                """{"ok":true,"now":1,"s":0,"unread":0,"requests":1,"stamp":1767200500000,"messages":[${msg(n, "ruth", "Ruth Abara", "polled $n")}],"changed":[${msg(2, "oliver", "Oliver", "edited by poll")}]}"""
            } else null
        })
        val c = controller(kv, http)
        c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent()
        assertTrue("no socket without a 64-hex token", live.opened.isEmpty())
        advanceTimeBy(2501); runCurrent()
        assertEquals(6L, c.room!!.lastN)
        advanceTimeBy(2501); runCurrent()
        assertEquals(7L, c.room!!.lastN)
        assertEquals("edited by poll", c.room!!.messages.first { it.n == 2L }.text)
        assertTrue(polls(http).last().url.contains("m=6"))
        assertTrue("edits since e", polls(http).last().url.contains("e="))
    }

    @Test fun serversChannelsAndSeen() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent()
        c.selectServer("k-grace"); runCurrent()
        assertEquals(3, c.community!!.channels.size)
        assertEquals(1767200600000, FsSeen(kv).all()["k-grace"])
        c.openChannel("k-grace"); runCurrent()
        assertEquals("channel:ch-general", c.room!!.key); assertEquals("channel:ch-general", live.last.room)
        assertTrue(c.room!!.messages.single().mentionsMe("oliver"))
        assertEquals("""{"n":30}""", http.paths("/communities/k-grace/channels/ch-general/read").single().body)
        c.draft = "Amen"; c.send(); runCurrent()
        assertEquals(listOf(30L, 31L), c.room!!.messages.map { it.n })
        c.closeRoom(); runCurrent()
        assertTrue(live.last.closed); assertEquals("", c.liveRoom)
    }

    @Test fun mentionInTheOpenRoomIsCleared() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent()
        assertEquals(1, c.mentions.inRoom("chat:c-ruth"))
        c.openChat("c-ruth"); runCurrent()
        assertEquals(0, c.mentions.inRoom("chat:c-ruth")); assertEquals(2, c.mentions.total)
    }

    @Test fun signedOutAndNoAccount() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes { _, p, _ -> if (p == "/bootstrap") httpError(401) else null })
        val c = controller(kv, http)
        c.resume(); runCurrent()
        assertEquals(Gate.EXPIRED, c.gate)
        val kv2 = InMemoryKvStore(); val http2 = FakeHttp(workerRoutes())
        val c2 = controller(kv2, http2)
        c2.resume(); runCurrent(); advanceTimeBy(30_000); runCurrent()
        assertEquals(Gate.NO_ACCOUNT, c2.gate); assertTrue(http2.requests.isEmpty())
        val kv3 = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"x","user":{"id":"u","username":"u"}}"""))
        val c3 = controller(kv3, FakeHttp(workerRoutes()))
        c3.start(); assertEquals(Gate.MOVING, c3.gate)
    }

    @Test fun pauseStopsSocketAndPoll() = runTest {
        val kv = signedInKv(); val http = FakeHttp(workerRoutes())
        val c = controller(kv, http)
        c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent()
        c.pause(); runCurrent()
        assertTrue(live.last.closed)
        val n = http.requests.size
        advanceTimeBy(120_000); runCurrent()
        assertEquals(n, http.requests.size)
        c.resume(); runCurrent()
        assertEquals("the open chat goes live again", 2, live.opened.size)
        assertNotNull(c.room)
    }
}
