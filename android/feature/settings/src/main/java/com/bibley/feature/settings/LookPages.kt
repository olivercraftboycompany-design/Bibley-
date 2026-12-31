package com.bibley.feature.settings

import android.graphics.Typeface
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.store.AppSettings
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsOptions
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import kotlin.math.roundToInt

/** PAGES.potter: the hub. Colours and Text are native; Home screen, Wallpaper and Tester open the web's groups. */
@Composable
internal fun PotterPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    var askReset by remember { mutableStateOf(false) }
    SettingsPage("The Potter\u2019s Wheel", onBack = { nav.back() }) {
        Row(Modifier.fillMaxWidth().padding(bottom = 18.dp, start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            androidx.compose.material3.Icon(SIcons.Wheel, null, tint = Bibley.colors.gold, modifier = Modifier.size(34.dp))
            Spacer(Modifier.width(14.dp))
            Column {
                Text("Shape Bibley your way", style = MaterialTheme.typography.titleMedium)
                Text("\u201cWe are the clay, and thou our potter.\u201d Isaiah 64:8", style = MaterialTheme.typography.bodySmall)
            }
        }
        Group {
            NavRow(SIcons.Palette, "Colours & theme", lookSummary(s)) { nav.open(SettingsRoutes.LOOK) }
            RowDivider()
            NavRow(SIcons.Book, "Text & reading", "${s.size}px \u00b7 ${s.faceName} \u00b7 ${if (s.layout == "verse") "Verse per line" else "Paragraphs"}") { nav.open(SettingsRoutes.TEXT) }
            RowDivider()
            NavRow(SIcons.Grid, "Home screen", homeSummary(s)) { nav.openWeb(WebScripts.settings("potter", "pw-homenav")) }
            RowDivider()
            NavRow(SIcons.Star, "Wallpaper", "Verse wallpaper") { nav.openWeb(WebScripts.settings("potter", "pw-bgs")) }
        }
        if (s.testerUnlocked) Group("Labs") { NavRow(SIcons.Flask, "Tester", "Test UI updates and app background") { nav.openWeb(WebScripts.settings("potter", "pw-tester")) } }
        BlockButton("Reset look, text and reading view", SIcons.Refresh) { askReset = true }
    }
    if (askReset) BibleyDialog("Reset the look?", "Reset theme, colours, fonts, size and layout to the defaults? Your notes and highlights are not touched.",
        confirmLabel = "Reset", onConfirm = { askReset = false; c.write(nav) { resetAppearance() } }, onDismiss = { askReset = false })
}

private fun lookSummary(s: AppSettings): String {
    val acc = SettingsOptions.accents.firstOrNull { it.id == s.accent } ?: SettingsOptions.accents[0]
    val corners = mapOf("square" to "Square", "soft" to "Soft", "round" to "Round")[s.radius] ?: "Soft"
    return listOfNotNull(s.themeLabel, acc.name, "$corners corners", s.modeName.takeIf { s.mode.isNotEmpty() }).joinToString(" \u00b7 ")
}

private val DOCK_KEYS = listOf("today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar")
private fun homeSummary(s: AppSettings): String {
    val hidden = (s.settings["dockHidden"] as? kotlinx.serialization.json.JsonArray)?.map { it.toString().trim('"') } ?: listOf("calendar")
    val tabs = DOCK_KEYS.count { it !in hidden } + 1
    val labels = (s.settings["labels"] as? kotlinx.serialization.json.JsonPrimitive)?.content != "false"
    return "$tabs tabs" + (if (labels) " with labels" else "")
}

private val THEME_SWATCH = mapOf(
    "dark" to (Color(0xFF141B2E) to Color(0xFFE8E1D0)), "light" to (Color(0xFFFBFAF7) to Color(0xFF1D2230)),
    "sepia" to (Color(0xFFF4ECD8) to Color(0xFF3B2F22)), "black" to (Color(0xFF000000) to Color(0xFFE8E1D0)),
)

