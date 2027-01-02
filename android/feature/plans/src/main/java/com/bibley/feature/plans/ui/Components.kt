package com.bibley.feature.plans.ui

import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import com.bibley.core.ui.BibleyIconButton
import com.bibley.core.ui.LocalSheetClose
import androidx.compose.ui.graphics.compositeOver
import com.bibley.core.ui.pillOutline
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import kotlinx.coroutines.delay

/** The web's line icons used on Today, Plans and Memory verses (same SVG paths as bibley-features.js / memory-verse.js). */
object PlanIcons {
    private fun line(vararg d: String, filled: Boolean = false): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { path ->
            val nodes = PathParser().parsePathString(path).toNodes()
            if (filled) b.addPath(nodes, fill = SolidColor(Color.Black), stroke = SolidColor(Color.Black), strokeLineWidth = 1.8f, strokeLineJoin = StrokeJoin.Round)
            else b.addPath(nodes, stroke = SolidColor(Color.Black), strokeLineWidth = 1.7f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }
        return b.build()
    }
    private fun circle(cx: Float, cy: Float, r: Float) = "M${cx - r} ${cy}a$r $r 0 1 0 ${2 * r} 0a$r $r 0 1 0 ${-2 * r} 0"
    private fun rect(x: Float, y: Float, w: Float, h: Float, r: Float) =
        "M${x + r} ${y}h${w - 2 * r}a$r $r 0 0 1 $r ${r}v${h - 2 * r}a$r $r 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a$r $r 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a$r $r 0 0 1 $r ${-r}z"

    val Sun = BibleyIcons.Today
    val Moon = line("M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z")
    val Flame = BibleyIcons.Flame
    val Book = BibleyIcons.Book
    val Bookmark = BibleyIcons.Bookmark
    val Back = BibleyIcons.Back
    val Chevron = BibleyIcons.Chevron
    val Lamp = line("M9 18h6M10 21h4", "M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z")
    val Image = line(rect(3f, 3f, 18f, 18f, 3f), circle(8.5f, 8.5f, 1.6f), "M21 15l-5-5L5 21")
    val Brain = line("M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z",
        "M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z", "M12 5v14")
    val Copy = line(rect(8.5f, 8.5f, 11.5f, 11.5f, 2f), "M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5")
    val Check = line("M5 12.5l4.5 4.5L19 7.5")
    val Share = line("M12 3v12", "M7 8l5-5 5 5", "M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6")
    val Save = line("M6 3h12v18l-6-4-6 4z")
    val Saved = line("M6 3h12v18l-6-4-6 4z", filled = true)
    val Past = line(rect(3f, 5f, 18f, 16f, 2f), "M3 10h18M8 3v4M16 3v4")
    val Play = line("M8 5.5v13l10.5-6.5z")
    val Eye = line("M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z", circle(12f, 12f, 3f))
    val Undo = line("M9 14L4 9l5-5", "M4 9h10a6 6 0 0 1 0 12h-3")
    val Trash = line("M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3")
    val Plus = line("M12 5v14M5 12h14")
    val Type = line("M4 18l4.5-12L13 18M5.6 14h5.8",
        "M15.5 11.2c.6-.8 1.5-1.2 2.5-1.2 1.6 0 2.5.9 2.5 2.5V18M20.5 14.2c-.7-.3-1.4-.4-2.2-.4-1.6 0-2.8.8-2.8 2.1s1 2.1 2.3 2.1c1.3 0 2.2-.8 2.7-1.7")
    val Cross = line("M12 3v18M7 8h10")
    val Music = line("M9 18V5.5l11-2V16", circle(6.5f, 18f, 2.5f), circle(17.5f, 16f, 2.5f))
    val ScrollPlan = line("M7 4h11a2 2 0 0 1 2 2v1h-4", "M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10", "M7 4a2 2 0 0 0-2 2v11", "M9 9h4M9 12.5h4")
    val Candle = line("M12 2.5c1.4 1.5 2 2.6 2 3.6a2 2 0 0 1-4 0c0-1 .6-2.1 2-3.6z", "M12 8.5v2", rect(8f, 10.5f, 8f, 10f, 1.2f), "M5.5 20.5h13")
    val Pen = line("M15 4.5l4.5 4.5L9 19.5H4.5V15z", "M12.5 7l4.5 4.5")

