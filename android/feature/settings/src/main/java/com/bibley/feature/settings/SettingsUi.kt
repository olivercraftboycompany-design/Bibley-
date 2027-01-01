package com.bibley.feature.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.LocalInCard
import com.bibley.core.ui.LocalSheetClose
import com.bibley.core.ui.pillFill
import com.bibley.core.ui.pillOutline

/** The web Settings' building blocks (bs-head, bs-group, bs-row, bs-sw, fx-seg, bs-field), in Bibley's look. */

/** The web's toast, in Bibley's look: a short line at the foot of the page that goes away by itself. */
internal object Notice {
    var text by androidx.compose.runtime.mutableStateOf<String?>(null)
    var seq by androidx.compose.runtime.mutableIntStateOf(0)
    fun show(t: String) { text = t; seq++ }
}

@Composable
private fun NoticeBar(modifier: Modifier) {
    val t = Notice.text ?: return
    val seq = Notice.seq
    androidx.compose.runtime.LaunchedEffect(seq) { kotlinx.coroutines.delay(3200); if (Notice.seq == seq) Notice.text = null }
    val c = Bibley.colors
    Box(modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.BottomCenter) {
        Text(t, style = MaterialTheme.typography.bodyMedium, color = c.background, textAlign = TextAlign.Center,
            modifier = Modifier.clip(RoundedCornerShape(20.dp)).background(c.ink.copy(alpha = 0.92f)).padding(horizontal = 16.dp, vertical = 11.dp)
                .semantics { contentDescription = t })
    }
}

/** The notice line for full-screen pages that don't use [SettingsPage]. */
@Composable
internal fun NoticeHost(modifier: Modifier) = NoticeBar(modifier)

@Composable
internal fun SettingsPage(title: String, onBack: (() -> Unit)?, content: @Composable ColumnScope.() -> Unit) {
    Box(Modifier.fillMaxSize()) {
        SettingsPageBody(title, onBack, content)
        NoticeBar(Modifier.align(Alignment.BottomCenter))
    }
}

@Composable
private fun SettingsPageBody(title: String, onBack: (() -> Unit)?, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    // Shown as a sheet over the reader (More): the header has the website's X instead of a back arrow.
    val sheetClose = LocalSheetClose.current
    val closeX = sheetClose ?: onBack.takeIf { title == "Settings" }
    Column(Modifier.fillMaxSize().background(c.background)) {
        Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                if (onBack != null && closeX == null) Box(Modifier.size(40.dp).clip(CircleShape).background(c.pill).clickable(role = Role.Button, onClick = onBack)
                    .semantics { contentDescription = "Back" }, contentAlignment = Alignment.Center) {
                    Icon(SIcons.Back, null, tint = c.ink, modifier = Modifier.size(22.dp))
                }
            }
            Text(title, style = MaterialTheme.typography.titleMedium.copy(fontSize = 19.sp, fontWeight = FontWeight.Normal), maxLines = 1, modifier = Modifier.weight(1f).padding(start = 2.dp))
            if (closeX != null) Box(Modifier.padding(end = 8.dp).size(40.dp).clip(CircleShape).background(c.pill).clickable(role = Role.Button, onClick = closeX)
                .semantics { contentDescription = if (sheetClose != null) "Close" else "Back" }, contentAlignment = Alignment.Center) {
                Icon(SIcons.Close, null, tint = c.ink, modifier = Modifier.size(20.dp))
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp), content = content)
    }
}

@Composable
internal fun Group(label: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 18.dp)) {
        if (!label.isNullOrEmpty()) Text(label.uppercase(), style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp, letterSpacing = 1.6.sp),
            color = c.gold, modifier = Modifier.padding(start = 4.dp, bottom = 6.dp))
        // each row is its own rounded card, as in the mockups
        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
internal fun RowDivider() = Unit

@Composable
private fun RowBody(icon: ImageVector?, title: String, sub: String?, titleColor: Color? = null, subLines: Int = Int.MAX_VALUE, trailing: @Composable RowScope.() -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).clip(RoundedCornerShape(24.dp)).background(c.surface)
        .padding(start = 10.dp, end = 14.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) {
            Box(Modifier.size(40.dp).clip(CircleShape).background(c.background), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = c.gold, modifier = Modifier.size(20.dp))
            }
            Spacer(Modifier.width(12.dp))
        } else Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp, lineHeight = 21.sp), color = titleColor ?: c.ink)
            if (!sub.isNullOrEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall.copy(lineHeight = 17.sp), color = c.inkSoft, maxLines = subLines, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
        }
        Spacer(Modifier.width(8.dp))
        trailing()
    }
}

/** A row that opens a page or runs an action (bs-row with a chevron, or [trailing]). */
@Composable
internal fun NavRow(icon: ImageVector?, title: String, sub: String? = null, tag: String? = null, external: Boolean = false, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick)) {
        RowBody(icon, title, sub, subLines = 1) {
            if (tag != null) Tag(tag, on = tag == "Sign in")
            Icon(if (external) SIcons.External else SIcons.Chevron, null, tint = Bibley.colors.inkSoft, modifier = Modifier.size(if (external) 16.dp else 18.dp))
        }
    }
}

@Composable
internal fun Tag(text: String, on: Boolean = false) {
    val c = Bibley.colors
    Text(text, fontSize = 11.5.sp, color = if (on) c.onGold else c.gold, fontFamily = BibleyFonts.Sans,
        modifier = Modifier.padding(end = 6.dp).clip(RoundedCornerShape(50)).background(if (on) c.action else c.gold.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 2.dp))
}

