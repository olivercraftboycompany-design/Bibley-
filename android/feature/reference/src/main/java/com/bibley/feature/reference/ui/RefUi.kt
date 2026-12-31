package com.bibley.feature.reference.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.data.VerseRef
import com.bibley.feature.reference.refGraph
import kotlinx.coroutines.launch

/** The web's tool screen (`bt-root`): a 56 dp header with Back and the title, then the body. */
@Composable
fun RefScreen(
    title: String,
    nav: Navigator,
    actions: @Composable RowScope.() -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = Bibley.colors
    Column(Modifier.fillMaxSize().background(c.background)) {
        Row(
            Modifier.fillMaxWidth().background(c.surface).statusBarsPadding().height(56.dp).padding(horizontal = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            HeadButton(BibleyIcons.Back, "Back") { nav.back() }
            Text(title, Modifier.weight(1f).padding(start = 4.dp), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Medium, fontSize = 18.sp),
                maxLines = 1, overflow = TextOverflow.Ellipsis)
            actions()
        }
        HorizontalDivider(color = c.border)
        content()
    }
}

@Composable
fun HeadButton(icon: ImageVector, label: String, onClick: () -> Unit) {
    Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).clickable(onClickLabel = label, role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, label, tint = Bibley.colors.gold, modifier = Modifier.size(22.dp))
    }
}

/** A scrolling body capped at the web's 760 px column. */
@Composable
fun RefList(modifier: Modifier = Modifier, content: LazyListScope.() -> Unit) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        LazyColumn(Modifier.widthIn(max = 760.dp).fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
    }
}

@Composable
fun SearchBox(value: String, placeholder: String, onChange: (String) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.background).border(1.dp, c.border, RoundedCornerShape(14.dp)).padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(BibleyIcons.Search, null, tint = c.inkSoft, modifier = Modifier.size(20.dp))
        Spacer(Modifier.size(8.dp))
        Box(Modifier.weight(1f).padding(vertical = 12.dp)) {
            if (value.isEmpty()) Text(placeholder, style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
            BasicTextField(
                value, onChange, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink),
                cursorBrush = SolidColor(c.gold), keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search), modifier = Modifier.fillMaxWidth(),
            )
        }
        if (value.isNotEmpty()) HeadButton(BibleyIcons.Close, "Clear") { onChange("") }
    }
}

/** `fx-seg`: equal-width segmented buttons, the selected one gold. */
@Composable
fun Segmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).border(1.dp, c.border, RoundedCornerShape(12.dp)).padding(4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        options.forEach { (k, label) ->
            val on = k == selected
            Box(
                Modifier.weight(1f).clip(RoundedCornerShape(9.dp)).background(if (on) c.gold else c.background.copy(alpha = 0f))
                    .clickable(role = Role.Tab) { onSelect(k) }.padding(vertical = 9.dp, horizontal = 4.dp),
                contentAlignment = Alignment.Center,
            ) { Text(label, fontFamily = BibleyFonts.Fraunces, fontSize = 13.5.sp, color = if (on) c.background else c.inkSoft, maxLines = 1) }
        }
    }
}

/** `bt-chip`, optionally `on`. */
@Composable
fun Chip(label: String, on: Boolean = false, onClick: () -> Unit) {
    val c = Bibley.colors
    Box(
        Modifier.clip(CircleShape).background(if (on) c.gold else c.background.copy(alpha = 0f)).border(1.dp, if (on) c.gold else c.border, CircleShape)
            .clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 6.dp),
    ) { Text(label, fontFamily = BibleyFonts.Fraunces, fontSize = 13.sp, color = if (on) c.background else c.inkSoft, maxLines = 1) }
}

@Composable
fun ChipRow(content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp), content = content)
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChipFlow(content: @Composable () -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { content() }
}

