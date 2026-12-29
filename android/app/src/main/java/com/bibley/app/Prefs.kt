package com.bibley.app

import android.content.Context
import android.content.SharedPreferences

object P {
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
    const val UPD_LAST = "updLastCheck"
    const val NOTIF_ASKED = "notifAsked"

    /** true when minute-of-day [now] falls inside quiet hours (which may wrap past midnight). */
    fun inQuiet(c: Context, now: Int): Boolean {
        val p = of(c)
        if (!p.getBoolean(QUIET_ON, false)) return false
        val a = p.getInt(QUIET_START, 1320); val b = p.getInt(QUIET_END, 420)
        return if (a == b) false else if (a < b) now in a until b else now >= a || now < b
    }
}
