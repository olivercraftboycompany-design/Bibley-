package com.bibley.feature.settings

import android.app.Activity
import android.app.NotificationManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.Configuration
import android.graphics.BitmapFactory
import android.graphics.Typeface
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.viewinterop.AndroidView
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.SettingsRepository
import com.bibley.feature.settings.data.ReadFocus
import com.bibley.feature.settings.data.TimeWithGod
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.withContext

/*
 * Every Android-only piece of feature:settings lives in this file (the KMP seam): the device settings file,
 * intents, connectivity, the video player, image decoding, the condensed font, and the Context/BibleyData wiring.
 * A desktop target supplies its own DeviceStore + Platform and its own rememberSettingsController.
 */

/** The Android app's own settings file ("bibley", the keys DeviceBridge/Alarms read, which must never change). */
internal class AndroidDeviceStore(private val context: Context) : DeviceStore {
    private val prefs: SharedPreferences get() = context.applicationContext.getSharedPreferences("bibley", Context.MODE_PRIVATE)

    override fun read(): DeviceState {
        val p = prefs
        val dnd = Build.VERSION.SDK_INT >= 23 && runCatching { context.getSystemService(NotificationManager::class.java).isNotificationPolicyAccessGranted }.getOrDefault(false)
        val notif = runCatching { context.getSystemService(NotificationManager::class.java).areNotificationsEnabled() }.getOrDefault(true) &&
            (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED)
        return DeviceState(p.getBoolean("paused", false), p.getBoolean("quietOn", false), p.getInt("quietStart", 1320), p.getInt("quietEnd", 420),
            p.getBoolean("reminderOn", false), p.getInt("reminderTime", 420), notif, dnd)
    }
    override fun setPaused(on: Boolean) { prefs.edit().putBoolean("paused", on).apply() }
    override fun setQuiet(on: Boolean, start: Int, end: Int) {
        prefs.edit().putBoolean("quietOn", on).putInt("quietStart", start.coerceIn(0, 1439)).putInt("quietEnd", end.coerceIn(0, 1439)).apply()
    }
    override fun setReminder(on: Boolean, mins: Int) { prefs.edit().putBoolean("reminderOn", on).putInt("reminderTime", mins.coerceIn(0, 1439)).apply() }

    // ---- round 3: Time with God and Focus mode, the same keys and alarm as the app's Alarms.startFocus/stopFocus ----
    private val nm: NotificationManager get() = context.getSystemService(NotificationManager::class.java)
    private fun dndAccess() = Build.VERSION.SDK_INT >= 23 && runCatching { nm.isNotificationPolicyAccessGranted }.getOrDefault(false)

    /** The same PendingIntent as Alarms.pending(ACT_FOCUS_END): the app's AlarmReceiver ends the session and posts "Amen". */
    private fun focusEnd(): android.app.PendingIntent = android.app.PendingIntent.getBroadcast(context, FOCUS_END.hashCode(),
        Intent().setComponent(android.content.ComponentName(context.packageName, "com.bibley.app.AlarmReceiver")).setAction(FOCUS_END),
        android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE)

    override fun focus(): TimeWithGod.Session? {
        val p = prefs; val end = p.getLong("focusEnd", 0)
        if (end <= System.currentTimeMillis()) return null
        return TimeWithGod.Session(end, p.getLong("focusStart", 0), p.getInt("focusMin", 0), p.getBoolean("focusChime", true), p.getBoolean("focusDnd", false), native = true)
    }

