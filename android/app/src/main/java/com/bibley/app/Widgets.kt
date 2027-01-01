package com.bibley.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Calendar

object Widgets {
    const val EXTRA_ACTION = "bibley_action"
    const val ACTION_OPEN_PREFIX = "com.bibley.app.OPEN."

    /** Opens the app; [action] (continue, today, notes, focus, votd, streak) is handed to the page's runAction. */
    fun open(c: Context, action: String?): PendingIntent {
        val key = action ?: "app"
        val i = Intent(c, MainActivity::class.java).apply {
            this.action = ACTION_OPEN_PREFIX + key
            if (action != null) putExtra(EXTRA_ACTION, action)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        return PendingIntent.getActivity(c, key.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    fun ids(c: Context, cls: Class<*>): IntArray =
        runCatching { AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, cls)) }.getOrDefault(IntArray(0))

    private fun widgetData(c: Context): JSONObject =
        runCatching { JSONObject(Prefs.of(c).getString(Prefs.WIDGET_DATA, null) ?: "{}") }.getOrDefault(JSONObject())

    fun verseViews(c: Context): RemoteViews {
        val v = Votd.cached(c)
        return RemoteViews(c.packageName, R.layout.widget_verse).apply {
            setTextViewText(R.id.votd_text, if (v.text.isNotEmpty()) "\u201c${v.text}\u201d" else v.ref)
            setTextViewText(R.id.votd_ref, "${v.ref} \u00b7 WEB")
            setOnClickPendingIntent(R.id.root, open(c, "votd"))
        }
    }

    fun quickViews(c: Context): RemoteViews {
        val d = widgetData(c)
        val cont = d.optString("cont")
        val streak = if (streakIsCurrent(d)) d.optInt("streak", 0) else 0
        return RemoteViews(c.packageName, R.layout.widget_quick).apply {
            setTextViewText(R.id.streak, if (streak > 0) "\uD83D\uDD25 $streak-day streak" else c.getString(R.string.today))
            setTextViewText(R.id.cont, cont.ifEmpty { c.getString(R.string.open_reader) })
            setOnClickPendingIntent(R.id.root, open(c, null))
            setOnClickPendingIntent(R.id.btn_continue, open(c, "continue"))
            setOnClickPendingIntent(R.id.btn_today, open(c, "today"))
            setOnClickPendingIntent(R.id.btn_notes, open(c, "notes"))
            setOnClickPendingIntent(R.id.btn_focus, open(c, "focus"))
        }
    }

    fun focusViews(c: Context): RemoteViews =
        RemoteViews(c.packageName, R.layout.widget_focus).apply { setOnClickPendingIntent(R.id.root, open(c, "focus")) }

    private fun dayKey(millis: Long): String {
        val k = Calendar.getInstance().apply { timeInMillis = millis }
        return "%04d-%02d-%02d".format(k.get(Calendar.YEAR), k.get(Calendar.MONTH) + 1, k.get(Calendar.DAY_OF_MONTH))
    }

    /**
     * The streak comes from the last time the app ran. It still holds if it was saved today, or yesterday with
     * yesterday already counted; otherwise the widget asks to open the app instead of showing an old number.
     */
    private fun streakIsCurrent(d: JSONObject): Boolean {
        val updated = d.optLong("updated", 0L)
        if (updated == 0L || d.optInt("streak", 0) == 0) return true
        val saved = dayKey(updated)
        val now = System.currentTimeMillis()
        val yesterday = Calendar.getInstance().apply { timeInMillis = now; add(Calendar.DAY_OF_MONTH, -1) }.timeInMillis
        return saved == dayKey(now) || (saved == dayKey(yesterday) && d.optBoolean("streakToday", true))
    }

    fun streakViews(c: Context): RemoteViews {
        val d = widgetData(c)
        val current = streakIsCurrent(d)
        val total = d.optInt("planTotal", 0)
        return RemoteViews(c.packageName, R.layout.widget_streak).apply {
            setTextViewText(R.id.streak_num, if (current) d.optInt("streak", 0).toString() else "\u2013")
            setTextViewText(R.id.streak_label, c.getString(if (current) R.string.day_streak else R.string.open_to_update))
            setProgressBar(R.id.plan_bar, 100, if (total > 0) d.optInt("planPct", 0).coerceIn(0, 100) else 0, false)
            setTextViewText(R.id.plan_day,
                if (total > 0) c.getString(R.string.plan_day, d.optInt("planDay", 1), total) else c.getString(R.string.no_plan))
            setOnClickPendingIntent(R.id.root, open(c, "streak"))
        }
    }

    private inline fun update(c: Context, cls: Class<*>, views: () -> RemoteViews) {
        val ids = ids(c, cls)
        if (ids.isNotEmpty()) AppWidgetManager.getInstance(c).updateAppWidget(ids, views())
    }

    fun updateVerse(c: Context) {
        if (ids(c, VerseWidget::class.java).isEmpty()) return
        update(c, VerseWidget::class.java) { verseViews(c) }
        scheduleVerseRollover(c)
    }

    private fun verseRolloverIntent(c: Context): PendingIntent = PendingIntent.getBroadcast(
        c, 1, Intent(c, VerseWidget::class.java).setAction(VerseWidget.ACTION_ROLLOVER),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /** Redraw shortly after midnight, like the Wisdom widget: non-waking and inexact. */
    fun scheduleVerseRollover(c: Context) {
        c.getSystemService(AlarmManager::class.java)
            .setWindow(AlarmManager.RTC, Wisdom.nextRollover(), 10 * 60_000L, verseRolloverIntent(c))
    }

    fun cancelVerseRollover(c: Context) {
        c.getSystemService(AlarmManager::class.java).cancel(verseRolloverIntent(c))
    }
    fun updateQuick(c: Context) = update(c, QuickWidget::class.java) { quickViews(c) }
    fun updateStreak(c: Context) = update(c, StreakWidget::class.java) { streakViews(c) }

    /** Redraws every widget off the main thread, fetching today's verse first when a Verse widget needs it. */
    fun refreshAll(c: Context) {
        val app = c.applicationContext
        BibleyApp.appScope.launch(Dispatchers.IO) {
            updateQuick(app)
            updateStreak(app)
            Wisdom.update(app)
            if (ids(app, VerseWidget::class.java).isNotEmpty()) {
                updateVerse(app)
                if (Votd.cached(app).text.isEmpty()) {
                    Votd.fetch(app)
                    updateVerse(app)
                }
            }
        }
    }
}

/** Runs [block] on the IO dispatcher and keeps the receiver alive until it finishes. */
internal fun android.content.BroadcastReceiver.goAsyncIo(block: suspend () -> Unit) {
    val pending = goAsync()
    BibleyApp.appScope.launch(Dispatchers.IO) {
        try { block() } finally { pending.finish() }
    }
}

class VerseWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        m.updateAppWidget(ids, Widgets.verseViews(c))
        Widgets.scheduleVerseRollover(c)
        if (Votd.cached(c).text.isEmpty()) goAsyncIo { Votd.fetch(c); Widgets.updateVerse(c) }
    }

    override fun onReceive(c: Context, i: Intent) {
        // The new day's reference shows at once; its text follows when it can be fetched.
        if (i.action == ACTION_ROLLOVER) goAsyncIo { Widgets.updateVerse(c); Votd.fetch(c); Widgets.updateVerse(c) }
        else super.onReceive(c, i)
    }

    override fun onDisabled(c: Context) = Widgets.cancelVerseRollover(c)

    companion object {
        const val ACTION_ROLLOVER = "com.bibley.app.VOTD_ROLLOVER"
    }
}

class QuickWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = m.updateAppWidget(ids, Widgets.quickViews(c))
}

class FocusWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = m.updateAppWidget(ids, Widgets.focusViews(c))
}

class StreakWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = m.updateAppWidget(ids, Widgets.streakViews(c))
}
