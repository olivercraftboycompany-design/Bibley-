package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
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

/** Pure logic: the web's cache/seen formats, message merging, badges, mentions, the socket back-off and the web scripts. */
class FsLogicTest {
    private fun o(s: String) = BibleyJson.parseToJsonElement(s).jsonObject

    @Test fun accountNeedsTokenUserAndNewServer() {
        val a = FsAccount.of(ACCOUNT)!!
        assertEquals("oliver", a.username); assertEquals(ME_ID, a.id); assertTrue(a.onNewServer); assertEquals(TOKEN, a.liveToken)
        assertNull(FsAccount.of("""{"user":{"id":"x"}}"""))
        assertNull(FsAccount.of("not json"))
        val old = FsAccount.of("""{"token":"abc","user":{"id":"x","username":"x"}}""")!!
        assertFalse(old.onNewServer); assertNull(old.liveToken)
        assertNull(FsAccount.of("""{"token":"short","user":{"id":"x","username":"x"},"srv":"cf"}""")!!.liveToken) // only a 64-hex token rides the socket
    }

    @Test fun cacheRoundTripKeepsWebFieldsAndFormat() = runBlocking {
        val kv = signedInKv()
        val c = FsCache(kv)
        c.load(ME_ID)
        assertNotNull(c["chats"]); assertNotNull(c["x-web-only"])
        assertFalse("same value is not a change", c.set("chats", c["chats"]!!))
        c.set("chat:c-ruth", o(chatJson(msgs = (1L..80L).map { msg(it, "ruth", "Ruth", "m$it") })))
        c.save(99)
        val j = o(kv.get(FsKeys.CACHE)!!)
        assertEquals(1L, j["v"]!!.jsonPrimitive.long); assertEquals(ME_ID, j["acct"]!!.jsonPrimitive.content); assertEquals(99L, j["at"]!!.jsonPrimitive.long)
        assertEquals(7L, j["webOnlyTop"]!!.jsonPrimitive.long)
        val d = j["d"]!!.jsonObject
        assertTrue(d.keys.containsAll(listOf("me", "chats", "friends", "coms", "notes")))
        val msgs = d["chat:c-ruth"]!!.jsonObject["messages"]!!.jsonArray
        assertEquals("trimmed to the web's 60", 60, msgs.size)
        assertEquals(80L, msgs.last().jsonObject["n"]!!.jsonPrimitive.long)
        assertEquals(listOf("chat:c-ruth"), j["order"]!!.jsonArray.map { it.jsonPrimitive.content })
        assertEquals("a key this version doesn't know survives", true, d["x-web-only"]!!.jsonObject["keep"]!!.jsonPrimitive.content.toBoolean())
    }

    @Test fun cacheOfAnotherAccountIsIgnored() = runBlocking {
        val c = FsCache(signedInKv())
        c.load("someone-else")
        assertNull(c["chats"])
        c.load(null); assertNull(c.toJson(1))
    }

    @Test fun orderKeepsThe24MostRecentConversations() = runBlocking {
        val c = FsCache(InMemoryKvStore())
        c.load(ME_ID)
        (1..30).forEach { c.set("chat:c$it", o("""{"id":"c$it","messages":[]}""")) }
        c.set("chat:c3", o("""{"id":"c3","messages":[],"x":1}"""))
        val order = c.toJson(1)!!["order"]!!.jsonArray.map { it.jsonPrimitive.content }
        assertEquals(24, order.size); assertEquals("chat:c3", order.last()); assertFalse("chat:c1" in order)
    }

    @Test fun seenKeepsNewestAndOtherEntries() = runBlocking {
        val kv = InMemoryKvStore(mapOf(FsKeys.SEEN to """{"k-other":5,"k-grace":100}"""))
        val s = FsSeen(kv)
        s.mark("k-grace", 50); assertEquals(100L, s.all()["k-grace"])
        s.mark("k-grace", 150); s.mark("k-new", 7)
        assertEquals(mapOf("k-other" to 5L, "k-grace" to 150L, "k-new" to 7L), s.all())
        val rows = ServerRow.list(BibleyJson.parseToJsonElement(COMS))
        assertNull("never seen: no pip (the web marks it seen)", serverUnread(rows[0], emptyMap()))
        assertEquals(true, serverUnread(rows[0], mapOf("k-grace" to 1L)))
        assertEquals(false, serverUnread(rows[0], mapOf("k-grace" to 1767200600000)))
    }

    @Test fun tabBadgeCountsLikeTheWebDock() {
        // 2 unread in the direct chat (the retired group's 5 don't count) + 1 incoming request + 2 channel mentions
        val m = Mentions(3, mapOf("channel:ch-prayer" to 2, "chat:c-ruth" to 1), mapOf("k-grace" to 2))
        assertEquals(5, tabBadge(webCache(), ACCOUNT, m))
        assertEquals(3, tabBadge(webCache(), ACCOUNT, null))
        assertEquals("signed out", 0, tabBadge(webCache(), null, m))
        assertEquals("cache of someone else", 2, tabBadge(webCache().replace("\"acct\":\"$ME_ID\"", "\"acct\":\"x\""), ACCOUNT, m))
    }