/** pwAppearance(look): theme, colour themes (web), accent, corners, density, animations, modes (web). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun LookPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val th = s.currentTheme
    val paletteNow = SettingsOptions.palettes.firstOrNull { it.first == th }
    SettingsPage("Colours & theme", onBack = { nav.back() }) {
        Field("Theme") {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SettingsOptions.themes.forEach { t ->
                    val on = th == t.id
                    Column(Modifier.width(96.dp).clip(RoundedCornerShape(10.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))
                        .background(col.surface).clickable(role = Role.RadioButton) { c.setTheme(nav, t.id) }.semantics { contentDescription = t.name }.padding(10.dp),
                        horizontalAlignment = Alignment.CenterHorizontally) {
                        val sw = THEME_SWATCH[t.id]
                        Box(Modifier.size(34.dp).clip(CircleShape).border(1.dp, col.border, CircleShape).background(
                            if (sw != null) Brush.linearGradient(listOf(sw.first, sw.first)) else Brush.linearGradient(listOf(Color(0xFFFBFAF7), Color(0xFF141B2E)))),
                            contentAlignment = Alignment.Center) { Text("Aa", fontSize = 12.sp, color = sw?.second ?: Color(0xFF8A6420), fontFamily = BibleyFonts.SourceSerif) }
                        Text(t.name, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) col.gold else col.ink, modifier = Modifier.padding(top = 6.dp))
                    }
                }
            }
        }
        Group("Colour themes") {
            NavRow(SIcons.Palette, if (paletteNow != null) paletteNow.second else "Colour themes",
                if (paletteNow != null) "In use \u00b7 Sunset, Aurora, Ocean, Forest and more" else "Sunset, Aurora, Ocean, Forest, Rose, Midnight, Sand, Crimson or your own",
                tag = if (paletteNow != null) "On" else null) { nav.openWeb(WebScripts.settings("potter", "palettes")) }
        }
        if (paletteNow == null) Field("Accent colour", (SettingsOptions.accents.firstOrNull { it.id == s.accent } ?: SettingsOptions.accents[0]).name) {
            Row(Modifier.fillMaxWidth().padding(start = 4.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                val lightish = th == "light" || th == "sepia"
                SettingsOptions.accents.forEach { a ->
                    val on = s.accent == a.id
                    Box(Modifier.size(40.dp).clip(CircleShape).border(if (on) 2.dp else 1.dp, if (on) col.ink else col.border, CircleShape)
                        .clickable(role = Role.RadioButton) { c.write(nav) { setS(mapOf("accent" to a.id)) } }.semantics { contentDescription = a.name }.padding(5.dp)
                        .clip(CircleShape).background(Color(if (lightish) a.onLight else a.onDark)))
                }
            }
        }
        Field("Corners") { Segmented(listOf("square" to "Square", "soft" to "Soft", "round" to "Round"), s.radius) { v -> c.write(nav) { setS(mapOf("radius" to v)) } } }
        Field("Card density") { Segmented(listOf("comfortable" to "Comfortable", "compact" to "Compact"), s.density) { v -> c.write(nav) { setS(mapOf("density" to v)) } } }
        Field("Animations") { Segmented(listOf("on" to "On", "reduced" to "Reduced", "off" to "Off"), s.motion) { v -> c.write(nav) { setS(mapOf("motion" to v)) } } }
        Group { NavRow(SIcons.Modes, "Modes", s.modeName) { SettingsRoutes.open(nav, "modes") } }
    }
}

internal fun faceFamily(id: String): FontFamily = when (id) {
    "georgia" -> FontFamily.Serif
    "fraunces" -> BibleyFonts.Fraunces
    "sans" -> FontFamily.SansSerif
    "condensed" -> FontFamily(Typeface.create("sans-serif-condensed", Typeface.NORMAL))
    else -> BibleyFonts.SourceSerif
}

/** pwAppearance(text) + pwReadView: preview, font, size, spacing, width, margins; verse numbers, layout, headings, red letters. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TextPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    var size by remember(s.size) { mutableFloatStateOf(s.size.toFloat()) }
    SettingsPage("Text & reading", onBack = { nav.back() }) {
        // Preview (bs-preview)
        Column(Modifier.fillMaxWidth().padding(bottom = 18.dp).clip(RoundedCornerShape(10.dp)).background(col.surface).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(16.dp)) {
            Row(Modifier.fillMaxWidth()) {
                Text("PREVIEW", style = MaterialTheme.typography.labelMedium.copy(letterSpacing = 1.2.sp), modifier = Modifier.weight(1f))
                Text("John 1", style = MaterialTheme.typography.labelMedium, color = col.gold)
            }
            val px = size.roundToInt()
            val sup = SpanStyle(fontSize = (px * 0.62f).sp, baselineShift = BaselineShift.Superscript, color = col.gold)
            val txt = buildAnnotatedString {
                if (s.vnum != "hidden") { if (s.vnum == "sup") withStyle(sup) { append("1 ") } else withStyle(SpanStyle(color = col.gold, fontWeight = FontWeight.SemiBold)) { append("1 ") } }
                append("In the beginning was the Word, and the Word was with God, and the Word was God. ")
                if (s.layout == "verse") append("\n")
                if (s.vnum != "hidden") { if (s.vnum == "sup") withStyle(sup) { append("2 ") } else withStyle(SpanStyle(color = col.gold, fontWeight = FontWeight.SemiBold)) { append("2 ") } }
                append("The same was in the beginning with God.")
            }
            Text(txt, fontFamily = faceFamily(s.face), fontSize = px.sp, lineHeight = (px * s.lineHeight).sp, color = col.ink, modifier = Modifier.padding(top = 10.dp))
        }
        Field("Font") {
            FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SettingsOptions.faces.forEach { f ->
                    val on = s.face == f.id
                    Column(Modifier.width(118.dp).clip(RoundedCornerShape(10.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))
                        .background(col.surface).clickable(role = Role.RadioButton) { c.write(nav) { setFace(f.id) } }.semantics { contentDescription = f.name }
                        .padding(vertical = 10.dp, horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("Aa", fontFamily = faceFamily(f.id), fontSize = 22.sp, fontWeight = FontWeight.SemiBold, color = if (on) col.gold else col.ink)
                        Text(f.name, fontSize = 12.5.sp, fontFamily = BibleyFonts.SourceSerif, color = col.inkSoft)
                    }
                }
            }
        }
        Field("Text size", "${size.roundToInt()}px") {
            Slider(value = size, onValueChange = { size = it }, valueRange = SIZE_RANGE.first.toFloat()..SIZE_RANGE.last.toFloat(),
                steps = SIZE_RANGE.last - SIZE_RANGE.first - 1, onValueChangeFinished = { val px = size.roundToInt(); c.write(nav) { setSize(px) } },
                colors = SliderDefaults.colors(thumbColor = col.gold, activeTrackColor = col.gold, inactiveTrackColor = col.border, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
                modifier = Modifier.semantics { contentDescription = "Text size" })
        }
        Field("Line spacing") {
            Segmented(listOf(1.5 to "Tight", 1.78 to "Normal", 2.1 to "Roomy", 2.4 to "Airy"), s.lineHeight) { v -> c.write(nav) { setLineHeight(v) } }
        }
        Field("Text width") { Segmented(listOf("narrow" to "Narrow", "normal" to "Normal", "wide" to "Wide"), s.width) { v -> c.write(nav) { setS(mapOf("width" to v)) } } }
        Field("Margins") { Segmented(listOf("s" to "Small", "m" to "Medium", "l" to "Large"), s.margin) { v -> c.write(nav) { setS(mapOf("margin" to v)) } } }
        Group { NavRow(SIcons.Book, "Classic reading sheet", "The quick size, font and theme sheet") { nav.openWeb(WebScripts.call("window.BibleyFX.readingSheet()")) } }

        Text("Reading view", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(start = 4.dp, top = 8.dp))
        Text("Verse numbers, layout, headings and red letters", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(start = 4.dp, bottom = 14.dp))
        Field("Verse numbers") { Segmented(listOf("sup" to "Small", "inline" to "Inline", "hidden" to "Hidden"), s.vnum) { v -> c.write(nav) { setS(mapOf("vnum" to v)) } } }
        Field("Layout") { Segmented(listOf("paragraph" to "Paragraph", "verse" to "Verse per line"), s.layout) { v -> c.write(nav) { setS(mapOf("layout" to v)) } } }
        Group {
            SwitchRow(null, "Section headings", "Titles like \u201cThe Word Became Flesh\u201d above each passage", s.sectionHeadings) { on ->
                c.write(nav) { patch(SettingsKeys.SECTIONS, mapOf("head" to on, "ctx" to s.sectionContext)) } }
            if (s.sectionHeadings) { RowDivider(); SwitchRow(null, "Section context", "A line of background under a heading", s.sectionContext) { on ->
                c.write(nav) { patch(SettingsKeys.SECTIONS, mapOf("head" to s.sectionHeadings, "ctx" to on)) } } }
            RowDivider()
            SwitchRow(null, "Red letters", "The words of Jesus in red", s.studyTool("red")) { on -> c.write(nav) { patch(SettingsKeys.STUDY_TOOLS, mapOf("red" to on)) } }
        }
        Spacer(Modifier.height(8.dp))
    }
}
