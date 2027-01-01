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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.viewinterop.AndroidView
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.SettingsRepository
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
            onDone(runCatching { ctx.contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }; true }.getOrDefault(false))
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
