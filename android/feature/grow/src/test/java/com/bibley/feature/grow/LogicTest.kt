package com.bibley.feature.grow

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.feature.grow.data.AiAnswer
import com.bibley.feature.grow.data.CalEvent
import com.bibley.feature.grow.data.CalendarRepository
import com.bibley.feature.grow.data.Calendars
import com.bibley.feature.grow.data.Church
import com.bibley.feature.grow.data.Dates
import com.bibley.feature.grow.data.FastingRepository
import com.bibley.feature.grow.data.Fasts
import com.bibley.feature.grow.data.GrowClock
import com.bibley.feature.grow.data.GrowKeys
import com.bibley.feature.grow.data.KjvSource
import com.bibley.feature.grow.data.Passage
import com.bibley.feature.grow.data.PlanDayInfo
import com.bibley.feature.grow.data.PlanInfo
import com.bibley.feature.grow.data.PlanOnDay
import com.bibley.feature.grow.data.Prophecies
import com.bibley.feature.grow.data.ProphecyFinder
import com.bibley.feature.grow.data.Status
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Plain JVM tests. web-golden.json is the web code's own output (android/tools/gen-grow-golden.js). */
class LogicTest {
    private val golden = Json.parseToJsonElement(javaClass.getResource("/web-golden.json")!!.readText()) as JsonObject
    private fun lines(k: String) = (golden[k] as JsonArray).map { (it as JsonPrimitive).content }
    private val library by lazy {
        val root = File(System.getProperty("bibley.repoRoot") ?: "../../..")
        Prophecies.library(File(root, "bibley-prophecies.json").readText())
    }
    private var now = 1_798_729_200_000L // 2026-12-31 15:00 UTC
    private val clock = GrowClock(now = { now }, zone = { java.util.TimeZone.getTimeZone("America/Chicago") })
    private fun obj(kv: InMemoryKvStore, key: String) = runBlocking { Json.parseToJsonElement(kv.get(key)!!) as JsonObject }

    @Test fun churchYearMatchesTheWeb() {
        val got = lines("church").map { line ->
            val p = line.split("|")
            if (p[0] == "easter") "easter|${p[1]}|${Church.easter(p[1].toInt())}|${Church.orthodoxEaster(p[1].toInt())}"
            else "day|${p[1]}|${Church.seasonOn(p[1])?.name.orEmpty()}|${Church.feastsOn(p[1], orthodox = true).joinToString(",")}"
        }
        assertEquals(lines("church"), got)
    }

    @Test fun librarySearchMatchesTheWeb() {
        lines("search").forEach { line ->
            val (q, ids) = line.split("|", limit = 2)
            assertEquals(q, ids, Prophecies.search(library, q).joinToString(",") { it.id })
        }
    }

    @Test fun aiAnswerParsingMatchesTheWeb() {
        val got = Prophecies.parseAnswer((golden["answer"] as JsonPrimitive).content).map { x ->
            listOf(x.p.name, x.p.c, x.p.v1, x.p.v2, x.who, x.status.key, x.ful.joinToString(";") { "${it.name} ${it.c}:${it.v1}-${it.v2}" }, x.summary).joinToString("|")
        }
        assertEquals(lines("parse"), got)
    }

    @Test fun recordsKeepUnknownFieldsAndLeaveTombstones() = runBlocking {
        val kv = InMemoryKvStore(mapOf(GrowKeys.CALENDAR to """{"c1":{"id":"c1","title":"Old","date":"2026-12-01","extra":{"a":1},"created":5,"updated":9999999999999}}"""))
        val repo = CalendarRepository(kv, clock)
        repo.save(CalEvent("c1", "New", "2026-12-02"))
        var r = obj(kv, GrowKeys.CALENDAR)["c1"] as JsonObject
        assertEquals("""{"a":1}""", r["extra"].toString())
        assertEquals("5", r["created"].toString())
        assertEquals("10000000000000", r["updated"].toString()) // never older than what it replaces
        val added = repo.save(CalEvent(null, " Youth night ", "2026-12-31", "19:00", remind = "30", repeat = "weekly"))
        assertTrue(added.id!!.startsWith("c"))
        assertEquals("Youth night", added.title)
        repo.delete("c1")
        r = obj(kv, GrowKeys.CALENDAR)["c1"] as JsonObject
        assertEquals(setOf("id", "deleted", "updated"), r.keys)
        assertEquals(listOf(added.id), repo.events(kv.get(GrowKeys.CALENDAR)).map { it.id })
        repo.setOrthodox(true)
        assertTrue(repo.orthodox(kv.get(GrowKeys.CALENDAR_PREFS)))
    }

    @Test fun eventsRepeatAndPlanDaysSkipRestDays() {
        val week = CalEvent("a", date = "2026-12-03", repeat = "weekly", time = "19:00")
        val year = CalEvent("b", date = "2025-12-31", repeat = "yearly")
        val once = CalEvent("c", date = "2026-12-31", time = "07:00")
        assertEquals(listOf("c", "a", "b"), Calendars.eventsOn(listOf(week, year, once), "2026-12-31").map { it.id })
        assertTrue(Calendars.eventsOn(listOf(week), "2026-11-26").isEmpty())
        val days = listOf(PlanDayInfo(listOf(0 to 1), "one"), PlanDayInfo(listOf(0 to 2), "two"))
        val plan = PlanInfo("P", "2026-12-28", listOf(1, 3), days, setOf(0)) // Mondays and Wednesdays, from Monday
        assertEquals(PlanOnDay.Reading("P", 1, days[0], true), Calendars.planOn(plan, "2026-12-28"))
        assertEquals(PlanOnDay.Rest("P"), Calendars.planOn(plan, "2026-12-29"))
        assertEquals(PlanOnDay.Reading("P", 2, days[1], false), Calendars.planOn(plan, "2026-12-30"))
        assertNull(Calendars.planOn(plan, "2027-01-04"))
        assertNull(Calendars.planOn(plan, "2026-12-27"))
    }