    // Recap, Reading progress, image maker (bibley-recap.js, bibley-recap-story.js, bibley-progress.js IC sets)
    val Recap = line("M4 20h16", rect(5.5f, 11f, 3f, 6f, 1f), rect(10.5f, 6.5f, 3f, 10.5f, 1f), rect(15.5f, 13f, 3f, 4f, 1f))
    val Prev = line("M14.5 6l-6 6 6 6")
    val Next = line("M9.5 6l6 6-6 6")
    val Clock = line(circle(12f, 12f, 8f), "M12 7.5V12l3 2")
    val Note = line("M6 3.5h9l3.5 3.5v13.5H6z", "M14.5 3.5V7.5h4M9 12h6M9 15.5h6")
    val Highlight = line("M14.5 4.5l5 5-8.5 8.5H6v-5z", "M4 20.5h8")
    val Mark = line("M6.5 3.5h11v17l-5.5-4-5.5 4z")
    val Heart = line("M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z")
    val PlanDays = line(rect(4f, 5f, 16f, 15f, 2f), "M4 9.5h16M8.5 3v4M15.5 3v4M8.5 14l2 2 4-4")
    val Star = line("M12 4l2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z")
    val Cal = line(rect(4f, 5f, 16f, 15f, 2f), "M4 9.5h16M8.5 3v4M15.5 3v4")
    val SunRay = line(circle(12f, 12f, 4f), "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4")
    val Ai = line("M5 5.5h14v10H10l-4 3.5v-3.5H5z")
    val Columns = line("M4 20.5h16M5.5 20.5V10M9.8 20.5V10M14.2 20.5V10M18.5 20.5V10M3.5 10h17L12 4z")
    val Close = line("M6 6l12 12M18 6L6 18")
    val All = line("M4 12.5l4 4L16.5 8", "M11.5 16.5L20 8")
    val OpenBook = line("M12 6.5c-1.8-1.3-4.2-2-7.5-2v13c3.3 0 5.7.7 7.5 2 1.8-1.3 4.2-2 7.5-2v-13c-3.3 0-5.7.7-7.5 2z", "M12 6.5v13")
    val Progress = line(circle(12f, 12f, 8.5f), "M12 3.5a8.5 8.5 0 0 1 8.5 8.5H12z")
    val Download = line("M12 4v11M7 10l5 5 5-5M5 20h14")

    fun named(k: String): ImageVector = when (k) {
        "clock" -> Clock; "note" -> Note; "hl" -> Highlight; "mark" -> Mark; "heart" -> Heart; "plan" -> PlanDays; "star" -> Star; "cal" -> Cal
        "sun" -> SunRay; "ai" -> Ai; "col" -> Columns; "flame" -> Flame; "check" -> Check; "book" -> OpenBook; "brain" -> Brain; "img" -> Image; else -> Check
    }

    fun plan(icon: String): ImageVector = when (icon) {
        "cross" -> Cross; "music" -> Music; "scroll" -> ScrollPlan; "book" -> Book; "candle" -> Candle; else -> Pen
    }
}

/** Colours the web uses on these screens on top of the theme tokens (done chips, grade buttons). */
object PlanColors {
    val goldBase = Color(0xFFC9A867)
    /** Headings: plain ink in Night as in the mockups; the other looks keep the accent. */
    @Composable fun goldSoft(): Color = if (Bibley.colors.isDark) Bibley.colors.ink else Bibley.colors.gold
    @Composable fun doneBg(): Color = Color(0x337FBF8E)
    @Composable fun doneInk(): Color = if (Bibley.colors.isDark) Color(0xFFA8E0B4) else Color(0xFF2F6B3C)
    @Composable fun grade(g: Int): Color {
        val dark = Bibley.colors.isDark
        return when (g) {
            1 -> if (dark) Color(0xFFE78A8A) else Color(0xFFB0413E)
            2 -> if (dark) Color(0xFFE0B46A) else Color(0xFF94621A)
            3 -> if (dark) Color(0xFF7FC493) else Color(0xFF2F7A45)
            else -> if (dark) Color(0xFF8FB4E3) else Color(0xFF2F5F8F)
        }
    }
}

