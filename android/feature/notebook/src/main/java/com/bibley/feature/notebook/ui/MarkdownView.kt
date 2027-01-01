package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.feature.notebook.data.Markdown

// MdEdit and MarkdownView started as copies of feature:notes' (a module can't depend on another feature).

/** Text edits on the Markdown source (kept as plain text, exactly like the web stores it). */
object MdEdit {
    fun wrap(v: TextFieldValue, mark: String): TextFieldValue {
        val s = minOf(v.selection.start, v.selection.end); val e = maxOf(v.selection.start, v.selection.end)
        val t = v.text
        if (s >= mark.length && t.startsWith(mark, s - mark.length) && t.startsWith(mark, e)) {
            val nt = t.removeRange(e, e + mark.length).removeRange(s - mark.length, s)
            return TextFieldValue(nt, TextRange(s - mark.length, e - mark.length))
        }
        val nt = t.substring(0, s) + mark + t.substring(s, e) + mark + t.substring(e)
        return TextFieldValue(nt, if (s == e) TextRange(s + mark.length) else TextRange(s + mark.length, e + mark.length))
    }

    fun linePrefix(v: TextFieldValue, prefix: String): TextFieldValue {
        val t = v.text
        val s = minOf(v.selection.start, v.selection.end); val e = maxOf(v.selection.start, v.selection.end)
        val ls = t.lastIndexOf('\n', (s - 1).coerceAtLeast(-1)).let { if (s == 0) 0 else it + 1 }
        val le = t.indexOf('\n', e).let { if (it < 0) t.length else it }
        val lines = t.substring(ls, le).split("\n")
        val all = lines.all { it.startsWith(prefix) }
        val strip = Regex("^(#{1,3} |- \\[[ xX]\\] |[-*] |> )")
        val out = lines.joinToString("\n") { if (all) it.removePrefix(prefix) else prefix + strip.replace(it, "") }
        val nt = t.substring(0, ls) + out + t.substring(le)
        return TextFieldValue(nt, TextRange(ls + out.length))
    }

    /** Wraps the selection in an open/close tag pair (<u>…</u>), or removes a pair around it. */
    fun wrapTag(v: TextFieldValue, open: String, close: String): TextFieldValue {
        val s = minOf(v.selection.start, v.selection.end); val e = maxOf(v.selection.start, v.selection.end)
        val t = v.text
        if (s >= open.length && t.startsWith(open, s - open.length) && t.startsWith(close, e)) {
            val nt = t.removeRange(e, e + close.length).removeRange(s - open.length, s)
            return TextFieldValue(nt, TextRange(s - open.length, e - open.length))
        }
        val nt = t.substring(0, s) + open + t.substring(s, e) + close + t.substring(e)
        return TextFieldValue(nt, if (s == e) TextRange(s + open.length) else TextRange(s + open.length, e + open.length))
    }

    fun insert(v: TextFieldValue, text: String): TextFieldValue {
        val s = minOf(v.selection.start, v.selection.end); val e = maxOf(v.selection.start, v.selection.end)
        val nt = v.text.substring(0, s) + text + v.text.substring(e)
        return TextFieldValue(nt, TextRange(s + text.length))
    }
}

