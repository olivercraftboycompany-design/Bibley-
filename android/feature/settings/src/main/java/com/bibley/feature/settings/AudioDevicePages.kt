package com.bibley.feature.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDefaults
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsOptions
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator

/** feature:audio's Voice screen (AudioFeature.ROUTE): the voice download and Play previews live there, with the Bibley Voice engine. */
internal const val VOICE_ROUTE = com.bibley.core.ui.nav.Routes.AUDIO

/** PAGES.audio. The voice download and the Play previews open the Voice screen (feature:audio). */
@Composable
internal fun AudioPage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val col = Bibley.colors
    SettingsPage("Audio", onBack = { nav.back() }) {
        Field("Voice") {
            Segmented(listOf("natural" to "Bibley Voice", "device" to "Device voice"), s.voiceMode) { v -> c.write(nav) { patch(SettingsKeys.VOICE, mapOf("mode" to v, "asked" to true)) } }
            Note(if (s.voiceMode == "natural") "A natural voice made on this phone. It downloads once (about 92 MB) and then works offline."
                else "Uses your phone's text-to-speech, picking its most natural voice.")
        }
        if (s.voiceMode == "natural") Field("Reader") {
            Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SettingsOptions.voices.forEach { v ->
                    val on = v.id == s.voiceId
                    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).border(if (on) 2.dp else 1.dp, if (on) col.gold else col.border, RoundedCornerShape(10.dp))
                        .background(col.surface).clickable(role = Role.RadioButton) { c.write(nav) { patch(SettingsKeys.VOICE, mapOf("voice" to v.id, "asked" to true)) } }
                        .padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(v.name, style = MaterialTheme.typography.bodyMedium, color = if (on) col.gold else col.ink)
                            Text(v.about, style = MaterialTheme.typography.bodySmall)
                        }
                        if (on) Icon(SIcons.Check, "Selected", tint = col.gold, modifier = Modifier.size(20.dp))
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            BlockButton("Play a sample or download Bibley Voice", SIcons.Play) { nav.open(VOICE_ROUTE) }
        }
        Group {
            SwitchRow(null, "Recorded narration when available", "The Berean Standard Bible is read by Barry Hays and the World English Bible by David Williams, recorded by people. " +
                "Each chapter streams; other versions, and these two offline, are read by the one voice above.", s.narrationOn) { on ->
                c.write(nav) { patch(SettingsKeys.NARRATION, mapOf("on" to on)) } }
        }
        Group("Microphone") {
            SwitchRow(null, "Clean up my microphone (voiceclean)", "Removes hum, background noise and clicks from your voice before Bibley hears it, in Call Bibley, " +
                "notebook dictation and Fellowship calls. Runs on this device.", s.voicecleanOn) { on -> c.write(nav) { patch(SettingsKeys.VOICECLEAN, mapOf("on" to on)) } }
        }
        Field("Read aloud speed") {
            Segmented(listOf(0.75 to "Slow", 0.95 to "Normal", 1.15 to "Fast", 1.35 to "Faster"), s.tts) { v -> c.write(nav) { setS(mapOf("tts" to v)) } }
        }
        Group("Audio Bible") {
            SwitchRow(null, "Keep playing", "Go on to the next chapter (or the next reading in today's plan) at the end of a chapter", s.keepPlaying) { on ->
                c.write(nav) { patch(SettingsKeys.DRAMA, mapOf("cont" to on)) } }
        }
    }
}

