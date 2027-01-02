package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.ChatQueries
import com.github.takahirom.roborazzi.RoborazziOptions
import com.github.takahirom.roborazzi.RoborazziTaskType
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.runBlocking
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** A page that answers the chat-history queries the way the web page does (into the short-lived key). */
internal class AnsweringNav(private val kv: InMemoryKvStore) : Navigator {
    val opened = mutableListOf<String>(); val web = mutableListOf<String>(); val ran = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { web += script }
    override fun runWeb(script: String) {
        ran += script
        if (!script.contains(ChatQueries.KEY)) return
        val n = Regex("N='([^']+)'").find(script)!!.groupValues[1]
        val body = when {
            script.contains("D.listConversations()") -> """"rows":[{"id":"c_1","title":"What does grace mean?","kind":"chat","updatedAt":${System.currentTimeMillis()},"snip":"Grace is God's undeserved favour. In Ephesians 2:8 Paul says"},""" +
                """{"id":"c_2","title":"Call about Psalm 23","kind":"call","updatedAt":1767000000000,"snip":"The Lord is my shepherd: David pictures God as"}]"""
            script.contains("D.getConversation(") -> """"title":"What does grace mean?","kind":"chat","createdAt":${System.currentTimeMillis()},"summary":"","msgs":[""" +
                """{"me":true,"t":"What does grace mean?"},{"me":false,"t":"Grace is God's undeserved favour. In Ephesians 2:8 Paul says, \"For by grace are ye saved through faith.\""}]"""
            else -> """"ok":true"""
        }
        runBlocking { kv.put(ChatQueries.KEY, """{"n":"$n",$body}""") }
    }
    override fun back(): Boolean = true
}