    override fun startFocus(minutes: Int, dnd: Boolean, chime: Boolean): TimeWithGod.Session? = runCatching {
        val p = prefs
        val start = System.currentTimeMillis(); val end = start + minutes.coerceIn(1, 600) * 60_000L
        var applied = false
        if (dnd && dndAccess()) {
            if (!p.getBoolean("focusDnd", false)) p.edit().putInt("focusPrevFilter", nm.currentInterruptionFilter).apply()
            applied = runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY) }.isSuccess
        }
        if (!applied) restoreFocusDnd()
        p.edit().putLong("focusStart", start).putLong("focusEnd", end).putInt("focusMin", minutes).putBoolean("focusChime", chime).putBoolean("focusDnd", applied).apply()
        val am = context.getSystemService(android.app.AlarmManager::class.java)
        if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(android.app.AlarmManager.RTC_WAKEUP, end, focusEnd()) else am.set(android.app.AlarmManager.RTC_WAKEUP, end, focusEnd())
        TimeWithGod.Session(end, start, minutes, chime, applied, native = true)
    }.getOrNull()

    private fun restoreFocusDnd() {
        val p = prefs
        if (p.getBoolean("focusDnd", false) && dndAccess()) runCatching { nm.setInterruptionFilter(p.getInt("focusPrevFilter", NotificationManager.INTERRUPTION_FILTER_ALL)) }
        p.edit().putBoolean("focusDnd", false).apply()
    }

    override fun stopFocus(completed: Boolean) {
        runCatching { context.getSystemService(android.app.AlarmManager::class.java).cancel(focusEnd()) }
        restoreFocusDnd()
        prefs.edit().remove("focusStart").remove("focusEnd").apply()
    }

    override fun readFocus(): ReadFocus.State = ReadFocus.State(prefs.getBoolean("readFocusOn", false), dndAccess())

    override fun setReadFocus(on: Boolean): ReadFocus.State {
        val p = prefs
        if (on) {
            p.edit().putBoolean("readFocusOn", true).apply()
            if (dndAccess() && !p.getBoolean("readFocusDnd", false)) {
                val prev = nm.currentInterruptionFilter
                if (runCatching { nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY) }.isSuccess)
                    p.edit().putInt("readFocusPrev", prev).putBoolean("readFocusDnd", true).apply()
            }
        } else {
            if (p.getBoolean("readFocusDnd", false) && dndAccess())
                runCatching { nm.setInterruptionFilter(p.getInt("readFocusPrev", NotificationManager.INTERRUPTION_FILTER_ALL)) }
            p.edit().putBoolean("readFocusOn", false).putBoolean("readFocusDnd", false).apply()
        }
        return readFocus()
    }

    private companion object { const val FOCUS_END = "com.bibley.app.FOCUS_END" }
}