/** bs-row bs-static with a switch (swRow). */
@Composable
internal fun SwitchRow(icon: ImageVector?, title: String, sub: String?, on: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    Box(Modifier.fillMaxWidth().clickable(enabled = enabled, role = Role.Switch) { onChange(!on) }.semantics { contentDescription = title }) {
        RowBody(icon, title, sub) { BSwitch(on, enabled, onChange) }
    }
}

@Composable
internal fun BSwitch(on: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    val c = Bibley.colors
    Switch(checked = on, onCheckedChange = onChange, enabled = enabled, colors = SwitchDefaults.colors(
        checkedThumbColor = c.onGold, checkedTrackColor = c.action, checkedBorderColor = c.action,
        uncheckedThumbColor = c.inkSoft, uncheckedTrackColor = c.background, uncheckedBorderColor = c.border))
}

/** A static line of text inside a group (bs-row bs-static). */
@Composable
internal fun InfoRow(icon: ImageVector?, title: String, sub: String? = null, trailing: @Composable RowScope.() -> Unit = {}) = RowBody(icon, title, sub, trailing = trailing)

/** fx-seg: one choice out of a few. */
@Composable
internal fun <T> Segmented(options: List<Pair<T, String>>, selected: T, modifier: Modifier = Modifier, onSelect: (T) -> Unit) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().clip(CircleShape).background(pillFill()).pillOutline(CircleShape).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        options.forEach { (v, label) ->
            val on = v == selected
            Box(Modifier.weight(1f).heightIn(min = 38.dp).clip(CircleShape).background(if (on) c.action else Color.Transparent)
                .clickable(role = Role.RadioButton) { onSelect(v) }.semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
                Text(label, fontSize = 13.5.sp, fontFamily = BibleyFonts.Sans, color = if (on) c.onAction else c.ink, textAlign = TextAlign.Center,
                    maxLines = 2, modifier = Modifier.padding(horizontal = 4.dp, vertical = 6.dp))
            }
        }
    }
}

/** bs-field: a label (and its value on the right) above a control. */
@Composable
internal fun Field(label: String, value: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 18.dp)) {
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, bottom = 8.dp)) {
            Text(label, style = MaterialTheme.typography.titleSmall, color = c.ink, modifier = Modifier.weight(1f))
            if (value != null) Text(value, style = MaterialTheme.typography.titleSmall, color = c.gold)
        }
        content()
    }
}

/** bs-note */
@Composable
internal fun Note(text: String, center: Boolean = false) {
    Text(rich(text), style = MaterialTheme.typography.bodySmall.copy(lineHeight = 18.sp), color = Bibley.colors.inkSoft,
        textAlign = if (center) TextAlign.Center else TextAlign.Start, modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp))
}

@Composable
internal fun Banner(icon: ImageVector, text: String, action: String, onAction: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(RoundedCornerShape(20.dp)).background(c.gold.copy(alpha = 0.12f))
        .border(1.dp, c.gold.copy(alpha = 0.35f), RoundedCornerShape(20.dp)).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = c.gold, modifier = Modifier.size(22.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f).padding(horizontal = 12.dp))
        SmallButton(action, primary = false, onClick = onAction)
    }
}

@Composable
internal fun SmallButton(label: String, primary: Boolean = false, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(modifier.clip(CircleShape).background(if (primary) c.action else pillFill()).pillOutline(CircleShape).then(if (primary) Modifier.border(1.dp, c.actionRing, CircleShape) else Modifier)
        .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 9.dp), contentAlignment = Alignment.Center) {
        Text(label, fontSize = 14.sp, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold, color = if (primary) c.onAction else c.ink)
    }
}

@Composable
internal fun BlockButton(label: String, icon: ImageVector? = null, primary: Boolean = false, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(CircleShape).background(if (primary) c.action else pillFill()).pillOutline(CircleShape)
        .then(if (primary) Modifier.border(1.dp, c.actionRing, CircleShape) else Modifier).clickable(role = Role.Button, onClick = onClick).padding(14.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, tint = if (primary) c.onAction else c.ink, modifier = Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Text(label, fontSize = 15.sp, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold, color = if (primary) c.onAction else c.ink)
    }
}

/** bs-search */
@Composable
internal fun SearchField(value: String, placeholder: String, onChange: (String) -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(CircleShape).background(pillFill()).pillOutline(CircleShape)
        .padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(SIcons.Search, null, tint = c.inkSoft, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(10.dp))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
            BasicTextField(value, onChange, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = placeholder })
        }
        if (value.isNotEmpty()) Icon(SIcons.Close, "Clear search", tint = c.inkSoft, modifier = Modifier.size(20.dp).clickable { onChange("") })
    }
}

/** "**bold**" markers (from the generated content) as an AnnotatedString. */
internal fun rich(text: String): AnnotatedString = buildAnnotatedString {
    val parts = text.split("**")
    parts.forEachIndexed { i, p -> if (i % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(p) } else append(p) }
}

/** A sentence-sized minute-of-day, like the web's nice(): 7:00 AM. */
internal fun niceTime(mins: Int): String {
    val m = ((mins % 1440) + 1440) % 1440
    val h = m / 60
    return "${if (h % 12 == 0) 12 else h % 12}:${(m % 60).toString().padStart(2, '0')} ${if (h < 12) "AM" else "PM"}"
}
