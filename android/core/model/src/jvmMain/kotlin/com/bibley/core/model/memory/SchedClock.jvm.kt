package com.bibley.core.model.memory

import java.util.Calendar

actual interface SchedClock {
    fun cal(t: Long): Calendar
    actual fun day(t: Long): String
}

internal actual fun SchedClock.startOfDayMillis(t: Long): Long = cal(t).apply {
    set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
}.timeInMillis

internal actual fun SchedClock.plusDaysMillis(t: Long, n: Int): Long = cal(t).apply { add(Calendar.DAY_OF_MONTH, n) }.timeInMillis
