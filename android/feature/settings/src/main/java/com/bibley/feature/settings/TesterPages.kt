package com.bibley.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.AppBackground
import com.bibley.feature.settings.data.Backup
import com.bibley.feature.settings.data.Tester
import com.bibley.feature.settings.data.bool
import com.bibley.feature.settings.data.num
import com.bibley.feature.settings.data.str
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

@Composable
private fun Experimental(text: String) {
    val col = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(RoundedCornerShape(10.dp)).background(col.gold.copy(alpha = 0.10f))
        .border(1.dp, col.gold.copy(alpha = 0.3f), RoundedCornerShape(10.dp)).padding(12.dp), verticalAlignment = Alignment.Top) {
        Icon(SIcons.Flask, null, tint = col.gold, modifier = Modifier.size(22.dp))
        Spacer(Modifier.width(10.dp))
        Text(rich("**Experimental** $text"), style = MaterialTheme.typography.bodySmall.copy(lineHeight = 18.sp), color = col.ink)
    }
}

internal fun presetBrush(p: AppBackground.Preset): Brush = when {
    p.colors.isEmpty() -> Brush.linearGradient(listOf(Color(0x10FFFFFF), Color(0x10FFFFFF)))
    p.colors.size == 1 -> Brush.linearGradient(listOf(Color(p.colors[0]), Color(p.colors[0])))
    p.radial -> Brush.radialGradient(p.colors.map { Color(it) })
    else -> Brush.linearGradient(p.colors.map { Color(it) })
}

/** pwTester: the test switches, then App background (pwAppBg). Only when the Tester menu is unlocked. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PwTesterPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val raw by c.raw(AppBackground.KEY).collectAsState(initial = null)
    val bg = AppBackground.get(raw)
    val photo = rememberAppBgPhoto(c, nav, enabled = s.testerUnlocked)
    SettingsPage("Tester", onBack = { nav.back() }) {
        if (!s.testerUnlocked) { Note("Turn on the Tester menu to see this group."); return@SettingsPage }
        Experimental("Test versions of new designs. Each can be turned back off, and none of them touch your notes or highlights.")
        val flags = Tester.flags(s.flags)
        Group("Test UI updates") {
            Tester.FLAGS.forEachIndexed { i, (k, t, sub) ->
                if (i > 0) RowDivider()
                SwitchRow(null, t, sub, flags[k] == true) { v -> c.write(nav) { Tester.setFlag(c.kv, k, v) } }
            }
        }
        Note("App background: a picture or colour behind the whole app. A see-through layer in your theme's colour keeps text readable. Your photo stays on this phone and is never uploaded.")
        Field("App background") {
          // Tiles share the row evenly (4 per row) instead of leaving a gap on the right at 411 dp.
          androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxWidth()) {
            val tileW = maxOf(64.dp, minOf(110.dp, (maxWidth - 24.dp) / 4))
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                AppBackground.PRESETS.forEach { p ->
                    val on = p.id == bg.id
                    Column(Modifier.width(tileW).clip(RoundedCornerShape(10.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))
                        .clickable(role = Role.RadioButton) {
                            if (p.id == "custom" && photo.has != true) photo.pick()
                            else c.writeThen(nav, AppBackground.APPLY_JS) { AppBackground.set(c.kv, id = p.id) }
                        }.semantics { contentDescription = p.name }.padding(6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        val th = photo.thumb
                        if (p.id == "custom" && th != null) androidx.compose.foundation.Image(th, null, contentScale = androidx.compose.ui.layout.ContentScale.Crop,
                            modifier = Modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(6.dp)))
                        else Box(Modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(6.dp)).background(presetBrush(p)))
                        Text(p.name, fontSize = 11.5.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) col.gold else col.ink, maxLines = 1, modifier = Modifier.padding(top = 4.dp))
                    }
                }
            }
          }
        }
        BlockButton("Choose a photo from this device", SIcons.Palette) { photo.pick() }
        if (photo.has == true) BlockButton("Remove my photo", SIcons.Trash) { photo.askRemove = true }
        var dim by remember(bg.dim) { mutableFloatStateOf((bg.dim * 100).toFloat()) }
        Field("Overlay", "${dim.roundToInt()}%") {
            Slider(dim, { dim = (it / 2f).roundToInt() * 2f }, valueRange = 40f..92f, steps = 25,
                onValueChangeFinished = { val d = dim.roundToInt() / 100.0; c.writeThen(nav, AppBackground.APPLY_JS) { AppBackground.set(c.kv, dim = d) } },
                colors = SliderDefaults.colors(thumbColor = col.gold, activeTrackColor = col.gold, inactiveTrackColor = col.border, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
                modifier = Modifier.semantics { contentDescription = "Overlay strength" })
        }
        photo.status?.let { Note(it) }
    }
    AppBgPhotoDialogs(photo, c, nav)
}

/** pwAppBg's photo: the system photo picker, shrunk like setPhoto (1600 px, JPEG 85%), kept in the web's own store. */
internal class AppBgPhoto {
    var has by mutableStateOf<Boolean?>(null)
    var thumb by mutableStateOf<androidx.compose.ui.graphics.ImageBitmap?>(null)
    var status by mutableStateOf<String?>(null)
    var error by mutableStateOf<String?>(null)
    var askRemove by mutableStateOf(false)
    var pick: () -> Unit = {}
}

