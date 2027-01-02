package com.bibley.feature.plans.data

import com.bibley.core.model.store.InMemoryKvStore
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

/** Reading progress marks, Recap's index and totals and the older Memorize list: web JSON in, web JSON out, unknown fields kept. */
class Round3DataTest {
    private val zone = TimeZone.getTimeZone("America/Chicago")
    private val now = at(2026, 12, 31, 9)
    private val clock = PlansClock(now = { now }, zone = { zone })
    private fun at(y: Int, m: Int, d: Int, h: Int): Long = Calendar.getInstance(zone).apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis
    private fun obj(s: String?) = PlansJson.parseToJsonElement(s!!).jsonObject

    // ---- Reading progress (bibley_progress_v1) ----

    @Test fun verseBitmapsAreTheWebsBase64() {
        // btoa(String.fromCharCode(...bytes)) in bibley-progress.js: verses 1-3 and 9 of a 10-verse chapter -> bytes 0x07, 0x01
        val bits = IntArray(10).also { it[0] = 1; it[1] = 1; it[2] = 1; it[8] = 1 }
        assertEquals("BwE=", ProgressMarks.enc(bits))
        assertArrayEquals(bits, ProgressMarks.dec("BwE=", 10))
        val big = IntArray(176) { if (it % 3 == 0) 1 else 0 }
        assertArrayEquals(big, ProgressMarks.dec(ProgressMarks.enc(big), 176))
    }