    @Test fun mergeDedupesSortsAndReplaces() {
        val a = listOf(o(msg(1, "a", "A", "one")), o(msg(3, "a", "A", "three")))
        val add = listOf(o(msg(2, "a", "A", "two")), o(msg(3, "a", "A", "three again")), o(msg(4, "a", "A", "four")), o("""{"n":0}"""))
        val m = mergeMessages(a, add)
        assertEquals(listOf(1L, 2L, 3L, 4L), m.map { it.l("n") })
        assertEquals("three", m[2].s("text"))
        assertEquals("three again", mergeMessages(a, add, replace = true)[2].s("text"))
        assertEquals(4L, maxN(m))
        assertEquals(100, mergeMessages(emptyList(), (1L..150L).map { o(msg(it, "a", "A", "x")) }).size)
    }

    @Test fun messagesParseEveryWebShape() {
        val ms = FsMessage.list(BibleyJson.parseToJsonElement("[" + RUTH_MSGS.joinToString(",") + "]"))
        assertEquals(5, ms.size)
        assertEquals(1767200130000, ms[1].edited)
        assertEquals("John 3:16", ms[2].verse!!.ref); assertEquals(42, ms[2].verse!!.b)
        assertEquals("🙏", ms[2].reactions.single().emoji); assertTrue("oliver" in ms[2].reactions.single().users)
        assertTrue(ms[3].deleted)
        assertEquals("oliver", ms[4].replyTo!!.username)
        val ping = FsMessage.of(o(msg(9, "ana", "Ana", "hi @oliver", extra = ""","mentions":{"users":["Oliver"],"everyone":false,"here":false}""")))!!
        assertTrue(ping.mentionsMe("oliver")); assertFalse(ping.mentionsMe("ruth"))
        assertEquals(listOf("c-ruth", "c-sam"), ChatRow.list(BibleyJson.parseToJsonElement(CHATS)).map { it.id })
        val k = Community.of(BibleyJson.parseToJsonElement(COMMUNITY))!!
        assertEquals(3, k.channels.size); assertEquals(41, k.members); assertFalse(k.inviteOnly)
    }

    @Test fun mentionsClearForARoom() {
        val m = Mentions.of(BibleyJson.parseToJsonElement("""{"total":3,"rooms":{"channel:ch-prayer":2,"chat:c-ruth":1},"servers":{"k-grace":2}}"""))!!
        assertEquals(2, m.channels)
        val c = m.cleared("channel:ch-prayer", "k-grace")
        assertEquals(1, c.total); assertEquals(0, c.inRoom("channel:ch-prayer")); assertNull(c.servers["k-grace"])
        assertEquals(m, m.cleared("channel:none", null))
    }

    @Test fun reconnectBackOffMatchesTheWeb() {
        assertEquals(listOf(1000L, 2000L, 4000L, 8000L, 16000L, 30000L, 30000L), (0..6).map { liveRetryDelay(it, 0) })
        assertEquals(1399L, liveRetryDelay(0, 399))
    }

    @Test fun agoAndHueAndInitials() {
        val now = 10_000_000_000L
        assertEquals("now", ago(now - 5_000, now) { "" })
        assertEquals("5m", ago(now - 5 * 60_000, now) { "" })
        assertEquals("3h", ago(now - 3 * 3_600_000, now) { "" })
        assertEquals("2d", ago(now - 2 * 86_400_000L, now) { "" })
        assertEquals("Dec 1", ago(now - 9 * 86_400_000L, now) { "Dec 1" })
        assertEquals("", ago(0, now) { "x" })
        // same as the web: h = (h * 31 + code) % 360 from 7
        var h = 7; for (ch in "k-grace") h = (h * 31 + ch.code) % 360
        assertEquals(h, hue("k-grace"))
        assertEquals("GC", initials("Grace Church Youth")); assertEquals("?", initials(""))
    }

    @Test fun webScriptsOnlyCarrySafeIds() {
        val s = WebFs.chat("c-ruth", "callchat")
        assertTrue(s.contains("BibleyFellowship")); assertTrue(s.contains("data-id=\\\"c-ruth\\\"")); assertTrue(s.contains("callchat"))
        assertFalse(WebFs.chat("x\"];alert(1)//", "callchat").contains("alert"))
        assertTrue(WebFs.server("k-grace", "ch-john", "members").contains("ch-john"))
        assertTrue(WebFs.section("notes").contains("F.open(\"notes\")"))
    }

    @Test fun roomNames() {
        assertTrue(ROOM_RE.matches("chat:c-ruth")); assertTrue(ROOM_RE.matches("channel:ch-general"))
        assertFalse(ROOM_RE.matches("user:u1")); assertFalse(ROOM_RE.matches("chat:a/b"))
    }

    @Test fun shareReadingFlagUsesTheWebKey() { assertEquals("bibley_share_reading_v1", FsKeys.SHARE_READING); assertEquals("bibley_account_v1", WebKeys.ACCOUNT) }

    @Suppress("unused") private fun unused(x: JsonObject) = x + ("a" to JsonPrimitive(1))
}
