package com.bibley.feature.fellowship

import com.bibley.core.ui.pillOutline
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
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts

/* Small Bibley-styled pieces for round 2's pages and sheets (the web's bf-btn, bf-field, bf-sec, bf-row, bf-sw, bf-chip). */

/** A role colour by name (the web's --bf-rc-*: gold, sage, clay, slate, plum, teal, rose, stone), or a #rrggbb. */
@Composable
internal fun roleColor(name: String?): Color? {
    val bc = Bibley.colors
    val n = name ?: return null
    if (n.startsWith("#")) return cssColorOf(n)
    val light = !bc.isDark
    return when (n) {
        "gold" -> bc.gold
        "sage" -> Color(if (light) 0xFF4D7A48 else 0xFF8FB28A)
        "clay" -> Color(if (light) 0xFFA5532C else 0xFFD4936B)
        "slate" -> Color(if (light) 0xFF4A6391 else 0xFF93A8CC)
        "plum" -> Color(if (light) 0xFF7B4D90 else 0xFFB994C9)
        "teal" -> Color(if (light) 0xFF2C7871 else 0xFF72B8B0)
        "rose" -> Color(if (light) 0xFFA14659 else 0xFFD6909F)
        "stone" -> Color(if (light) 0xFF6E6558 else 0xFFB8AE9D)
        else -> null
    }
}

internal fun cssColorOf(s: String): Color? = runCatching {
    val h = s.removePrefix("#")
    if (h.length != 6) null else Color(0xFF000000 or h.toLong(16))
}.getOrNull()

/** A page header with Back (the web's head(): bf-dh). */
@Composable
internal fun PageHead(title: String, sub: String? = null, onBack: () -> Unit, lead: (@Composable () -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    val bc = Bibley.colors
    Column {
        Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = 4.dp, end = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = "Back", onClick = onBack).semantics { contentDescription = "Back" },
                contentAlignment = Alignment.Center,
            ) { Icon(FsIcons.Back, null, tint = bc.gold, modifier = Modifier.size(18.dp)) }
            lead?.let { it(); Spacer(Modifier.width(10.dp)) }
            Column(Modifier.weight(1f)) {
                Text(title, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, color = bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!sub.isNullOrBlank()) Text(sub, fontSize = 12.5.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { actions() }
        }
        HorizontalDivider(color = bc.border)
    }
}

/** A scrolling page body with the web's padding. */
@Composable
internal fun PageBody(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp), content = content)
}

/** "POPULAR PUBLIC SERVERS", "ONLINE — 3" (the web's bf-sec). */
@Composable
internal fun SecHead(t: String, modifier: Modifier = Modifier) =
    Text(t.uppercase(), fontFamily = BibleyFonts.Fraunces, fontSize = 11.sp, letterSpacing = 1.5.sp, color = Bibley.colors.inkSoft, modifier = modifier.padding(top = 14.dp, bottom = 6.dp))

enum class BtnKind { GOLD, GOLDLINE, PLAIN, QUIET, CRIMSON }

/** The web's bf-btn in its styles (gold, goldline, plain, quiet, crimsonline). */
@Composable
internal fun FsButton(label: String, kind: BtnKind = BtnKind.PLAIN, small: Boolean = false, enabled: Boolean = true, modifier: Modifier = Modifier, tag: String? = null, onClick: () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    val shape = CircleShape
    val (bg, fg, line) = when (kind) {
        BtnKind.GOLD -> Triple(bc.action, bc.onAction, bc.actionRing)
        BtnKind.GOLDLINE -> Triple(bc.pill, bc.ink, if (bc.isDark) bc.gold.copy(alpha = 0.6f) else Color.Transparent)
        BtnKind.PLAIN -> Triple(bc.pill, bc.ink, bc.pillLine)
        BtnKind.QUIET -> Triple(Color.Transparent, bc.inkSoft, Color.Transparent)
        BtnKind.CRIMSON -> Triple(Color.Transparent, bc.danger, bc.danger.copy(alpha = 0.55f))
    }
    Box(
        modifier.heightIn(min = if (small) 36.dp else 44.dp).clip(shape).background(if (enabled) bg else bg.copy(alpha = bg.alpha * 0.5f)).pillOutline(shape).border(1.dp, line, shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = if (small) 12.dp else 16.dp)
            .let { if (tag != null) it.testTag(tag) else it },
        contentAlignment = Alignment.Center,
    ) { Text(label, color = if (enabled) fg else fg.copy(alpha = 0.5f), fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold, fontSize = if (small) 13.5.sp else 14.5.sp, maxLines = 1) }
}