    @Test fun marksRoundTripAndKeepUnknownFields() = runTest {
        val kv = InMemoryKvStore(mapOf(
            PlanKeys.PROGRESS to """{"v":1,"c":{"Genesis-1":1},"x":{},"g":{"grp1":["Ruth-1","Ruth-2","nope"]},"zz":{"keep":true}}""",
            PlanKeys.READ to """{"Psalms-23":"2026-12-30","John-3":"2026-12-29","odd":1}""",
        ))
        val repo = ProgressMarks.Repo(kv) { now }
        var s = repo.snap()
        assertEquals("reader", ProgressMarks.chState(s, 18, 23).src)
        assertEquals("group", ProgressMarks.chState(s, 7, 1).src)
        assertTrue(ProgressMarks.chState(s, 0, 1).full)

        // a group chapter marked not read is remembered in x; a reader mark cleared when unmarked
        repo.setChapter(7, 1, false)
        repo.setChapter(18, 23, false)
        // part of a chapter: Psalm 1 has 6 verses
        repo.toggleVerse(18, 1, 2); repo.toggleVerse(18, 1, 5)
        repo.setBook(56, true) // Philemon
        val d = obj(kv.get(PlanKeys.PROGRESS))
        assertEquals(JsonPrimitive(1), d["x"]!!.jsonObject["Ruth-1"])
        assertEquals(JsonPrimitive(true), d["zz"]!!.jsonObject["keep"])
        assertEquals(ProgressMarks.enc(intArrayOf(0, 1, 0, 0, 1, 0)), d["c"]!!.jsonObject["Psalms-1"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(1), d["c"]!!.jsonObject["Philemon-1"])
        assertEquals(JsonPrimitive(now), d["t"])
        val read = obj(kv.get(PlanKeys.READ))
        assertFalse(read.containsKey("Psalms-23"))
        assertEquals("2026-12-29", read["John-3"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(1), read["odd"])

        s = repo.snap()
        val ps1 = ProgressMarks.chState(s, 18, 1)
        assertTrue(ps1.part); assertEquals(2, ps1.n); assertEquals(6, ps1.of)
        assertFalse(ProgressMarks.chState(s, 7, 1).full)
        assertTrue(ProgressMarks.chState(s, 7, 2).full)
        // all verses ticked -> the whole chapter, stored as 1
        for (v in listOf(1, 3, 4, 6)) repo.toggleVerse(18, 1, v)
        assertEquals(JsonPrimitive(1), obj(kv.get(PlanKeys.PROGRESS))["c"]!!.jsonObject["Psalms-1"])
        // and a book's totals
        val ruth = ProgressMarks.books(repo.snap()).first { it.b == 7 }
        assertEquals(1, ruth.ch); assertEquals(4, ruth.chs)
    }

    @Test fun openedButNotMarkedComesFromTheDayLog() = runTest {
        val kv = InMemoryKvStore(mapOf(
            ProgressMarks.DAYLOG to """{"v":1,"d":{"2026-12-30":{"devA":{"s":300,"o":["Mark-2","Genesis-1","Bogus-9"]}},"2026-12-31":{"devB":{"s":60,"o":["Mark-1"]}}}}""",
            PlanKeys.PROGRESS to """{"v":1,"c":{"Genesis-1":1},"x":{},"g":{}}""",
        ))
        assertEquals(listOf(40 to 1, 40 to 2), ProgressMarks.Repo(kv) { now }.openedNotRead())
    }

    // ---- Recap (bibley-recap.js buildIndex / aggregate) ----

    private fun recapData(): Map<String, String> = mapOf(
        PlanKeys.READ to """{"Ruth-1":"2026-12-29","Ruth-2":"2026-12-29","Ruth-3":"2026-12-30","Ruth-4":"2026-12-31","John-1":"2026-12-31","John-2":"2026-11-15","bad":"x"}""",
        PlanKeys.ACTIVITY to """["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2026-11-15"]""",
        PlanKeys.PLAN to """{"id":"gospels30","started":"2026-12-29","done":{"0":"2026-12-29","1":"2026-12-30"}}""",
        RecapKeys.NOTES to """{"n1":{"ref":"John 1:1","bookIdx":42,"chapter":1,"verseNum":1,"text":"In the beginning","verseText":"In the beginning was the Word","added":${at(2026, 12, 31, 8)}},"n2":{"text":"","added":${at(2026, 12, 31, 8)}}}""",
        RecapKeys.HL to """{"h1":{"bookIdx":7,"chapter":1,"verseNum":16,"text":"Whither thou goest","color":"gold","added":${at(2026, 12, 30, 20)}}}""",
        RecapKeys.VBM to """{"b1":{"ref":"Ruth 4:14","bookIdx":7,"chapter":4,"verseNum":14,"added":"2026-12-31T10:00:00.000Z"}}""",
        RecapKeys.MEM to """{"v":1,"verses":{"ref:John_1:1":{"ref":"John 1:1","text":"In the beginning","added":${at(2026, 12, 20, 9)},"practiced":${at(2026, 12, 31, 7)}}}}""",
        RecapKeys.LOG to """{"v":1,"d":{"2026-12-31":{"devA":{"s":900,"o":["John-1","John-3"],"im":2},"devB":{"s":300,"o":[]}},"2026-12-27":{"devA":{"s":30,"o":[]}}}}""",
    )

    @Test fun indexAndTotals() = runTest {
        val r = Recap(clock)
        val idx = r.buildIndex(r.load(InMemoryKvStore(recapData())))
        assertEquals("2026-11-15", idx.first)
        assertEquals("gospels30", idx.planId)
        val d31 = idx.days["2026-12-31"]!!
        assertEquals(listOf(7 to 4, 42 to 1), d31.read.sortedBy { it.first })
        assertEquals(1200.0, d31.secs, 0.0)
        assertEquals(setOf("John-1", "John-3"), d31.opened)
        assertEquals(2.0, d31.im, 0.0)
        assertEquals(1, d31.notes.size) // the empty note is not counted
        assertEquals("John 1:1", d31.notes[0].ref)
        assertEquals(1, d31.saved.size); assertEquals(1, d31.memPr.size)
        assertEquals(listOf(1, 2), (idx.days["2026-12-29"]!!.plan + idx.days["2026-12-30"]!!.plan))
        assertEquals("gold", idx.days["2026-12-30"]!!.hls.single().color)

        val week = r.aggregate(idx, "2026-12-27", "2027-01-02")
        assertEquals(5, week.total) // 27..31; Jan 1-2 are in the future
        assertEquals(4, week.active) // 27 has only 30 seconds
        assertEquals(4, week.best)
        assertEquals(5, week.read.size)
        assertEquals(listOf(7 to 4, 42 to 1), week.top)
        assertEquals(listOf(7), week.finished) // Ruth 1-4 all read, last on the 31st; John is not
        assertEquals(listOf(42 to 3), week.openedOnly)
        assertEquals(22 + 23 + 18 + 22 + 51, week.verses)
        assertEquals(1 + 1 + 1 + 0, week.marks) // note, highlight, saved verse (memorised earlier in the month)
        assertEquals(listOf(1, 2), week.plan)
        assertEquals("2026-12-29" to 2, week.bestDay)
        assertEquals(2.0, week.im, 0.0)
        assertEquals(RStreak(4, true), r.currentStreak(idx))

        val month = r.aggregate(idx, "2026-12-01", "2026-12-31")
        assertEquals(31, month.total)
        assertEquals(1, month.memAdded.size)
        val year = r.aggregate(idx, "2026-01-01", "2026-12-31")
        assertEquals(6, year.read.size)
        assertEquals(1, year.months["2026-11"]); assertEquals(5, year.months["2026-12"])
    }

    @Test fun narrowNamesAreOneLetter() {
        java.util.Locale.setDefault(java.util.Locale.US)
        val r = Recap(clock)
        assertEquals("W", r.fmtDay("2026-12-30", "EEEEE")) // the web's { weekday: "narrow" }
        assertEquals("D", r.fmtDay("2026-12-01", "MMMMM")) // { month: "narrow" }
        assertEquals("Wednesday, Dec 30", r.fmtDay("2026-12-30", "EEEE, MMM d"))
    }

    @Test fun deviceLogWritesKeepOtherDevices() = runTest {
        val kv = InMemoryKvStore(recapData() + (RecapKeys.DEV to "dtest1"))
        val r = Recap(clock)
        r.imageMade(kv); r.imageMade(kv)
        val d = obj(kv.get(RecapKeys.LOG))["d"]!!.jsonObject["2026-12-31"]!!.jsonObject
        assertEquals(JsonPrimitive(2), d["dtest1"]!!.jsonObject["im"])
        assertEquals(JsonPrimitive(900), d["devA"]!!.jsonObject["s"])
        // a finished built-in plan is logged once
        val done = (0 until 30).joinToString(",") { "\"$it\":\"2026-12-${if (it < 29) "30" else "31"}\"" }
        kv.put(PlanKeys.PLAN, """{"id":"gospels30","started":"2026-12-01","done":{$done}}""")
        r.notePlanDone(kv); r.notePlanDone(kv)
        val pf = obj(kv.get(RecapKeys.LOG))["d"]!!.jsonObject["2026-12-31"]!!.jsonObject["dtest1"]!!.jsonObject["pf"]!!
        assertEquals("[\"gospels30@2026-12-01\"]", pf.toString())
    }

    // ---- The older Memorize list (bibley_memorize_v1) ----

    @Test fun oldMemorizeRoundTrip() = runTest {
        val kv = InMemoryKvStore(mapOf(PlanKeys.MEMORIZE_OLD to
            """{"v":1,"verses":{"ref:Psalm_23:1":{"ref":"Psalm 23:1","text":"The LORD is my shepherd; I shall not want.","version":"kjv","added":5,"level":2,"best":80,"tries":3,"color":"keep"}},"extra":1}"""))
        val list = OldMemorize.list(kv.get(PlanKeys.MEMORIZE_OLD))
        assertEquals(1, list.size); assertEquals(2, list[0].level); assertEquals(80, list[0].best)
        val v = OldMemorize.put(kv, list[0], mapOf("level" to JsonPrimitive(3), "best" to JsonPrimitive(95), "practiced" to JsonPrimitive(now)), now)
        assertEquals(3, v.level)
        val fresh = OldMemorize.Verse(OldMemorize.keyOf("John 11:35"), "John 11:35", "Jesus wept.", "kjv", 42, 11, 35)
        OldMemorize.put(kv, fresh, mapOf("tries" to JsonPrimitive(1)), now)
        val all = obj(kv.get(PlanKeys.MEMORIZE_OLD))
        assertEquals(JsonPrimitive(1), all["extra"])
        val vs = all["verses"]!!.jsonObject
        assertEquals("keep", vs["ref:Psalm_23:1"]!!.jsonObject["color"]!!.jsonPrimitive.content)
        assertEquals(JsonPrimitive(95), vs["ref:Psalm_23:1"]!!.jsonObject["best"])
        val j = vs["ref:John_11:35"]!!.jsonObject
        assertEquals(JsonPrimitive(now), j["added"]); assertEquals(JsonPrimitive(0), j["level"]); assertEquals(JsonPrimitive(1), j["tries"]); assertEquals(JsonPrimitive(42), j["bookIdx"])
        // newest practised first
        assertEquals("Psalm 23:1", OldMemorize.list(kv.get(PlanKeys.MEMORIZE_OLD)).first().ref)
        OldMemorize.remove(kv, "ref:Psalm_23:1")
        assertNull(obj(kv.get(PlanKeys.MEMORIZE_OLD))["verses"]!!.jsonObject["ref:Psalm_23:1"])
        // scoring and hiding follow the web
        val sc = OldMemorize.score("The LORD is my shepherd; I shall not want.", "the lord is my shepherd I shall want")
        assertEquals(9, sc.total); assertEquals(8, sc.hit); assertEquals(89, sc.pct)
        val shown = OldMemorize.masked("In the beginning was the Word", 4, "John 1:1")
        assertTrue(shown.all { it.core != null }); assertEquals("b________", shown[2].blank)
    }
}
