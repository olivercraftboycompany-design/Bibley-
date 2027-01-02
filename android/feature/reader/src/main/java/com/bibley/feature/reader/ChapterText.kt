package com.bibley.feature.reader

import androidx.compose.ui.graphics.Path
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.ClickableText
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.bibley.core.bible.OriginalWord
import com.bibley.core.bible.ReaderExtras
import com.bibley.core.bible.RedLetter
import com.bibley.core.model.Chapter
import com.bibley.core.model.Verse
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.WebIcons
import com.bibley.core.ui.nav.Playback

/** Highlight fills, the web's (index.html / bibley-themes.css) for light/sepia and dark. */
fun highlightColor(name: String, c: BibleyColors): Color {
    val base = when (name) {
        "yellow" -> Color(0xFFFDE68A); "green" -> Color(0xFFA7F3D0); "blue" -> Color(0xFFBFDBFE)
        "pink" -> Color(0xFFFBCFE8); "purple" -> Color(0xFFDDD6FE); else -> Color(0xFFFDE68A)
    }
    return if (c.isDark) base.copy(alpha = 0.30f) else base.copy(alpha = 0.67f)
}

val HighlightNames = listOf("yellow", "green", "blue", "pink", "purple")

/** Everything the chapter view needs besides the text. */
data class ChapterDecor(
    val highlights: Map<Int, String> = emptyMap(),
    val sections: List<Pair<Int, String>> = emptyList(),
    val red: (Int) -> RedLetter? = { null },
    val redOn: Boolean = true,
    val isKjv: Boolean = false,
    val selected: Int? = null,
    val reading: Int? = null,
    val flash: Set<Int> = emptySet(),
    /** Original-language words per verse: tapping one opens its dictionary entry. */
    val words: Map<Int, List<OriginalWord>> = emptyMap(),
    val t4t: Boolean = false,
)

private val T4T_FIGURE = Regex("\\[(APO|CHI|DOU|EUP|HEN|HYP|IDM|IRO|LIT|MET|MTY|PRS|RHQ|SIM|SYM|SAR|SYN|TRI|SIL)]")
// Android's regex engine (ICU) rejects a bare closing brace that desktop Java accepts: keep it escaped.
private val T4T_ASIDE = Regex("\\{[^}]*\\}|\u25c4[^\u25ba]*\u25ba|<[^>]*>")

private sealed interface Block {
    data class Heading(val text: String, val kind: String) : Block
    data class Para(val verses: List<Verse>) : Block
}

/** Splits a chapter into headings and verse paragraphs (section headings, Psalm titles, x.h headings at offset 0). */
private fun blocks(ch: Chapter, sections: List<Pair<Int, String>>): List<Block> {
    val out = ArrayList<Block>()
    var cur = ArrayList<Verse>()
    fun flush() { if (cur.isNotEmpty()) { out += Block.Para(cur); cur = ArrayList() } }
    val secAt = sections.toMap()
    val ownHeads = ch.verses.any { v -> v.headings.any { it.kind == "s" } }
    for (v in ch.verses) {
        val heads = ArrayList<Block.Heading>()
        if (v.title != null) heads += Block.Heading(v.title!!, "ptitle")
        if (!ownHeads) secAt[v.number]?.let { heads += Block.Heading(it, "s") }
        v.headings.filter { it.offset <= 0 }.forEach { heads += Block.Heading(it.text, it.kind) }
        if (heads.isNotEmpty()) { flush(); out += heads }
        cur += v
    }
    flush()
    return out
}

