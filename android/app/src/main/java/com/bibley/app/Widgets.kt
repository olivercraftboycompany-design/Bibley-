package com.bibley.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.util.Calendar
import kotlin.concurrent.thread

object Widgets {
    const val EXTRA_ACTION = "bibley_action"

    fun open(c: Context, action: String?): PendingIntent {
        val i = Intent(c, MainActivity::class.java).apply {
            this.action = "com.bibley.app.OPEN." + (action ?: "app")
            if (action != null) putExtra(EXTRA_ACTION, action)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val code = (action ?: "app").hashCode()
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun ids(c: Context, cls: Class<*>): IntArray = try {
        AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, cls))
    } catch (e: Exception) { IntArray(0) }

    fun verseViews(c: Context): RemoteViews {
        val v = Votd.cached(c)
        return RemoteViews(c.packageName, R.layout.widget_verse).apply {
            setTextViewText(R.id.votd_text, if (v.text.isNotEmpty()) "\u201c" + v.text + "\u201d" else v.ref)
            setTextViewText(R.id.votd_ref, v.ref + " \u00b7 WEB")
            setOnClickPendingIntent(R.id.root, open(c, "votd"))
        }
    }

    fun quickViews(c: Context): RemoteViews {
        val d = try { JSONObject(P.of(c).getString(P.WIDGET_DATA, "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
        val cont = d.optString("cont")
        val streak = d.optInt("streak", 0)
        return RemoteViews(c.packageName, R.layout.widget_quick).apply {
            setTextViewText(R.id.streak, if (streak > 0) "\uD83D\uDD25 $streak-day streak" else c.getString(R.string.today))
            setTextViewText(R.id.cont, if (cont.isNotEmpty()) cont else c.getString(R.string.open_reader))
            setOnClickPendingIntent(R.id.root, open(c, null))
            setOnClickPendingIntent(R.id.btn_continue, open(c, "continue"))
            setOnClickPendingIntent(R.id.btn_today, open(c, "today"))
            setOnClickPendingIntent(R.id.btn_notes, open(c, "notes"))
            setOnClickPendingIntent(R.id.btn_focus, open(c, "focus"))
        }
    }

    fun focusViews(c: Context): RemoteViews =
        RemoteViews(c.packageName, R.layout.widget_focus).apply { setOnClickPendingIntent(R.id.root, open(c, "focus")) }

    private fun day(millis: Long): String {
        val k = Calendar.getInstance().apply { timeInMillis = millis }
        return "%04d-%02d-%02d".format(k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH))
    }

    /**
     * The streak number comes from the last time the app ran. It is still right today if it was saved today,
     * or yesterday with yesterday already counted. Otherwise ask to open the app instead of showing an old number.
     */
    private fun streakIsCurrent(d: JSONObject): Boolean {
        val updated = d.optLong("updated", 0L)
        if (updated == 0L || d.optInt("streak", 0) == 0) return true
        val saved = day(updated)
        val now = System.currentTimeMillis()
        val yesterday = Calendar.getInstance().apply { timeInMillis = now; add(Calendar.DAY_OF_MONTH, -1) }.timeInMillis
        return saved == day(now) || (saved == day(yesterday) && d.optBoolean("streakToday", true))
    }

    fun streakViews(c: Context): RemoteViews {
        val d = try { JSONObject(P.of(c).getString(P.WIDGET_DATA, "{}") ?: "{}") } catch (e: Exception) { JSONObject() }
        val current = streakIsCurrent(d)
        val total = d.optInt("planTotal", 0)
        return RemoteViews(c.packageName, R.layout.widget_streak).apply {
            setTextViewText(R.id.streak_num, if (current) d.optInt("streak", 0).toString() else "\u2013")
            setTextViewText(R.id.streak_label, c.getString(if (current) R.string.day_streak else R.string.open_to_update))
            setProgressBar(R.id.plan_bar, 100, if (total > 0) d.optInt("planPct", 0).coerceIn(0, 100) else 0, false)
            setTextViewText(R.id.plan_day, if (total > 0) c.getString(R.string.plan_day, d.optInt("planDay", 1), total) else c.getString(R.string.no_plan))
            setOnClickPendingIntent(R.id.root, open(c, "streak"))
        }
    }

    fun updateStreak(c: Context) {
        val ids = ids(c, StreakWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, streakViews(c))
    }

    fun updateVerse(c: Context) {
        val ids = ids(c, VerseWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, verseViews(c))
    }

    fun updateQuick(c: Context) {
        val ids = ids(c, QuickWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, quickViews(c))
    }

    /** Refresh all; fetches today's verse in the background when needed. */
    fun refreshAll(c: Context) {
        val app = c.applicationContext
        updateQuick(app); updateStreak(app); updateVerse(app); Wisdom.update(app)
        if (Votd.cached(app).text.isEmpty() && ids(app, VerseWidget::class.java).isNotEmpty()) thread { Votd.fetch(app); updateVerse(app) }
    }
}

class VerseWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Widgets.verseViews(c))
        if (Votd.cached(c).text.isEmpty()) {
            val pr = goAsync()
            thread { try { Votd.fetch(c); Widgets.updateVerse(c) } finally { pr.finish() } }
        }
    }
}

class QuickWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Widgets.quickViews(c))
    }
}

class FocusWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Widgets.focusViews(c))
    }
}

class StreakWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Widgets.streakViews(c))
    }
}