/** True inside a card, where pills take the page colour so they still stand out (as on the web). */
val LocalInCard = staticCompositionLocalOf { false }

/** The fill for secondary pills, chips and fields. */
@Composable fun pillFill(): Color = if (LocalInCard.current) Bibley.colors.background else Bibley.colors.pill

/** .fx-card (and .fx-card.gold): Ember's flat 28 dp panel. */
@Composable
fun PlanCard(modifier: Modifier = Modifier, gold: Boolean = false, tinted: Boolean = false, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    // .fx-card: 14px corners, a hairline edge, 16px padding; the gold one is tinted.
    val shape = RoundedCornerShape(14.dp)
    val fill = if (gold || tinted) c.gold.copy(alpha = 0.12f) else cardFill()
    Column(
        modifier.fillMaxWidth().padding(bottom = 12.dp).clip(shape).background(fill).border(1.dp, if (gold) c.gold.copy(alpha = 0.4f) else c.pillLine, shape)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(16.dp),
    ) { CompositionLocalProvider(LocalInCard provides true) { content() } }
}

/** The website's faint card and button fills. */
@Composable
internal fun cardFill(): Color = if (Bibley.colors.isDark) Color.White.copy(alpha = 0.03f) else Bibley.colors.surface

@Composable
internal fun buttonFill(): Color = if (Bibley.colors.isDark) Color.White.copy(alpha = 0.05f) else Bibley.colors.pill

/** .fx-eyebrow: small capitals in gold, with an optional icon. */
@Composable
fun Eyebrow(text: String, icon: ImageVector? = null, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) { Icon(icon, null, tint = c.gold, modifier = Modifier.size(13.dp)); Spacer(Modifier.width(6.dp)) }
        Text(text.uppercase(), color = c.gold, fontFamily = BibleyFonts.Fraunces, fontSize = 10.5.sp, lineHeight = 14.sp, letterSpacing = 1.9.sp)
    }
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier, align: TextAlign? = null) {
    Text(text, modifier, color = Bibley.colors.inkSoft, fontSize = 13.sp, lineHeight = 20.sp, fontFamily = BibleyFonts.SourceSerif, textAlign = align)
}

/** .fx-btn, .fx-btn.primary, .fx-btn.small, .fx-btn.block, .fx-btn.danger. */
@Composable
fun PlanButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    primary: Boolean = false,
    small: Boolean = false,
    block: Boolean = false,
    danger: Boolean = false,
    enabled: Boolean = true,
    highlighted: Boolean = false,
) {
    val c = Bibley.colors
    // .fx-btn: a softly filled, rounded rectangle; primary is gold.
    val shape = RoundedCornerShape(if (small) 10.dp else 12.dp)
    val filled = primary || highlighted
    val ink = when { filled -> c.onGold; danger -> c.danger; else -> c.goldSoft }
    Row(
        modifier.then(if (block) Modifier.fillMaxWidth() else Modifier).heightIn(min = if (small) 38.dp else 44.dp).clip(shape)
            .background(if (filled) c.gold else buttonFill()).border(1.dp, if (filled) c.gold else c.pillLine, shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = if (small) 11.dp else 14.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val alpha = if (enabled) 1f else 0.5f
        if (icon != null) { Icon(icon, null, tint = ink.copy(alpha = alpha), modifier = Modifier.size(15.dp)); Spacer(Modifier.width(7.dp)) }
        Text(text, color = ink.copy(alpha = alpha), fontSize = if (small) 13.sp else 14.sp, fontFamily = BibleyFonts.Fraunces,
            textAlign = TextAlign.Center)
    }
}

/** .fx-chip / .fx-chip.done: a chapter of today's reading. */
@Composable
fun ChapterChip(text: String, done: Boolean, onClick: () -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(999.dp)
    Text(
        (if (done) "✓ " else "") + text,
        Modifier.clip(shape).background(if (done) PlanColors.doneBg() else pillFill()).pillOutline(shape)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 7.dp),
        color = if (done) PlanColors.doneInk() else c.ink, fontSize = 13.sp, fontFamily = BibleyFonts.Sans,
    )
}