/** `bt-item`: a rounded row with a title, a 2-line subtitle and an optional right column. */
@Composable
fun ItemRow(title: String, sub: String? = null, right: String? = null, leading: (@Composable () -> Unit)? = null, titleStyle: TextStyle? = null, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(c.surface).border(1.dp, c.border, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick).padding(horizontal = 12.dp, vertical = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = if (leading != null) Alignment.CenterVertically else Alignment.Top,
    ) {
        leading?.invoke()
        Column(Modifier.weight(1f)) {
            Text(title, style = titleStyle ?: TextStyle(fontFamily = BibleyFonts.Fraunces, fontSize = 15.5.sp, fontWeight = FontWeight.Medium, color = c.ink))
            if (!sub.isNullOrEmpty()) Text(sub, fontSize = 13.sp, lineHeight = 19.sp, color = c.inkSoft, maxLines = 2, overflow = TextOverflow.Ellipsis, fontFamily = BibleyFonts.SourceSerif)
        }
        if (!right.isNullOrEmpty()) Text(right, fontSize = 12.sp, color = c.inkSoft, textAlign = TextAlign.End, fontFamily = BibleyFonts.SourceSerif)
    }
}

/** `fx-card` */
@Composable
fun Card(modifier: Modifier = Modifier, padding: Dp = 16.dp, content: @Composable ColumnScope.() -> Unit) {
    val c = Bibley.colors
    Surface(modifier.fillMaxWidth(), shape = RoundedCornerShape(16.dp), color = c.surface, border = BorderStroke(1.dp, c.border)) {
        Column(Modifier.padding(padding), content = content)
    }
}

/** `bt-gl`: small gold capitals. */
@Composable
fun Eyebrow(text: String, modifier: Modifier = Modifier) {
    Text(text.uppercase(), modifier.padding(top = 10.dp, bottom = 2.dp, start = 2.dp), fontFamily = BibleyFonts.Fraunces, fontSize = 11.sp, letterSpacing = 1.8.sp,
        color = Bibley.colors.gold)
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier, fontSize = 13.5.sp, lineHeight = 20.sp, color = Bibley.colors.inkSoft, fontFamily = BibleyFonts.SourceSerif)
}

@Composable
fun Credit(text: String) {
    Text(text, Modifier.padding(top = 14.dp), fontSize = 12.sp, lineHeight = 18.sp, color = Bibley.colors.inkSoft.copy(alpha = 0.8f), fontFamily = BibleyFonts.SourceSerif)
}

@Composable
fun Pill(text: String) {
    Text(text, Modifier.border(1.dp, Bibley.colors.border, CircleShape).padding(horizontal = 9.dp, vertical = 3.dp), fontSize = 12.sp, color = Bibley.colors.inkSoft)
}

/** `bt-empty` */
@Composable
fun Empty(icon: ImageVector?, title: String, sub: String? = null) {
    val c = Bibley.colors
    Column(Modifier.fillMaxWidth().padding(vertical = 34.dp, horizontal = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (icon != null) Icon(icon, null, tint = c.gold.copy(alpha = 0.8f), modifier = Modifier.size(30.dp))
        Text(title, fontFamily = BibleyFonts.Fraunces, fontSize = 17.sp, fontWeight = FontWeight.Medium, color = c.ink, textAlign = TextAlign.Center)
        if (sub != null) Text(sub, fontSize = 14.sp, lineHeight = 20.sp, color = c.inkSoft, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 320.dp))
    }
}

/** Gold or outlined button (`fx-btn`, `fx-btn primary`). */
@Composable
fun RefButton(label: String, primary: Boolean = false, enabled: Boolean = true, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = Bibley.colors
    val bg = if (primary) c.gold else c.surface
    Box(
        modifier.clip(RoundedCornerShape(12.dp)).background(if (enabled) bg else bg.copy(alpha = 0.5f)).border(1.dp, if (primary) c.gold else c.border, RoundedCornerShape(12.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 16.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontFamily = BibleyFonts.Fraunces, fontSize = 14.sp, color = if (primary) c.onGold else if (enabled) c.ink else c.inkSoft) }
}

/** Loading → content, with the web's "couldn't open" message and Try again on failure. */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
    data class Failed(val message: String) : Load<Nothing>
}