@Composable
fun ChapterText(chapter: Chapter, decor: ChapterDecor, onVerse: (Int) -> Unit, modifier: Modifier = Modifier, onWord: (OriginalWord) -> Unit = {},
                focus: Int? = null, onFocus: (Float) -> Unit = {}, onReading: (Float) -> Unit = {},
                onTapAt: (Float) -> Unit = {}) {
    val c = Bibley.colors
    val body = MaterialTheme.typography.bodyLarge.copy(fontSize = 17.sp, lineHeight = 30.26.sp,
        lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None))
    val bl = remember(chapter, decor.sections) { blocks(chapter, decor.sections) }
    Column(modifier) {
        bl.forEach { b ->
            when (b) {
                is Block.Heading -> if (b.kind == "s") {
                    // The website's section head (.bx-sec-h): the title with a small chevron after it.
                    Row(Modifier.fillMaxWidth().padding(top = if (b === bl.first()) 0.dp else 18.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(b.text, fontFamily = BibleyFonts.Fraunces, fontWeight = FontWeight.SemiBold, fontSize = 15.8.sp, lineHeight = 20.6.sp,
                            letterSpacing = 0.08.sp, color = c.ink, modifier = Modifier.weight(1f, fill = false))
                        Icon(WebIcons.SectionChevron, contentDescription = null, tint = c.ink.copy(alpha = 0.4f), modifier = Modifier.padding(start = 6.dp).size(16.dp))
                    }
                } else Text(
                    b.text,
                    style = if (b.kind == "ptitle") MaterialTheme.typography.bodyMedium.copy(fontStyle = FontStyle.Italic, color = c.inkSoft)
                        else MaterialTheme.typography.titleMedium.copy(fontFamily = BibleyFonts.Fraunces),
                    textAlign = if (b.kind == "acr") TextAlign.Center else TextAlign.Start,
                    modifier = Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 6.dp),
                )
                is Block.Para -> {
                    val p = remember(b, decor, c) { paragraph(b.verses, decor, c) }
                    // A right-to-left paragraph has to start at the right edge, so it takes the full width.
                    val width = if (decor.words.isNotEmpty()) Modifier.fillMaxWidth() else Modifier
                    var layout by remember(b) { mutableStateOf<TextLayoutResult?>(null) }
                    var paraTop by remember(b) { mutableStateOf<Float?>(null) }
                    // A combined verse ("17-18") is found by the last verse that starts at or before the wanted one.
                    val at = focus?.let { f -> p.starts.firstOrNull { (_, n) -> b.verses.any { it.number == n && f in n..(it.range?.last ?: n) } }?.first }
                    LaunchedEffect(at, layout, paraTop) {
                        val l = layout ?: return@LaunchedEffect
                        val y = paraTop ?: return@LaunchedEffect
                        if (at != null) onFocus(y + l.getCursorRect(at).top)
                    }
                    // Read-aloud moved to a verse in this paragraph: report the middle of it, once per verse.
                    val spoken = decor.reading?.let { r -> p.starts.indexOfFirst { (_, n) -> b.verses.any { it.number == n && r in n..(it.range?.last ?: n) } } } ?: -1
                    LaunchedEffect(decor.reading.takeIf { spoken >= 0 }, layout == null, paraTop == null) {
                        val l = layout ?: return@LaunchedEffect
                        val y = paraTop ?: return@LaunchedEffect
                        if (spoken < 0) return@LaunchedEffect
                        val from = p.starts[spoken].first
                        val to = (p.starts.getOrNull(spoken + 1)?.first ?: p.text.length) - 1
                        val last = l.layoutInput.text.length
                        onReading(y + (l.getCursorRect(from.coerceIn(0, last)).top + l.getCursorRect(to.coerceIn(0, last)).bottom) / 2)
                    }
                    // Where the selected verse ends, so the panel can be kept clear of it.
                    LaunchedEffect(p.picked, layout == null, paraTop == null) {
                        val l = layout ?: return@LaunchedEffect
                        val y = paraTop ?: return@LaunchedEffect
                        val r = p.picked ?: return@LaunchedEffect
                        onTapAt(y + l.getLineBottom(l.getLineForOffset(r.last.coerceIn(0, l.layoutInput.text.length - 1))))
                    }
                    ClickableText(p.text, style = body.copy(color = c.ink), onTextLayout = { layout = it },
                        modifier = width.padding(end = 3.dp).onGloballyPositioned { paraTop = it.positionInRoot().y }
                            .drawBehind { val l = layout; val r = p.picked; if (l != null && r != null) selection(l, r, c) }) { off ->
                        val word = p.words.firstOrNull { off in it.first }?.second
                        if (word != null) onWord(word) else p.starts.lastOrNull { it.first <= off }?.let { onVerse(it.second) }
                    }
                }
            }
        }
    }
}

private class Paragraph(val text: AnnotatedString, val starts: List<Pair<Int, Int>>, val words: List<Pair<IntRange, OriginalWord>>, val picked: IntRange?)