/** .fx-bar: the gold progress bar. */
@Composable
fun GoldBar(pct: Int, modifier: Modifier = Modifier, height: Dp = 8.dp) {
    val shape = RoundedCornerShape(10.dp)
    Box(modifier.fillMaxWidth().height(height).clip(shape).background(Bibley.colors.ink.copy(alpha = 0.1f))) {
        Box(Modifier.fillMaxHeight().fillMaxWidth(pct.coerceIn(0, 100) / 100f).clip(shape)
            .background(Bibley.colors.gold))
    }
}

/** The flame + day count the web shows on its Plans dock button. */
@Composable
fun StreakPill(n: Int, onClick: (() -> Unit)? = null) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(999.dp)
    Row(
        Modifier.clip(shape).background(c.gold.copy(alpha = if (n > 0) 0.14f else 0.06f)).border(1.dp, c.gold.copy(alpha = if (n > 0) 0.45f else 0.2f), shape)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(PlanIcons.Flame, "Reading streak", tint = if (n > 0) (if (c.isDark) c.gold else Color(0xFFE8833A)) else c.inkSoft, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(5.dp))
        Text("$n", color = if (n > 0) c.ink else c.inkSoft, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, fontFamily = BibleyFonts.SourceSerif)
    }
}

/** .fx-streak: the big flame, "N days" and its hint. */
@Composable
fun StreakRow(n: Int, readToday: Boolean) {
    val c = Bibley.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)).background(buttonFill()), contentAlignment = Alignment.Center) {
            Icon(PlanIcons.Flame, null, tint = if (n > 0) (if (c.isDark) c.gold else Color(0xFFE8833A)) else c.ink.copy(alpha = 0.4f), modifier = Modifier.size(22.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column {
            Text("$n day" + (if (n == 1) "" else "s"), fontFamily = BibleyFonts.Fraunces, fontSize = 21.sp, lineHeight = 26.sp, color = PlanColors.goldSoft())
            Muted(if (n > 0) (if (readToday) "You read today. Keep it going!" else "Read today to keep your streak") else "Read a chapter to start a streak")
        }
    }
}

/** A tappable row card: icon or number on the left, title + subtitle, chevron (.bpg-card, .mv-tcard). */
@Composable
fun RowCard(title: String, sub: String, onClick: () -> Unit, highlighted: Boolean = false, lead: @Composable BoxScope.() -> Unit) {
    val c = Bibley.colors
    val shape = RoundedCornerShape(14.dp)
    Row(
        Modifier.fillMaxWidth().padding(top = 12.dp).clip(shape).background(cardFill()).border(1.dp, c.pillLine, shape)
            .then(if (highlighted) Modifier.border(1.5.dp, c.ink.copy(alpha = 0.6f), shape) else Modifier)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(44.dp), contentAlignment = Alignment.Center, content = lead)
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontFamily = BibleyFonts.Fraunces, fontSize = 15.sp, color = c.ink)
            Muted(sub)
        }
        Icon(PlanIcons.Chevron, null, tint = c.inkSoft, modifier = Modifier.size(16.dp))
    }
}

/** A progress ring (.bpg-card-ring). */
@Composable
fun Ring(pct: Double, size: Dp = 44.dp, stroke: Dp = 5.dp) {
    val c = Bibley.colors
    androidx.compose.foundation.Canvas(Modifier.size(size)) {
        val sw = stroke.toPx(); val inset = sw / 2
        val arc = androidx.compose.ui.geometry.Size(this.size.width - sw, this.size.height - sw)
        drawArc(c.ink.copy(alpha = 0.12f), 0f, 360f, false, androidx.compose.ui.geometry.Offset(inset, inset), arc,
            style = androidx.compose.ui.graphics.drawscope.Stroke(sw))
        drawArc(c.gold, -90f, (360f * (minOf(100.0, pct) / 100.0)).toFloat(), false, androidx.compose.ui.geometry.Offset(inset, inset), arc,
            style = androidx.compose.ui.graphics.drawscope.Stroke(sw, cap = StrokeCap.Round))
    }
}

/** Bibley's own toast (the web's .fx-toast). No platform toasts. */
@Stable
class ToastState {
    var message by mutableStateOf<String?>(null); private set
    var serial by mutableStateOf(0); private set
    fun show(msg: String) { message = msg; serial++ }
    internal fun clear() { message = null }
}

@Composable fun rememberToast() = remember { ToastState() }

