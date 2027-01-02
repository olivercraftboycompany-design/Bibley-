package com.bibley.feature.settings

import android.graphics.BitmapFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontFamily
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsRepository
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import java.io.File

/** The repo root from a module's test working directory (android/feature/settings). */
internal val repoRoot = File("../../..")

internal class FakeDevice(var state: DeviceState = DeviceState()) : DeviceStore {
    override fun read() = state
    override fun setPaused(on: Boolean) { state = state.copy(paused = on) }
    override fun setQuiet(on: Boolean, start: Int, end: Int) { state = state.copy(quietOn = on, quietStart = start, quietEnd = end) }
    override fun setReminder(on: Boolean, mins: Int) { state = state.copy(reminderOn = on, reminderTime = mins) }
    // round 3
    var session: com.bibley.feature.settings.data.TimeWithGod.Session? = null
    var readOn = false
    var clock: () -> Long = System::currentTimeMillis
    override fun focus() = session?.takeIf { it.endAt > clock() }
    override fun startFocus(minutes: Int, dnd: Boolean, chime: Boolean): com.bibley.feature.settings.data.TimeWithGod.Session {
        val t = clock(); return com.bibley.feature.settings.data.TimeWithGod.Session(t + minutes * 60_000L, t, minutes, chime, dnd && state.dndAccess, native = true).also { session = it }
    }
    override fun stopFocus(completed: Boolean) { session = null }
    override fun readFocus() = com.bibley.feature.settings.data.ReadFocus.State(readOn, state.dndAccess)
    override fun setReadFocus(on: Boolean): com.bibley.feature.settings.data.ReadFocus.State { readOn = on; return readFocus() }
}

internal class FakePlatform(override val online: Boolean = true, override val systemDark: Boolean = false) : Platform {
    val opened = mutableListOf<String>()
    val shell = MutableStateFlow(true)
    override fun openUrl(url: String) { opened += url }
    override fun openNotificationSettings() { opened += "notification-settings" }
    override fun openDndAccess() { opened += "dnd-access" }
    /** The guide poster comes from the repo's own media folder (the same file the website serves). */
    override suspend fun fetch(url: String): ByteArray? = File(repoRoot, url.removePrefix(GUIDE_SITE)).takeIf { it.isFile }?.readBytes()
    override suspend fun setNativeShell(on: Boolean) { shell.value = on }
    override val nativeShell: Flow<Boolean> get() = shell
    override val condensedFont: FontFamily = FontFamily.SansSerif
    /** Robolectric decodes real bitmaps, so the screenshot shows the actual poster. */
    override fun decodeImage(bytes: ByteArray): ImageBitmap? =
        runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap() }.getOrNull()
    // round 2
    var kinds = setOf("verse", "quick", "wisdom", "focus", "streak")
    val pinned = mutableListOf<String>()
    var store: Map<String, String> = mapOf("bible_highlights_v2" to "{}", "bibley_settings_v2" to "{\"accent\":\"gold\"}")
    val saved = mutableSetOf("twi_aka")
    val files = mutableListOf<Pair<String, ByteArray>>()
    var pickBytes: ByteArray? = null
    override fun widgetKinds() = kinds
    override fun pinWidget(kind: String): String { pinned += kind; return "requested" }
    override suspend fun storage() = store
    override fun buildInfo() = listOf("App version" to "1.9", "versionCode" to "190", "Web version" to SettingsContent.webVersion, "Device" to "Pixel 8",
        "Android" to "Android 15 (API 35)", "WebView / Chrome" to "131.0", "Screen" to "411\u00d7891 @2.625x", "Device bridge" to "connected")
    override fun offlineSaved(id: String) = id in saved
    override suspend fun offlineSave(id: String) { saved += id }
    override fun offlineRemove(id: String) { saved -= id }
    @Composable
    override fun rememberSaveFile(mime: String, onDone: (Boolean) -> Unit): (String, ByteArray) -> Unit = { n, b -> files += n to b; onDone(true) }
    @Composable
    override fun rememberPickFile(mimes: List<String>, onPicked: (ByteArray?) -> Unit): () -> Unit = { onPicked(pickBytes) }
    val copied = mutableListOf<String>()
    override fun copyText(text: String): Boolean { copied += text; return true }
    // round 3
    var verses: Map<String, String> = mapOf("61 4 19" to "We love him, because he first loved us.", "42 3 16" to
        "For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.")
    override suspend fun verseText(version: String, book: Int, chapter: Int, verse: Int): String? = verses["$book $chapter $verse"]
    var chimes = 0
    override fun chime() { chimes++ }
    var photo: Photo? = null
    override fun shrinkPhoto(bytes: ByteArray): Photo? = photo
    val wallpapers = mutableListOf<String>()
    override fun encodePng(image: ImageBitmap): ByteArray? = byteArrayOf(1, 2, 3)
    override fun setWallpaper(png: ByteArray, which: String): String { wallpapers += which; return "ok" }
    override fun screenPx(): Pair<Int, Int> = 1080 to 2400
    val videos = mutableListOf<String>()
    @Composable
    override fun Video(url: String, onError: () -> Unit, modifier: Modifier) {
        videos += url
        Box(modifier.background(Color.Black))
    }
}

internal class FakeNav : Navigator {
    val opened = mutableListOf<String>()
    val web = mutableListOf<String>()
    val ran = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { web += script }
    override fun runWeb(script: String) { ran += script }
    override fun back(): Boolean = true
}

internal fun controller(kv: InMemoryKvStore, device: DeviceStore = FakeDevice(), platform: Platform = FakePlatform()) =
    SettingsController(CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate), kv, SettingsRepository(kv), device, platform)
