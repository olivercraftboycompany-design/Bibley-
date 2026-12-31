package com.bibley.app

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.Calendar

/** Daily-verse reminder and the Time with God (focus) timer, both driven by AlarmManager. */
object Alarms {
    private const val ACT_REMINDER = "com.bibley.app.REMINDER"
    private const val ACT_FOCUS_END = "com.bibley.app.FOCUS_END"
    private const val N_VOTD = 1001
    private const val N_FOCUS = 1002
    const val GOLD = 0xFFC9A867.toInt()

    private fun pending(c: Context, action: String): PendingIntent =
        PendingIntent.getBroadcast(c, action.hashCode(), Intent(c, AlarmReceiver::class.java).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun alarmManager(c: Context) = c.getSystemService(AlarmManager::class.java)

    private fun setAt(c: Context, at: Long, p: PendingIntent) {
        if (Build.VERSION.SDK_INT >= 23) alarmManager(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p)
        else alarmManager(c).set(AlarmManager.RTC_WAKEUP, at, p)
    }

    fun scheduleReminder(c: Context) {
        val prefs = Prefs.of(c)
        val pend = pending(c, ACT_REMINDER)
        alarmManager(c).cancel(pend)
        if (!prefs.getBoolean(Prefs.REM_ON, false)) return
        val mins = prefs.getInt(Prefs.REM_TIME, 420)
        val next = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, mins / 60); set(Calendar.MINUTE, mins % 60)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis() + 5_000) add(Calendar.DAY_OF_YEAR, 1)
        }
        setAt(c, next.timeInMillis, pend)
    }

    private fun scheduleFocusEnd(c: Context, at: Long) = setAt(c, at, pending(c, ACT_FOCUS_END))
    private fun cancelFocusEnd(c: Context) = alarmManager(c).cancel(pending(c, ACT_FOCUS_END))

    fun canNotify(c: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return NotificationManagerCompat.from(c).areNotificationsEnabled()
    }

    private suspend fun postVotd(c: Context) {
        if (Prefs.of(c).getBoolean(Prefs.PAUSED, false) || !canNotify(c)) return
        val v = Votd.fetch(c)
        val quiet = Prefs.inQuiet(c)
        val body = v.text.ifEmpty { "Today's verse is ready" }
        val n = NotificationCompat.Builder(c, if (quiet) BibleyApp.CH_VOTD_QUIET else BibleyApp.CH_VOTD)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(GOLD)
            .setContentTitle(v.ref)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(if (v.text.isNotEmpty()) "\u201c${v.text}\u201d" else body))
            .setContentIntent(Widgets.open(c, "votd"))
            .setAutoCancel(true)
            .setSilent(quiet)
            .setPriority(if (quiet) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_DEFAULT)
            .build()
        runCatching { NotificationManagerCompat.from(c).notify(N_VOTD, n) }
    }

    fun dndAccess(c: Context): Boolean =
        Build.VERSION.SDK_INT >= 23 && c.getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted

    fun startFocus(c: Context, minutes: Int, dnd: Boolean, chime: Boolean): String {
        val prefs = Prefs.of(c)
        val start = System.currentTimeMillis()
        val end = start + minutes.coerceIn(1, 600) * 60_000L
        var applied = false
        if (dnd && dndAccess(c)) {
            val nm = c.getSystemService(NotificationManager::class.java)
            if (!prefs.getBoolean(Prefs.FOCUS_DND, false)) prefs.edit().putInt(Prefs.FOCUS_PREV_FILTER, nm.currentInterruptionFilter).apply()
            applied = runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY) }.isSuccess
        }
        if (!applied) restoreDnd(c)
        prefs.edit().putLong(Prefs.FOCUS_START, start).putLong(Prefs.FOCUS_END, end).putInt(Prefs.FOCUS_MIN, minutes)
            .putBoolean(Prefs.FOCUS_CHIME, chime).putBoolean(Prefs.FOCUS_DND, applied).apply()
        scheduleFocusEnd(c, end)
        return JSONObject().put("startAt", start).put("endAt", end).put("minutes", minutes)
            .put("chime", chime).put("dndApplied", applied).toString()
    }

    private fun restoreDnd(c: Context) {
        val prefs = Prefs.of(c)
        if (prefs.getBoolean(Prefs.FOCUS_DND, false) && dndAccess(c)) {
            runCatching {
                c.getSystemService(NotificationManager::class.java)
                    .setInterruptionFilter(prefs.getInt(Prefs.FOCUS_PREV_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL))
            }
        }
        prefs.edit().putBoolean(Prefs.FOCUS_DND, false).apply()
    }

    fun stopFocus(c: Context, completed: Boolean, notify: Boolean = false) {
        val prefs = Prefs.of(c)
        cancelFocusEnd(c)
        restoreDnd(c)
        val chime = prefs.getBoolean(Prefs.FOCUS_CHIME, true)
        prefs.edit().remove(Prefs.FOCUS_START).remove(Prefs.FOCUS_END).apply()
        if (!notify || !completed || !canNotify(c) || prefs.getBoolean(Prefs.PAUSED, false)) return
        val quiet = Prefs.inQuiet(c) || !chime
        val n = NotificationCompat.Builder(c, if (quiet) BibleyApp.CH_VOTD_QUIET else BibleyApp.CH_FOCUS)
            .setSmallIcon(R.drawable.ic_notify).setColor(GOLD)
            .setContentTitle("Time with God complete")
            .setContentText("Amen. Your session has ended.")
            .setContentIntent(Widgets.open(c, null)).setAutoCancel(true).setSilent(quiet).build()
        runCatching { NotificationManagerCompat.from(c).notify(N_FOCUS, n) }
    }

    /** Ends a session whose time ran out while nothing was listening (process killed, phone off). */
    fun settleFocus(c: Context) {
        val end = Prefs.of(c).getLong(Prefs.FOCUS_END, 0)
        when {
            end in 1..System.currentTimeMillis() -> stopFocus(c, completed = true)
            end > 0 -> scheduleFocusEnd(c, end)
        }
    }

    fun focusJson(c: Context): JSONObject {
        val prefs = Prefs.of(c)
        val end = prefs.getLong(Prefs.FOCUS_END, 0)
        val dndApplied = prefs.getBoolean(Prefs.FOCUS_DND, false)
        return JSONObject().put("active", end > System.currentTimeMillis()).put("startAt", prefs.getLong(Prefs.FOCUS_START, 0))
            .put("endAt", end).put("minutes", prefs.getInt(Prefs.FOCUS_MIN, 0)).put("chime", prefs.getBoolean(Prefs.FOCUS_CHIME, true))
            .put("dnd", dndApplied).put("dndApplied", dndApplied)
    }

    internal suspend fun onAlarm(c: Context, action: String?) {
        when (action) {
            ACT_REMINDER -> {
                postVotd(c)
                scheduleReminder(c)
                Widgets.updateVerse(c)
                Wisdom.update(c)
            }
            ACT_FOCUS_END -> stopFocus(c, completed = true, notify = true)
        }
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val app = c.applicationContext
        goAsyncIo { Alarms.onAlarm(app, i.action) }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val app = c.applicationContext
        goAsyncIo {
            Alarms.scheduleReminder(app)
            Alarms.settleFocus(app)
        }
        Widgets.refreshAll(app)
    }
}
