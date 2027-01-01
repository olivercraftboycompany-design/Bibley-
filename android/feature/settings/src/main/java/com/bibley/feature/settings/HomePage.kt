package com.bibley.feature.settings

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.layout.padding
import com.bibley.core.model.store.SettingsOptions
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.launch

internal const val DISCORD_URL = "https://discord.gg/caHK2bFAA"

/** PAGES.home: the same groups and rows, in the same order. */
@Composable
internal fun HomePage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val shellOn by c.platform.nativeShell.collectAsState(initial = true)
    var query by rememberSaveable { mutableStateOf("") }
    var askShellOff by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val aiRaw by c.raw(com.bibley.feature.settings.data.AiEngine.KEY).collectAsState(initial = null)

    SettingsPage("Settings", onBack = { nav.back() }) {
        SearchField(query, "Search settings") { query = it }
        if (query.isNotBlank()) {
            val hits = SettingsContent.search(query, s.testerUnlocked)
            if (hits.isEmpty()) Text("No settings match \u201c$query\u201d", style = MaterialTheme.typography.bodyMedium, color = Bibley.colors.inkSoft,
                modifier = Modifier.padding(8.dp))
            else Group {
                hits.forEachIndexed { i, (e, tip) ->
                    if (i > 0) RowDivider()
                    val where = when { tip != null -> "Tips"; e.page == "potter" -> potterName(e.anchor); else -> SettingsContent.pageName(e.page) }
                    NavRow(null, e.title, where) {
                        if (tip != null) TipsState.query = tip.title
                        if (e.page == "tips" && e.anchor.isEmpty() && tip == null) TipsState.query = ""
                        SettingsRoutes.open(nav, e.page, e.anchor)
                    }
                }
            }
            return@SettingsPage
        }

        if (s.mode.isNotEmpty()) Banner(SIcons.Modes, s.modeName, "Turn off") { c.write(nav) { modeOff() } }

        Group("Account") {
            NavRow(SIcons.User, "Account & Cloud Sync",
                if (s.signedIn) "Signed in as @${s.username}" else "Not signed in \u00b7 Sync notes & highlights across devices",
                tag = if (s.signedIn) "Signed in" else "Sign in") { SettingsRoutes.open(nav, "account", "acct") }
        }
        Group("Help") {
            NavRow(SIcons.Bulb, "Tips", "Search features, guides & shortcuts") { TipsState.query = ""; nav.open(SettingsRoutes.TIPS) }
            RowDivider()
            NavRow(SIcons.Phone, "Get the Bibley app", "You\u2019re using the Bibley app \u00b7 Bibley Desktop for computers") { nav.open(SettingsRoutes.GETAPP) }
        }
        Group("Look & feel") {
            NavRow(SIcons.Wheel, "The Potter\u2019s Wheel", "Shape Bibley your way \u00b7 ${s.themeLabel} \u00b7 ${s.size}px \u00b7 ${s.faceName}") { nav.open(SettingsRoutes.POTTER) }
            RowDivider()
            NavRow(SIcons.Book, "Reading", "Bible version, libraries, study tools, offline") { nav.open(SettingsRoutes.READING) }
        }
        Group("Device") {
            NavRow(SIcons.Focus, "Focus mode", "Silence your phone while you read") { nav.openWeb(WebScripts.settings("home", "focus")) }
            RowDivider()
            NavRow(SIcons.Grid, "Widgets", "Add widgets to your home screen") { SettingsRoutes.open(nav, "widgets") }
            RowDivider()
            NavRow(SIcons.Phone, "Notifications & device", "Quiet hours, pause, Time with God") { nav.open(SettingsRoutes.DEVICE) }
        }
        Group("Study") {
            NavRow(SIcons.Notes, "Study & notes", "Notebook, AI depth, plans, memory verses") { nav.open(SettingsRoutes.STUDY) }
            RowDivider()
            NavRow(SIcons.Audio, "Audio", "Voice and read aloud speed") { nav.open(SettingsRoutes.AUDIO) }
        }
        Group("Bibley AI") {
            NavRow(SIcons.Chip, "AI Engine", aiLabel(aiRaw, s.account, c.platform.online)) { SettingsRoutes.open(nav, "aiengine") }
            RowDivider()
            NavRow(SIcons.Chat, "Chat history", "Open or delete past chats and calls") { SettingsRoutes.open(nav, "history") }
            RowDivider()
            NavRow(SIcons.Memory, "What Bibley remembers", if (s.memoryOn) "On \u00b7 a few lines about you" else "Off") { SettingsRoutes.open(nav, "memory") }
        }
        Group("Explore & share") {
            NavRow(SIcons.Map, "Maps, images & friends", "Bible maps, timelines, verse images, friends & groups") { nav.open(SettingsRoutes.EXPLORE) }
        }
        Group("Community") {
            NavRow(SIcons.Discord, "Join the Bibley Discord", "Chat with the Bibley community, share ideas, get help", external = true) { c.platform.openUrl(DISCORD_URL) }
        }
        Group("Your data") {
            NavRow(SIcons.Data, "Data & backup", "Export or import everything") { SettingsRoutes.open(nav, "data") }
            RowDivider()
            NavRow(SIcons.Shield, "Privacy", "What stays on this phone") { nav.open(SettingsRoutes.PRIVACY) }
        }
        Group("Bibley app") {
            SwitchRow(SIcons.Phone, "Native screens",
                if (shellOn) "Bibley\u2019s new built-in screens. Turn off for the classic all-web app" else "Off \u00b7 the classic all-web app", shellOn) { on ->
                if (!on) askShellOff = true else scope.launch { c.platform.setNativeShell(true) }
            }
        }
        Group {
            NavRow(SIcons.Info, "About Bibley", "Version ${SettingsContent.appVersion} \u00b7 What's new") { nav.open(SettingsRoutes.ABOUT) }
            if (s.testerUnlocked) { RowDivider(); NavRow(SIcons.Flask, "Tester", "Experimental UI and tools", tag = "Labs") { SettingsRoutes.open(nav, "tester") } }
        }
    }

    if (askShellOff) BibleyDialog(
        title = "Turn off native screens?",
        message = "Bibley restarts as the classic all-web app. Your notes, highlights and settings stay exactly as they are. " +
            "To turn them back on, open More (\u22ee) and tap \u201cUse Bibley\u2019s native screens\u201d.",
        confirmLabel = "Turn off",
        onConfirm = { askShellOff = false; scope.launch { c.platform.setNativeShell(false) } },
        onDismiss = { askShellOff = false },
    )
}

