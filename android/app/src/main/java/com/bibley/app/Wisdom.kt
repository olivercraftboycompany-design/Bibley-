package com.bibley.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray
import java.util.Calendar
import java.util.TimeZone

/**
 * Daily Wisdom: the same passage and reflection the web app shows each day (bibley-wisdom.js).
 * assets/wisdom.json is a copy of that file's DATA list, so the widget works offline.
 * If the list or pick() changes on the site, change it here too.
 */
object Wisdom {
    data class Passage(val ref: String, val text: String, val note: String)

    private fun list(c: Context): JSONArray =
        JSONArray(c.assets.open("wisdom.json").bufferedReader().use { it.readText() })

    private fun gcd(a: Int, b: Int): Int = if (b != 0) gcd(b, a % b) else a

    /** Same choice as pick() in bibley-wisdom.js, for the phone's local date. */
    fun today(c: Context, now: Calendar = Calendar.getInstance()): Passage {
        val all = list(c)
        val size = all.length()
        var step = 53
        while (gcd(step, size) != 1) step++
        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear()
            set(now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH))
        }
        val day = Math.floorDiv(utc.timeInMillis, 86_400_000L)
        val o = all.getJSONObject(Math.floorMod(day * step + 11, size.toLong()).toInt())
        return Passage(o.getString("ref"), o.getString("text"), o.getString("note"))
    }

    fun views(c: Context): RemoteViews {
        val w = today(c)
        return RemoteViews(c.packageName, R.layout.widget_wisdom).apply {
            setTextViewText(R.id.wisdom_text, "\u201c" + w.text + "\u201d")
            setTextViewText(R.id.wisdom_ref, w.ref + " \u00b7 WEB")
            setTextViewText(R.id.wisdom_note, w.note)
            setOnClickPendingIntent(R.id.root, Widgets.open(c, "today"))
        }
    }

    fun update(c: Context) {
        val ids = Widgets.ids(c, WisdomWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, views(c))
        scheduleRollover(c)
    }

    private fun rolloverIntent(c: Context): PendingIntent = PendingIntent.getBroadcast(
        c, 0, Intent(c, WisdomWidget::class.java).setAction(WisdomWidget.ACTION_ROLLOVER),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    /** Redraw shortly after midnight. Non-waking and inexact, so no extra permission or battery cost. */
    fun scheduleRollover(c: Context) {
        val next = Calendar.getInstance().apply {
            add(Calendar.DAY_OF_MONTH, 1)
            set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 1); set(Calendar.MILLISECOND, 0)
        }
        c.getSystemService(AlarmManager::class.java)
            .setWindow(AlarmManager.RTC, next.timeInMillis, 10 * 60_000L, rolloverIntent(c))
    }

    fun cancelRollover(c: Context) {
        c.getSystemService(AlarmManager::class.java).cancel(rolloverIntent(c))
    }
}

class WisdomWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Wisdom.views(c))
        Wisdom.scheduleRollover(c)
    }

    override fun onReceive(c: Context, i: Intent) {
        if (i.action == ACTION_ROLLOVER) Wisdom.update(c) else super.onReceive(c, i)
    }

    override fun onDisabled(c: Context) {
        Wisdom.cancelRollover(c)
    }

    companion object {
        const val ACTION_ROLLOVER = "com.bibley.app.WISDOM_ROLLOVER"
    }
}