/** A status line under a form (the web's flashRow): green-gold for done, red for an error. */
@Composable
internal fun FlashRow(ui: FsUi, key: String, modifier: Modifier = Modifier) {
    val f = ui.flashes[key] ?: return
    val bc = Bibley.colors
    Text(f.msg, color = if (f.err) bc.danger else bc.gold, fontSize = 13.5.sp, lineHeight = 19.sp,
        modifier = modifier.fillMaxWidth().padding(vertical = 6.dp).semantics { contentDescription = f.msg }.testTag("flash-$key"))
}

/** A labelled text field (the web's field()). */
@Composable
internal fun LabeledField(
    label: String, value: String, onChange: (String) -> Unit, placeholder: String = "", modifier: Modifier = Modifier, max: Int = 200,
    serif: Boolean = false, lower: Boolean = false, tag: String? = null, onDone: (() -> Unit)? = null,
) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Column(modifier.fillMaxWidth().padding(vertical = 6.dp)) {
        if (label.isNotEmpty()) Text(label.uppercase(), fontSize = 11.sp, letterSpacing = 1.2.sp, color = bc.inkSoft, fontFamily = BibleyFonts.Fraunces, modifier = Modifier.padding(bottom = 5.dp))
        BasicTextField(
            value, { onChange(it.take(max)) }, Modifier.fillMaxWidth().let { if (tag != null) it.testTag(tag) else it }, singleLine = true,
            textStyle = TextStyle(color = bc.ink, fontSize = if (serif) 17.sp else 15.sp, fontFamily = if (serif) BibleyFonts.Fraunces else BibleyFonts.SourceSerif),
            cursorBrush = SolidColor(bc.gold),
            keyboardOptions = KeyboardOptions(imeAction = if (onDone != null) ImeAction.Done else ImeAction.Default, capitalization = if (lower) KeyboardCapitalization.None else KeyboardCapitalization.Sentences, autoCorrectEnabled = !lower),
            keyboardActions = KeyboardActions(onDone = { onDone?.invoke() }),
            decorationBox = { inner ->
                Box(
                    Modifier.heightIn(min = 46.dp).clip(RoundedCornerShape(22.dp)).background(fc.surf2).border(1.dp, fc.hair, RoundedCornerShape(22.dp)).padding(horizontal = 12.dp, vertical = 12.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (value.isEmpty()) Text(placeholder, color = fc.faint, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    inner()
                }
            },
        )
    }
}

/** The web's bf-sw switch row: a title, a hint, and a Bibley toggle. */
@Composable
internal fun SwitchRow(title: String, hint: String?, on: Boolean, enabled: Boolean = true, tag: String? = null, onChange: (Boolean) -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Row(
        Modifier.fillMaxWidth().clickable(enabled = enabled, role = Role.Switch) { onChange(!on) }.padding(vertical = 10.dp)
            .semantics { contentDescription = title; stateDescription = if (on) "On" else "Off" }.let { if (tag != null) it.testTag(tag) else it },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 15.sp, color = if (enabled) bc.ink else bc.inkSoft, fontFamily = BibleyFonts.SourceSerif)
            if (!hint.isNullOrBlank()) Text(hint, fontSize = 12.5.sp, color = bc.inkSoft, lineHeight = 17.sp)
        }
        Spacer(Modifier.width(12.dp))
        Box(Modifier.width(44.dp).height(26.dp).clip(RoundedCornerShape(13.dp)).background(if (on) bc.action else fc.surf2).border(1.dp, if (on) bc.action else fc.hair, RoundedCornerShape(13.dp)).padding(3.dp),
            contentAlignment = if (on) Alignment.CenterEnd else Alignment.CenterStart) {
            Box(Modifier.size(20.dp).clip(CircleShape).background(if (on) bc.onGold else bc.inkSoft))
        }
    }
}

