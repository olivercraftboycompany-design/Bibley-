package com.bibley.feature.plans.data

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * The clock the plans code reads: "now" and the phone's time zone. The web works in the device's local dates
 * ("YYYY-MM-DD", dayStr in bibley-features.js), so does this. Tests pass a fixed one.
 */
class PlansClock(val now: () -> Long = System::currentTimeMillis, val zone: () -> TimeZone = TimeZone::getDefault) {
    fun cal(t: Long = now()): Calendar = Calendar.getInstance(zone(), Locale.US).apply { timeInMillis = t }

    /** dayStr(new Date(t)). */
    fun day(t: Long = now()): String { val c = cal(t); return Days.fmt(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH)) }

    fun hour(t: Long = now()): Int = cal(t).get(Calendar.HOUR_OF_DAY)

    /** new Date(y, m - 1, d + n) then dayStr. */
    fun addDays(day: String, n: Int): String {
        val (y, m, d) = Days.parts(day) ?: return day
        val c = Calendar.getInstance(zone(), Locale.US).apply { clear(); set(y, m - 1, d, 12, 0) }
        c.add(Calendar.DAY_OF_MONTH, n)
        return Days.fmt(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
    }

    /** new Date(y, m - 1, d).getDay(): 0 = Sunday. */
    fun weekday(day: String): Int {
        val (y, m, d) = Days.parts(day) ?: return 0
        val c = Calendar.getInstance(zone(), Locale.US).apply { clear(); set(y, m - 1, d, 12, 0) }
        return c.get(Calendar.DAY_OF_WEEK) - 1
    }

    /** Local midnight of a day, in ms (new Date(y, m - 1, d).getTime()). */
    fun startOf(day: String): Long {
        val (y, m, d) = Days.parts(day) ?: return 0
        return Calendar.getInstance(zone(), Locale.US).apply { clear(); set(y, m - 1, d, 0, 0, 0) }.timeInMillis
    }
}

object Days {
    fun fmt(y: Int, m: Int, d: Int): String = "%04d-%02d-%02d".format(Locale.US, y, m, d)

    fun parts(day: String): Triple<Int, Int, Int>? {
        val p = day.split("-"); if (p.size != 3) return null
        return Triple(p[0].toIntOrNull() ?: return null, p[1].toIntOrNull() ?: return null, p[2].toIntOrNull() ?: return null)
    }

    fun isDay(s: String?): Boolean = s != null && Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(s)

    /** Math.floor(Date.UTC(y, m - 1, d) / 864e5): the web's day number for daily picks (VOTD, wisdom). */
    fun utcDayNumber(day: String): Long {
        val (y, m, d) = parts(day) ?: return 0
        val c = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US).apply { clear(); set(y, m - 1, d) }
        return Math.floorDiv(c.timeInMillis, 86_400_000L)
    }
}
