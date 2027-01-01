package com.bibley.core.model

import com.bibley.core.model.memory.MemSched
import com.bibley.core.model.memory.SchedClock
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

class SchedClockTest {
    private val zone = TimeZone.getTimeZone("America/Chicago")
    private val clock = object : SchedClock {
        override fun cal(t: Long): Calendar = GregorianCalendar(zone).apply { timeInMillis = t }
        override fun day(t: Long): String = cal(t).let { "%04d-%02d-%02d".format(it[Calendar.YEAR], it[Calendar.MONTH] + 1, it[Calendar.DAY_OF_MONTH]) }
    }
    private fun at(y: Int, m: Int, d: Int, h: Int) = GregorianCalendar(zone).apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis

    @Test fun daysAreLocalCalendarDaysAcrossDaylightSaving() {
        val sched = MemSched(clock)
        val noon = at(2027, 3, 13, 12) // clocks jump forward the next night
        assertEquals(at(2027, 3, 13, 0), sched.dayStart(noon))
        assertEquals(at(2027, 3, 15, 0), sched.addDays(noon, 2))
        assertEquals(at(2027, 3, 14, 0) - 1, sched.endOfDay(noon))
        assertEquals(2L, sched.daysBetween(noon, at(2027, 3, 15, 1)))
        assertEquals("2027-03-13", sched.dayKey(noon))
    }
}