/** Draws a note's Markdown (the web's Preview). */
@Composable
fun MarkdownView(
    body: String,
    noteTitle: (String, String?) -> String? = { _, l -> l },
    onRef: (com.bibley.feature.notebook.data.Ref) -> Unit = {},
    onNote: (String) -> Unit = {},
    onCheck: ((Int) -> Unit)? = null,
) {
    val c = Bibley.colors
    val blocks = remember(body) { Markdown.parse(body) }
    val base = MaterialTheme.typography.bodyMedium.copy(color = c.ink, fontSize = 17.sp, lineHeight = 27.sp)
    @Composable fun rich(t: String, style: androidx.compose.ui.text.TextStyle = base, mod: Modifier = Modifier) =
        Text(annotated(Markdown.inline(t, noteTitle), c, onRef, onNote), style = style, modifier = mod)
    Column(Modifier.fillMaxWidth()) {
        blocks.forEach { b ->
            when (b) {
                is Markdown.Heading -> rich(b.text, when (b.level) {
                    1 -> MaterialTheme.typography.headlineSmall; 2 -> MaterialTheme.typography.titleMedium.copy(fontSize = 19.sp); else -> MaterialTheme.typography.titleSmall.copy(fontSize = 16.sp)
                }, Modifier.padding(top = 10.dp, bottom = 4.dp))
                is Markdown.Para -> rich(b.text)
                Markdown.Gap -> Spacer(Modifier.height(10.dp))
                is Markdown.Bullet -> Row(Modifier.padding(start = (b.depth * 18).dp, top = 2.dp)) { Text("\u2022  ", style = base.copy(color = c.gold)); rich(b.text) }
                is Markdown.Numbered -> Row(Modifier.padding(start = (b.depth * 18).dp, top = 2.dp)) { Text("${b.n}.  ", style = base.copy(color = c.gold)); rich(b.text) }
                is Markdown.Check -> Row(Modifier.padding(start = (b.depth * 18).dp, top = 3.dp), verticalAlignment = Alignment.Top) {
                    Box(Modifier.padding(top = 4.dp).size(20.dp).clip(RoundedCornerShape(4.dp)).border(1.5.dp, if (b.done) c.gold else c.border, RoundedCornerShape(4.dp))
                        .background(if (b.done) c.action else Color.Transparent).then(if (onCheck != null) Modifier.clickable { onCheck(b.line) } else Modifier)
                        .semantics { contentDescription = (if (b.done) "Done: " else "To do: ") + b.text }, contentAlignment = Alignment.Center) {
                        if (b.done) Icon(NotesIcons.Tick, null, tint = c.onGold, modifier = Modifier.size(14.dp))
                    }
                    Spacer(Modifier.width(10.dp))
                    rich(b.text, if (b.done) base.copy(color = c.inkSoft, textDecoration = androidx.compose.ui.text.style.TextDecoration.LineThrough) else base)
                }
                is Markdown.Quote -> Row(Modifier.padding(vertical = 6.dp).fillMaxWidth()) {
                    Box(Modifier.width(3.dp).heightIn(min = 24.dp).background(c.gold).align(Alignment.CenterVertically))
                    Column(Modifier.padding(start = 12.dp)) {
                        b.lines.forEach { if (it.isBlank()) Spacer(Modifier.height(6.dp)) else rich(it, base.copy(fontStyle = FontStyle.Italic)) }
                        b.cites.forEach { rich("\u2014 $it", base.copy(fontSize = 14.sp, color = c.inkSoft)) }
                    }
                }
                is Markdown.Callout -> Column(Modifier.padding(vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.gold.copy(alpha = .10f))
                    .border(1.dp, c.gold.copy(alpha = .35f), RoundedCornerShape(10.dp)).padding(12.dp)) {
                    Text(b.label, style = MaterialTheme.typography.titleSmall.copy(color = c.gold))
                    b.lines.forEach { if (it.isBlank()) Spacer(Modifier.height(6.dp)) else rich(it) }
                }
                Markdown.Rule -> HorizontalDivider(Modifier.padding(vertical = 12.dp), color = c.border)
                is Markdown.Code -> Text(b.text, style = base.copy(fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace, fontSize = 14.sp, lineHeight = 20.sp),
                    modifier = Modifier.padding(vertical = 6.dp).fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.border.copy(alpha = .35f)).padding(10.dp))
                is Markdown.Table -> Column(Modifier.padding(vertical = 6.dp).fillMaxWidth().border(1.dp, c.border)) {
                    b.rows.forEachIndexed { i, row ->
                        Row(Modifier.fillMaxWidth().background(if (i == 0) c.border.copy(alpha = .3f) else Color.Transparent)) {
                            row.forEach { cell -> Box(Modifier.weight(1f).padding(8.dp)) { rich(cell, base.copy(fontSize = 14.sp, lineHeight = 20.sp, fontWeight = if (i == 0) FontWeight.SemiBold else FontWeight.Normal)) } }
                        }
                        if (i < b.rows.size - 1) HorizontalDivider(color = c.border)
                    }
                }
            }
        }
    }
}

