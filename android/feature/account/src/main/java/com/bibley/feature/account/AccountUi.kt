package com.bibley.feature.account

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import kotlinx.coroutines.delay

/** The web Settings' pieces (bs-head, bs-group, bs-row, fx-seg, fx-input, fx-btn, toast) in Bibley's look. */

@Composable
internal fun Page(title: String, onBack: () -> Unit, notice: String?, onNoticeShown: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Box(Modifier.fillMaxSize().background(c.background)) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onBack).semantics { contentDescription = "Back" },
                    contentAlignment = Alignment.Center) { Icon(AIcons.Back, null, tint = c.ink, modifier = Modifier.size(22.dp)) }
                Text(title, style = MaterialTheme.typography.titleMedium.copy(fontSize = 19.sp), maxLines = 1, modifier = Modifier.weight(1f).padding(start = 2.dp))
            }
            HorizontalDivider(color = c.border, thickness = 1.dp)
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp), content = content)
        }
        NoticePill(notice, onNoticeShown)
    }
}

/** The web's toast, as a quiet pill at the bottom (no platform toasts). */
@Composable
internal fun BoxScope.NoticePill(text: String?, onShown: () -> Unit) {
    if (text == null) return
    val c = Bibley.colors
    LaunchedEffect(text) { delay(3200); onShown() }
    Text(text, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 14.5.sp), color = c.background, textAlign = TextAlign.Center,
        modifier = Modifier.align(Alignment.BottomCenter).padding(start = 24.dp, end = 24.dp, bottom = 24.dp).clip(RoundedCornerShape(50))
            .background(c.ink.copy(alpha = 0.92f)).padding(horizontal = 18.dp, vertical = 10.dp))
}

@Composable
internal fun Group(label: String? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 18.dp)) {
        if (!label.isNullOrEmpty()) Text(label.uppercase(), style = MaterialTheme.typography.labelMedium.copy(fontSize = 11.5.sp, letterSpacing = 1.2.sp),
            color = c.inkSoft, modifier = Modifier.padding(start = 4.dp, bottom = 6.dp))
        Surface(shape = RoundedCornerShape(20.dp), color = c.surface, border = BorderStroke(1.dp, c.border), modifier = Modifier.fillMaxWidth()) {
            Column(content = content)
        }
    }
}

@Composable
internal fun RowDivider() = HorizontalDivider(color = Bibley.colors.border.copy(alpha = 0.6f), thickness = 1.dp, modifier = Modifier.padding(start = 52.dp))

@Composable
internal fun RowBody(icon: ImageVector?, title: String, sub: String?, titleColor: Color? = null, trailing: @Composable RowScope.() -> Unit = {}) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, tint = c.gold, modifier = Modifier.size(22.dp)); Spacer(Modifier.width(16.dp)) }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 16.sp, lineHeight = 21.sp), color = titleColor ?: c.ink)
            if (!sub.isNullOrEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall.copy(lineHeight = 17.sp), color = c.inkSoft, modifier = Modifier.padding(top = 2.dp))
        }
        Spacer(Modifier.width(8.dp))
        trailing()
    }
}

