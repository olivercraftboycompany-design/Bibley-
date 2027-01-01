package com.bibley.feature.notes.ui

import com.bibley.core.ui.pillOutline
import com.bibley.core.ui.pillFill
import com.bibley.core.ui.LocalInCard
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import java.text.DateFormat
import java.util.Calendar
import java.util.Date

/** Line icons this module needs that core's BibleyIcons doesn't have yet (same SVG paths as the web's notebook icons). */
object NotesIcons {
    private fun line(vararg d: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"

    val Plus = line("M12 5v14M5 12h14")
    val Download = line("M12 4v11M7.5 11l4.5 4.5L16.5 11M5 19.5h14")
    val Upload = line("M12 15.5v-11M7.5 9L12 4.5 16.5 9M5 19.5h14")
    val Pin = line("M9 4h6l-1 6 3 3H7l3-3-1-6zM12 13v7")
    val Edit = line("M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4")
    val Trash = line("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3")
    val Bold = line("M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z")
    val Italic = line("M10 5h8M6 19h8M14 5l-4 14")
    val Heading = line("M6 5v14M16 5v14M6 12h10")
    val List = line("M9 7h11M9 12h11M9 17h11", circle(4.5f, 7f, .9f), circle(4.5f, 12f, .9f), circle(4.5f, 17f, .9f))
    val Checklist = line("M3.5 5.7a1.2 1.2 0 0 1 1.2-1.2h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2z", "M5 7.6l1.3 1.3 2-2.4M13 7.5h8M13 16.5h8", "M3.5 14.7a1.2 1.2 0 0 1 1.2-1.2h3.6a1.2 1.2 0 0 1 1.2 1.2v3.6a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2z")
    val Quote = line("M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6")
    val Rule = line("M4 12h16M8 7h8M8 17h8")
    val Tick = line("M5 12.5l4.5 4.5L19 7.5")
    val Open = line("M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5")
    val Lock = line("M5 13a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z", "M8 11V8a4 4 0 0 1 8 0v3")
    val People = line(circle(9f, 8.5f, 3.4f), "M3 19.5c.5-3.3 2.9-5.2 6-5.2s5.5 1.9 6 5.2", "M15.5 5.3a3.3 3.3 0 0 1 0 6.4M17.5 14.6c1.9.6 3.2 2.3 3.5 4.9")
    val Pen = line("M15 4.5l4.5 4.5L9 19.5H4.5V15z", "M12.5 7l4.5 4.5", "M13 19.5h6.5")
}

/** The web notebook's dates (fmtDate): "Today 3:04 PM", "Mar 4", or "Mar 4, 2024" for another year. */
fun fmtDate(t: Long, now: Long = System.currentTimeMillis()): String {
    if (t <= 0) return ""
    val d = Calendar.getInstance().apply { timeInMillis = t }
    val n = Calendar.getInstance().apply { timeInMillis = now }
    val sameDay = d.get(Calendar.YEAR) == n.get(Calendar.YEAR) && d.get(Calendar.DAY_OF_YEAR) == n.get(Calendar.DAY_OF_YEAR)
    if (sameDay) return "Today " + DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t))
    val sameYear = d.get(Calendar.YEAR) == n.get(Calendar.YEAR)
    val month = java.text.SimpleDateFormat("MMM", java.util.Locale.getDefault()).format(Date(t))
    return "$month ${d.get(Calendar.DAY_OF_MONTH)}" + if (sameYear) "" else ", ${d.get(Calendar.YEAR)}"
}

/** "Mar 4, 2026": the web's today() in templates. */
fun fmtToday(now: Long = System.currentTimeMillis()): String = DateFormat.getDateInstance(DateFormat.MEDIUM).format(Date(now))

@Composable
fun ScreenTitle(title: String, sub: String? = null, trailing: @Composable () -> Unit = {}) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 12.dp, top = 16.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.headlineSmall)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall)
        }
        trailing()
    }
}

/** The web's .fx-btn: a bordered pill; primary = gold. */
@Composable
fun PillButton(label: String, onClick: () -> Unit, primary: Boolean = false, danger: Boolean = false, icon: ImageVector? = null, small: Boolean = true, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    val bg = if (primary) c.action else pillFill()
    val fg = when { primary -> c.onAction; danger -> c.danger; else -> c.ink }
    Surface(
        onClick = onClick, shape = RoundedCornerShape(999.dp), color = bg,
        border = BorderStroke(1.dp, if (primary) c.actionRing else c.pillLine), modifier = modifier,
    ) {
        Row(Modifier.padding(horizontal = if (small) 12.dp else 16.dp, vertical = if (small) 7.dp else 10.dp), verticalAlignment = Alignment.CenterVertically) {
            if (icon != null) { Icon(icon, null, tint = fg, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp)) }
            Text(label, color = fg, fontFamily = BibleyFonts.SourceSerif, fontSize = if (small) 13.5.sp else 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        }
    }
}

@Composable
fun IconBtn(icon: ImageVector, label: String, onClick: () -> Unit, on: Boolean = false, tint: Color? = null) {
    val c = Bibley.colors
    Box(
        Modifier.size(40.dp).clip(CircleShape).background(if (on) c.action else Color.Transparent)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = tint ?: if (on) c.onAction else c.ink, modifier = Modifier.size(20.dp)) }
}

