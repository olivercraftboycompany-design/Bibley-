package com.bibley.app

import android.Manifest
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File

/** Base: every bridge call is ignored unless the page on screen is the Bibley site. */
abstract class Bridge(protected val a: MainActivity) {
    protected fun ok(): Boolean = a.onBibley
    protected fun ui(f: () -> Unit) = a.runOnUiThread { try { f() } catch (e: Exception) {} }
}

/** window.AndroidApp: used by the web app for notifications permission, share, print, version. */
class AppBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun appVersion(): String = BuildConfig.VERSION_NAME
    @JavascriptInterface fun versionCode(): Int = BuildConfig.VERSION_CODE
    @JavascriptInterface fun platform(): String = "android"

    @JavascriptInterface fun notifPermission(): String {
        if (Alarms.canNotify(a)) return "granted"
        if (Build.VERSION.SDK_INT < 33) return "denied"
        val asked = P.of(a).getBoolean(P.NOTIF_ASKED, false)
        return if (asked && !a.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) "denied" else "default"
    }

    @JavascriptInterface fun requestNotifPermission() { if (ok()) ui { a.requestNotifications() } }

    @JavascriptInterface fun share(title: String?, text: String?, url: String?) {
        if (!ok()) return
        val body = listOf(text ?: "", url ?: "").filter { it.isNotBlank() }.joinToString("\n")
        ui {
            val i = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, body)
            if (!title.isNullOrBlank()) i.putExtra(Intent.EXTRA_SUBJECT, title)
            a.startActivity(Intent.createChooser(i, title ?: "Share"))
        }
    }

    @JavascriptInterface fun print(title: String?) {
        if (!ok()) return
        ui {
            val pm = a.getSystemService(PrintManager::class.java)
            val name = (title ?: "Bibley").ifBlank { "Bibley" }
            pm.print(name, a.web.createPrintDocumentAdapter(name), PrintAttributes.Builder().build())
        }
    }

    @JavascriptInterface fun openExternal(url: String?) { if (ok() && url != null) ui { a.openExternal(Uri.parse(url)) } }
    @JavascriptInterface fun checkForUpdate() { if (ok()) ui { Updater.checkNow(a) } }
}

/** window.BibleyDeviceNative: the contract bibley-device.js expects (widgets, reminders, quiet hours, Time with God). */
class DeviceBridge(a: MainActivity) : Bridge(a) {
    private val p get() = P.of(a)

    @JavascriptInterface fun state(): String {
        val w = JSONObject().put("verse", Widgets.ids(a, VerseWidget::class.java).size).put("quick", Widgets.ids(a, QuickWidget::class.java).size).put("wisdom", Widgets.ids(a, WisdomWidget::class.java).size).put("focus", Widgets.ids(a, FocusWidget::class.java).size).put("streak", Widgets.ids(a, StreakWidget::class.java).size)
        return JSONObject()
            .put("paused", p.getBoolean(P.PAUSED, false))
            .put("quietOn", p.getBoolean(P.QUIET_ON, false))
            .put("quietStart", p.getInt(P.QUIET_START, 1320))
            .put("quietEnd", p.getInt(P.QUIET_END, 420))
            .put("reminderOn", p.getBoolean(P.REM_ON, false))
            .put("reminderTime", p.getInt(P.REM_TIME, 420))
            .put("notifAllowed", Alarms.canNotify(a))
            .put("dndAccess", Alarms.dndAccess(a))
            .put("widgets", w)
            .put("focus", Alarms.focusJson(a))
            .put("app", BuildConfig.VERSION_NAME)
            .toString()
    }

    @JavascriptInterface fun setWidgetData(json: String?) {
        if (!ok() || json == null) return
        p.edit().putString(P.WIDGET_DATA, json).apply()
        Widgets.updateQuick(a)
        Widgets.updateStreak(a)
    }

    /** The site only offers "Add" for kinds listed here. */
    @JavascriptInterface fun widgetKinds(): String = "verse,quick,wisdom,focus,streak"

    @JavascriptInterface fun pinWidget(kind: String?): String {
        if (!ok()) return "error"
        if (Build.VERSION.SDK_INT < 26) return "unsupported"
        val m = AppWidgetManager.getInstance(a)
        if (!m.isRequestPinAppWidgetSupported) return "unsupported"
        val cls = when (kind) { "quick" -> QuickWidget::class.java; "wisdom" -> WisdomWidget::class.java; "focus" -> FocusWidget::class.java; "streak" -> StreakWidget::class.java; else -> VerseWidget::class.java }
        return if (m.requestPinAppWidget(ComponentName(a, cls), null, null)) "requested" else "unsupported"
    }

