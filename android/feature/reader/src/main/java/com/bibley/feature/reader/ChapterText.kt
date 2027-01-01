package com.bibley.feature.reader

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.ClickableText
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.bibley.core.bible.ReaderExtras
import com.bibley.core.bible.RedLetter
import com.bibley.core.model.Chapter
import com.bibley.core.model.Verse
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyColors
import com.bibley.core.ui.BibleyFonts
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
)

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
fun ChapterText(chapter: Chapter, decor: ChapterDecor, onVerse: (Int) -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    val body = MaterialTheme.typography.bodyLarge
    val bl = remember(chapter, decor.sections) { blocks(chapter, decor.sections) }
    Column(modifier) {
        bl.forEach { b ->
            when (b) {
                is Block.Heading -> Text(
                    b.text,
                    style = if (b.kind == "ptitle") MaterialTheme.typography.bodyMedium.copy(fontStyle = FontStyle.Italic, color = c.inkSoft)
                        else MaterialTheme.typography.titleMedium.copy(fontFamily = BibleyFonts.Fraunces),
                    textAlign = if (b.kind == "acr") TextAlign.Center else TextAlign.Start,
                    modifier = Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 6.dp),
                )
                is Block.Para -> {
                    val (text, starts) = remember(b, decor, c) { paragraph(b.verses, decor, c) }
                    ClickableText(text, style = body.copy(color = c.ink), modifier = Modifier.padding(vertical = 2.dp)) { off ->
                        starts.lastOrNull { it.first <= off }?.let { onVerse(it.second) }
                    }
                }
            }
        }
    }
}

/** One paragraph: superscript verse numbers, highlight fills, words of Jesus in red, the selected verse underlined. */
private fun paragraph(verses: List<Verse>, d: ChapterDecor, c: BibleyColors): Pair<AnnotatedString, List<Pair<Int, Int>>> {
    val starts = ArrayList<Pair<Int, Int>>()
    val s = buildAnnotatedString {
        verses.forEach { v ->
            starts += length to v.number
            val hl = d.highlights[v.number]
            val bg = if (d.reading == v.number) Playback.readingColor(c) else hl?.let { highlightColor(it, c) } ?: Color.Unspecified
            val sel = d.selected == v.number
            val label = v.range?.takeIf { it.last > it.first }?.let { "${it.first}\u2013${it.last}" } ?: v.number.toString()
            withStyle(SpanStyle(fontSize = 10.5.sp, baselineShift = BaselineShift(0.45f), color = c.gold.copy(alpha = 0.9f), fontWeight = FontWeight.SemiBold)) {
                append(label)
            }
            append("\u2009")
            val red = if (d.redOn) d.red(v.number) else null
            val spans: List<IntRange> = when {
                red == null -> emptyList()
                red.wholeVerse -> listOf(v.text.indices)
                d.isKjv -> ReaderExtras.redSpans(v.text, red) ?: emptyList()
                else -> emptyList()
            }
            val start = length
            withStyle(SpanStyle(background = bg, textDecoration = if (sel) androidx.compose.ui.text.style.TextDecoration.Underline else null)) {
                append(v.text)
            }
            spans.forEach { r -> addStyle(SpanStyle(color = c.redLetter), start + r.first, start + minOf(r.last + 1, v.text.length)) }
            v.headings.filter { it.offset > 0 }.forEach { h -> withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = 0.85.em)) { append("  ${h.text} ") } }
            append(" ")
            v.omittedAfter.forEach { o ->
                withStyle(SpanStyle(fontStyle = FontStyle.Italic, color = c.inkSoft, fontSize = 0.8.em)) { append("[${o.verse}] ${o.note} ") }
            }
        }
    }
    return s to starts
}
