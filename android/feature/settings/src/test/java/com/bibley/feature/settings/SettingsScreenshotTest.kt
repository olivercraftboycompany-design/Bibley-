package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.onRoot
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.ui.nav.Navigator
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Native Settings at phone width (411 dp), light and dark. Recorded on every test run into
 * build/test-results/roborazzi/ (CI uploads it with the test report).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class SettingsScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private fun kv(theme: String) = InMemoryKvStore(mapOf(
        SettingsKeys.PREFS to """{"size":19,"theme":"$theme","font":"serif","lh":1.78}""",
        SettingsKeys.SETTINGS to """{"accent":"gold","face":"source"}""",
        SettingsKeys.ACCOUNT to """{"token":"t","user":{"username":"oliver_reads"}}""",
    ))

    private fun shot(name: String, theme: String, device: DeviceState = DeviceState(), page: @Composable (SettingsController, Navigator) -> Unit) {
        val c = controller(kv(theme), device = FakeDevice(device))
        compose.setContent { SettingsHost(c, FakeNav(), page) }
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(500)
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/test-results/roborazzi/$name-$theme.png", roborazziOptions = RoborazziOptions(taskType = RoborazziTaskType.Record))
    }

    @Test fun homeLight() = shot("settings-home", "light") { c, n -> HomePage(c, n) }
    @Test fun homeDark() = shot("settings-home", "dark") { c, n -> HomePage(c, n) }
    @Test fun lookLight() = shot("settings-look", "light") { c, n -> LookPage(c, n) }
    @Test fun lookDark() = shot("settings-look", "dark") { c, n -> LookPage(c, n) }
    @Test fun textLight() = shot("settings-text", "light") { c, n -> TextPage(c, n) }
    @Test fun textDark() = shot("settings-text", "dark") { c, n -> TextPage(c, n) }
    @Test fun audioLight() = shot("settings-audio", "light") { c, n -> AudioPage(c, n) }
    @Test fun audioDark() = shot("settings-audio", "dark") { c, n -> AudioPage(c, n) }
    @Test fun deviceLight() = shot("settings-device", "light", DeviceState(quietOn = true, reminderOn = true)) { c, n -> DevicePage(c, n) }
    @Test fun deviceDark() = shot("settings-device", "dark", DeviceState(quietOn = true, reminderOn = true, notifAllowed = false)) { c, n -> DevicePage(c, n) }
    @Test fun tipsLight() = shot("settings-tips", "light") { c, n -> TipsPage(c, n) }
    @Test fun tipsDark() = shot("settings-tips", "dark") { c, n -> TipsPage(c, n) }
    @Test fun aboutLight() = shot("settings-about", "light") { c, n -> AboutPage(c, n) }
    @Test fun aboutDark() = shot("settings-about", "dark") { c, n -> AboutPage(c, n) }
    @Test fun moreLight() = shot("settings-more", "light") { c, n -> MoreMenu(c, n) }
    @Test fun moreDark() = shot("settings-more", "dark") { c, n -> MoreMenu(c, n) }
    private fun moreEnd(theme: String) {
        val c = controller(kv(theme))
        compose.setContent { SettingsHost(c, FakeNav()) { s, n -> MoreMenu(s, n) } }
        compose.waitForIdle()
        compose.onNodeWithText("Verse wallpaper").performScrollTo()
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/test-results/roborazzi/settings-more-end-$theme.png", roborazziOptions = RoborazziOptions(taskType = RoborazziTaskType.Record))
    }

    @Test fun moreEndLight() = moreEnd("light")
    @Test fun moreEndDark() = moreEnd("dark")
    @Test fun readingSepia() = shot("settings-reading", "sepia") { c, n -> ReadingPage(c, n) }
    @Test fun potterSepia() = shot("settings-potter", "sepia") { c, n -> PotterPage(c, n) }
}