/** The web's .snb-chip / .fx-tab: a small rounded filter. */
@Composable
fun Chip(label: String, on: Boolean, onClick: () -> Unit, dot: Color? = null, count: Int? = null, icon: ImageVector? = null) {
    val c = Bibley.colors
    Surface(
        onClick = onClick, shape = RoundedCornerShape(999.dp), color = if (on) c.action else pillFill(),
        border = BorderStroke(1.dp, if (on) c.actionRing else c.pillLine),
    ) {
        Row(Modifier.padding(horizontal = 11.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            if (dot != null) { Box(Modifier.size(10.dp).clip(CircleShape).background(dot)); Spacer(Modifier.width(6.dp)) }
            if (icon != null) { Icon(icon, null, tint = if (on) c.onAction else c.inkSoft, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(5.dp)) }
            Text(label, color = if (on) c.onAction else c.ink, fontFamily = BibleyFonts.SourceSerif, fontSize = 13.sp, maxLines = 1)
            if (count != null) { Spacer(Modifier.width(5.dp)); Text(count.toString(), color = if (on) c.onAction else c.inkSoft, fontSize = 11.5.sp, fontFamily = BibleyFonts.SourceSerif) }
        }
    }
}

/** Filters that wrap onto more lines, so every one (and Rename) is visible without scrolling sideways. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ChipFlow(content: @Composable () -> Unit) {
    androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) { content() }
}

@Composable
fun ChipRow(content: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(7.dp)) { content() }
}

/** A segmented switch (the web's .fx-seg). */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier.clip(RoundedCornerShape(999.dp)).background(pillFill()).pillOutline(RoundedCornerShape(999.dp)).padding(4.dp)) {
        options.forEach { (k, l) ->
            val on = k == selected
            Box(
                Modifier.weight(1f).clip(RoundedCornerShape(999.dp)).background(if (on) c.action else Color.Transparent)
                    .clickable(role = Role.Tab) { onSelect(k) }.padding(vertical = 7.dp),
                contentAlignment = Alignment.Center,
            ) { Text(l, color = if (on) c.onAction else c.inkSoft, fontFamily = BibleyFonts.SourceSerif, fontSize = 13.5.sp, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1) }
        }
    }
}

@Composable
fun SearchField(value: String, onChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(
        modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp).clip(RoundedCornerShape(999.dp))
            .background(pillFill()).pillOutline(RoundedCornerShape(999.dp)).padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(BibleyIcons.Search, null, tint = c.inkSoft, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(placeholder, color = c.inkSoft, fontSize = 15.sp, fontFamily = BibleyFonts.SourceSerif, maxLines = 1, overflow = TextOverflow.Ellipsis)
            BasicTextField(value, onChange, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink, fontSize = 15.sp),
                cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = placeholder })
        }
        if (value.isNotEmpty()) Icon(BibleyIcons.Close, "Clear search", tint = c.inkSoft, modifier = Modifier.size(18.dp).clickable { onChange("") })
    }
}

/** A bordered card (the web's .snb-card / .fx-item). */
@Composable
fun BCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, stripe: Color? = null, inset: Boolean = false, content: @Composable () -> Unit) {
    val c = Bibley.colors
    // [inset]: My Bible's card in the mockups, a thin border with the colour bar inside it
    val shape = RoundedCornerShape(if (inset) 16.dp else 24.dp)
    Row(
        modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 5.dp).clip(shape).background(if (inset) c.float else c.surface)
            .then(if (inset) Modifier.border(1.dp, c.border, shape) else Modifier.pillOutline(shape))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).height(IntrinsicSize.Min),
    ) {
        if (stripe != null) Box(Modifier.then(if (inset) Modifier.padding(start = 10.dp, top = 10.dp, bottom = 10.dp) else Modifier)
            .width(if (inset) 7.dp else 4.dp).fillMaxHeight().clip(RoundedCornerShape(if (inset) 4.dp else 0.dp)).background(stripe))
        Column(Modifier.weight(1f).padding(horizontal = if (inset) 10.dp else 18.dp, vertical = if (inset) 12.dp else 14.dp)) { CompositionLocalProvider(LocalInCard provides true) { content() } }
    }
}

@Composable
fun Dot(color: Color, size: Int = 8) = Box(Modifier.size(size.dp).clip(CircleShape).background(color))

@Composable
fun Empty(title: String, body: String? = null) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 28.dp, vertical = 36.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        if (body != null) { Spacer(Modifier.height(6.dp)); Text(body, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), textAlign = androidx.compose.ui.text.style.TextAlign.Center) }
    }
}

@Composable
fun SectionLabel(text: String) {
    Text(text.uppercase(), style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 18.dp, end = 18.dp, top = 14.dp, bottom = 4.dp))
}

/** A Bibley-styled sheet in a dialog (same look as BibleyDialog), for pickers and small forms. Never a platform dialog. */
@Composable
fun BibleySheet(title: String, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(24.dp), color = c.background, border = BorderStroke(1.dp, c.border)) {
            Column(Modifier.padding(vertical = 18.dp).fillMaxWidth()) {
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                    IconBtn(BibleyIcons.Close, "Close", onDismiss)
                }
                Spacer(Modifier.height(6.dp))
                content()
            }
        }
    }
}

/** A row in a sheet or links card. */
@Composable
fun LinkRow(icon: ImageVector, title: String, sub: String? = null, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 18.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = c.gold, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall)
        }
        Icon(BibleyIcons.Chevron, null, tint = c.inkSoft, modifier = Modifier.size(16.dp))
    }
}

val ListPadding = PaddingValues(bottom = 28.dp)
