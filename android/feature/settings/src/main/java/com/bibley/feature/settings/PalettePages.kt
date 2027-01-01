package com.bibley.feature.settings

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.bibley.core.model.store.AppSettings
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.Hsv
import com.bibley.feature.settings.data.Palettes
import kotlinx.coroutines.launch

internal fun hexColor(hex: String): Color = Palettes.hex(hex)?.let { Color(it[0].toInt(), it[1].toInt(), it[2].toInt()) } ?: Color.Gray

/** setPalette from a tile or the custom editor, then the web re-applies it. */
internal fun SettingsController.setPalette(nav: Navigator, id: String, custom: Palettes.Custom? = null) {
    scope.launch { palettes.setPalette(id, custom); nav.runWeb(WebScripts.REAPPLY) }
}

/** pwAppearance(look) "Colour themes": the palette tiles, and the custom theme maker when Custom is on. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PaletteField(c: SettingsController, nav: Navigator, s: AppSettings) {
    val col = Bibley.colors
    val th = s.currentTheme
    val cus = Palettes.customOf(s.settings)
    var edit by remember { mutableStateOf<String?>(null) }
    Field("Colour themes") {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Palettes.all.forEach { p -> PaletteTile(p.name, th == p.id, if (p.grad) listOf(Color(p.a), Color(p.b)) else listOf(Color(p.a), Color(p.a)), Color(p.accent)) { c.setPalette(nav, p.id) } }
            PaletteTile("Custom", th == "custom", if (cus.grad) listOf(hexColor(cus.bg), hexColor(cus.bg2)) else listOf(hexColor(cus.bg), hexColor(cus.bg)), hexColor(cus.accent)) { c.setPalette(nav, "custom") }
        }
        if (th == "custom") {
            Spacer(Modifier.height(12.dp))
            Surface(shape = RoundedCornerShape(20.dp), color = col.surface, border = BorderStroke(1.dp, col.border), modifier = Modifier.fillMaxWidth()) {
                Column {
                    ColourRow("Main colour", "Buttons, verse numbers and links", cus.accent, true) { edit = "accent" }
                    RowDivider()
                    ColourRow("Background", null, cus.bg, true) { edit = "bg" }
                    RowDivider()
                    SwitchRow(null, "Gradient", "Blend the background into a second colour", cus.grad) { v -> c.setPalette(nav, "custom", cus.copy(grad = v)) }
                    RowDivider()
                    ColourRow("Second colour", null, cus.bg2, cus.grad) { edit = "bg2" }
                    Note("Text colour is picked for you so it stays easy to read. Contrast now **${Palettes.derive(cus).ratio}:1**.")
                }
            }
        }
    }
    edit?.let { which ->
        val start = when (which) { "accent" -> cus.accent; "bg" -> cus.bg; else -> cus.bg2 }
        val title = when (which) { "accent" -> "Main colour"; "bg" -> "Background"; else -> "Second colour" }
        ColourDialog(title, start, onDismiss = { edit = null }) { hex ->
            edit = null
            c.setPalette(nav, "custom", when (which) { "accent" -> cus.copy(accent = hex); "bg" -> cus.copy(bg = hex); else -> cus.copy(bg2 = hex) })
        }
    }
}

@Composable
private fun PaletteTile(name: String, on: Boolean, bg: List<Color>, accent: Color, onClick: () -> Unit) {
    val col = Bibley.colors
    Column(Modifier.width(96.dp).clip(RoundedCornerShape(20.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(20.dp))
        .background(col.surface).clickable(role = Role.RadioButton, onClick = onClick).semantics { contentDescription = name }.padding(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(34.dp).clip(CircleShape).border(1.dp, col.border, CircleShape).background(Brush.linearGradient(bg)), contentAlignment = Alignment.Center) {
            Box(Modifier.size(12.dp).clip(CircleShape).background(accent))
        }
        Text(name, fontSize = 13.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) col.gold else col.ink, modifier = Modifier.padding(top = 6.dp))
    }
}

@Composable
private fun ColourRow(title: String, sub: String?, hex: String, enabled: Boolean, onClick: () -> Unit) {
    val col = Bibley.colors
    Row(Modifier.fillMaxWidth().clickable(enabled = enabled, role = Role.Button, onClick = onClick).semantics { contentDescription = title }
        .padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium, color = if (enabled) col.ink else col.inkSoft)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall)
        }
        Text(hex.uppercase(), fontSize = 12.5.sp, fontFamily = BibleyFonts.SourceSerif, color = col.inkSoft, modifier = Modifier.padding(end = 10.dp))
        Box(Modifier.size(34.dp).clip(RoundedCornerShape(16.dp)).border(1.dp, col.border, RoundedCornerShape(16.dp)).background(if (enabled) hexColor(hex) else hexColor(hex).copy(alpha = 0.35f)))
    }
}

private val QUICK = listOf("#ffcf8a", "#c9a867", "#7ff0d6", "#5fc3ec", "#8fd08a", "#ff8f80", "#b9a2f2", "#3d1768", "#c0571f", "#0c2a40", "#13291d", "#fcecef", "#141b2e", "#000000")

/** A Bibley-styled colour picker (the web's <input type=color>): hue, colour and brightness, a hex field and quick picks. */
@Composable
internal fun ColourDialog(title: String, start: String, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val col = Bibley.colors
    val hsv0 = remember(start) { Hsv.fromHex(start) }
    var h by remember { mutableFloatStateOf(hsv0[0]) }
    var sat by remember { mutableFloatStateOf(hsv0[1]) }
    var v by remember { mutableFloatStateOf(hsv0[2]) }
    var typed by remember { mutableStateOf(start) }
    val hex = Hsv.toHex(h, sat, v)
    fun setHex(x: String) { val a = Hsv.fromHex(x); h = a[0]; sat = a[1]; v = a[2]; typed = x }
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(10.dp), color = col.surface, border = BorderStroke(1.dp, col.border)) {
            Column(Modifier.padding(20.dp).fillMaxWidth()) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Box(Modifier.padding(vertical = 12.dp).fillMaxWidth().height(56.dp).clip(RoundedCornerShape(20.dp)).border(1.dp, col.border, RoundedCornerShape(20.dp)).background(hexColor(hex)))
                GradientSlider("Hue", h / 360f, Brush.horizontalGradient((0..6).map { hexColor(Hsv.toHex(it * 60f % 360f, 1f, 1f)).let { c -> if (it == 6) hexColor(Hsv.toHex(0f, 1f, 1f)) else c } })) { h = it * 360f; typed = Hsv.toHex(h, sat, v) }
                GradientSlider("Colour", sat, Brush.horizontalGradient(listOf(hexColor(Hsv.toHex(h, 0f, v)), hexColor(Hsv.toHex(h, 1f, v))))) { sat = it; typed = Hsv.toHex(h, sat, v) }
                GradientSlider("Brightness", v, Brush.horizontalGradient(listOf(Color.Black, hexColor(Hsv.toHex(h, sat, 1f))))) { v = it; typed = Hsv.toHex(h, sat, v) }
                Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Hex", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(end = 10.dp))
                    BasicTextField(typed, { t -> typed = t.take(7); if (Palettes.hex(t) != null) setHex(t.trim().let { if (it.startsWith("#")) it else "#$it" }) }, singleLine = true,
                        textStyle = MaterialTheme.typography.bodyMedium.copy(color = col.ink), cursorBrush = SolidColor(col.gold),
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).border(1.dp, col.border, RoundedCornerShape(16.dp)).background(col.background)
                            .padding(horizontal = 10.dp, vertical = 8.dp).semantics { contentDescription = "Hex colour" })
                }
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    QUICK.take(7).forEach { q -> Box(Modifier.size(28.dp).clip(CircleShape).border(1.dp, col.border, CircleShape).background(hexColor(q)).clickable { setHex(q) }) }
                }
                Row(Modifier.fillMaxWidth().padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    QUICK.drop(7).forEach { q -> Box(Modifier.size(28.dp).clip(CircleShape).border(1.dp, col.border, CircleShape).background(hexColor(q)).clickable { setHex(q) }) }
                }
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) { Text("Cancel", color = col.inkSoft) }
                    TextButton(onClick = { onPick(hex) }) { Text("Save", color = col.gold, fontWeight = FontWeight.SemiBold) }
                }
            }
        }
    }
}

@Composable
private fun GradientSlider(label: String, value: Float, track: Brush, onChange: (Float) -> Unit) {
    val col = Bibley.colors
    Text(label, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
    Box(contentAlignment = Alignment.Center) {
        Box(Modifier.fillMaxWidth().padding(horizontal = 10.dp).height(10.dp).clip(RoundedCornerShape(5.dp)).background(track))
        Slider(value, onChange, valueRange = 0f..1f, modifier = Modifier.semantics { contentDescription = label },
            colors = SliderDefaults.colors(thumbColor = col.ink, activeTrackColor = Color.Transparent, inactiveTrackColor = Color.Transparent))
    }
}
