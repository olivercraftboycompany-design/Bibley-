package com.bibley.feature.settings

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.AppSettings
import com.bibley.core.model.store.SettingsRepository
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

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
    )

    private fun screen(route: String, page: @Composable (SettingsController, Navigator) -> Unit) =
        NativeScreen(route) { nav, _ -> SettingsHost(rememberController(), nav, page) }

    @Volatile private var controller: SettingsController? = null

    internal fun controller(context: Context): SettingsController = controller ?: synchronized(this) {
        controller ?: run {
            val data = BibleyData.get(context)
            val app = context.applicationContext
            SettingsController(
                scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
                kv = data.kv,
                repo = SettingsRepository(data.kv),
                device = AndroidDeviceStore(app),
                platform = AndroidPlatform(context, { data.settings.setNativeShell(it) }, data.settings.nativeShellEnabled),
            )
        }.also { controller = it }
    }

    @Composable
    private fun rememberController(): SettingsController {
        val ctx = LocalContext.current
        return remember(ctx) { controller(ctx) }
    }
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

    private val LOOK_ANCHORS = setOf("theme", "accent", "radius", "density", "motion", "pwmodes", "pw-look")
    private val TEXT_ANCHORS = setOf("preview", "font", "size", "lh", "width", "margin", "classic", "vnum", "layout", "sections", "sectionctx", "stred", "pw-text", "pw-readview")

    /**
     * Where a web Settings page (and anchor) lives natively, or null when it stays on the web this round
     * (account, offline Bibles, AI engine, modes, widgets, data, chat history, memory, tester, palettes, home layout, wallpaper).
     */
    fun nativeFor(page: String, anchor: String = ""): String? = when (page) {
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
        "appearance" -> if (anchor.isEmpty() || anchor in LOOK_ANCHORS) LOOK else if (anchor in TEXT_ANCHORS) TEXT else null
        "potter" -> when {
            anchor.isEmpty() || anchor == "reset" -> POTTER
            anchor in LOOK_ANCHORS -> LOOK
            anchor in TEXT_ANCHORS -> TEXT
            else -> null
        }
        else -> null
    }

    /** Opens a Settings page: natively when it is native, otherwise the web's own page at that anchor. */
    fun open(nav: Navigator, page: String, anchor: String = "") {
        val r = nativeFor(page, anchor)
        if (r != null) nav.open(r) else nav.openWeb(WebScripts.settings(page, anchor.ifEmpty { null })) // the web maps appearance/layout itself
    }
}