@OptIn(kotlin.io.encoding.ExperimentalEncodingApi::class)
@Composable
internal fun rememberAppBgPhoto(c: SettingsController, nav: Navigator, enabled: Boolean): AppBgPhoto {
    val st = remember { AppBgPhoto() }
    val b64 = kotlin.io.encoding.Base64
    LaunchedEffect(enabled) {
        if (!enabled) return@LaunchedEffect
        val a = c.webQuery(nav, { n -> AppBackground.hasPhotoJs(n) }) ?: return@LaunchedEffect
        st.has = a.bool("has") == true
        st.thumb = a.str("thumb")?.substringAfter("base64,", "")?.takeIf { it.isNotEmpty() }?.let { runCatching { c.platform.decodeImage(b64.decode(it)) }.getOrNull() }
        st.status = if (st.has == true) "Your photo is saved on this phone." else null
    }
    st.pick = c.platform.rememberPickPhoto { bytes ->
        if (bytes == null) return@rememberPickPhoto
        st.status = "Shrinking your photo\u2026"
        c.scope.launch {
            val p = c.platform.shrinkPhoto(bytes)
            if (p == null) { st.status = null; st.error = "Couldn\u2019t open that picture"; return@launch }
            val a = c.webQuery(nav, { n -> AppBackground.setPhotoJs(n, b64.encode(p.jpeg)) }, timeoutMs = 20_000)
            val err = if (a == null) "Bibley couldn\u2019t save it just now. Try again in a moment." else a.str("err")
            if (err != null) { st.status = if (st.has == true) "Your photo is saved on this phone." else null; st.error = err; return@launch }
            st.has = true; st.thumb = c.platform.decodeImage(p.jpeg)
            st.status = AppBackground.savedLine(a!!.num("w")?.toInt(), a.num("h")?.toInt(), a.num("bytes")?.toLong())
            Notice.show("Background set")
        }
    }
    return st
}

@Composable
private fun AppBgPhotoDialogs(st: AppBgPhoto, c: SettingsController, nav: Navigator) {
    st.error?.let { e -> BibleyDialog("Couldn\u2019t use that picture", e, dismissLabel = null, onConfirm = { st.error = null }, onDismiss = { st.error = null }) }
    if (st.askRemove) BibleyDialog("Remove photo?", "Remove your photo from this phone? The background goes back to none.", confirmLabel = "Remove", danger = true,
        onConfirm = {
            st.askRemove = false
            c.scope.launch {
                val a = c.webQuery(nav, { n -> AppBackground.removePhotoJs(n) })
                if (a == null || a.str("err") != null) { st.error = a?.str("err") ?: "Bibley couldn\u2019t remove it just now. Try again in a moment."; return@launch }
                st.has = false; st.thumb = null; st.status = null
                Notice.show("Photo removed")
            }
        }, onDismiss = { st.askRemove = false })
}