/** PAGES.device (bibley-device.js deviceSheet): widgets (web), notifications, quiet hours, daily verse, Time with God. */
@Composable
internal fun DevicePage(c: SettingsController, nav: Navigator) {
    val s = c.state() ?: return
    val d by c.deviceState.collectAsState()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { c.refreshDevice() }
    var pick by remember { mutableStateOf<String?>(null) }
    var explainDnd by remember { mutableStateOf(false) }
    SettingsPage("Notifications & device", onBack = { nav.back() }) {
        Group("Home-screen widgets") {
            NavRow(SIcons.Grid, "Widgets", "Verse of the Day, Bibley Quick, Daily wisdom, Time with God, Streak & plan") { SettingsRoutes.open(nav, "widgets") }
        }
        if (!d.notifAllowed) Banner(SIcons.Bell, "Notifications are turned off for Bibley in your phone settings.", "Open settings") { c.platform.openNotificationSettings() }
        Group("Notifications") {
            SwitchRow(SIcons.Bell, "Pause all Bibley notifications", "Nothing from Bibley until you turn this off", d.paused) { c.setPaused(it) }
            RowDivider()
            SwitchRow(SIcons.Moon, "Quiet hours", "Bibley notifications arrive silently, no sound or pop-up", d.quietOn) { c.setQuiet(it, d.quietStart, d.quietEnd) }
            if (d.quietOn) {
                Row(Modifier.fillMaxWidth().padding(start = 52.dp, end = 14.dp, bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    TimeChip("From", d.quietStart, Modifier.weight(1f)) { pick = "qs" }
                    TimeChip("To", d.quietEnd, Modifier.weight(1f)) { pick = "qe" }
                }
            }
            RowDivider()
            SwitchRow(SIcons.Sun, "Daily verse notification", "Today's verse once a day, silent in quiet hours", d.reminderOn) { c.setReminder(nav, it, d.reminderTime) }
            if (d.reminderOn) Row(Modifier.fillMaxWidth().padding(start = 52.dp, end = 14.dp, bottom = 12.dp)) {
                TimeChip("At", d.reminderTime, Modifier.weight(1f)) { pick = "rt" }
            }
        }
        Group("Time with God") {
            InfoRow(SIcons.Moon, "Do not disturb my relationship with God", "Today's verse and a prayer timer, in a calm screen.")
            RowDivider()
            if (d.dndAccess) SwitchRow(SIcons.Phone, "Phone Do Not Disturb", "Allowed \u00b7 silences calls and other apps during a session", s.focusDnd) { on ->
                c.write(nav) { patch(SettingsKeys.DEVICE, mapOf("dnd" to on)) } }
            else InfoRow(SIcons.Phone, "Phone Do Not Disturb", "Needs a one-time permission") { SmallButton("Allow") { explainDnd = true } }
        }
        BlockButton("Start Time with God", SIcons.Moon, primary = true) { nav.openWeb(WebScripts.call("window.BibleyDevice.openFocus()")) }
    }

    pick?.let { which ->
        val start = when (which) { "qs" -> d.quietStart; "qe" -> d.quietEnd; else -> d.reminderTime }
        TimeDialog(if (which == "rt") "Daily verse at" else if (which == "qs") "Quiet hours from" else "Quiet hours until", start, onDismiss = { pick = null }) { m ->
            pick = null
            when (which) {
                "qs" -> c.setQuiet(true, m, d.quietEnd)
                "qe" -> c.setQuiet(true, d.quietStart, m)
                else -> c.setReminder(nav, true, m)
            }
        }
    }
    if (explainDnd) BibleyDialog("Allow Do Not Disturb", "Bibley can switch on your phone's Do Not Disturb while you spend Time with God, and turn it off again when you finish. " +
        "Android asks you once: find Bibley in the list and allow it.", confirmLabel = "Continue",
        onConfirm = { explainDnd = false; c.platform.openDndAccess() }, onDismiss = { explainDnd = false })
}

@Composable
internal fun TimeChip(label: String, mins: Int, modifier: Modifier, onClick: () -> Unit) {
    val col = Bibley.colors
    Column(modifier.clip(RoundedCornerShape(8.dp)).border(1.dp, col.border, RoundedCornerShape(8.dp)).background(col.background)
        .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 8.dp)) {
        Text(label, style = MaterialTheme.typography.labelSmall)
        Text(niceTime(mins), fontSize = 16.sp, fontFamily = BibleyFonts.SourceSerif, color = col.ink)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TimeDialog(title: String, mins: Int, onDismiss: () -> Unit, onPick: (Int) -> Unit) {
    val col = Bibley.colors
    val st = rememberTimePickerState(initialHour = mins / 60, initialMinute = mins % 60, is24Hour = false)
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(6.dp), color = col.surface, border = BorderStroke(1.dp, col.border)) {
            Column(Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.fillMaxWidth().padding(bottom = 14.dp))
                TimePicker(st, colors = TimePickerDefaults.colors(
                    clockDialColor = col.background, selectorColor = col.gold, containerColor = col.surface,
                    periodSelectorSelectedContainerColor = col.gold.copy(alpha = 0.25f), timeSelectorSelectedContainerColor = col.gold.copy(alpha = 0.25f),
                    timeSelectorUnselectedContainerColor = col.background, periodSelectorUnselectedContainerColor = col.background,
                    clockDialSelectedContentColor = col.onGold, clockDialUnselectedContentColor = col.ink,
                    timeSelectorSelectedContentColor = col.ink, timeSelectorUnselectedContentColor = col.ink,
                    periodSelectorSelectedContentColor = col.ink, periodSelectorUnselectedContentColor = col.inkSoft, periodSelectorBorderColor = col.border))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) { Text("Cancel", color = col.inkSoft) }
                    TextButton(onClick = { onPick(st.hour * 60 + st.minute) }) { Text("Save", color = col.gold) }
                }
            }
        }
    }
}
