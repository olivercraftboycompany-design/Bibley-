package com.bibley.app

import android.Manifest
import android.app.WallpaperManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Base for every object the page can call. Calls arrive on WebView's bridge thread and are ignored unless the
 * page on screen is the Bibley site, so a link that leaves the site can never reach them.
 */
abstract class Bridge(protected val a: MainActivity) {
    protected fun ok(): Boolean = a.onBibley
    protected fun ui(block: () -> Unit) = a.runOnUiThread { runCatching(block) }
}

/** window.AndroidApp: version info, notification permission, share sheet, printing, updates. */
class AppBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun appVersion(): String = BuildConfig.VERSION_NAME
    @JavascriptInterface fun versionCode(): Int = BuildConfig.VERSION_CODE
    @JavascriptInterface fun platform(): String = "android"

    @JavascriptInterface fun notifPermission(): String = WebNotifications.permission(a)
    @JavascriptInterface fun requestNotifPermission() { if (ok()) ui { a.requestNotifications() } }

    @JavascriptInterface fun share(title: String?, text: String?, url: String?) {
        if (!ok()) return
        val body = listOfNotNull(text, url).filter { it.isNotBlank() }.joinToString("\n")
        ui { Sharing.shareText(a, title, body) }
    }

    /** files: [{name, type, b64}]. Returns "ok" once the share sheet is on its way, otherwise "error". */
    @JavascriptInterface fun shareFiles(title: String?, text: String?, files: String?): String {
        if (!ok() || files == null) return "error"
        return if (runCatching { Sharing.shareFiles(a, title, text, JSONArray(files)) }.getOrDefault(false)) "ok" else "error"
    }

    @JavascriptInterface fun print(title: String?) {
        if (ok()) ui { Printer.printPage(a, title?.ifBlank { null } ?: "Bibley") }
    }

    @JavascriptInterface fun openExternal(url: String?) { if (ok() && url != null) ui { a.openExternal(Uri.parse(url)) } }
    @JavascriptInterface fun checkForUpdate() { if (ok()) ui { Updater.checkNow(a) } }
}

/** window.BibleyDeviceNative: the contract bibley-device.js expects (widgets, reminders, quiet hours, Time with God). */
class DeviceBridge(a: MainActivity) : Bridge(a) {
    private val prefs get() = Prefs.of(a)

    private val widgetKinds = linkedMapOf(
        "verse" to VerseWidget::class.java,
        "quick" to QuickWidget::class.java,
        "wisdom" to WisdomWidget::class.java,
        "focus" to FocusWidget::class.java,
        "streak" to StreakWidget::class.java,
    )

    @JavascriptInterface fun state(): String {
        val widgets = JSONObject().apply { widgetKinds.forEach { (k, cls) -> put(k, Widgets.ids(a, cls).size) } }
        return JSONObject()
            .put("paused", prefs.getBoolean(Prefs.PAUSED, false))
            .put("quietOn", prefs.getBoolean(Prefs.QUIET_ON, false))
            .put("quietStart", prefs.getInt(Prefs.QUIET_START, 1320))
            .put("quietEnd", prefs.getInt(Prefs.QUIET_END, 420))
            .put("reminderOn", prefs.getBoolean(Prefs.REM_ON, false))
            .put("reminderTime", prefs.getInt(Prefs.REM_TIME, 420))
            .put("notifAllowed", Alarms.canNotify(a))
            .put("dndAccess", Alarms.dndAccess(a))
            .put("widgets", widgets)
            .put("focus", Alarms.focusJson(a))
            .put("app", BuildConfig.VERSION_NAME)
            .toString()
    }

    @JavascriptInterface fun setWidgetData(json: String?) {
        if (!ok() || json == null) return
        prefs.edit().putString(Prefs.WIDGET_DATA, json).apply()
        Widgets.updateQuick(a)
        Widgets.updateStreak(a)
        // The page may not have received a native edit yet; lay the saved data over what it sent.
        a.shell.refreshWidgetData()
    }

    /** The site only offers "Add" for the kinds listed here. */
    @JavascriptInterface fun widgetKinds(): String = widgetKinds.keys.joinToString(",")

    @JavascriptInterface fun pinWidget(kind: String?): String {
        if (!ok()) return "error"
        if (Build.VERSION.SDK_INT < 26) return "unsupported"
        val m = AppWidgetManager.getInstance(a)
        if (!m.isRequestPinAppWidgetSupported) return "unsupported"
        val cls = widgetKinds[kind] ?: VerseWidget::class.java
        return if (m.requestPinAppWidget(ComponentName(a, cls), null, null)) "requested" else "unsupported"
    }

    @JavascriptInterface fun takeAction(): String {
        val v = prefs.getString(Prefs.ACTION, "").orEmpty()
        if (v.isNotEmpty()) prefs.edit().remove(Prefs.ACTION).apply()
        return v
    }

    @JavascriptInterface fun setReminder(on: Boolean, mins: Int) {
        if (!ok()) return
        prefs.edit().putBoolean(Prefs.REM_ON, on).putInt(Prefs.REM_TIME, mins.coerceIn(0, 1439)).apply()
        Alarms.scheduleReminder(a)
    }