/** PAGES.tester: tools, build info, reset and hide. */
@Composable
internal fun TesterPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    var askCache by remember { mutableStateOf(false) }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val info = remember { c.platform.buildInfo() }
    var log by remember { mutableStateOf<String?>(null) }
    val save = c.platform.rememberSaveFile("text/plain") { ok -> Notice.show(if (ok) "Debug log saved and copied" else "Debug log copied") }
    SettingsPage("Tester", onBack = { nav.back() }) {
        Experimental("These are test versions of new designs and tools. Each switch can be turned back off, and none of them touch your notes or highlights.")
        Group("Look") { NavRow(SIcons.Wheel, "Test UI updates & App background", "Now in The Potter\u2019s Wheel \u00b7 Tester") { nav.open(SettingsRoutes.PW_TESTER) } }
        Group("Tools") {
            NavRow(SIcons.Palette, "UI playground", "Every component in the current theme") { nav.open(SettingsRoutes.PLAYGROUND) }
            RowDivider()
            NavRow(SIcons.Star, "Show What's new again") { nav.open(SettingsRoutes.WHATS_NEW) }
            RowDivider()
            NavRow(SIcons.Data, "Storage keys", "Read-only list with sizes") { nav.open(SettingsRoutes.KEYS) }
            RowDivider()
            NavRow(SIcons.Notes, "Export debug log", "Build info, flags and recent errors") {
                scope.launch {
                    val txt = debugLog(s, info, c.platform.storage())
                    c.platform.copyText(txt)
                    save("bibley-debug-" + SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()) + ".txt", txt.toByteArray())
                }
            }
            RowDivider()
            NavRow(SIcons.Refresh, "Clear cache and reload", "Cached app files only, not your data") { askCache = true }
        }
        Group("Build") {
            info.forEachIndexed { i, (k, v) ->
                if (i > 0) RowDivider()
                Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp)) {
                    Text(k, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                    Text(v, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold, color = col.ink)
                }
            }
        }
        BlockButton("Reset all tester flags", SIcons.Refresh) {
            c.scope.launch { Tester.resetFlags(c.kv, hide = false); AppBackground.set(c.kv, id = "none"); nav.runWeb(WebScripts.REAPPLY); Notice.show("All tester flags reset") }
        }
        BlockButton("Hide the Tester menu") {
            c.scope.launch { Tester.resetFlags(c.kv, hide = true); nav.runWeb(WebScripts.REAPPLY); Notice.show("Tester menu hidden. Tap the version 7 times to bring it back"); nav.back() }
        }
    }
    if (askCache) BibleyDialog("Clear cache?", "Clear Bibley's cached app files and reload? Your notes, highlights, plans, settings and saved offline chapters stay.",
        confirmLabel = "Clear and reload", onConfirm = {
            askCache = false
            nav.runWeb("(async function(){try{if(window.caches){var ks=await caches.keys();for(var k of ks){if(/^bibley-shell-/.test(k))await caches.delete(k)}}}catch(e){}location.reload()})()")
            Notice.show("Cleared the cache. Reloading")
        }, onDismiss = { askCache = false })
}

/** exportLog(): build info, mode, flags, theme and each key's size (never its contents). */
internal fun debugLog(s: AppSettings, info: List<Pair<String, String>>, storage: Map<String, String>): String =
    (listOf("Bibley debug log", Date().toString(), "") + info.map { it.first + ": " + it.second } +
        listOf("", "Mode: " + s.mode.ifEmpty { "none" }, "Flags: " + (s.flags["flags"]?.toString() ?: "{}"), "Theme: " + s.currentTheme + " / accent " + s.accent, "",
            "Storage keys (sizes only, no contents):") + Backup.sizes(storage).map { "  " + it.first + "  " + Backup.kb(it.second) } +
        listOf("", "Recent log:", "  (the web's recent log stays in the web part of Bibley)")).joinToString("\n")

