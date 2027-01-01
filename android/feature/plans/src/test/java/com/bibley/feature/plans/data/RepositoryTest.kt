package com.bibley.feature.plans.data

import com.bibley.core.model.store.InMemoryKvStore
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** Native writes produce the web's JSON, and fields the native code does not know survive. */
class RepositoryTest {
    private val zone = TimeZone.getTimeZone("America/Chicago")
    private var now = at(2026, 12, 31, 9)
    private val clock = PlansClock(now = { now }, zone = { zone })

    private fun at(y: Int, m: Int, d: Int, h: Int): Long =
        Calendar.getInstance(zone).apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis

    private fun obj(s: String?) = PlansJson.parseToJsonElement(s!!).jsonObject

    @Test fun nextReadingUsesTheLastMatchingChapterInTheCurrentPlanDay() = runTest {
        val kv = InMemoryKvStore(mapOf(
            PlanKeys.PLAN to """{"id":"my","done":{"0":"skip"}}""",
            PlanKeys.MY_PLANS to """[{"id":"my","days":[[[0,1]],[[42,3],[0,7],[42,3,true],[18,23]]]}]""",
        ))
        val repo = PlansRepository(kv, clock)
        assertEquals(18 to 23, repo.nextReading(42, 3))
        assertNull(repo.nextReading(18, 23))
        assertNull(repo.nextReading(0, 1))
        kv.put(PlanKeys.PLAN, """{"id":"my","done":{}}""")
        assertNull(repo.nextReading(42, 3))
        repo.start("pp31")
        assertEquals(19 to 1, repo.nextReading(18, 4))
    }

