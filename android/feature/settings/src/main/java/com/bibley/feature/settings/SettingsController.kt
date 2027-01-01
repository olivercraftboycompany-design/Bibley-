package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontFamily
import com.bibley.core.model.store.AppSettings
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.SettingsRepository
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.launch

/**
 * The device side of Settings > Notifications & device: the Android app's own settings file ("bibley", the keys
 * DeviceBridge/Alarms read, which must never change). Writes that only set a value go straight to the file, as
 * DeviceBridge does; the daily reminder also goes through the page's BibleyDeviceNative so its alarm is scheduled.
 */
internal data class DeviceState(
    val paused: Boolean = false,
    val quietOn: Boolean = false,
    val quietStart: Int = 1320,
    val quietEnd: Int = 420,
    val reminderOn: Boolean = false,
    val reminderTime: Int = 420,
    val notifAllowed: Boolean = true,
    val dndAccess: Boolean = false,
)

internal interface DeviceStore {
    fun read(): DeviceState
    fun setPaused(on: Boolean)
    fun setQuiet(on: Boolean, start: Int, end: Int)
    fun setReminder(on: Boolean, mins: Int)

    // ---- round 3 ----
    /** Time with God's phone timer (Alarms.focusJson): the running session, or null. */
    fun focus(): com.bibley.feature.settings.data.TimeWithGod.Session? = null
    /** BibleyDeviceNative.startFocus: the alarm that ends it, and Do Not Disturb when allowed. Null when the phone can't. */
    fun startFocus(minutes: Int, dnd: Boolean, chime: Boolean): com.bibley.feature.settings.data.TimeWithGod.Session? = null
    /** BibleyDeviceNative.stopFocus: cancels the alarm and puts Do Not Disturb back. */
    fun stopFocus(completed: Boolean) {}
    /** Focus mode (BibleyFocus): Do Not Disturb while you read. */
    fun readFocus(): com.bibley.feature.settings.data.ReadFocus.State = com.bibley.feature.settings.data.ReadFocus.State(false, read().dndAccess)
    fun setReadFocus(on: Boolean): com.bibley.feature.settings.data.ReadFocus.State = readFocus()
}

/** What Settings needs from the phone, so screenshots and tests can run without one. */
internal interface Platform {
    val systemDark: Boolean
    val online: Boolean
    fun openUrl(url: String)
    fun openNotificationSettings()
    fun openDndAccess()
    /** Downloads a small file (the guide video's poster); null when offline or it fails. */
    suspend fun fetch(url: String): ByteArray?
    /** Native shell on/off (NativeSettings) and restart the screen so the change shows. */
    suspend fun setNativeShell(on: Boolean)
    val nativeShell: Flow<Boolean>
    /** The "Condensed" reading face (sans-serif-condensed on Android). */
    val condensedFont: FontFamily
    /** Decodes a downloaded image (the guide poster); null when it isn't one. */
    fun decodeImage(bytes: ByteArray): ImageBitmap?
    /** Plays a video from [url] with the platform's own controls; [onError] when it can't. */
    @Composable
    fun Video(url: String, onError: () -> Unit, modifier: Modifier)

    // ---- round 2 ----
    /** The home-screen widgets the installed app has (verse, quick, wisdom, focus, streak). */
    fun widgetKinds(): Set<String>
    /** Asks the launcher to pin a widget: "requested", "unsupported" or "error" (BibleyDeviceNative.pinWidget). */
    fun pinWidget(kind: String): String
    /** Every mirrored Bibley key and its value (Storage used, Storage keys, the debug log). */
    suspend fun storage(): Map<String, String>
    /** Tester > Build rows, the web's buildInfo() from the app's side. */
    fun buildInfo(): List<Pair<String, String>>
    /** Offline Bibles the native reader keeps (whole-Bible files in app storage). */
    fun offlineSaved(id: String): Boolean
    /** Downloads and keeps a whole Bible; throws with a message when it can't. */
    suspend fun offlineSave(id: String)
    fun offlineRemove(id: String)
    /** The system "save as" picker; the returned function starts it. */
    @Composable
    fun rememberSaveFile(mime: String, onDone: (Boolean) -> Unit): (name: String, bytes: ByteArray) -> Unit
    /** The system file picker; [onPicked] gets the file's bytes (null when cancelled or unreadable). */
    @Composable
    fun rememberPickFile(mimes: List<String>, onPicked: (ByteArray?) -> Unit): () -> Unit
    fun copyText(text: String): Boolean