/** `<color:k>` ink: the web's .snb-body [data-md-color] on light paper, bibley-markdown-editor.js COLORS on dark. */
internal fun inkColor(key: String, dark: Boolean): Color? {
    val light = mapOf("red" to 0xFFDE6269, "orange" to 0xFFBD7924, "green" to 0xFF318D63, "blue" to 0xFF3C84C4, "violet" to 0xFF9562CD)
    val v = if (dark) com.bibley.feature.notebook.data.RichText.COLORS.firstOrNull { it.first == key }?.second else light[key]
    return v?.let { Color(it) }
}

/**
 * `<font:k>`: the web loads each font from Google Fonts; native draws Fraunces (bundled with Bibley) and the nearest
 * system family for the rest (serif, or cursive for the handwriting fonts), so the note keeps its look offline.
 */
internal fun noteFont(key: String): androidx.compose.ui.text.font.FontFamily? = when {
    com.bibley.feature.notebook.data.RichText.FONTS.none { it.first == key } -> null
    key == "fraunces" -> com.bibley.core.ui.BibleyFonts.Fraunces
    com.bibley.feature.notebook.data.RichText.fontKind(key) == "script" -> androidx.compose.ui.text.font.FontFamily.Cursive
    else -> androidx.compose.ui.text.font.FontFamily.Serif
}

private val HL_BG = mapOf("yellow" to 0x66E9CF7AL, "green" to 0x669FCFAEL, "blue" to 0x669DBDE6L, "pink" to 0x66E3A9C3L, "purple" to 0x66B9ADDFL, "orange" to 0x66F8B878L, "gold" to 0x66E9C46FL)

private fun annotated(spans: List<Markdown.Span>, c: com.bibley.core.ui.BibleyColors, onRef: (com.bibley.feature.notebook.data.Ref) -> Unit, onNote: (String) -> Unit) =
    androidx.compose.ui.text.buildAnnotatedString {
        for (s in spans) {
            val style = androidx.compose.ui.text.SpanStyle(
                fontWeight = if (s.bold) FontWeight.SemiBold else null,
                fontStyle = if (s.italic) FontStyle.Italic else null,
                textDecoration = when {
                    s.strike && s.underline -> androidx.compose.ui.text.style.TextDecoration.combine(listOf(androidx.compose.ui.text.style.TextDecoration.LineThrough, androidx.compose.ui.text.style.TextDecoration.Underline))
                    s.strike -> androidx.compose.ui.text.style.TextDecoration.LineThrough
                    s.underline || s.url != null -> androidx.compose.ui.text.style.TextDecoration.Underline
                    else -> null
                },
                background = s.highlight?.let { Color(HL_BG[it] ?: HL_BG.getValue("yellow")) } ?: Color.Unspecified,
                color = if (s.ref != null || s.noteId != null || s.url != null) c.gold else s.color?.let { inkColor(it, c.isDark) } ?: Color.Unspecified,
                fontSize = when (s.size) { "small" -> 0.84.em; "large" -> 1.24.em; "larger" -> 1.5.em; "huge" -> 1.75.em
                    else -> if (s.font != null && com.bibley.feature.notebook.data.RichText.fontKind(s.font) == "script") 1.18.em else androidx.compose.ui.unit.TextUnit.Unspecified },
                fontFamily = s.font?.let(::noteFont),
            )
            val ref = s.ref; val nid = s.noteId; val url = s.url
            when {
                ref != null -> withLink(androidx.compose.ui.text.LinkAnnotation.Clickable("ref:" + ref.label) { onRef(ref) }) { pushStyle(style); append(s.text); pop() }
                nid != null -> withLink(androidx.compose.ui.text.LinkAnnotation.Clickable("note:$nid") { onNote(nid) }) { pushStyle(style); append(s.text); pop() }
                url != null -> withLink(androidx.compose.ui.text.LinkAnnotation.Url(url)) { pushStyle(style); append(s.text); pop() }
                else -> { pushStyle(style); append(s.text); pop() }
            }
        }
    }