/** The website's .fx-sel: a gold tint with a dotted gold underline and a hairline under each line of the verse. */
private fun DrawScope.selection(l: TextLayoutResult, range: IntRange, c: BibleyColors) {
    val a = range.first.coerceIn(0, l.layoutInput.text.length - 1)
    val b = range.last.coerceIn(a, l.layoutInput.text.length - 1)
    val first = l.getLineForOffset(a)
    val last = l.getLineForOffset(b)
    val dots = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 2.dp.toPx()))
    for (line in first..last) {
        // As the website's inline box (box-decoration-break: slice): padded and rounded only where the verse starts and ends.
        val left = if (line == first) l.getBoundingBox(a).left else l.getLineLeft(line)
        val right = if (line == last) l.getBoundingBox(b).right + 3.dp.toPx() else l.getLineRight(line)
        val mid = (l.getLineTop(line) + l.getLineBottom(line)) / 2
        val top = mid - 12.75.dp.toPx()
        val bottom = mid + 12.75.dp.toPx()
        val start = if (line == first) CornerRadius(3.dp.toPx()) else CornerRadius.Zero
        val end = if (line == last) CornerRadius(3.dp.toPx()) else CornerRadius.Zero
        val box = Path().apply { addRoundRect(RoundRect(left, top, right, bottom, topLeftCornerRadius = start, topRightCornerRadius = end, bottomRightCornerRadius = end, bottomLeftCornerRadius = start)) }
        drawPath(box, c.gold.copy(alpha = 0.15f))
        drawLine(c.gold, Offset(left, bottom - 3.dp.toPx()), Offset(right, bottom - 3.dp.toPx()), 1.5.dp.toPx(), pathEffect = dots)
        drawLine(c.gold, Offset(left, bottom), Offset(right, bottom), 1.dp.toPx())
    }
}

/** One paragraph: superscript verse numbers, highlight fills, words of Jesus in red, the selected verse underlined. */
private fun paragraph(verses: List<Verse>, d: ChapterDecor, c: BibleyColors): Paragraph {
    val starts = ArrayList<Pair<Int, Int>>()
    val words = ArrayList<Pair<IntRange, OriginalWord>>()
    var picked: IntRange? = null
    val s = buildAnnotatedString {
        verses.forEach { v ->
            starts += length to v.number
            var from = length
            v.omittedBefore.forEach { o ->
                withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = 0.8.em)) { append("[${o.verse}] ${o.note} ") }
            }
            val hl = d.highlights[v.number]
            val bg = if (d.reading == v.number) Playback.readingColor(c) else if (v.number in d.flash) c.gold.copy(alpha = 0.4f) else hl?.let { highlightColor(it, c) } ?: Color.Unspecified
            from = length + 1
            val sel = d.selected == v.number
            val label = v.range?.takeIf { it.last > it.first }?.let { "${it.first}\u2013${it.last}" } ?: v.number.toString()
            append("\u2009")
            withStyle(SpanStyle(fontSize = 10.5.sp, baselineShift = BaselineShift(0.45f), color = c.gold, fontWeight = FontWeight.SemiBold, fontFamily = BibleyFonts.Fraunces)) {
                append(label)
            }
            append("\u202f")
            val red = if (d.redOn) d.red(v.number) else null
            val spans: List<IntRange> = when {
                red == null -> emptyList()
                red.wholeVerse -> listOf(v.text.indices)
                d.isKjv -> ReaderExtras.redSpans(v.text, red) ?: emptyList()
                else -> emptyList()
            }
            val start = length
            val shown = if (d.t4t) T4T_FIGURE.replace(v.text) { "\u200a${it.groupValues[1]}\u200a" } else v.text
            withStyle(SpanStyle(background = bg)) {
                append(shown)
            }
            if (d.t4t) {
                // The translator's markup (same length, so verse offsets hold): figure-of-speech tags small, alternatives italic.
                T4T_FIGURE.findAll(v.text).forEach { m ->
                    addStyle(SpanStyle(color = c.inkSoft, fontSize = 0.65.em), start + m.range.first, start + m.range.last + 1)
                }
                T4T_ASIDE.findAll(v.text).forEach { m -> addStyle(SpanStyle(fontStyle = FontStyle.Italic), start + m.range.first, start + m.range.last + 1) }
            }
            spans.forEach { r -> addStyle(SpanStyle(color = c.redLetter), start + r.first, start + minOf(r.last + 1, v.text.length)) }
            if (sel) picked = from until start + shown.length
            var at = start
            d.words[v.number]?.forEach { w ->
                if (w.strong > 0) words += (at until at + w.text.length) to w
                at += w.text.length + 1
            }
            v.headings.filter { it.offset > 0 }.forEach { h -> withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = 0.85.em)) { append("  ${h.text} ") } }
            // the site pads each verse 3px a side, so verses sit a little apart
            append(" \u2009")
            v.omittedAfter.forEach { o ->
                withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = 0.8.em)) { append("[${o.verse}] ${o.note} ") }
            }
        }
    }
    return Paragraph(s, starts, words, picked)
}
