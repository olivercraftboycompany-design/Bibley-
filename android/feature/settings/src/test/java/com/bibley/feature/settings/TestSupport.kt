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