    // ---- round 3 ----
    /** One verse's text from the Bible files the reader uses (the verse of the day); null when it can't be read. */
    suspend fun verseText(version: String, book: Int, chapter: Int, verse: Int): String? = null
    /** The gentle end-of-session chime (three soft tones, as the web's chime()). */
    fun chime() {}
    /** The system photo picker (images only); [onPicked] gets the picture's bytes, null when cancelled. */
    @Composable
    fun rememberPickPhoto(onPicked: (ByteArray?) -> Unit): () -> Unit = rememberPickFile(listOf("image/*"), onPicked)
    /** BibleyAppBg.setPhoto's shrink: at most 1600 px on the long side, JPEG 85%. Null when it isn't a picture. */
    fun shrinkPhoto(bytes: ByteArray): Photo? = null
    /** PNG bytes of a rendered image (the verse wallpaper). */
    fun encodePng(image: ImageBitmap): ByteArray? = null
    /** BibleyDeviceNative.setWallpaper: "ok", "unsupported" or "error"; [which] is home, lock or both. */
    fun setWallpaper(png: ByteArray, which: String): String = "unsupported"
    /** The share sheet with one PNG; false when it can't open. */
    fun shareImage(png: ByteArray, name: String, title: String): Boolean = false
    /** The screen in pixels, portrait (width, height), for the lock and home screen sizes. */
    fun screenPx(): Pair<Int, Int> = 1080 to 2400
}

/** A picture shrunk for the app background. */
internal class Photo(val jpeg: ByteArray, val w: Int, val h: Int)

/**
 * Settings state and actions. Every write goes to the web's own keys (KvStore), then [Navigator.runWeb] asks the
 * page to re-apply them, so the web screens look the same as the native ones straight away.
 */
internal class SettingsController(
    val scope: CoroutineScope,
    val kv: KvStore,
    val repo: SettingsRepository,
    val device: DeviceStore,
    val platform: Platform,
) {
    val settings: Flow<AppSettings> = repo.observe()
    val modes = com.bibley.feature.settings.data.ModesRepository(kv, repo)
    val palettes = com.bibley.feature.settings.data.PaletteRepository(kv, repo, modes)
    val home = com.bibley.feature.settings.data.HomeLayoutRepository(repo)
    val memory = com.bibley.feature.settings.data.MemoryRepository(kv)

    /** Any web key, observed (for data the AppSettings snapshot doesn't carry). */
    fun raw(key: String): Flow<String?> = kv.observe(key)

    /** Writes, then runs [after] in the page (no settings re-apply). */
    fun writeThen(nav: Navigator, after: String, block: suspend () -> Unit) {
        scope.launch { block(); nav.runWeb(after) }
    }

    /**
     * Asks the page for data only it holds (its IndexedDB): the script answers in a short-lived key the mirror
     * brings back. Null when the page doesn't answer in time (not loaded, or the classic all-web app).
     */
    suspend fun webQuery(nav: Navigator, script: (String) -> String, timeoutMs: Long = 8000): kotlinx.serialization.json.JsonObject? {
        val n = "q" + System.nanoTime()
        nav.runWeb(script(n))
        val a = kotlinx.coroutines.withTimeoutOrNull(timeoutMs) {
            kv.observe(com.bibley.feature.settings.data.ChatQueries.KEY).mapNotNull { com.bibley.feature.settings.data.ChatQueries.answer(it, n) }.first()
        }
        if (a != null) kv.put(com.bibley.feature.settings.data.ChatQueries.KEY, null)
        return a
    }
    private val _device = MutableStateFlow(device.read())
    val deviceState: StateFlow<DeviceState> = _device
    fun refreshDevice() { _device.value = device.read() }

    /** Writes, then has the web re-apply its settings. */
    fun write(nav: Navigator, block: suspend SettingsRepository.() -> Unit) {
        scope.launch {
            repo.block()
            nav.runWeb(WebScripts.REAPPLY)
        }
    }

    fun setTheme(nav: Navigator, id: String) = write(nav) { setTheme(id, platform.systemDark) }

    fun setPaused(on: Boolean) { device.setPaused(on); refreshDevice() }
    fun setQuiet(on: Boolean, start: Int, end: Int) { device.setQuiet(on, start, end); refreshDevice() }
    fun setReminder(nav: Navigator, on: Boolean, mins: Int) {
        device.setReminder(on, mins); refreshDevice()
        nav.runWeb(WebScripts.reminder(on, mins))
    }

    companion object {
        /** The look the native screens use for these settings (palettes fall back to their base). */
        fun look(s: AppSettings): BibleyLook = when (s.baseTheme) { "light" -> BibleyLook.LIGHT; "sepia" -> BibleyLook.SEPIA; else -> BibleyLook.DARK }
    }
}