    @Test fun referencesAndLabels() {
        assertEquals(Passage(18, 118, 24, 24), Calendars.parseRef("Psalm 118:24"))
        assertEquals(Passage(39, 6, 16, 18), Calendars.parseRef("Matt 6:16-18"))
        assertNull(Calendars.parseRef("Psalm 500"))
        assertNull(Calendars.parseRef("lunch at 5"))
        assertEquals("Thursday, December 31, 2026", Dates.label("2026-12-31", 9, year = true))
        assertEquals("1 h", Fasts.hours(3_600_000))
        assertEquals("1.5 h", Fasts.hours(5_400_000))
        assertEquals("16 h", Fasts.hours(57_600_000))
        assertEquals("25:00:09", Fasts.hms(90_009_000))
    }

    @Test fun aFastIsStartedNotedAndEnded() = runBlocking {
        val kv = InMemoryKvStore()
        val repo = FastingRepository(kv, clock)
        repo.start("daniel", 24, " family ")
        val a = repo.active(kv.get(GrowKeys.FASTS))!!
        assertTrue(a.id.startsWith("f"))
        assertEquals(JsonNull, (obj(kv, GrowKeys.FASTS)[a.id] as JsonObject)["end"])
        repo.saveNotes(a.id, "prayed")
        now += 3_600_000
        repo.end(a.id, "prayed twice")
        assertNull(repo.active(kv.get(GrowKeys.FASTS)))
        val done = repo.history(kv.get(GrowKeys.FASTS)).single()
        assertEquals(listOf("family", "prayed twice", "1 h"), listOf(done.focus, done.notes, Fasts.hours(done.lasted)))
        repo.delete(a.id)
        assertTrue(repo.history(kv.get(GrowKeys.FASTS)).isEmpty())
        repo.saveNotes(a.id, "late save") // a deleted fast stays deleted
        assertTrue(repo.history(kv.get(GrowKeys.FASTS)).isEmpty())
    }

    /** A store that yields between read and write, as Room does. */
    private class SlowKv(private val inner: InMemoryKvStore = InMemoryKvStore()) : com.bibley.core.model.store.KvStore by inner {
        override suspend fun get(key: String): String? = inner.get(key).also { kotlinx.coroutines.yield() }
        override suspend fun put(key: String, value: String?) { kotlinx.coroutines.yield(); inner.put(key, value) }
    }

    @Test fun savesThatOverlapDoNotUndoEachOther() = runBlocking {
        val kv = SlowKv()
        val repo = FastingRepository(kv, clock)
        repo.start("meal", 16, "")
        val a = repo.active(kv.get(GrowKeys.FASTS))!!
        // End, then the screen's own late note save (as it closes): the fast stays ended.
        kotlinx.coroutines.coroutineScope {
            launch { repo.end(a.id, "x") }
            launch { repo.saveNotes(a.id, "y") }
        }
        assertNull(repo.active(kv.get(GrowKeys.FASTS)))
        kotlinx.coroutines.coroutineScope {
            launch { repo.delete(a.id) }
            launch { repo.saveNotes(a.id, "z") }
        }
        assertTrue(repo.history(kv.get(GrowKeys.FASTS)).isEmpty())
    }

    private val kjv = KjvSource { b, c -> if (b == 32 && c == 99) emptyMap() else (1..60).associateWith { "\u00b6 verse $it" } }

    @Test fun aiResultsAreCheckedMergedAndSafetyComesFirst() = runBlocking {
        var asked = 0
        val finder = ProphecyFinder(crisis = { it.contains("hurt myself") }) { _, _, _, accept ->
            asked++
            val text = "PROPHECY: Micah 5:2 | Micah | FULFILLED | Matthew 2:6 | x\nPROPHECY: Haggai 1:1-2 | Haggai | FUTURE | none | y\nPROPHECY: Hezekiah 1:1 | z | FUTURE | none | not a book"
            assertTrue(accept(text))
            AiAnswer(text, "Bibley")
        }
        val safe = finder.find("I want to hurt myself", library, kjv)
        assertTrue(safe.safety); assertEquals(0, asked)
        val r = finder.find("the ruler", library, kjv)
        assertEquals(listOf("Micah 5:2", "Haggai 1:1-2"), r.results.map { it.p.label })
        assertFalse(r.results[0].ai) // Micah 5:2 is in the library
        assertEquals(Status.FUTURE, r.results[1].status)
        finder.find("The  ruler", library, kjv)
        assertEquals(1, asked) // remembered
    }

    @Test fun aFailedAiSearchReportsAndCanBeRetried() = runBlocking {
        var asked = 0
        val finder = ProphecyFinder(crisis = { false }) { _, _, _, _ -> asked++; throw IllegalStateException("offline") }
        assertEquals("offline", finder.find("Babylon", library, kjv).error)
        finder.find("Babylon", library, kjv)
        assertEquals(2, asked)
    }

    @Test fun libraryEntriesGetTheirVerseTextAndFulfilment() = runBlocking {
        val gen = library.items.first { it.id == "genesis-3-15" }
        val filled = Prophecies.fill(gen, kjv)
        assertEquals("verse 15", filled.p.text)
        assertEquals(listOf("Galatians 4:4", "Hebrews 2:14"), filled.ful.map { it.label })
        assertTrue(Prophecies.copyText(filled).contains("Fulfilled in: Galatians 4:4; Hebrews 2:14"))
    }
}
