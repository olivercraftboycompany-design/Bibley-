package com.bibley.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes

/** Native Settings (bibley-settings.js) and the More menu (bibley-nav.js ⋮). */
object SettingsFeature : Feature {
    override val screens = listOf(
        screen(SettingsRoutes.HOME) { c, nav -> HomePage(c, nav) },
        screen(SettingsRoutes.POTTER) { c, nav -> PotterPage(c, nav) },
        screen(SettingsRoutes.LOOK) { c, nav -> LookPage(c, nav) },
        screen(SettingsRoutes.TEXT) { c, nav -> TextPage(c, nav) },
        screen(SettingsRoutes.READING) { c, nav -> ReadingPage(c, nav) },
        screen(SettingsRoutes.VERSION) { c, nav -> VersionPage(c, nav) },
        screen(SettingsRoutes.AUDIO) { c, nav -> AudioPage(c, nav) },
        screen(SettingsRoutes.DEVICE) { c, nav -> DevicePage(c, nav) },
        screen(SettingsRoutes.STUDY) { c, nav -> StudyPage(c, nav) },
        screen(SettingsRoutes.EXPLORE) { c, nav -> ExplorePage(c, nav) },
        screen(SettingsRoutes.TIPS) { c, nav -> TipsPage(c, nav) },
        screen(SettingsRoutes.GETAPP) { c, nav -> GetAppPage(c, nav) },
        screen(SettingsRoutes.PRIVACY) { c, nav -> PrivacyPage(c, nav) },
        screen(SettingsRoutes.ABOUT) { c, nav -> AboutPage(c, nav) },
        screen(Routes.MORE) { c, nav -> MoreMenu(c, nav) },
        // round 2
        screen(SettingsRoutes.MODES) { c, nav -> ModesPage(c, nav) },
        NativeScreen(SettingsRoutes.MODE) { nav, args -> SettingsHost(rememberSettingsController(), nav) { c, n -> ModeDetailPage(c, n, args["id"].orEmpty()) } },
        screen(SettingsRoutes.HOME_LAYOUT) { c, nav -> HomeLayoutPage(c, nav) },
        screen(SettingsRoutes.WIDGETS) { c, nav -> WidgetsPage(c, nav) },
        screen(SettingsRoutes.WALLPAPER) { c, nav -> WallpaperPage(c, nav) },
        screen(SettingsRoutes.PW_TESTER) { c, nav -> PwTesterPage(c, nav) },
        screen(SettingsRoutes.TESTER) { c, nav -> TesterPage(c, nav) },
        screen(SettingsRoutes.KEYS) { c, nav -> KeysPage(c, nav) },
        screen(SettingsRoutes.PLAYGROUND) { c, nav -> PlaygroundPage(c, nav) },
        screen(SettingsRoutes.DATA) { c, nav -> DataPage(c, nav) },
        screen(SettingsRoutes.AI) { c, nav -> AiEnginePage(c, nav) },
        screen(SettingsRoutes.HISTORY) { c, nav -> HistoryPage(c, nav) },
        NativeScreen(SettingsRoutes.CHAT) { nav, args -> SettingsHost(rememberSettingsController(), nav) { c, n -> ChatViewPage(c, n, args["id"].orEmpty()) } },
        screen(SettingsRoutes.MEMORY) { c, nav -> MemoryPage(c, nav) },
        screen(SettingsRoutes.OFFLINE) { c, nav -> OfflinePage(c, nav) },
        // round 3
        screen(SettingsRoutes.FOCUS) { c, nav -> FocusModePage(c, nav) },
        screen(SettingsRoutes.TIME_WITH_GOD) { c, nav -> TimeWithGodPage(c, nav) },
        screen(SettingsRoutes.WHATS_NEW) { c, nav -> WhatsNewPage(c, nav) },
        NativeScreen(SettingsRoutes.VERSE_WALLPAPER) { nav, args -> SettingsHost(rememberSettingsController(), nav) { c, n -> VerseWallpaperPage(c, n, args) } },
    )

    private fun screen(route: String, page: @Composable (SettingsController, Navigator) -> Unit) =
        NativeScreen(route) { nav, _ -> SettingsHost(rememberSettingsController(), nav, page) }

    @Volatile internal var controller: SettingsController? = null
}

/** Shows a Settings page in the look its own settings pick, so a theme change shows at once. */
@Composable
internal fun SettingsHost(c: SettingsController, nav: Navigator, page: @Composable (SettingsController, Navigator) -> Unit) {
    val s by c.settings.collectAsState(initial = null)
    val now = s
    if (now == null) BibleyTheme(com.bibley.core.ui.BibleyLook.DARK) { } else BibleyTheme(SettingsController.look(now)) { page(c, nav) }
}

@Composable
internal fun SettingsController.state(): AppSettings? = settings.collectAsState(initial = null).value