@Composable
fun BoxScope.ToastHost(state: ToastState) {
    val c = Bibley.colors
    LaunchedEffect(state.serial) { if (state.message != null) { delay(2600); state.clear() } }
    AnimatedVisibility(state.message != null, Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 18.dp), enter = fadeIn(), exit = fadeOut()) {
        Surface(shape = RoundedCornerShape(22.dp), color = if (c.isDark) c.surface else c.ink, border = BorderStroke(1.dp, c.border)) {
            Text(state.message ?: "", Modifier.padding(horizontal = 16.dp, vertical = 10.dp), color = if (c.isDark) c.ink else c.background,
                fontSize = 14.sp, fontFamily = BibleyFonts.SourceSerif)
        }
    }
}

/** A Bibley page: title row (with Back when it is not a tab), scrolling body, toasts. */
@Composable
fun PlanPage(
    title: String,
    onBack: (() -> Unit)?,
    toast: ToastState,
    trailing: @Composable RowScope.() -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Bibley.colors
    LaunchedEffect(Unit) { PendingToast.take()?.let(toast::show) }
    Box(Modifier.fillMaxSize().background(if (LocalSheetClose.current != null) c.surface else c.background)) {
        val close = LocalSheetClose.current
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.fillMaxWidth().padding(start = if (onBack != null) 4.dp else 18.dp, end = if (close != null) 17.dp else 14.dp,
                top = if (close != null) 5.dp else 10.dp, bottom = if (close != null) 8.dp else 6.dp),
                verticalAlignment = Alignment.CenterVertically) {
                if (onBack != null) {
                    Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onBack), contentAlignment = Alignment.Center) {
                        Icon(PlanIcons.Back, "Back", tint = c.ink, modifier = Modifier.size(22.dp))
                    }
                }
                if (close != null) {
                    Text(title, Modifier.weight(1f).padding(top = 10.dp), color = c.ink, fontFamily = BibleyFonts.Fraunces, fontSize = 21.sp, lineHeight = 26.sp, maxLines = 1)
                    Box(Modifier.padding(top = 10.dp).size(34.dp).clip(CircleShape).background(buttonFill()).clickable(role = Role.Button, onClick = close)
                        .semantics { contentDescription = "Close" }, contentAlignment = Alignment.Center) {
                        Text("\u00d7", color = c.inkSoft, fontSize = 22.sp, lineHeight = 22.sp)
                    }
                } else {
                    Text(title, Modifier.weight(1f), style = MaterialTheme.typography.headlineSmall, maxLines = 1)
                    trailing()
                }
            }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 18.dp).padding(top = 6.dp, bottom = 22.dp), content = content)
        }
        ToastHost(toast)
    }
}

/** A row of small buttons that wraps like the web's .fx-row. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
fun ButtonRow(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    androidx.compose.foundation.layout.FlowRow(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) { content() }
}

/** Full-pill segmented tabs (design spec 4.9): a soft pill track, the chosen segment a solid primary pill. */
@Composable
fun SegmentedTabs(labels: List<String>, selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().clip(CircleShape).background(c.pill).border(1.dp, c.border, CircleShape).padding(4.dp).selectableGroup()) {
        labels.forEachIndexed { i, label ->
            val on = i == selected
            Box(
                Modifier.weight(1f).heightIn(min = 40.dp).clip(CircleShape).background(if (on) c.action else Color.Transparent)
                    .selectable(selected = on, role = Role.Tab) { onSelect(i) }.padding(horizontal = 6.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(label, color = if (on) c.onAction else c.ink, fontSize = 13.sp, fontFamily = BibleyFonts.Sans,
                    fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
            }
        }
    }
}

/** One horizontally scrolling line of quick-action pills (design spec 4.7). */
@Composable
fun QuickChips(chips: List<Pair<String, () -> Unit>>, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        chips.forEach { (label, onClick) ->
            Box(
                Modifier.heightIn(min = 38.dp).clip(CircleShape).background(c.pill).border(1.dp, c.border, CircleShape)
                    .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
                contentAlignment = Alignment.Center,
            ) { Text(label, color = c.ink, fontSize = 13.sp, fontFamily = BibleyFonts.Sans, maxLines = 1) }
        }
    }
}