@Composable
fun <T> load(vararg keys: Any?, block: suspend () -> T): Pair<Load<T>, () -> Unit> {
    var attempt by remember { mutableIntStateOf(0) }
    val state = produceState<Load<T>>(Load.Loading, *keys, attempt) {
        value = Load.Loading
        value = try { Load.Ready(block()) } catch (e: Exception) { Load.Failed(e.message ?: "offline") }
    }
    return state.value to { attempt++ }
}

@Composable
fun Failed(what: String, retry: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Muted("Couldn't open $what. It needs to download once while you're online.")
        RefButton("Try again", onClick = retry)
    }
}

@Composable
fun Opening(text: String = "Opening\u2026") { Muted(text, Modifier.padding(16.dp)) }

/** Paragraph text with tappable verse links (`bt-ref`, gold). */
@Composable
fun LinkedText(parts: List<Pair<String, VerseRef?>>, style: TextStyle, onRef: (VerseRef) -> Unit) {
    val gold = Bibley.colors.gold
    val text: AnnotatedString = remember(parts, gold) {
        buildAnnotatedString {
            parts.forEach { (t, r) ->
                if (r == null) append(t) else {
                    pushStringAnnotation("ref", "${r.book},${r.chapter},${r.verse},${r.verseEnd}")
                    pushStyle(SpanStyle(color = gold)); append(t); pop(); pop()
                }
            }
        }
    }
    @Suppress("DEPRECATION")
    androidx.compose.foundation.text.ClickableText(text, style = style) { off ->
        text.getStringAnnotations("ref", off, off).firstOrNull()?.item?.split(",")?.map { it.toInt() }?.let { (b, c, v, v2) -> onRef(VerseRef(b, c, v, v2)) }
    }
}

/** A round portrait from the site (`portrait-*.jpg`), cached like the data; the initial while it loads or offline. */
@Composable
fun Portrait(file: String, name: String, size: Dp) {
    val g = refGraph()
    val c = Bibley.colors
    val img by produceState<ImageBitmap?>(null, file) {
        value = runCatching { g.files.bytes(file).let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() } }.getOrNull()
    }
    Box(Modifier.size(size).clip(CircleShape).background(c.border), contentAlignment = Alignment.Center) {
        val i = img
        if (i != null) Image(i, name, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Text(name.take(1), fontFamily = BibleyFonts.Fraunces, fontSize = (size.value * 0.42f).sp, color = c.inkSoft)
    }
}

/** A−/A+ text size buttons of the Fathers and Lost Books readers. */
@Composable
fun SizeButtons(onStep: (Int) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Chip("A\u2212") { onStep(-1) }
        Chip("A+") { onStep(1) }
    }
}

/** Previous · n / m · Next */
@Composable
fun Pager(prev: Boolean, next: Boolean, mid: String, prevLabel: String = "\u2039 Previous", nextLabel: String = "Next \u203a", onPrev: () -> Unit, onNext: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        RefButton(prevLabel, enabled = prev, onClick = onPrev)
        Text(mid, Modifier.weight(1f), textAlign = TextAlign.Center, fontSize = 13.sp, color = Bibley.colors.inkSoft)
        RefButton(nextLabel, enabled = next, onClick = onNext)
    }
}

/** Remembers a query string across recompositions with a small debounce for searches. */
@Composable
fun rememberDebounced(value: String, ms: Long = 200): String {
    var out by remember { mutableStateOf(value) }
    LaunchedEffect(value) { kotlinx.coroutines.delay(ms); out = value }
    return out
}

/**
 * Opens a verse in the native reader: saves it as the reading position (the web's `bible_last_pos_v1`, which the
 * reader follows) and returns to the reader. Keeps the version the user reads in.
 */
fun openVerse(g: com.bibley.feature.reference.RefGraph, nav: Navigator, r: VerseRef) {
    g.scope.launch {
        val p = g.position.get()
        g.position.save(r.book, r.chapter, p?.version ?: g.position.versionA() ?: "kjv", r.verse.takeIf { it > 0 }, System.currentTimeMillis())
        nav.open(com.bibley.core.ui.nav.Routes.READER)
    }
}