/** Scripts run in the web app. Each checks the module exists, so an older page simply ignores it. */
internal object WebScripts {
    /** Re-apply every setting the native screens write (each module re-reads its own key). */
    const val REAPPLY = "(function(){var w=window,t=function(f){try{f()}catch(e){}};" +
        "t(function(){w.BibleyFX.prefs.apply()});t(function(){w.BibleySettings.apply()});" +
        "t(function(){w.BibleySections.setPrefs({})});t(function(){w.BibleyStudyTools.setPrefs({})});t(function(){w.BibleyFathers.setPrefs({})});" +
        "t(function(){w.BibleyExplore.setPrefs({})});t(function(){var N=w.BibleyNarration;N.setEnabled(N.enabled())});" +
        "t(function(){var R=w.BibleyReading;R.diff.set(R.diff.get())});t(function(){w.BibleyVoice.setPrefs({})});" +
        "t(function(){w.BibleyMemVerse.setPrefs({})});t(function(){w.BibleyProgress.setPrefs({})});t(function(){w.BibleyWriteHelp.setPrefs({})});" +
        "t(function(){w.BibleyAppBg.apply()});t(function(){window.dispatchEvent(new CustomEvent('bibley-memory'))});" +
        "return true})()"

    /** Schedules (or cancels) the daily verse alarm through the app's own bridge, and asks for notification permission. */
    fun reminder(on: Boolean, mins: Int) = "(function(){var N=window.BibleyDeviceNative,A=window.AndroidApp;" +
        "try{N&&N.setReminder($on,$mins)}catch(e){}" +
        (if (on) "try{if(A&&A.notifPermission&&A.notifPermission()!=='granted')A.requestNotifPermission()}catch(e){}" else "") +
        "return true})()"

    private fun q(s: String) = "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"

    /** Opens a web Settings page (the fallback for pages that aren't native yet). */
    fun settings(page: String, anchor: String? = null) =
        "(function(){var S=window.BibleySettings;if(!S)return false;S.open(${q(page)}${anchor?.let { "," + q(it) } ?: ""});return true})()"

    /** Changes the reader's version through the page's own version picker (it saves bible_version_a_v1). */
    fun version(id: String) = "(function(){var v=document.getElementById('versionSelect');if(!v)return false;v.value=${q(id)};" +
        "v.dispatchEvent(new Event('change',{bubbles:true}));return true})()"

    fun call(expr: String) = "(function(){try{$expr}catch(e){}return true})()"
}