    @JavascriptInterface fun setQuiet(on: Boolean, start: Int, end: Int) {
        if (!ok()) return
        prefs.edit().putBoolean(Prefs.QUIET_ON, on).putInt(Prefs.QUIET_START, start.coerceIn(0, 1439))
            .putInt(Prefs.QUIET_END, end.coerceIn(0, 1439)).apply()
    }

    @JavascriptInterface fun setPaused(on: Boolean) { if (ok()) prefs.edit().putBoolean(Prefs.PAUSED, on).apply() }

    @JavascriptInterface fun openNotificationSettings() { if (ok()) ui { a.openNotificationSettings() } }

    @JavascriptInterface fun openDndAccess() {
        if (ok() && Build.VERSION.SDK_INT >= 23) ui { a.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)) }
    }

    @JavascriptInterface fun startFocus(mins: Int, dnd: Boolean, chime: Boolean): String = if (ok()) Alarms.startFocus(a, mins, dnd, chime) else "{}"
    @JavascriptInterface fun stopFocus(completed: Boolean) { if (ok()) Alarms.stopFocus(a, completed) }

    /**
     * Verse wallpapers (bibley-studio.js): a PNG data URL, applied to "home", "lock" or "both".
     * Runs on the bridge thread, so decoding a phone-sized image never blocks the screen.
     */
    @JavascriptInterface fun setWallpaper(dataUrl: String?, which: String?): String {
        if (!ok() || dataUrl.isNullOrEmpty()) return "error"
        val wm = WallpaperManager.getInstance(a)
        if (Build.VERSION.SDK_INT >= 24 && (!wm.isWallpaperSupported || !wm.isSetWallpaperAllowed)) return "unsupported"
        return runCatching {
            val bytes = Base64.decode(dataUrl.substringAfter(','), Base64.DEFAULT)
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return "error"
            try {
                if (Build.VERSION.SDK_INT >= 24) {
                    val flags = when (which) {
                        "home" -> WallpaperManager.FLAG_SYSTEM
                        "lock" -> WallpaperManager.FLAG_LOCK
                        else -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK
                    }
                    wm.setBitmap(bmp, null, true, flags)
                } else {
                    wm.setBitmap(bmp)
                }
            } finally {
                bmp.recycle()
            }
            "ok"
        }.getOrDefault("error")
    }
}

/** window.BibleyNativeFiles: saves blob:/data: downloads (the shim reads them) into Downloads/Bibley. */
class FilesBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun save(name: String?, mime: String?, b64: String?) {
        if (!ok() || b64 == null) return
        val clean = Sharing.safeName(name ?: "download")
        val type = mime?.takeIf { it.isNotBlank() }
            ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(clean.substringAfterLast('.', ""))
            ?: "application/octet-stream"
        val saved = runCatching {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            if (Build.VERSION.SDK_INT >= 29) {
                val values = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, clean)
                    put(MediaStore.Downloads.MIME_TYPE, type)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Bibley")
                }
                val uri = a.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: error("no uri")
                a.contentResolver.openOutputStream(uri, "wt")?.use { it.write(bytes) } ?: error("no stream")
                null
            } else {
                val dir = File(a.getExternalFilesDir(null), "Download").apply { mkdirs() }
                val f = File(dir, clean).apply { writeBytes(bytes) }
                FileProvider.getUriForFile(a, a.packageName + ".files", f)
            }
        }
        saved.onSuccess { legacyUri ->
            a.toast("Saved $clean to Downloads")
            // Before Android 10 the file lands in app storage, so offer to open it straight away.
            if (legacyUri != null) ui {
                val view = Intent(Intent.ACTION_VIEW).setDataAndType(legacyUri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                a.startActivity(Intent.createChooser(view, clean))
            }
        }.onFailure { a.toast("Couldn't save $clean") }
    }
}

/** window.BibleyNativeUi: the page's theme colour tints the system bars and native screens. */
class UiBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun themeColor(css: String?) {
        if (!ok()) return
        val color = CssColor.parse(css) ?: return
        ui {
            AppThemeTokens.saveFromWebColor(a, color)
            a.setBarColor(color)
        }
    }
}

/** window.BibleyNativeMedia: Media Session state and microphone use, reported by the shim. */
class MediaBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun update(json: String?) {
        if (!ok() || json == null) return
        val state = runCatching { JSONObject(json) }.getOrNull() ?: return
        ui { MediaService.onState(a, state) }
    }

    @JavascriptInterface fun capture(on: Boolean) {
        if (!ok()) return
        val granted = ContextCompat.checkSelfPermission(a, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        ui { MediaService.onCapture(a, on && granted) }
    }
}

/** window.BibleyNativeNotify: backs the shim's Notification API (calendar reminders, fasting goals, Fellowship calls). */
class NotifyBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun permission(): String = WebNotifications.permission(a)
    @JavascriptInterface fun requestPermission() { if (ok()) ui { a.requestNotifications() } }

    @JavascriptInterface fun show(id: String?, json: String?): Boolean {
        if (!ok() || id == null) return false
        val opts = runCatching { JSONObject(json ?: "{}") }.getOrDefault(JSONObject())
        return WebNotifications.show(a, id, opts)
    }

    @JavascriptInterface fun close(tag: String?) { if (ok() && tag != null) WebNotifications.close(a, tag) }
}
