package com.bibley.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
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

    fun updateVerse(c: Context) {
        val ids = ids(c, VerseWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, verseViews(c))
    }

    fun updateQuick(c: Context) {
        val ids = ids(c, QuickWidget::class.java); if (ids.isEmpty()) return
        AppWidgetManager.getInstance(c).updateAppWidget(ids, quickViews(c))
    }

    /** Refresh both; fetches today's verse in the background when needed. */
    fun refreshAll(c: Context) {
        val app = c.applicationContext
        updateQuick(app); updateVerse(app); Wisdom.update(app)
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
