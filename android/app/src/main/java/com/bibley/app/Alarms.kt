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
import java.util.Calendar
import kotlin.concurrent.thread

object Alarms {
    private const val ACT_REMINDER = "com.bibley.app.REMINDER"
    private const val ACT_FOCUS_END = "com.bibley.app.FOCUS_END"
    private const val N_VOTD = 1001
    private const val N_FOCUS = 1002

    private fun pi(c: Context, action: String): PendingIntent =
        PendingIntent.getBroadcast(c, action.hashCode(), Intent(c, AlarmReceiver::class.java).setAction(action),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun set(c: Context, at: Long, p: PendingIntent) {
        val am = c.getSystemService(AlarmManager::class.java)
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p) else am.set(AlarmManager.RTC_WAKEUP, at, p)
    }

    fun scheduleReminder(c: Context) {
        val p = P.of(c)
        val pend = pi(c, ACT_REMINDER)
        val am = c.getSystemService(AlarmManager::class.java)
        am.cancel(pend)
        if (!p.getBoolean(P.REM_ON, false)) return
        val mins = p.getInt(P.REM_TIME, 420)
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, mins / 60); set(Calendar.MINUTE, mins % 60); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis() + 5_000) add(Calendar.DAY_OF_YEAR, 1)
        }
        set(c, cal.timeInMillis, pend)
    }

    fun scheduleFocusEnd(c: Context, at: Long) = set(c, at, pi(c, ACT_FOCUS_END))
    fun cancelFocusEnd(c: Context) = c.getSystemService(AlarmManager::class.java).cancel(pi(c, ACT_FOCUS_END))

    fun canNotify(c: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(c, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return NotificationManagerCompat.from(c).areNotificationsEnabled()
    }

    private fun nowMin(): Int { val k = Calendar.getInstance(); return k.get(Calendar.HOUR_OF_DAY) * 60 + k.get(Calendar.MINUTE) }

    fun postVotd(c: Context) {
        val p = P.of(c)
        if (p.getBoolean(P.PAUSED, false) || !canNotify(c)) return
        val v = Votd.fetch(c)
        val quiet = P.inQuiet(c, nowMin())
        val n = NotificationCompat.Builder(c, if (quiet) BibleyApp.CH_VOTD_QUIET else BibleyApp.CH_VOTD)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(0xFFC9A867.toInt())
            .setContentTitle(v.ref)
            .setContentText(if (v.text.isNotEmpty()) v.text else "Today's verse is ready")
            .setStyle(NotificationCompat.BigTextStyle().bigText(if (v.text.isNotEmpty()) "\u201c${v.text}\u201d" else "Today's verse is ready"))
            .setContentIntent(Widgets.open(c, "votd"))
            .setAutoCancel(true)
            .setSilent(quiet)
            .setPriority(if (quiet) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_DEFAULT)
            .build()
        try { NotificationManagerCompat.from(c).notify(N_VOTD, n) } catch (e: SecurityException) {}
    }

    // ---- Time with God (focus) ----
    fun dndAccess(c: Context): Boolean = Build.VERSION.SDK_INT >= 23 && c.getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted

    fun startFocus(c: Context, minutes: Int, dnd: Boolean, chime: Boolean): String {
        val p = P.of(c)
        val start = System.currentTimeMillis(); val end = start + minutes.coerceIn(1, 600) * 60_000L
        var applied = false
        if (dnd && dndAccess(c) && Build.VERSION.SDK_INT >= 23) {
            val nm = c.getSystemService(NotificationManager::class.java)
            if (!p.getBoolean(P.FOCUS_DND, false)) p.edit().putInt(P.FOCUS_PREV_FILTER, nm.currentInterruptionFilter).apply()
            try { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY); applied = true } catch (e: Exception) {}
        }
        if (!applied) restoreDnd(c)
        p.edit().putLong(P.FOCUS_START, start).putLong(P.FOCUS_END, end).putInt(P.FOCUS_MIN, minutes)
            .putBoolean(P.FOCUS_CHIME, chime).putBoolean(P.FOCUS_DND, applied).apply()
        scheduleFocusEnd(c, end)
        return org.json.JSONObject().put("startAt", start).put("endAt", end).put("minutes", minutes).put("chime", chime).put("dndApplied", applied).toString()
    }

    fun restoreDnd(c: Context) {
        val p = P.of(c)
        if (p.getBoolean(P.FOCUS_DND, false) && Build.VERSION.SDK_INT >= 23 && dndAccess(c)) {
            try { c.getSystemService(NotificationManager::class.java).setInterruptionFilter(p.getInt(P.FOCUS_PREV_FILTER, NotificationManager.INTERRUPTION_FILTER_ALL)) } catch (e: Exception) {}
        }
        p.edit().putBoolean(P.FOCUS_DND, false).apply()
    }

    fun stopFocus(c: Context, completed: Boolean, notify: Boolean = false) {
        val p = P.of(c)
        cancelFocusEnd(c); restoreDnd(c)
        val chime = p.getBoolean(P.FOCUS_CHIME, true)
        p.edit().remove(P.FOCUS_START).remove(P.FOCUS_END).apply()
        if (notify && completed && canNotify(c) && !p.getBoolean(P.PAUSED, false)) {
            val quiet = P.inQuiet(c, nowMin()) || !chime
            val n = NotificationCompat.Builder(c, if (quiet) BibleyApp.CH_VOTD_QUIET else BibleyApp.CH_FOCUS)
                .setSmallIcon(R.drawable.ic_notify).setColor(0xFFC9A867.toInt())
                .setContentTitle("Time with God complete")
                .setContentText("Amen. Your session has ended.")
                .setContentIntent(Widgets.open(c, null)).setAutoCancel(true).setSilent(quiet).build()
            try { NotificationManagerCompat.from(c).notify(N_FOCUS, n) } catch (e: SecurityException) {}
        }
    }

    fun focusJson(c: Context): org.json.JSONObject {
        val p = P.of(c); val end = p.getLong(P.FOCUS_END, 0)
        val active = end > System.currentTimeMillis()
        val dndApplied = p.getBoolean(P.FOCUS_DND, false)
        return org.json.JSONObject().put("active", active).put("startAt", p.getLong(P.FOCUS_START, 0)).put("endAt", end)
            .put("minutes", p.getInt(P.FOCUS_MIN, 0)).put("chime", p.getBoolean(P.FOCUS_CHIME, true)).put("dnd", dndApplied).put("dndApplied", dndApplied)
    }

    internal fun onAlarm(c: Context, action: String?) {
        when (action) {
            ACT_REMINDER -> { postVotd(c); scheduleReminder(c); Widgets.updateVerse(c); Wisdom.update(c) }
            ACT_FOCUS_END -> stopFocus(c, completed = true, notify = true)
        }
    }
}

class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val pr = goAsync()
        thread { try { Alarms.onAlarm(c.applicationContext, i.action) } finally { pr.finish() } }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        Alarms.scheduleReminder(c)
        val end = P.of(c).getLong(P.FOCUS_END, 0)
        if (end in 1..System.currentTimeMillis()) Alarms.stopFocus(c, completed = true) else if (end > 0) Alarms.scheduleFocusEnd(c, end)
        Widgets.refreshAll(c)
    }
}
