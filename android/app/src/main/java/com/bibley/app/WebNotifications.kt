package com.bibley.app

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/**
 * The web Notification API for the page. WebView has none, so calendar reminders, fasting goals and
 * Fellowship call alerts that work in Chrome were silently dropped in the app. The shim's polyfill calls here.
 */
object WebNotifications {
    const val EXTRA_ID = "bibley_notification"
    const val EXTRA_REF = "bibley_notification_ref"
    private const val NOTIFY_ID = 3000

    /** Same answers as Notification.permission: granted, denied or default (not asked yet). */
    fun permission(a: Activity): String {
        if (Alarms.canNotify(a)) return "granted"
        if (Build.VERSION.SDK_INT < 33) return "denied"
        val asked = Prefs.of(a).getBoolean(Prefs.NOTIF_ASKED, false)
        return if (asked && !a.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) "denied" else "default"
    }

    /**
     * opts: {title, body, tag, silent, renotify, requireInteraction, timestamp, data: {ref}}.
     * Respects Bibley's "pause notifications" switch and quiet hours, like the daily verse.
     */
    fun show(c: Context, id: String, opts: JSONObject): Boolean {
        val prefs = Prefs.of(c)
        if (!Alarms.canNotify(c) || prefs.getBoolean(Prefs.PAUSED, false)) return false
        val tag = opts.optString("tag").ifBlank { id }
        val title = opts.optString("title").ifBlank { "Bibley" }
        val body = opts.optString("body")
        val call = opts.optBoolean("requireInteraction")
        val quietHours = Prefs.inQuiet(c)
        val channel = when {
            quietHours -> BibleyApp.CH_VOTD_QUIET
            call -> BibleyApp.CH_CALLS
            else -> BibleyApp.CH_ALERTS
        }
        val ref = opts.optJSONObject("data")?.optString("ref").orEmpty()
        val open = Intent(c, MainActivity::class.java)
            .setAction("com.bibley.app.NOTIFICATION.$tag")
            .putExtra(EXTRA_ID, id)
            .putExtra(EXTRA_REF, ref)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val tap = PendingIntent.getActivity(c, tag.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

        val n = NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(Alarms.GOLD)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(tap)
            .setAutoCancel(true)
            .setSilent(quietHours || opts.optBoolean("silent"))
            .setOnlyAlertOnce(!opts.optBoolean("renotify"))
            .setCategory(if (call) NotificationCompat.CATEGORY_CALL else NotificationCompat.CATEGORY_REMINDER)
            .setPriority(if (call && !quietHours) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .apply { opts.optLong("timestamp", 0L).takeIf { it > 0 }?.let { setWhen(it).setShowWhen(true) } }
            .build()
        return runCatching { NotificationManagerCompat.from(c).notify(tag, NOTIFY_ID, n) }.isSuccess
    }

    fun close(c: Context, tag: String) = NotificationManagerCompat.from(c).cancel(tag, NOTIFY_ID)
}