    @JavascriptInterface fun takeAction(): String {
        val v = p.getString(P.ACTION, "") ?: ""
        if (v.isNotEmpty()) p.edit().remove(P.ACTION).apply()
        return v
    }

    @JavascriptInterface fun setReminder(on: Boolean, mins: Int) {
        if (!ok()) return
        p.edit().putBoolean(P.REM_ON, on).putInt(P.REM_TIME, mins.coerceIn(0, 1439)).apply()
        Alarms.scheduleReminder(a)
    }

    @JavascriptInterface fun setQuiet(on: Boolean, start: Int, end: Int) {
        if (!ok()) return
        p.edit().putBoolean(P.QUIET_ON, on).putInt(P.QUIET_START, start.coerceIn(0, 1439)).putInt(P.QUIET_END, end.coerceIn(0, 1439)).apply()
    }

    @JavascriptInterface fun setPaused(on: Boolean) { if (ok()) p.edit().putBoolean(P.PAUSED, on).apply() }

    @JavascriptInterface fun openNotificationSettings() {
        if (!ok()) return
        ui {
            val i = if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, a.packageName)
            else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.packageName))
            a.startActivity(i)
        }
    }

    @JavascriptInterface fun openDndAccess() {
        if (!ok()) return
        ui { if (Build.VERSION.SDK_INT >= 23) a.startActivity(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)) }
    }

    @JavascriptInterface fun startFocus(mins: Int, dnd: Boolean, chime: Boolean): String = if (!ok()) "{}" else Alarms.startFocus(a, mins, dnd, chime)
    @JavascriptInterface fun stopFocus(completed: Boolean) { if (ok()) Alarms.stopFocus(a, completed) }
}

/** window.BibleyNativeFiles: saves blob:/data: downloads (the shim reads them) into Downloads. */
class FilesBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun save(name: String?, mime: String?, b64: String?) {
        if (!ok() || b64 == null) return
        val clean = (name ?: "download").replace(Regex("[\\\\/:*?\"<>|]"), "_").take(120).ifBlank { "download" }
        val type = mime?.takeIf { it.isNotBlank() } ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(clean.substringAfterLast('.', "")) ?: "application/octet-stream"
        try {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            val uri: Uri = if (Build.VERSION.SDK_INT >= 29) {
                val cv = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, clean); put(MediaStore.Downloads.MIME_TYPE, type)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Bibley")
                }
                val u = a.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv) ?: throw IllegalStateException("no uri")
                a.contentResolver.openOutputStream(u)!!.use { it.write(bytes) }
                u
            } else {
                val dir = File(a.getExternalFilesDir(null), "Download").apply { mkdirs() }
                val f = File(dir, clean); f.writeBytes(bytes)
                FileProvider.getUriForFile(a, a.packageName + ".files", f)
            }
            ui {
                Toast.makeText(a, "Saved $clean to Downloads", Toast.LENGTH_SHORT).show()
                if (Build.VERSION.SDK_INT < 29) {
                    val v = Intent(Intent.ACTION_VIEW).setDataAndType(uri, type).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    try { a.startActivity(Intent.createChooser(v, clean)) } catch (e: Exception) {}
                }
            }
        } catch (e: Exception) {
            ui { Toast.makeText(a, "Couldn't save $clean", Toast.LENGTH_SHORT).show() }
        }
    }
}

/** window.BibleyNativeUi: page theme colour -> system bar colour. */
class UiBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun themeColor(css: String?) {
        if (!ok() || css == null) return
        val c = parseCss(css) ?: return
        ui {
            AppThemeTokens.saveFromWebColor(a, c)
            a.setBarColor(c)
        }
    }

    private fun parseCss(s: String): Int? {
        val t = s.trim()
        return try {
            when {
                t.startsWith("#") -> {
                    val h = t.substring(1)
                    val full = if (h.length == 3) h.map { "$it$it" }.joinToString("") else h.take(6)
                    Color.parseColor("#$full")
                }
                t.startsWith("rgb") -> {
                    val n = Regex("[\\d.]+").findAll(t).map { it.value.toFloat() }.toList()
                    if (n.size >= 4 && n[3] < 0.5f) null else Color.rgb(n[0].toInt(), n[1].toInt(), n[2].toInt())
                }
                else -> null
            }
        } catch (e: Exception) { null }
    }
}

/** window.BibleyNativeMedia: Media Session state and microphone use from the shim. */
class MediaBridge(a: MainActivity) : Bridge(a) {
    @JavascriptInterface fun update(json: String?) {
        if (!ok() || json == null) return
        ui { MediaService.onState(a, JSONObject(json)) }
    }

    @JavascriptInterface fun capture(on: Boolean) {
        if (!ok()) return
        ui { MediaService.onCapture(a, on && ContextCompat.checkSelfPermission(a, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) }
    }
}