internal class AndroidPlatform(private val context: Context, private val setShell: suspend (Boolean) -> Unit, override val nativeShell: Flow<Boolean>,
    private val data: BibleyData? = null) : Platform {
    override val systemDark: Boolean
        get() = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    override val online: Boolean
        get() = runCatching {
            val cm = context.getSystemService(ConnectivityManager::class.java)
            cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        }.getOrDefault(true)

    private fun start(i: Intent) = runCatching { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    override fun openUrl(url: String) { start(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    override fun openNotificationSettings() {
        start(if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
            else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)))
    }
    override fun openDndAccess() { if (Build.VERSION.SDK_INT >= 23) start(Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)) }
    override suspend fun fetch(url: String): ByteArray? = withContext(Dispatchers.IO) {
        runCatching {
            val conn = java.net.URL(url).openConnection() as java.net.HttpURLConnection
            conn.connectTimeout = 8000; conn.readTimeout = 15000
            try { if (conn.responseCode in 200..299) conn.inputStream.use { it.readBytes() } else null } finally { conn.disconnect() }
        }.getOrNull()
    }
    override suspend fun setNativeShell(on: Boolean) {
        setShell(on)
        context.activity()?.recreate()
    }

    override val condensedFont: FontFamily = FontFamily(Typeface.create("sans-serif-condensed", Typeface.NORMAL))

    override fun decodeImage(bytes: ByteArray): ImageBitmap? =
        runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap() }.getOrNull()

    @Composable
    override fun Video(url: String, onError: () -> Unit, modifier: Modifier) {
        AndroidView(factory = { ctx ->
            VideoView(ctx).apply {
                val mc = MediaController(ctx); mc.setAnchorView(this); setMediaController(mc)
                setOnErrorListener { _, _, _ -> onError(); true }
                setVideoURI(Uri.parse(url))
                start()
            }
        }, onRelease = { it.stopPlayback() }, modifier = modifier)
    }

    // ---- round 2 ----
    private fun widgetProviders(): Map<String, android.content.ComponentName> = runCatching {
        val m = android.appwidget.AppWidgetManager.getInstance(context)
        val list = if (Build.VERSION.SDK_INT >= 26) m.getInstalledProvidersForPackage(context.packageName, null)
            else m.installedProviders.filter { it.provider.packageName == context.packageName }
        list.associate { it.provider.className.substringAfterLast('.').removeSuffix("Widget").lowercase() to it.provider }
    }.getOrDefault(emptyMap())

    override fun widgetKinds(): Set<String> = widgetProviders().keys

    override fun pinWidget(kind: String): String = runCatching {
        if (Build.VERSION.SDK_INT < 26) return "unsupported"
        val m = android.appwidget.AppWidgetManager.getInstance(context)
        if (!m.isRequestPinAppWidgetSupported) return "unsupported"
        val p = widgetProviders()
        val cn = p[kind] ?: p["verse"] ?: return "unsupported"
        if (m.requestPinAppWidget(cn, null, null)) "requested" else "unsupported"
    }.getOrDefault("error")

    override suspend fun storage(): Map<String, String> = withContext(Dispatchers.IO) {
        runCatching { (data ?: BibleyData.get(context)).db.kv().all().mapNotNull { r -> r.value?.let { r.key to it } }.toMap() }.getOrDefault(emptyMap())
    }

    override fun buildInfo(): List<Pair<String, String>> {
        val pi = runCatching { context.packageManager.getPackageInfo(context.packageName, 0) }.getOrNull()
        val code = pi?.let { if (Build.VERSION.SDK_INT >= 28) it.longVersionCode else @Suppress("DEPRECATION") it.versionCode.toLong() }
        val wv = if (Build.VERSION.SDK_INT >= 26) runCatching { android.webkit.WebView.getCurrentWebViewPackage()?.versionName }.getOrNull() else null
        val dm = context.resources.displayMetrics
        return listOf("App version" to (pi?.versionName ?: SettingsContent.appVersion), "versionCode" to (code?.toString() ?: "unknown"),
            "Web version" to SettingsContent.webVersion, "Device" to Build.MODEL, "Android" to "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})",
            "WebView / Chrome" to (wv ?: "unknown"), "Screen" to "${(dm.widthPixels / dm.density).toInt()}\u00d7${(dm.heightPixels / dm.density).toInt()} @${"%.2f".format(dm.density).trimEnd('0').trimEnd('.')}x",
            "Device bridge" to "connected")
    }

    /** DiskBibleCache's folder (core:data): filesDir/bibles/<id>.json.gz. */
    private fun bibleFile(id: String) = java.io.File(java.io.File(context.filesDir, "bibles"), "$id.json.gz")
    override fun offlineSaved(id: String): Boolean = bibleFile(id).isFile
    override suspend fun offlineSave(id: String) { withContext(Dispatchers.IO) { (data ?: BibleyData.get(context)).bible.chapter(id, 0, 1) }; if (!offlineSaved(id)) error("the download didn't finish") }
    override fun offlineRemove(id: String) { bibleFile(id).delete() }

    @Composable
    override fun rememberSaveFile(mime: String, onDone: (Boolean) -> Unit): (String, ByteArray) -> Unit {
        val pending = remember { arrayOfNulls<ByteArray>(1) }
        val ctx = LocalContext.current
        val launcher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.CreateDocument(mime)) { uri ->
            val bytes = pending[0]; pending[0] = null
            if (uri == null || bytes == null) { onDone(false); return@rememberLauncherForActivityResult }
            onDone(runCatching { ctx.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(bytes) }; true }.getOrDefault(false))
        }
        return { name, bytes -> pending[0] = bytes; runCatching { launcher.launch(name) }.onFailure { onDone(false) } }
    }

    @Composable
    override fun rememberPickFile(mimes: List<String>, onPicked: (ByteArray?) -> Unit): () -> Unit {
        val ctx = LocalContext.current
        val launcher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.OpenDocument()) { uri ->
            onPicked(uri?.let { u -> runCatching { ctx.contentResolver.openInputStream(u)!!.use { it.readBytes() } }.getOrNull() })
        }
        return { runCatching { launcher.launch(mimes.toTypedArray()) }.onFailure { onPicked(null) } }
    }

    // ---- round 3 ----
    override suspend fun verseText(version: String, book: Int, chapter: Int, verse: Int): String? = withContext(Dispatchers.IO) {
        runCatching {
            val ch = (data ?: BibleyData.get(context)).bible.chapter(version, book, chapter)
            (ch.verses.firstOrNull { it.number == verse } ?: ch.verses.firstOrNull { it.range?.contains(verse) == true })?.text
        }.getOrNull()
    }

    /** chime(): 528, 660 and 792 Hz, 0.9 s apart, each swelling in 80 ms and fading over 2.6 s. */
    override fun chime() {
        Thread {
            runCatching {
                val rate = 22050; val n = (rate * 4.6).toInt(); val pcm = ShortArray(n)
                for ((f, at) in listOf(528.0 to 0.0, 660.0 to 0.9, 792.0 to 1.8)) {
                    val s0 = (at * rate).toInt(); val len = (2.7 * rate).toInt()
                    for (i in 0 until len) {
                        val idx = s0 + i; if (idx >= n) break
                        val t = i.toDouble() / rate
                        val g = if (t < 0.08) 0.0001 * Math.pow(0.09 / 0.0001, t / 0.08) else 0.09 * Math.pow(0.0001 / 0.09, ((t - 0.08) / 2.52).coerceAtMost(1.0))
                        pcm[idx] = (pcm[idx] + (Math.sin(2 * Math.PI * f * t) * g * 32767 * 2.5)).toInt().coerceIn(-32767, 32767).toShort()
                    }
                }
                val track = android.media.AudioTrack(android.media.AudioManager.STREAM_MUSIC, rate, android.media.AudioFormat.CHANNEL_OUT_MONO,
                    android.media.AudioFormat.ENCODING_PCM_16BIT, n * 2, android.media.AudioTrack.MODE_STATIC)
                track.write(pcm, 0, n); track.play()
                Thread.sleep(5000); track.release()
            }
        }.start()
    }

    @Composable
    override fun rememberPickPhoto(onPicked: (ByteArray?) -> Unit): () -> Unit {
        val ctx = LocalContext.current
        val launcher = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia()) { uri ->
            onPicked(uri?.let { u -> runCatching { ctx.contentResolver.openInputStream(u)!!.use { it.readBytes() } }.getOrNull() })
        }
        return {
            runCatching { launcher.launch(androidx.activity.result.PickVisualMediaRequest(androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia.ImageOnly)) }
                .onFailure { onPicked(null) }
        }
    }

    override fun shrinkPhoto(bytes: ByteArray): Photo? = runCatching {
        val b0 = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return null
        // A camera photo is often stored sideways with an EXIF turn; the browser's createImageBitmap applies it, so do the same.
        val turn = runCatching {
            when (android.media.ExifInterface(bytes.inputStream()).getAttributeInt(android.media.ExifInterface.TAG_ORIENTATION, 1)) {
                android.media.ExifInterface.ORIENTATION_ROTATE_90 -> 90; android.media.ExifInterface.ORIENTATION_ROTATE_180 -> 180
                android.media.ExifInterface.ORIENTATION_ROTATE_270 -> 270; else -> 0
            }
        }.getOrDefault(0)
        val b = if (turn != 0) android.graphics.Bitmap.createBitmap(b0, 0, 0, b0.width, b0.height, android.graphics.Matrix().apply { postRotate(turn.toFloat()) }, true) else b0
        val sc = minOf(1.0, 1600.0 / maxOf(b.width, b.height))
        val w = maxOf(1, Math.round(b.width * sc).toInt()); val h = maxOf(1, Math.round(b.height * sc).toInt())
        val s = if (w != b.width || h != b.height) android.graphics.Bitmap.createScaledBitmap(b, w, h, true) else b
        val out = java.io.ByteArrayOutputStream(); s.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, out)
        Photo(out.toByteArray(), w, h)
    }.getOrNull()

    override fun encodePng(image: ImageBitmap): ByteArray? = runCatching {
        val out = java.io.ByteArrayOutputStream(); image.asAndroidBitmap().compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out); out.toByteArray()
    }.getOrNull()

    override fun setWallpaper(png: ByteArray, which: String): String {
        val wm = android.app.WallpaperManager.getInstance(context)
        if (Build.VERSION.SDK_INT >= 24 && (!wm.isWallpaperSupported || !wm.isSetWallpaperAllowed)) return "unsupported"
        return runCatching {
            val bmp = BitmapFactory.decodeByteArray(png, 0, png.size) ?: return "error"
            try {
                if (Build.VERSION.SDK_INT >= 24) wm.setBitmap(bmp, null, true, when (which) {
                    "home" -> android.app.WallpaperManager.FLAG_SYSTEM
                    "lock" -> android.app.WallpaperManager.FLAG_LOCK
                    else -> android.app.WallpaperManager.FLAG_SYSTEM or android.app.WallpaperManager.FLAG_LOCK
                }) else wm.setBitmap(bmp)
            } finally { bmp.recycle() }
            "ok"
        }.getOrDefault("error")
    }

    /** The app's FileProvider (authority <package>.files, cache-path share/), as Sharing.shareFiles uses. */
    override fun shareImage(png: ByteArray, name: String, title: String): Boolean = runCatching {
        val dir = java.io.File(context.cacheDir, "share").apply { mkdirs() }
        val f = java.io.File(dir, name).apply { writeBytes(png) }
        val uri = androidx.core.content.FileProvider.getUriForFile(context, context.packageName + ".files", f)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, title)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
    }.getOrDefault(false)

    override fun screenPx(): Pair<Int, Int> {
        val dm = context.resources.displayMetrics
        val wm = context.getSystemService(android.view.WindowManager::class.java)
        val (w, h) = if (Build.VERSION.SDK_INT >= 30) wm.maximumWindowMetrics.bounds.let { it.width() to it.height() }
            else android.util.DisplayMetrics().also { @Suppress("DEPRECATION") wm.defaultDisplay.getRealMetrics(it) }.let { it.widthPixels to it.heightPixels }
        return (if (w > 0) minOf(w, h) else dm.widthPixels) to (if (h > 0) maxOf(w, h) else dm.heightPixels)
    }

    override fun copyText(text: String): Boolean = runCatching {
        val cm = context.getSystemService(android.content.ClipboardManager::class.java)
        cm.setPrimaryClip(android.content.ClipData.newPlainText("Bibley", text)); true
    }.getOrDefault(false)
}

private tailrec fun Context.activity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.activity()
    else -> null
}

/** The one Settings controller for the app, built from the Android data graph. */
internal fun settingsController(context: Context): SettingsController = SettingsFeature.controller ?: synchronized(SettingsFeature) {
    SettingsFeature.controller ?: run {
        val data = BibleyData.get(context)
        val app = context.applicationContext
        SettingsController(
            scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            kv = data.kv,
            repo = SettingsRepository(data.kv),
            device = AndroidDeviceStore(app),
            platform = AndroidPlatform(context, { data.settings.setNativeShell(it) }, data.settings.nativeShellEnabled, data),
        )
    }.also { SettingsFeature.controller = it }
}

@Composable
internal fun rememberSettingsController(): SettingsController {
    val ctx = LocalContext.current
    return remember(ctx) { settingsController(ctx) }
}
