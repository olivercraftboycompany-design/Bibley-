package com.bibley.feature.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.Modes
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.roundToInt

internal fun modeIcon(id: String): ImageVector = when (id) {
    "focus" -> SIcons.Focus; "night" -> SIcons.Moon; "kids" -> SIcons.Child; "study" -> SIcons.Study
    "prayer" -> SIcons.Pray; "lowdata" -> SIcons.CloudOff; else -> SIcons.Access
}

/** Opens Time with God in the web (bibley-device.js focus screen). */
internal const val TIME_WITH_GOD_JS = "(function(){try{window.BibleyDevice.openFocus()}catch(e){}return true})()"

/** setMode from a tap: writes, re-applies the web, and starts Time with God when Prayer asks for it. */
internal fun SettingsController.applyMode(nav: Navigator, id: String) {
    scope.launch {
        modes.setMode(id)
        nav.runWeb(WebScripts.REAPPLY)
        if (id == "prayer") {
            val o = Modes.opts(repo.get().settings, "prayer")
            if (o["start"].let { it is JsonPrimitive && it.content == "true" }) nav.openWeb(TIME_WITH_GOD_JS)
        }
    }
}

/** PAGES.modes: every mode with its switch and Customize, then the Night mode schedule. */
@Composable
internal fun ModesPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    val n = Modes.night(s.settings)
    var pick by remember { mutableStateOf<String?>(null) }
    SettingsPage("Modes", onBack = { nav.back() }) {
        Column(Modifier.fillMaxWidth().padding(bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Modes.all.forEach { m ->
                val on = s.mode == m.id
                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(if (on) col.gold.copy(alpha = 0.08f) else col.surface)
                    .border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))) {
                    Row(Modifier.fillMaxWidth().clickable(role = Role.Switch) { c.applyMode(nav, if (on) "" else m.id) }
                        .semantics { contentDescription = m.name + " mode" }.padding(start = 14.dp, end = 10.dp, top = 12.dp, bottom = 4.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Icon(modeIcon(m.id), null, tint = col.gold, modifier = Modifier.size(22.dp))
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(m.name, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp), color = col.ink)
                            Text(m.sub, style = MaterialTheme.typography.bodySmall, color = col.inkSoft)
                        }
                        BSwitch(on) { v -> c.applyMode(nav, if (v) m.id else "") }
                    }
                    Row(Modifier.fillMaxWidth().clickable(role = Role.Button) { nav.open(SettingsRoutes.MODE, mapOf("id" to m.id)) }
                        .padding(start = 50.dp, end = 12.dp, top = 6.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Customize", fontSize = 13.5.sp, fontFamily = BibleyFonts.SourceSerif, color = col.gold)
                        Icon(SIcons.Chevron, null, tint = col.gold, modifier = Modifier.size(16.dp))
                    }
                }
            }
        }
        Group("Night mode schedule") {
            val sub = if (!n.on) "Off" else if (n.type == "sunset") "At sunset, about ${niceTime(Modes.sunsetMin())}, until ${niceTime(Modes.toMin(n.end))}"
                else "From ${niceTime(Modes.toMin(n.start))} to ${niceTime(Modes.toMin(n.end))}"
            SwitchRow(SIcons.Sunset, "Turn on Night mode automatically", sub, n.on) { v -> c.write(nav) { c.modes.setNight(mapOf("on" to v)) } }
            if (n.on) Column(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, bottom = 14.dp)) {
                Segmented(listOf("sunset" to "At sunset", "time" to "At a set time"), n.type) { v -> c.write(nav) { c.modes.setNight(mapOf("type" to v)) } }
                Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (n.type == "time") TimeChip("From", Modes.toMin(n.start), Modifier.weight(1f)) { pick = "start" }
                    TimeChip("Until", Modes.toMin(n.end), Modifier.weight(1f)) { pick = "end" }
                }
            }
        }
        Note("Night mode turns on by itself in that window, checked every minute while Bibley is open, and off again at the end if it turned itself on.")
    }
    pick?.let { which ->
        TimeDialog(if (which == "start") "Night mode from" else "Night mode until", Modes.toMin(if (which == "start") n.start else n.end), onDismiss = { pick = null }) { m ->
            pick = null
            c.write(nav) { c.modes.setNight(mapOf(which to Modes.hm(m))) }
        }
    }
}

/** PAGES["mode-<id>"]: the hero, the on switch, what it changes, and Prayer's / Night's extra button. */
@Composable
internal fun ModeDetailPage(c: SettingsController, nav: Navigator, id: String) {
    val s = c.state() ?: return
    val m = Modes.def(id) ?: return
    val col = Bibley.colors
    val o = Modes.opts(s.settings, id)
    val on = s.mode == id
    SettingsPage(m.name + " mode", onBack = { nav.back() }) {
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, bottom = 18.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(modeIcon(id), null, tint = col.gold, modifier = Modifier.size(34.dp))
            Spacer(Modifier.width(14.dp))
            Column { Text(m.name + " mode", style = MaterialTheme.typography.titleMedium); Text(m.sub, style = MaterialTheme.typography.bodySmall) }
        }
        Group { SwitchRow(null, if (on) "On" else "Off", if (on) "Turn off to go back to your own settings" else "Turn on to apply these changes", on) { v -> c.applyMode(nav, if (v) id else "") } }
        Group("What it changes") {
            m.opts.forEachIndexed { i, op ->
                if (i > 0) RowDivider()
                when (val k = op.kind) {
                    Modes.Range -> {
                        val saved = (o[op.key] as? JsonPrimitive)?.content?.toDoubleOrNull()?.toFloat() ?: 25f
                        var v by remember(saved) { mutableFloatStateOf(saved) }
                        Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp)) {
                            Row { Text(op.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f)); Text("${v.roundToInt()}%", style = MaterialTheme.typography.bodySmall, color = col.gold) }
                            Slider(v, { v = (it / 5f).roundToInt() * 5f }, valueRange = 0f..60f, steps = 11,
                                onValueChangeFinished = { val x = v.roundToInt(); c.write(nav) { c.modes.setOpt(id, op.key, JsonPrimitive(x)) } },
                                colors = SliderDefaults.colors(thumbColor = col.gold, activeTrackColor = col.gold, inactiveTrackColor = col.border, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
                                modifier = Modifier.semantics { contentDescription = op.label })
                        }
                    }
                    is Modes.Choice -> Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp)) {
                        Text(op.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(bottom = 8.dp))
                        Segmented(k.options, (o[op.key] as? JsonPrimitive)?.content ?: "") { v -> c.write(nav) { c.modes.setOpt(id, op.key, JsonPrimitive(v)) } }
                    }
                    Modes.Switch -> SwitchRow(null, op.label, null, o[op.key].let { it is JsonPrimitive && it.content == "true" }) { v -> c.write(nav) { c.modes.setOpt(id, op.key, JsonPrimitive(v)) } }
                }
            }
        }
        if (id == "prayer") BlockButton("Start Time with God now", SIcons.Moon, primary = true) { nav.openWeb(TIME_WITH_GOD_JS) }
        if (id == "night") BlockButton("Schedule Night mode", SIcons.Sunset) { nav.open(SettingsRoutes.MODES) }
    }
}