/** Routes: the home keeps the web fallback's name (web:settings), so a native screen simply wins over it. */
object SettingsRoutes {
    val HOME = Routes.web("settings")
    const val POTTER = "settings:potter"
    const val LOOK = "settings:look"
    const val TEXT = "settings:text"
    const val READING = "settings:reading"
    const val VERSION = "settings:version"
    const val AUDIO = "settings:audio"
    const val DEVICE = "settings:device"
    const val STUDY = "settings:study"
    const val EXPLORE = "settings:explore"
    const val TIPS = "settings:tips"
    const val GETAPP = "settings:getapp"
    const val PRIVACY = "settings:privacy"
    const val ABOUT = "settings:about"
    const val MODES = "settings:modes"
    /** args: id (a mode id). */
    const val MODE = "settings:mode"
    const val HOME_LAYOUT = "settings:homelayout"
    const val WIDGETS = "settings:widgets"
    const val WALLPAPER = "settings:wallpaper"
    /** The Potter's Wheel · Tester (test switches, app background). */
    const val PW_TESTER = "settings:pw-tester"
    /** The Tester tools page. */
    const val TESTER = "settings:tester"
    const val KEYS = "settings:keys"
    const val PLAYGROUND = "settings:playground"
    const val DATA = "settings:data"
    const val AI = "settings:aiengine"
    const val HISTORY = "settings:history"
    /** args: id (the conversation id as a JSON literal). */
    const val CHAT = "settings:chat"
    const val MEMORY = "settings:memory"
    const val OFFLINE = "settings:offline"
    /** Focus mode: Do Not Disturb while you read. */
    const val FOCUS = "settings:focus"
    /** Time with God (bibley-device.js openFocus). */
    const val TIME_WITH_GOD = "settings:time-with-god"
    /** What's new (bibley-studio.js whatsNew). */
    const val WHATS_NEW = "settings:whats-new"
    /** The verse wallpaper maker (BibleyWallpaper.open / BibleyStudio.imageMaker). args: text, ref, version, format (lock | home | wall | square). */
    const val VERSE_WALLPAPER = "settings:verse-wallpaper"

    private val LOOK_ANCHORS = setOf("theme", "palettes", "customtheme", "accent", "radius", "density", "motion", "pwmodes", "pw-look")
    private val HOME_ANCHORS = setOf("dock", "labels", "today", "pw-homenav", "pw-home")
    private val WALL_ANCHORS = setOf("wallpaper", "pw-bgs", "pw-open", "pw-welcome")
    private val TESTER_ANCHORS = setOf("flags", "appbg", "bgpick", "bgdim", "pw-tester")
    private val TEXT_ANCHORS = setOf("preview", "font", "size", "lh", "width", "margin", "classic", "vnum", "layout", "sections", "sectionctx", "stred", "pw-text", "pw-readview")

    /**
     * Where a web Settings page (and anchor) lives natively, or null when it stays on the web (anything unknown).
     */
    fun nativeFor(page: String, anchor: String = "", testerUnlocked: Boolean = true): String? = when (page) {
        "home", "" -> HOME
        "tips" -> TIPS
        "getapp" -> GETAPP
        "about" -> ABOUT
        "privacy" -> PRIVACY
        "reading" -> READING
        "audio" -> AUDIO
        "device" -> DEVICE
        "study" -> STUDY
        "explore" -> EXPLORE
        "offline" -> OFFLINE
        "modes" -> MODES
        "widgets" -> WIDGETS
        "data" -> DATA
        "aiengine" -> AI
        "history" -> HISTORY
        "memory" -> MEMORY
        "tester" -> TESTER
        "keys" -> KEYS
        "playground" -> PLAYGROUND
        "account" -> Routes.web("account") // feature:account
        "friends" -> Routes.web("friends") // feature:account
        "layout" -> HOME_LAYOUT
        "welcome" -> WALLPAPER
        "appbg" -> if (testerUnlocked) PW_TESTER else POTTER
        "appearance", "potter" -> when {
            anchor.isEmpty() || anchor == "reset" -> POTTER
            anchor in LOOK_ANCHORS -> LOOK
            anchor in TEXT_ANCHORS -> TEXT
            anchor in HOME_ANCHORS -> HOME_LAYOUT
            anchor in WALL_ANCHORS -> WALLPAPER
            anchor in TESTER_ANCHORS -> if (testerUnlocked) PW_TESTER else POTTER
            else -> null
        }
        else -> null
    }

    /** Opens a Settings page: natively when it is native, otherwise the web's own page at that anchor. */
    fun open(nav: Navigator, page: String, anchor: String = "", testerUnlocked: Boolean = true) {
        val r = nativeFor(page, anchor, testerUnlocked)
        if (r != null) nav.open(r) else nav.openWeb(WebScripts.settings(page, anchor.ifEmpty { null })) // the web maps appearance/layout itself
    }
}