@Composable
internal fun ActionRow(icon: ImageVector?, title: String, sub: String? = null, enabled: Boolean = true, danger: Boolean = false, onClick: () -> Unit) {
    Box(Modifier.fillMaxWidth().clickable(enabled = enabled, role = Role.Button, onClick = onClick).semantics { contentDescription = title }) {
        RowBody(icon, title, sub, if (danger) Bibley.colors.danger else null) {
            Icon(AIcons.Chevron, null, tint = Bibley.colors.inkSoft, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
internal fun Tag(text: String, on: Boolean = false) {
    val c = Bibley.colors
    Text(text, fontSize = 11.5.sp, color = if (on) c.onGold else c.gold, fontFamily = BibleyFonts.SourceSerif,
        modifier = Modifier.clip(RoundedCornerShape(50)).background(if (on) c.gold else c.gold.copy(alpha = 0.14f)).padding(horizontal = 8.dp, vertical = 2.dp))
}

@Composable
internal fun SwitchRow(icon: ImageVector?, title: String, sub: String?, on: Boolean, onChange: (Boolean) -> Unit) {
    val c = Bibley.colors
    Box(Modifier.fillMaxWidth().clickable(role = Role.Switch) { onChange(!on) }.semantics { contentDescription = title }) {
        RowBody(icon, title, sub) {
            Switch(checked = on, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedThumbColor = c.onGold, checkedTrackColor = c.action,
                checkedBorderColor = c.action, uncheckedThumbColor = c.inkSoft, uncheckedTrackColor = c.background, uncheckedBorderColor = c.border))
        }
    }
}

@Composable
internal fun <T> Segmented(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit, badges: Map<T, Int> = emptyMap(), modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).border(1.dp, c.border, RoundedCornerShape(16.dp)).background(c.surface).padding(3.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        options.forEach { (v, label) ->
            val on = v == selected
            Row(Modifier.weight(1f).heightIn(min = 38.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.action else Color.Transparent)
                .clickable(role = Role.Tab) { onSelect(v) }.semantics { contentDescription = label },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                Text(label, fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif, color = if (on) c.onGold else c.ink, textAlign = TextAlign.Center)
                val n = badges[v] ?: 0
                if (n > 0) Text("$n", fontSize = 11.sp, color = c.onGold, fontFamily = BibleyFonts.SourceSerif, modifier = Modifier.padding(start = 6.dp)
                    .clip(RoundedCornerShape(50)).background(if (on) c.ink.copy(alpha = 0.35f) else c.danger).padding(horizontal = 6.dp, vertical = 1.dp))
            }
        }
    }
}

/** fx-input with its label above (bs-acct-l). */
@Composable
internal fun InputField(label: String, value: String, onChange: (String) -> Unit, placeholder: String = "", password: Boolean = false,
                        username: Boolean = false, optional: Boolean = false, enabled: Boolean = true, labelHidden: Boolean = false, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Column(modifier.fillMaxWidth().padding(bottom = if (labelHidden) 8.dp else 12.dp)) {
        if (!labelHidden) Row(Modifier.padding(start = 2.dp, bottom = 6.dp)) {
            Text(label, style = MaterialTheme.typography.titleSmall, color = c.ink)
            if (optional) Text(" (optional)", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Normal), color = c.inkSoft)
        }
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.background).border(1.dp, c.border, RoundedCornerShape(16.dp))
            .padding(horizontal = 12.dp, vertical = 12.dp)) {
            if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
            BasicTextField(value, onChange, singleLine = true, enabled = enabled, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
                visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
                keyboardOptions = KeyboardOptions(capitalization = if (password || username) KeyboardCapitalization.None else KeyboardCapitalization.Words,
                    autoCorrectEnabled = !(password || username), keyboardType = if (password) KeyboardType.Password else KeyboardType.Text, imeAction = ImeAction.Next),
                modifier = Modifier.fillMaxWidth().semantics { contentDescription = label })
        }
    }
}

@Composable
internal fun Button(label: String, primary: Boolean = false, block: Boolean = false, enabled: Boolean = true, small: Boolean = false, icon: ImageVector? = null,
                    modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    val m = if (block) modifier.fillMaxWidth() else modifier
    Row(m.clip(RoundedCornerShape(16.dp)).background(if (primary) c.gold.copy(alpha = if (enabled) 1f else 0.6f) else c.surface)
        .border(1.dp, if (primary) c.gold else c.border, RoundedCornerShape(16.dp)).clickable(enabled = enabled, role = Role.Button, onClick = onClick)
        .semantics { contentDescription = label }.padding(horizontal = if (small) 12.dp else 16.dp, vertical = if (small) 7.dp else 12.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, tint = if (primary) c.onGold else c.gold, modifier = Modifier.size(if (small) 16.dp else 18.dp)); Spacer(Modifier.width(6.dp)) }
        Text(label, fontSize = if (small) 13.5.sp else 15.sp, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, color = if (primary) c.onGold else c.ink)
    }
}

@Composable
internal fun Note(text: String) = Text(text, style = MaterialTheme.typography.bodySmall.copy(lineHeight = 18.sp), color = Bibley.colors.inkSoft,
    modifier = Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp))

@Composable
internal fun ErrorText(text: String) = Text(text, style = MaterialTheme.typography.bodySmall.copy(fontSize = 13.5.sp), color = Bibley.colors.danger,
    modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp, vertical = 4.dp).semantics { contentDescription = text })

/** A letter in a circle (the web shows a premade picture here when the person chose one). */
@Composable
internal fun Avatar(letter: String, size: Int = 38) {
    val c = Bibley.colors
    Box(Modifier.size(size.dp).clip(CircleShape).background(c.gold.copy(alpha = 0.18f)), contentAlignment = Alignment.Center) {
        Text(letter, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = (size * 0.42f).sp, color = c.gold)
    }
}

/** bPrompt(type: password) in BibleyDialog's look: the password step of Delete Account. */
@Composable
internal fun PasswordDialog(title: String, message: String, confirmLabel: String, value: String, onValue: (String) -> Unit,
                            onConfirm: () -> Unit, onDismiss: () -> Unit) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(10.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
            Column(Modifier.padding(20.dp).fillMaxWidth()) {
                Text(title, style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                Text(message, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
                Spacer(Modifier.height(12.dp))
                InputField("Password", value, onValue, password = true)
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) { Text("Cancel", color = c.inkSoft) }
                    TextButton(onClick = onConfirm, enabled = value.isNotEmpty()) { Text(confirmLabel, color = c.danger) }
                }
            }
        }
    }
}
