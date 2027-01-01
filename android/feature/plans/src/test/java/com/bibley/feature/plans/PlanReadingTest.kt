package com.bibley.feature.plans

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.PlanRead
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanReading
import com.bibley.feature.plans.data.PlansClock
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/** The plan half of "Mark chapter read" (bibley-features.js onChapterRead). */
class PlanReadingTest {
    private val clock = PlansClock(now = { 1_798_740_000_000L }, zone = { TimeZone.getTimeZone("UTC") }) // 2026-12-31
    private val plans = PlanReading(clock)

    // Gospels in 30 days, day 1: Matthew 1 and 2.
    private fun kv(read: String) = InMemoryKvStore(mapOf(
        PlanKeys.PLAN to """{"id":"gospels30","started":"2026-12-31","done":{},"extra":7}""",
        PlanKeys.READ to read,
    ))

    @Test fun completesTheDayOnlyWhenEveryChapterIsRead() = runBlocking {
        val half = kv("""{"Matthew-1":"2026-12-31"}""")
        assertTrue(plans.inToday(half, 39, 2))
        assertEquals(PlanRead(true), plans.chapterRead(half, 39, 1))
        assertTrue(half.get(PlanKeys.PLAN)!!.contains(""""done":{}"""))

        val all = kv("""{"Matthew-1":"2026-12-31","Matthew-2":"2026-12-31"}""")
        assertEquals(PlanRead(true, "Day 1 done ✓ · 1-day streak"), plans.chapterRead(all, 39, 2))
        val plan = all.get(PlanKeys.PLAN)!!
        assertTrue(plan, plan.contains(""""done":{"0":"2026-12-31"}""") && plan.contains(""""extra":7"""))
        assertEquals("""["2026-12-31"]""", all.get(PlanKeys.ACTIVITY))
        assertEquals(1, plans.streak(all))
    }

    @Test fun otherChaptersLeaveThePlanAlone() = runBlocking {
        val kv = kv("{}")
        assertEquals(PlanRead(false), plans.chapterRead(kv, 42, 3))
        assertEquals(false, plans.inToday(kv, 42, 3))
    }

    @Test fun chapterStateCountsTheProgressScreensMarks() = runBlocking {
        // Genesis 1 has 31 verses: 2 in the bitmap ("AwAAAA=="); Genesis 2 is in a group, Genesis 3 is excluded from it.
        val kv = InMemoryKvStore(mapOf(PlanKeys.PROGRESS to """{"v":1,"c":{"Genesis-1":"AwAAAA==","Genesis-4":1},"x":{"Genesis-3":1},"g":{"pent":["Genesis-2","Genesis-3"]}}"""))
        assertEquals(2 to 31, plans.chapter(kv, 0, 1))
        assertEquals(25 to 25, plans.chapter(kv, 0, 2))
        assertEquals(0 to 24, plans.chapter(kv, 0, 3))
        assertEquals(26 to 26, plans.chapter(kv, 0, 4))
    }
}
