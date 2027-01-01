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
}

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