/** The web's radio option row (Invite only / Public). */
@Composable
internal fun RadioRow(title: String, sub: String, on: Boolean, icon: ImageVector?, onPick: () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Row(
        Modifier.fillMaxWidth().padding(vertical = 4.dp).clip(RoundedCornerShape(22.dp)).background(if (on) fc.press else fc.surf)
            .border(1.dp, if (on) bc.gold.copy(alpha = 0.5f) else fc.hair, RoundedCornerShape(22.dp)).clickable(role = Role.RadioButton, onClick = onPick).padding(12.dp)
            .semantics { contentDescription = title; stateDescription = if (on) "Selected" else "Not selected" },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) { Box(Modifier.size(34.dp).clip(CircleShape).background(fc.surf2), contentAlignment = Alignment.Center) { Icon(icon, null, tint = bc.gold, modifier = Modifier.size(17.dp)) }; Spacer(Modifier.width(10.dp)) }
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 15.sp, color = bc.ink, fontFamily = BibleyFonts.Fraunces)
            Text(sub, fontSize = 12.5.sp, color = bc.inkSoft, lineHeight = 17.sp)
        }
        Box(Modifier.size(20.dp).clip(CircleShape).border(2.dp, if (on) bc.gold else fc.faint, CircleShape).padding(4.dp)) { if (on) Box(Modifier.fillMaxSize().clip(CircleShape).background(bc.gold)) }
    }
}

/** A list row: avatar or icon, title, subtitle, trailing content. */
@Composable
internal fun ListRow(
    title: String, sub: String? = null, preview: String? = null, lead: @Composable () -> Unit, modifier: Modifier = Modifier, titleColor: Color? = null,
    onClick: (() -> Unit)? = null, trailing: @Composable RowScope.() -> Unit = {},
) {
    val bc = Bibley.colors
    Row(
        modifier.fillMaxWidth().let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        lead()
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = titleColor ?: bc.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!sub.isNullOrEmpty()) Text(sub, fontSize = 12.5.sp, color = bc.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (!preview.isNullOrEmpty()) Text(preview, fontSize = 13.sp, color = bc.inkSoft, maxLines = 2, overflow = TextOverflow.Ellipsis, lineHeight = 18.sp)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically, content = trailing)
    }
}

/** The spec's rounded card (4.12): 22 dp, surface fill. */
@Composable
internal fun Modifier.fsCard(): Modifier {
    val shape = RoundedCornerShape(22.dp)
    return clip(shape).background(Bibley.colors.surface).pillOutline(shape)
}

/** A round icon in a list (notes, settings rows, the join-with-invite card). */
@Composable
internal fun IconDisc(icon: ImageVector, size: Int = 42) {
    val bc = Bibley.colors
    Box(Modifier.size(size.dp).clip(CircleShape).background(bc.gold.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) { Icon(icon, null, tint = bc.gold, modifier = Modifier.size((size * 0.48f).dp)) }
}

/** The web's empty row ("No pending requests."). */
@Composable
internal fun EmptyRow(t: String) = Text(t, color = Bibley.colors.inkSoft, fontSize = 14.sp, lineHeight = 20.sp, modifier = Modifier.padding(vertical = 10.dp))

/** The web's filter chips (Online / All / Pending / Blocked). */
@Composable
internal fun Chip(label: String, on: Boolean, onClick: () -> Unit) {
    val bc = Bibley.colors
    val fc = FsColors(bc)
    Box(
        Modifier.clip(RoundedCornerShape(999.dp)).background(if (on) bc.action else fc.surf2).border(1.dp, if (on) bc.action else fc.hair, RoundedCornerShape(999.dp))
            .clickable(role = Role.Tab, onClick = onClick).padding(horizontal = 13.dp, vertical = 7.dp).semantics { stateDescription = if (on) "Selected" else "" },
    ) { Text(label, fontSize = 13.sp, color = if (on) bc.onGold else bc.ink, fontFamily = BibleyFonts.Fraunces) }
}

/** A small tag ("Sent", "Friends", "Joined"). */
@Composable
internal fun Tag(t: String, gold: Boolean = false) {
    val bc = Bibley.colors
    Text(t, fontSize = 12.sp, color = if (gold) bc.gold else bc.inkSoft, modifier = Modifier.clip(RoundedCornerShape(999.dp)).background(if (gold) bc.gold.copy(alpha = 0.14f) else FsColors(bc).surf2).padding(horizontal = 9.dp, vertical = 3.dp))
}
