package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.ChatQueries
import com.bibley.feature.settings.data.TimeWithGod
import com.bibley.feature.settings.data.Votd
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** A page that answers round 3's queries (app-background photo, the web reader's offline copies) like the web does. */
internal class Round3Nav(private val kv: InMemoryKvStore) : Navigator {
    val opened = mutableListOf<String>(); val web = mutableListOf<String>(); val ran = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { web += script }
    override fun runWeb(script: String) {
        ran += script
        if (!script.contains(ChatQueries.KEY)) return
        val n = Regex("N='([^']+)'").find(script)!!.groupValues[1]
        val body = when {
            script.contains("indexedDB.open('bibley_appbg'") -> """"has":true,"bytes":300000"""
            script.contains("O.jsonIds()") -> """"rows":[{"id":"kjv","name":"KJV","state":"saved","have":1189,"total":1189,"unit":"chapters"},""" +
                """{"id":"bsb","name":"BSB","state":"partial","have":412,"total":1189,"unit":"chapters"}]"""
            else -> """"ok":true"""
        }
        runBlocking { kv.put(ChatQueries.KEY, """{"n":"$n",$body}""") }
    }
    override fun back(): Boolean = true
}

/** Round 3 pages at phone width (411 dp), light and dark, recorded on every run into build/test-results/roborazzi/. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class Round3ScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private fun kv(theme: String, extra: Map<String, String> = emptyMap()) = InMemoryKvStore(mapOf(
        SettingsKeys.PREFS to """{"size":19,"theme":"$theme","font":"serif","lh":1.78}""",
        SettingsKeys.SETTINGS to """{"accent":"gold","face":"source"}""",
        SettingsKeys.FLAGS to """{"unlocked":true,"flags":{}}""",
        "bibley_appbg_v1" to """{"id":"custom","dim":0.72}""",
        TimeWithGod.K_DEV to """{"minutes":20,"chime":true,"dnd":true}""",
        Votd.KEY to """{"${Votd.day()}|web":{"ref":"1 John 4:19","text":"We love him, because he first loved us.","version":"web"}}""",
    ) + extra)

    private fun shot(name: String, theme: String, device: DeviceStore = FakeDevice(), extra: Map<String, String> = emptyMap(),
                     page: @Composable (SettingsController, Navigator) -> Unit) {
        val store = kv(theme, extra)
        val c = controller(store, device)
        compose.setContent { SettingsHost(c, Round3Nav(store), page) }
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(800)
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/test-results/roborazzi/$name-$theme.png", roborazziOptions = RoborazziOptions(taskType = RoborazziTaskType.Record))
    }

    private val t0 = 1_767_200_000_000L
    private fun running() = FakeDevice(DeviceState(dndAccess = true)).apply {
        clock = { t0 }; session = TimeWithGod.Session(t0 + 12 * 60_000 + 34_000, t0 - 7 * 60_000 - 26_000, 20, chime = true, dnd = true, native = true)
    }

    @Test fun timeWithGodLight() = shot("settings-time-with-god", "light") { c, n -> TimeWithGodPage(c, n, ticking = false) }
    @Test fun timeWithGodDark() = shot("settings-time-with-god", "dark", FakeDevice(DeviceState(dndAccess = true))) { c, n -> TimeWithGodPage(c, n, ticking = false) }
    @Test fun timeWithGodRunningLight() = shot("settings-time-with-god-running", "light", running()) { c, n -> TimeWithGodPage(c, n, ticking = false, now0 = { t0 }) }
    @Test fun timeWithGodRunningDark() = shot("settings-time-with-god-running", "dark", running()) { c, n -> TimeWithGodPage(c, n, ticking = false, now0 = { t0 }) }
    @Test fun focusModeLight() = shot("settings-focus-mode", "light", FakeDevice().apply { readOn = true }) { c, n -> FocusModePage(c, n) }
    @Test fun focusModeDark() = shot("settings-focus-mode", "dark", FakeDevice(DeviceState(dndAccess = true)).apply { readOn = true }) { c, n -> FocusModePage(c, n) }
    @Test fun homeFocusRowLight() = shot("settings-home-focus", "light", FakeDevice().apply { readOn = true }) { c, n -> HomePage(c, n) }
    @Test fun whatsNewLight() = shot("settings-whats-new", "light") { c, n -> WhatsNewPage(c, n) }
    @Test fun whatsNewDark() = shot("settings-whats-new", "dark") { c, n -> WhatsNewPage(c, n) }
    private val verse = mapOf("text" to "For God so loved the world, that he gave his one and only Son, that whoever believes in him should not perish, but have eternal life.",
        "ref" to "John 3:16", "version" to "web", "format" to "lock")
    @Test fun wallpaperMakerLight() = shot("settings-verse-wallpaper", "light") { c, n -> VerseWallpaperPage(c, n, verse, render = Dispatchers.Unconfined) }
    @Test fun wallpaperMakerDark() = shot("settings-verse-wallpaper", "dark", extra = mapOf("bibley_imagemaker_v1" to """{"bg":"lakeside","font":"italic"}""")) { c, n ->
        VerseWallpaperPage(c, n, verse, render = Dispatchers.Unconfined) }
    @Test fun appBgPhotoLight() = shot("settings-pw-tester-photo", "light") { c, n -> PwTesterPage(c, n) }
    @Test fun appBgPhotoDark() = shot("settings-pw-tester-photo", "dark") { c, n -> PwTesterPage(c, n) }
    @Test fun offlineWebCopiesLight() = shot("settings-offline-webcopies", "light") { c, n -> SettingsPage("Offline Bibles", onBack = {}) { WebCopiesSection(c, n) } }
    @Test fun offlineWebCopiesDark() = shot("settings-offline-webcopies", "dark") { c, n -> SettingsPage("Offline Bibles", onBack = {}) { WebCopiesSection(c, n) } }
}
