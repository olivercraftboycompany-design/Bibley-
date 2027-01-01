package com.bibley.feature.settings

import androidx.compose.foundation.background
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.settings.data.ReadFocus

/** Focus mode's state, re-read when the screen comes back (after Android's Do Not Disturb access page). */
@Composable
internal fun rememberReadFocus(c: SettingsController): Pair<ReadFocus.State, (Boolean) -> Unit> {
    var st by remember { mutableStateOf(c.device.readFocus()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        // bibley-focus-access: once access is granted while Focus mode is on, Do Not Disturb goes on then.
        st = c.device.readFocus().let { if (it.on && it.access) c.device.setReadFocus(true) else it }
    }
    return st to { on: Boolean -> st = c.device.setReadFocus(on) }
}

/**
 * Settings > Device > Focus mode (the web's swRow "focus" with BibleyFocusUI): a switch that silences the phone with
 * Do Not Disturb while you read, and the "Allow Do Not Disturb access for Bibley" line when Android hasn't allowed it.
 * The row opens [FocusModePage]; the switch toggles in place.
 */
@Composable
internal fun FocusModeRow(c: SettingsController, nav: Navigator) {
    val (st, set) = rememberReadFocus(c)
    Box(Modifier.fillMaxWidth().clickable(role = Role.Button) { nav.open(SettingsRoutes.FOCUS) }.semantics { contentDescription = "Focus mode" }) {
        Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).clip(androidx.compose.foundation.shape.RoundedCornerShape(32.dp)).background(Bibley.colors.surface)
            .padding(start = 10.dp, end = 14.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(androidx.compose.foundation.shape.CircleShape).background(Bibley.colors.background), contentAlignment = Alignment.Center) {
                Icon(SIcons.Focus, null, tint = Bibley.colors.gold, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text("Focus mode", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp, lineHeight = 21.sp), color = Bibley.colors.ink)
                Text(if (st.on) (if (st.access) "On \u00b7 your phone is silenced while you read" else "On \u00b7 needs Do Not Disturb access")
                    else "Silence your phone while you read", style = MaterialTheme.typography.bodySmall.copy(lineHeight = 17.sp), color = Bibley.colors.inkSoft,
                    modifier = Modifier.padding(top = 2.dp))
            }
            Spacer(Modifier.width(8.dp))
            BSwitch(st.on) { set(it) }
        }
    }
    if (st.needsAccess) Row(Modifier.fillMaxWidth().padding(start = 52.dp, end = 14.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(ReadFocus.ASK, style = MaterialTheme.typography.bodySmall, color = Bibley.colors.ink, modifier = Modifier.weight(1f).padding(end = 10.dp))
        SmallButton("Allow", primary = true) { c.platform.openDndAccess() }
    }
}

/** Focus mode's own screen: the switch, what it does, Android's permission, and the two related calm modes. */
@Composable
internal fun FocusModePage(c: SettingsController, nav: Navigator) {
    val (st, set) = rememberReadFocus(c)
    var explain by remember { mutableStateOf(false) }
    SettingsPage("Focus mode", onBack = { nav.back() }) {
        Note("Turn on Focus mode and Bibley switches on your phone\u2019s Do Not Disturb, so calls and other apps stay quiet while you read. Turn it off and your phone goes back to how it was.")
        Group {
            SwitchRow(SIcons.Focus, "Focus mode", "Silence your phone while you read", st.on) { set(it) }
            RowDivider()
            if (st.access) InfoRow(SIcons.Phone, "Phone Do Not Disturb", "Allowed \u00b7 Bibley can switch it on and off")
            else InfoRow(SIcons.Phone, "Phone Do Not Disturb", if (st.on) ReadFocus.ASK else "Needs a one-time permission") { SmallButton("Allow", primary = st.on) { explain = true } }
        }
        Group("More calm") {
            NavRow(SIcons.Moon, "Time with God", "Today\u2019s verse and a prayer timer, in a calm screen") { nav.open(SettingsRoutes.TIME_WITH_GOD) }
            RowDivider()
            NavRow(SIcons.Modes, "Focus reading mode", "Just the words: hides the bottom bar and extra buttons") { nav.open(SettingsRoutes.MODE, mapOf("id" to "focus")) }
        }
    }
    if (explain) DndExplainDialog(c, "So nothing interrupts your reading, Bibley can switch on your phone's Do Not Disturb while Focus mode is on and switch it back off when you turn it off.") { explain = false }
}