/** Round 2 pages at phone width (411 dp), light and dark, recorded on every run into build/test-results/roborazzi/. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class Round2ScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private fun kv(theme: String, extra: Map<String, String> = emptyMap()) = InMemoryKvStore(mapOf(
        SettingsKeys.PREFS to """{"size":19,"theme":"$theme","font":"serif","lh":1.78}""",
        SettingsKeys.SETTINGS to """{"accent":"gold","face":"source","mode":"night","night":{"on":true,"type":"sunset","start":"21:30","end":"06:30"},"dockHidden":["calendar","writings"]}""",
        SettingsKeys.ACCOUNT to """{"token":"t","user":{"username":"oliver_reads"},"srv":"cf"}""",
        SettingsKeys.FLAGS to """{"unlocked":true,"flags":{"floatnav":true}}""",
        "bibley_memory_v1" to """{"lines":["Name is Oliver","Favourite psalm: Psalm 91","Reading through John with a friend","Last talked about: 2026-12-31, grace in Ephesians 2"],"updated":1}""",
        "bibley_activity_v1" to """["${java.time.LocalDate.now()}","${java.time.LocalDate.now().minusDays(1)}","${java.time.LocalDate.now().minusDays(2)}"]""",
        "bibley_appbg_v1" to """{"id":"galilee","dim":0.72}""",
        "bibley_ai_engine_v1" to """{"tier":"bcloud","bc":"bc4"}""",
    ) + extra)

    private fun shot(name: String, theme: String, extra: Map<String, String> = emptyMap(), page: @Composable (SettingsController, Navigator) -> Unit) {
        val store = kv(theme, extra)
        val c = controller(store)
        compose.setContent { SettingsHost(c, AnsweringNav(store), page) }
        compose.waitForIdle()
        compose.mainClock.advanceTimeBy(800)
        compose.waitForIdle()
        compose.onRoot().captureRoboImage("build/test-results/roborazzi/$name-$theme.png", roborazziOptions = RoborazziOptions(taskType = RoborazziTaskType.Record))
    }

    private val custom = mapOf(SettingsKeys.SETTINGS to """{"accent":"gold","palette":"custom","pbase":"dark","pcls":"btm-pal btm-custom btm-dk btm-grad","custom":{"accent":"#ffcf8a","bg":"#3d1768","bg2":"#c0571f","grad":true}}""",
        SettingsKeys.PREFS to """{"size":19,"theme":"dark"}""")

    @Test fun modesLight() = shot("settings-modes", "light") { c, n -> ModesPage(c, n) }
    @Test fun modesDark() = shot("settings-modes", "dark") { c, n -> ModesPage(c, n) }
    @Test fun nightModeLight() = shot("settings-mode-night", "light") { c, n -> ModeDetailPage(c, n, "night") }
    @Test fun nightModeDark() = shot("settings-mode-night", "dark") { c, n -> ModeDetailPage(c, n, "night") }
    @Test fun customThemeDark() = shot("settings-look-custom", "dark", custom) { c, n -> LookPage(c, n) }
    @Test fun paletteLight() = shot("settings-look-palettes", "light") { c, n -> LookPage(c, n) }
    @Test fun homeLayoutLight() = shot("settings-homelayout", "light") { c, n -> HomeLayoutPage(c, n) }
    @Test fun homeLayoutDark() = shot("settings-homelayout", "dark") { c, n -> HomeLayoutPage(c, n) }
    @Test fun widgetsLight() = shot("settings-widgets", "light") { c, n -> WidgetsPage(c, n) }
    @Test fun widgetsDark() = shot("settings-widgets", "dark") { c, n -> WidgetsPage(c, n) }
    @Test fun wallpaperLight() = shot("settings-wallpaper", "light") { c, n -> WallpaperPage(c, n) }
    @Test fun wallpaperDark() = shot("settings-wallpaper", "dark") { c, n -> WallpaperPage(c, n) }
    @Test fun pwTesterLight() = shot("settings-pw-tester", "light") { c, n -> PwTesterPage(c, n) }
    @Test fun pwTesterDark() = shot("settings-pw-tester", "dark") { c, n -> PwTesterPage(c, n) }
    @Test fun testerLight() = shot("settings-tester", "light") { c, n -> TesterPage(c, n) }
    @Test fun testerDark() = shot("settings-tester", "dark") { c, n -> TesterPage(c, n) }
    @Test fun keysLight() = shot("settings-keys", "light") { c, n -> KeysPage(c, n) }
    @Test fun playgroundDark() = shot("settings-playground", "dark") { c, n -> PlaygroundPage(c, n) }
    @Test fun playgroundLight() = shot("settings-playground", "light") { c, n -> PlaygroundPage(c, n) }
    @Test fun dataLight() = shot("settings-data", "light") { c, n -> DataPage(c, n) }
    @Test fun dataDark() = shot("settings-data", "dark") { c, n -> DataPage(c, n) }
    @Test fun aiLight() = shot("settings-aiengine", "light") { c, n -> AiEnginePage(c, n) }
    @Test fun aiDark() = shot("settings-aiengine", "dark") { c, n -> AiEnginePage(c, n) }
    @Test fun historyLight() = shot("settings-history", "light") { c, n -> HistoryPage(c, n) }
    @Test fun historyDark() = shot("settings-history", "dark") { c, n -> HistoryPage(c, n) }
    @Test fun chatLight() = shot("settings-chat", "light") { c, n -> ChatViewPage(c, n, "\"c_1\"") }
    @Test fun chatDark() = shot("settings-chat", "dark") { c, n -> ChatViewPage(c, n, "\"c_1\"") }
    @Test fun memoryLight() = shot("settings-memory", "light") { c, n -> MemoryPage(c, n) }
    @Test fun memoryDark() = shot("settings-memory", "dark") { c, n -> MemoryPage(c, n) }
    @Test fun offlineLight() = shot("settings-offline", "light") { c, n -> OfflinePage(c, n) }
    @Test fun offlineDark() = shot("settings-offline", "dark") { c, n -> OfflinePage(c, n) }
    @Test fun potterLight() = shot("settings-potter2", "light") { c, n -> PotterPage(c, n) }
    @Test fun potterDark() = shot("settings-potter2", "dark") { c, n -> PotterPage(c, n) }
}