/** PAGES.keys: every key with its size, read-only. */
@Composable
internal fun KeysPage(c: SettingsController, nav: Navigator) {
    val col = Bibley.colors
    var rows by remember { mutableStateOf<List<Pair<String, Long>>?>(null) }
    LaunchedEffect(Unit) { rows = Backup.sizes(c.platform.storage()) }
    SettingsPage("Storage keys", onBack = { nav.back() }) {
        val r = rows ?: run { Note("Loading\u2026"); return@SettingsPage }
        Text("Read-only. ${r.size} keys, ${Backup.kb(r.sumOf { it.second })} in total.", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(start = 4.dp, bottom = 12.dp))
        Group {
            r.forEachIndexed { i, (k, n) ->
                if (i > 0) RowDivider()
                Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp)) {
                    Text(k, fontFamily = FontFamily.Monospace, fontSize = 12.sp, color = col.ink, modifier = Modifier.weight(1f))
                    Text(Backup.kb(n), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = col.inkSoft)
                }
            }
        }
    }
}

/** PAGES.playground: every Settings building block in the current look. */
@Composable
internal fun PlaygroundPage(c: SettingsController, nav: Navigator) {
    val col = Bibley.colors
    var seg by remember { mutableStateOf("b") }
    var sw1 by remember { mutableStateOf(true) }
    var sw2 by remember { mutableStateOf(false) }
    var slider by remember { mutableFloatStateOf(6f) }
    var dialog by remember { mutableStateOf(false) }
    var text by remember { mutableStateOf("") }
    SettingsPage("UI playground", onBack = { nav.back() }) {
        Experimental("Every building block in the current theme, accent and flags.")
        Field("Buttons") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { SmallButton("Primary", primary = true) {}; SmallButton("Default") {}; SmallButton("Disabled", enabled = false) {} }
        }
        Field("Card") {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) { Icon(SIcons.Sun, null, tint = col.gold, modifier = Modifier.size(16.dp)); Text(" EYEBROW", style = MaterialTheme.typography.labelMedium, color = col.gold) }
                Text("A flat card with a hairline border. Muted text.", style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp))
            }
        }
        Field("Segmented and switches") { Segmented(listOf("a" to "One", "b" to "Two", "c" to "Three"), seg) { seg = it } }
        Group { SwitchRow(null, "Switch on", "With a subtitle", sw1) { sw1 = it }; RowDivider(); SwitchRow(null, "Switch off", null, sw2) { sw2 = it } }
        Group("List rows") { NavRow(SIcons.Book, "Row with chevron", "Subtitle") {}; RowDivider(); NavRow(SIcons.Notes, "Row with tag", tag = "New") {} }
        Field("Input and slider") {
            SearchField(text, "Text input") { text = it }
            Slider(slider, { slider = it }, valueRange = 0f..10f, colors = SliderDefaults.colors(thumbColor = col.gold, activeTrackColor = col.gold, inactiveTrackColor = col.border))
        }
        Field("Highlights") {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                listOf("yellow" to 0x66F5D76E, "green" to 0x6689D185, "blue" to 0x667FB2F0, "pink" to 0x66F28DB2, "purple" to 0x66B79AF0).forEach { (n, argb) ->
                    Text(n, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.clip(RoundedCornerShape(3.dp)).background(Color(argb.toLong() and 0xFFFFFFFFL)).padding(horizontal = 4.dp))
                }
            }
        }
        Field("Overlays") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { SmallButton("Show a toast") { Notice.show("This is a toast") }; SmallButton("Open a dialog") { dialog = true } }
        }
    }
    if (dialog) BibleyDialog("Sample dialog", "Tap outside or press back to close.", confirmLabel = "Primary action", onConfirm = { dialog = false }, onDismiss = { dialog = false })
}
