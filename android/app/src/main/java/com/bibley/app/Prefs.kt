package com.bibley.app

import android.content.Context
import android.content.SharedPreferences
import java.util.Calendar

/**
 * The app's own settings. The file name and keys are what earlier releases wrote, so they must not change:
 * widgets and alarm receivers read them synchronously, and users' reminders survive updates through them.
 */
object Prefs {
    fun of(c: Context): SharedPreferences = c.applicationContext.getSharedPreferences("bibley", Context.MODE_PRIVATE)

    const val PAUSED = "paused"
    const val QUIET_ON = "quietOn"
    const val QUIET_START = "quietStart"
    const val QUIET_END = "quietEnd"
    const val REM_ON = "reminderOn"
    const val REM_TIME = "reminderTime"
    const val WIDGET_DATA = "widgetData"
    const val ACTION = "pendingAction"
    const val FOCUS_START = "focusStart"
    const val FOCUS_END = "focusEnd"
    const val FOCUS_MIN = "focusMin"
    const val FOCUS_CHIME = "focusChime"
    const val FOCUS_DND = "focusDnd"
    const val FOCUS_PREV_FILTER = "focusPrevFilter"
    const val VOTD_DATE = "votdDate"
    const val VOTD_REF = "votdRef"
    const val VOTD_TEXT = "votdText"
    const val NOTIF_ASKED = "notifAsked"

    fun minuteOfDay(): Int = Calendar.getInstance().run { get(Calendar.HOUR_OF_DAY) * 60 + get(Calendar.MINUTE) }

    /** True when [now] (minute of day) falls inside quiet hours, which may wrap past midnight. */
    fun inQuiet(c: Context, now: Int = minuteOfDay()): Boolean {
        val p = of(c)
        if (!p.getBoolean(QUIET_ON, false)) return false
        val start = p.getInt(QUIET_START, 1320)
        val end = p.getInt(QUIET_END, 420)
        return when {
            start == end -> false
            start < end -> now in start until end
            else -> now >= start || now < end
        }
    }
}