    @Test fun startCompleteAndStreak() = runTest {
        val kv = InMemoryKvStore(mapOf(
            PlanKeys.ACTIVITY to """["2026-12-29","2026-12-30"]""",
            PlanKeys.READ to """{"Matthew-1":"2026-12-01","zz":1}""",
        ))
        val repo = PlansRepository(kv, clock)
        assertEquals("Gospels in 30 days started", repo.start("gospels30"))
        assertEquals(obj("""{"id":"gospels30","started":"2026-12-31","done":{}}"""), obj(kv.get(PlanKeys.PLAN)))
        var st = PlanLogic.state(repo.snapshot())!!
        assertEquals(0, st.idx); assertEquals(30, st.total); assertEquals(listOf(Ch(39, 1), Ch(39, 2)), st.today)
        assertEquals(Streak(2, false), PlanLogic.streak(repo.snapshot(), clock))

        assertEquals("Day 1 done ✓ · 3-day streak", repo.completeDay())
        st = PlanLogic.state(repo.snapshot())!!
        assertEquals(1, st.idx); assertEquals(1, st.doneCount); assertEquals(3, st.pct)
        val read = obj(kv.get(PlanKeys.READ))
        assertEquals("2026-12-01", read["Matthew-1"]!!.jsonPrimitive.content) // already read: kept
        assertEquals("2026-12-31", read["Matthew-2"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(1), read["zz"]) // unknown entries survive
        assertEquals(listOf("2026-12-29", "2026-12-30", "2026-12-31"), PlansJson.parseToJsonElement(kv.get(PlanKeys.ACTIVITY)!!).jsonArray.map { it.jsonPrimitive.content })
        assertEquals(Streak(3, true), PlanLogic.streak(repo.snapshot(), clock))
    }

    @Test fun switchingStashesAndResumeRestores() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.PLAN to """{"id":"nt90","started":"2026-12-01","done":{"0":"2026-12-01","1":"2026-12-02"},"extra":true}"""))
        val repo = PlansRepository(kv, clock)
        repo.start("pp31")
        val stash = obj(kv.get(PlanKeys.STASH))["nt90"]!!.jsonObject
        assertEquals("2026-12-01", stash["started"]!!.jsonPrimitive.content)
        assertEquals(2, stash["done"]!!.jsonObject.size)
        assertEquals(2, PlanLogic.pausedDays(repo.snapshot(), "nt90"))
        assertEquals("Resumed New Testament in 90 days", repo.start("nt90", resume = true))
        val p = obj(kv.get(PlanKeys.PLAN))
        assertEquals("2026-12-01", p["started"]!!.jsonPrimitive.content)
        assertEquals(2, p["done"]!!.jsonObject.size)
        assertFalse(obj(kv.get(PlanKeys.STASH)).containsKey("nt90"))
        // pp31 had no progress, so nothing was stashed for it
        assertFalse(obj(kv.get(PlanKeys.STASH)).containsKey("pp31"))
    }

    @Test fun customPlanRestDaysKeepTheStreak() = runTest {
        // Mon-Fri plan; 2026-12-26/27 is a weekend
        val my = """[{"id":"mine1","v":1,"name":"Weekdays","days":[[[42,1],[42,2,1]],[[42,3]],[[42,4]]],"weekdays":[1,2,3,4,5],"blurb":"3 days","cfg":{"x":1}}]"""
        val kv = InMemoryKvStore(mapOf(PlanKeys.MY_PLANS to my,
            PlanKeys.PLAN to """{"id":"mine1","started":"2026-12-20","done":{}}""",
            PlanKeys.ACTIVITY to """["2026-12-24","2026-12-25","2026-12-28","2026-12-29","2026-12-30"]"""))
        now = at(2027, 1, 2, 10) // Saturday
        val repo = PlansRepository(kv, clock)
        val s = repo.snapshot()
        assertTrue(PlanLogic.restTest(s, clock)("2027-01-02"))
        // Thu 12-31 and Fri 1-1 missed: streak broken there, so it counts from Saturday (rest) back to Friday (missed) = 0
        assertEquals(0, PlanLogic.streak(s, clock).n)
        now = at(2026, 12, 28, 10) // Monday after a weekend of rest
        assertEquals(Streak(3, true), PlanLogic.streak(repo.snapshot(), clock))
        val st = PlanLogic.state(repo.snapshot())!!
        assertEquals("Weekdays", st.def.name); assertTrue(st.def.custom)
        assertEquals(listOf(Ch(42, 1), Ch(42, 2, true)), st.today)
        repo.completeDay()
        val read = obj(kv.get(PlanKeys.READ))
        assertTrue(read.containsKey("John-1")); assertFalse(read.containsKey("John-2")) // part of a chapter is not a chapter read
    }

    @Test fun adventCatchUpSkipsEarlierDays() = runTest {
        val kv = InMemoryKvStore()
        now = at(2026, 12, 3, 8)
        val repo = PlansRepository(kv, clock)
        repo.start("advent")
        assertEquals(4, repo.adventCatchUpDay())
        repo.adventSkipTo(4)
        val st = PlanLogic.state(repo.snapshot())!!
        assertEquals(4, st.idx); assertEquals("A king forever", st.def.titles!![st.idx])
        assertEquals("skip", st.done["0"]!!.jsonPrimitive.content)
    }

    @Test fun finishedPlanSaysComplete() = runTest {
        val done = (0 until 31).joinToString(",") { "\"$it\":\"2026-12-01\"" }
        val kv = InMemoryKvStore(mapOf(PlanKeys.PLAN to """{"id":"pp31","started":"2026-12-01","done":{$done}}"""))
        val st = PlanLogic.state(PlansRepository(kv, clock).snapshot())!!
        assertTrue(st.complete); assertEquals(100, st.pct)
        assertNull(PlansRepository(kv, clock).completeDay())
    }

    @Test fun damagedValuesCountAsMissing() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.PLAN to "[1,2]", PlanKeys.ACTIVITY to "{oops", PlanKeys.MY_PLANS to """{"a":1}"""))
        val s = PlansRepository(kv, clock).snapshot()
        assertNull(PlanLogic.state(s)); assertEquals(0, PlanLogic.streak(s, clock).n)
    }

    @Test fun votdCachesLikeTheWeb() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.VOTD to """{"2026-12-30|web":{"ref":"x","text":"old"}}"""))
        val ref = Votd.ref("2026-12-31"); val r = parseRef(ref)!!
        var calls = 0
        val src = VerseSource { ver, b, c -> calls++; if (ver == "zzz") emptyMap() else if (b == r.b && c == r.c) mapOf(r.from to "  The   verse  text ") else emptyMap() }
        val v = Votd.load(kv, src, clock, "zzz")!!
        assertEquals("The verse text", v.text); assertEquals("web", v.version)
        val store = obj(kv.get(PlanKeys.VOTD))
        assertEquals(setOf("2026-12-31|zzz"), store.keys) // yesterday's entry dropped
        Votd.load(kv, src, clock, "zzz"); assertEquals(2, calls) // second load comes from the cache
    }

    @Test fun wisdomSavesAndCountsDays() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.WISDOM_DAYS to """["2026-12-29","2026-12-30"]"""))
        val w = Wisdom(listOf(Wisdom.Passage("Proverbs 3:5-6", "Trust", "Note")))
        assertEquals(2, Wisdom.streak(kv.get(PlanKeys.WISDOM_DAYS), clock))
        Wisdom.markOpened(kv, clock.day())
        assertEquals(3, Wisdom.streak(kv.get(PlanKeys.WISDOM_DAYS), clock))
        val d = w.pick(clock.day())
        assertTrue(Wisdom.toggleSave(kv, d, now))
        val saved = obj(kv.get(PlanKeys.WISDOM_SAVED))["Proverbs 3:5-6"]!!.jsonObject
        assertEquals("2026-12-31", saved["day"]!!.jsonPrimitive.content)
        assertFalse(Wisdom.toggleSave(kv, d, now))
        assertTrue(obj(kv.get(PlanKeys.WISDOM_SAVED)).isEmpty())
    }

    @Test fun progressCountsReaderAndBitmapMarks() {
        // Genesis 1 read in the reader; Genesis 2 (25 verses) half marked as a bitmap; Psalm 117 marked whole
        val bits = ByteArray(4).also { for (i in 0 until 12) it[i shr 3] = (it[i shr 3].toInt() or (1 shl (i and 7))).toByte() }
        val b64 = java.util.Base64.getEncoder().encodeToString(bits)
        val p = """{"v":1,"c":{"Genesis-2":"$b64","Psalms-117":1},"x":{},"g":{}}"""
        val s = Progress.stats(p, """{"Genesis-1":"2026-12-01"}""")
        assertEquals(2, s.ch); assertEquals(1, s.part); assertEquals(31 + 12 + 2, s.v)
        assertEquals("0.1%", Progress.pctText(s.pct)); assertEquals("2 of 1,189 chapters · OT <1% · NT 0%", Progress.cardSub(s))
        assertEquals("42%", Progress.pctText(42.7)); assertEquals("4.5%", Progress.pctText(4.5)); assertEquals("100%", Progress.pctText(100.0))
    }

    @Test fun memoryDeckRoundTrip() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.MEMVERSES to """{"v":1,"cards":{"x-1-1":{"id":"x-1-1","del":5}},"log":{},"custom":"keep"}"""))
        val mv = MemoryVerses(kv, clock)
        val (card, existed) = mv.add(42, 3, listOf(17, 16, 16), "For God <i>so</i> loved", "kjv")!!
        assertFalse(existed); assertEquals("John-3-16.17", card.id); assertEquals("John 3:16-17", card.ref); assertEquals("For God so loved", card.text)
        assertTrue(mv.add(42, 3, listOf(16, 17), "", "kjv")!!.second)
        var d = mv.deck()
        assertEquals("keep", d["custom"]!!.jsonPrimitive.content)
        assertEquals(listOf("John-3-16.17"), mv.queue(d))
        var st = mv.stats(d, mv.prefs()); assertEquals(1, st.total); assertEquals(1, st.due); assertEquals(1, st.newDue)

        // a field the web adds later survives a grade
        kv.put(PlanKeys.MEMVERSES, d.edit { this["cards"] = MemoryVerses.cards(d).edit { this["John-3-16.17"] = (this["John-3-16.17"] as JsonObject).edit { put("future", JsonPrimitive("x")) } } }.encode())
        val (prev, graded) = mv.grade("John-3-16.17", 3)!!
        assertEquals("learn", graded.state); assertEquals("x", graded.raw["future"]!!.jsonPrimitive.content); assertEquals(3, graded.raw.int("grade"))
        d = mv.deck(); assertEquals(1, MemoryVerses.log(d)["2026-12-31"]!!.jsonPrimitive.content.toInt())
        st = mv.stats(d, mv.prefs()); assertEquals(1, st.today); assertEquals(1, st.streak)
        mv.undoGrade(prev)
        d = mv.deck(); assertEquals("new", mv.get(d, "John-3-16.17")!!.state); assertEquals(0, MemoryVerses.log(d)["2026-12-31"]!!.jsonPrimitive.content.toInt())

        // session: Good on a new card brings it back in 10 minutes, so it stays in the session
        val sess = ReviewSession(mv.queue(mv.deck()), practice = false)
        val id = sess.nextId(mv.deck(), mv, now)!!
        val (p2, c2) = mv.grade(id, 3, now)!!
        sess.graded(id, p2, c2, 3, now)
        assertEquals(listOf(id), sess.ids); assertEquals(0, sess.done)
        val (p3, c3) = mv.grade(id, 4, now + 600_000)!!
        sess.graded(id, p3, c3, 4, now + 600_000)
        assertEquals(1, sess.done); assertNull(sess.nextId(mv.deck(), mv, now).takeIf { sess.ids.isNotEmpty() })
        assertEquals("review", mv.get(mv.deck(), id)!!.state)

        mv.reset(id); assertEquals("new", mv.get(mv.deck(), id)!!.state)
        mv.remove(id); assertNull(mv.get(mv.deck(), id))
        assertNotNull(MemoryVerses.cards(mv.deck())[id]!!.jsonObject["del"])
    }

    @Test fun oldMemorizeVersesImportOnce() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.MEMORIZE_OLD to """{"verses":{"Psalms-119-11":{"text":"Thy word","version":"kjv","added":123},"bad":{"bookIdx":0,"chapter":1,"verseNum":1,"text":"In the beginning"}}}"""))
        val mv = MemoryVerses(kv, clock)
        assertEquals(2, mv.importOld()); assertEquals(0, mv.importOld())
        val d = mv.deck()
        assertEquals("Psalm 119:11", mv.get(d, "Psalms-119-11")!!.ref); assertEquals(123L, mv.get(d, "Psalms-119-11")!!.added)
        assertEquals("Genesis 1:1", mv.get(d, "Genesis-1-1")!!.ref)
    }

    @Test fun whenTextReadsLikeTheWeb() {
        val mv = MemoryVerses(InMemoryKvStore(), clock)
        assertEquals("now", mv.whenText(now - 1)); assertEquals("in 5 min", mv.whenText(now + 5 * 60_000)); assertEquals("later today", mv.whenText(now + 3 * 3_600_000))
        assertEquals("tomorrow", mv.whenText(at(2027, 1, 1, 8))); assertEquals("in 3 days", mv.whenText(at(2027, 1, 3, 8)))
    }

    @Test fun parsesReferences() {
        assertEquals(VerseRef(18, 119, 11, 11), parseRef("Psalm 119:11"))
        assertEquals(VerseRef(42, 3, 16, 18), parseRef("john 3:16–18"))
        assertEquals(VerseRef(61, 1, 9, 9), parseRef("1 John 1:9"))
        assertNull(parseRef("Hezekiah 1:1")); assertNull(parseRef("John 99:1"))
    }
}
