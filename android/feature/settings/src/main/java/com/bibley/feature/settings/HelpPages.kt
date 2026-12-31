package com.bibley.feature.settings

import android.graphics.BitmapFactory
import android.net.Uri
import android.widget.MediaController
import android.widget.VideoView
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.launch

/** "Bibley — The settings guide": streamed from the website on demand (never bundled), hidden while offline. */
internal const val GUIDE_SITE = "https://olivercraftboycompany-design.github.io/Bibley-/"
internal const val GUIDE_VIDEO = GUIDE_SITE + "media/bibley-settings-guide.mp4"
internal const val GUIDE_POSTER = GUIDE_SITE + "media/bibley-settings-guide.jpg"
internal const val RELEASES_URL = "https://github.com/olivercraftboycompany-design/Bibley-/releases"

@Composable
internal fun GuideVideo(c: SettingsController) {
    var poster by remember { mutableStateOf<ImageBitmap?>(null) }
    var failed by remember { mutableStateOf(!c.platform.online) }
    var playing by remember { mutableStateOf(false) }
    var errorNote by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (failed) return@LaunchedEffect
        val bytes = c.platform.fetch(GUIDE_POSTER)
        val bmp = bytes?.let { runCatching { BitmapFactory.decodeByteArray(it, 0, it.size) }.getOrNull() }
        if (bmp == null) failed = true else poster = bmp.asImageBitmap()
    }
    if (errorNote) Note("The video needs an internet connection")
    if (failed) return
    val col = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 18.dp).clip(RoundedCornerShape(10.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(14.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Settings guide", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            Text("Video \u00b7 13 min", style = MaterialTheme.typography.bodySmall)
        }
        Box(Modifier.fillMaxWidth().aspectRatio(16f / 9f).clip(RoundedCornerShape(8.dp)).background(Color.Black), contentAlignment = Alignment.Center) {
            if (playing) {
                AndroidView(factory = { ctx ->
                    VideoView(ctx).apply {
                        val mc = MediaController(ctx); mc.setAnchorView(this); setMediaController(mc)
                        setOnErrorListener { _, _, _ -> failed = true; errorNote = true; true }
                        setVideoURI(Uri.parse(GUIDE_VIDEO))
                        start()
                    }
                }, onRelease = { it.stopPlayback() }, modifier = Modifier.fillMaxSize())
            } else {
                poster?.let { Image(it, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize()) }
                Column(Modifier.clickable(role = Role.Button) { playing = true }.semantics { contentDescription = "Play the Settings guide video (13 minutes)" },
                    horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(Modifier.size(58.dp).clip(CircleShape).background(col.gold), contentAlignment = Alignment.Center) {
                        Icon(SIcons.Play, null, tint = col.onGold, modifier = Modifier.size(26.dp))
                    }
                    Text("Watch the tour", color = Color.White, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.sp,
                        modifier = Modifier.padding(top = 8.dp).clip(RoundedCornerShape(50)).background(Color.Black.copy(alpha = 0.45f)).padding(horizontal = 10.dp, vertical = 3.dp))
                }
            }
        }
        Text("Everything you can customize in Bibley, and how it all combines.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 10.dp))
    }
}

/** PAGES.tips: the guide video, search, category chips and every tip, with "Open …" to its setting. */
@Composable
internal fun TipsPage(c: SettingsController, nav: Navigator) {
    val col = Bibley.colors
    SettingsPage("Tips", onBack = { nav.back() }) {
        GuideVideo(c)
        SearchField(TipsState.query, "Search tips and features") { TipsState.query = it }
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SettingsContent.tipCats.forEach { cat ->
                val on = TipsState.cat == cat.id
                Text(cat.name, fontSize = 13.5.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) col.onGold else col.ink,
                    modifier = Modifier.clip(RoundedCornerShape(50)).background(if (on) col.gold else col.surface).border(1.dp, if (on) col.gold else col.border, RoundedCornerShape(50))
                        .clickable(role = Role.Tab) { TipsState.cat = cat.id }.padding(horizontal = 14.dp, vertical = 7.dp))
            }
        }
        val hits = SettingsContent.searchTips(TipsState.query, TipsState.cat)
        Text(if (hits.size == 1) "1 tip" else "${hits.size} tips", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 4.dp, bottom = 8.dp))
        if (hits.isEmpty()) Note("No tips match \u201c${TipsState.query}\u201d")
        hits.forEach { t ->
            Column(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(10.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(t.title, style = MaterialTheme.typography.titleSmall.copy(fontSize = 15.sp), modifier = Modifier.weight(1f))
                    Text(SettingsContent.catName(t.cat), style = MaterialTheme.typography.labelSmall, color = col.gold)
                }
                Text(t.text, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.5.sp, lineHeight = 21.sp), color = col.inkSoft, modifier = Modifier.padding(top = 6.dp))
                if (t.page.isNotEmpty()) {
                    val name = when { t.page == "appearance" -> "The Potter\u2019s Wheel"; t.page == "layout" -> potterName("dock"); else -> SettingsContent.pageName(t.page) }
                    Row(Modifier.padding(top = 8.dp).clickable(role = Role.Button) { SettingsRoutes.open(nav, t.page, t.anchor) }, verticalAlignment = Alignment.CenterVertically) {
                        Text("Open $name", color = col.gold, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Icon(SIcons.Chevron, null, tint = col.gold, modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
    }
}

/** PAGES.getapp, as bibley-getapp.js shows it inside the app, plus the desktop downloads. */
@Composable
internal fun GetAppPage(c: SettingsController, nav: Navigator) {
    SettingsPage("Get the Bibley app", onBack = { nav.back() }) {
        Group {
            InfoRow(SIcons.Phone, "You\u2019re using the Bibley app already", "It updates itself when a new version is out.")
            RowDivider()
            NavRow(SIcons.Refresh, "Check for updates", "Get the newest Bibley app") { nav.runWeb(WebScripts.call("window.AndroidApp.checkForUpdate()")) }
        }
        Group("On a computer") {
            NavRow(SIcons.Grid, "Bibley Desktop", "Windows, Mac and Linux: Bibley in its own window, with every Bible and feature working offline", external = true) { c.platform.openUrl(RELEASES_URL) }
        }
        Note("There\u2019s no Bibley app for iPhone or iPad yet, but Bibley works like one from the Home Screen: open the website in Safari, tap Share, then \u201cAdd to Home Screen\u201d.")
    }
}

/** PAGES.privacy, word for word. */
@Composable
internal fun PrivacyPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    SettingsPage("Privacy", onBack = { nav.back() }) {
        Column(Modifier.fillMaxWidth().padding(bottom = 18.dp).clip(RoundedCornerShape(10.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(16.dp)) {
            SettingsContent.privacy.forEachIndexed { i, p ->
                val heading = i > 0 && p.startsWith("**") && p.endsWith("**") && p.count { it == '*' } == 4
                if (heading) Text(p.trim('*'), style = MaterialTheme.typography.titleSmall.copy(fontSize = 15.sp), modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                else Text(rich(p.replace("{memory}", if (s.memoryOn) "on" else "off")), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.5.sp, lineHeight = 21.sp),
                    modifier = Modifier.padding(bottom = 8.dp))
            }
        }
        Group {
            NavRow(SIcons.Data, "What Bibley remembers", if (s.memoryOn) "On \u00b7 tap to turn off, edit or clear" else "Off \u00b7 tap to choose") { SettingsRoutes.open(nav, "memory") }
            RowDivider()
            NavRow(SIcons.Data, "Data & backup", "Export everything as a file") { SettingsRoutes.open(nav, "data") }
        }
    }
}

/** PAGES.about: version (tap 7 times for the Tester menu), updates, what's new, privacy, Discord, every credit. */
@Composable
internal fun AboutPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    var taps by remember { mutableIntStateOf(0) }
    var tapAt by remember { mutableLongStateOf(0L) }
    var note by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    SettingsPage("About", onBack = { nav.back() }) {
        Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Box(Modifier.size(64.dp).clip(RoundedCornerShape(16.dp)).background(col.gold.copy(alpha = 0.15f)), contentAlignment = Alignment.Center) {
                Icon(SIcons.Book, null, tint = col.gold, modifier = Modifier.size(34.dp))
            }
            Text("Bibley", style = MaterialTheme.typography.headlineSmall, modifier = Modifier.padding(top = 10.dp))
            Text("Read, study and pray", style = MaterialTheme.typography.bodySmall)
        }
        Group {
            Box(Modifier.fillMaxWidth().clickable(role = Role.Button) {
                val now = System.currentTimeMillis()
                if (now - tapAt > 2500) taps = 0
                tapAt = now; taps++
                when {
                    s.testerUnlocked -> { if (taps == 1) note = "Tester menu is already on" }
                    taps >= 7 -> { taps = 0; note = "Tester menu unlocked"; scope.launch { c.repo.patch(SettingsKeys.FLAGS, mapOf("unlocked" to true)); nav.runWeb(WebScripts.REAPPLY) } }
                    taps >= 3 -> note = "${7 - taps} more tap${if (7 - taps == 1) "" else "s"} to unlock the Tester menu"
                }
            }) {
                InfoRow(SIcons.Info, "Version", "App ${SettingsContent.appVersion} \u00b7 web ${SettingsContent.webVersion}") { if (s.testerUnlocked) Tag("Tester on") }
            }
            RowDivider()
            NavRow(SIcons.Refresh, "Check for updates", "Get the newest Bibley app") { note = "Checking for updates\u2026"; nav.runWeb(WebScripts.call("window.AndroidApp.checkForUpdate()")) }
            RowDivider()
            NavRow(SIcons.Star, "What's new", "Bibley 10.10: Hebrew and Greek in the verse") { nav.openWeb(WebScripts.call("window.BibleyStudio.whatsNew()")) }
            RowDivider()
            NavRow(SIcons.Shield, "Privacy", "What stays on this phone") { nav.open(SettingsRoutes.PRIVACY) }
        }
        note?.let { Note(it, center = true) }
        Group("Community") {
            NavRow(SIcons.Discord, "Join the Bibley Discord", "Chat with the Bibley community, share ideas, get help", external = true) { c.platform.openUrl(DISCORD_URL) }
        }
        SettingsContent.credits.forEachIndexed { i, p -> Note(p, center = i == SettingsContent.credits.lastIndex) }
        Spacer(Modifier.height(12.dp))
    }
}