/** pwName(anchor) */
internal fun potterName(anchor: String): String {
    val look = setOf("theme", "palettes", "customtheme", "accent", "radius", "density", "motion", "pwmodes")
    val text = setOf("preview", "font", "size", "lh", "width", "margin", "classic", "vnum", "layout", "sections", "sectionctx", "stred")
    val g = when (anchor) { in look -> "Colours & theme"; in text -> "Text & reading"; "dock", "labels", "today" -> "Home screen"; "wallpaper" -> "Wallpaper"
        "flags", "appbg", "bgpick", "bgdim" -> "Tester"; else -> null }
    return "The Potter\u2019s Wheel" + (g?.let { " \u00b7 $it" } ?: "")
}

/** The Tips page's search box survives leaving and coming back, like the web's tipQ. */
internal object TipsState {
    var query by mutableStateOf("")
    var cat by mutableStateOf("all")
}

internal val SIZE_RANGE = SettingsOptions.SIZE_MIN..SettingsOptions.SIZE_MAX

/** BibleyLocalAI.label() in cloud mode (phones): the live cloud, or Bibley 3.0 while offline. */
internal fun aiLabel(raw: String?, account: kotlinx.serialization.json.JsonObject, online: Boolean): String {
    val E = com.bibley.feature.settings.data.AiEngine
    if (!online) return "Bibley 3.0 \u00b7 offline"
    val cfg = E.config(raw)
    return if (E.cloudTier(cfg, E.bcStatus(account, online) == "ok") == "bcloud") E.bcName(cfg.bc) else E.cloudName(cfg.cloud)
}
