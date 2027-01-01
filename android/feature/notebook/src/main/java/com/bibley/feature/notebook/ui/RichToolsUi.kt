package com.bibley.feature.notebook.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.border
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.RichText
import com.bibley.feature.notebook.data.notebookColor

/**
 * The format bar's pickers (the web's extraTool / sizeMenu / fontMenu modals): text colour, highlighter, text size, font,
 * symbols, link and table; and the library's Move / Tag for selected notes. Drawn with [BibleySheet].
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun RichToolSheet(c0: NotebookController, tool: String) {
    val c = Bibley.colors
    val close = { c0.sheet = null }
    fun apply(f: (String, Int, Int) -> RichText.Edit) { c0.sheet = null; c0.rich(f) }
    val body = c0.draft?.body
    when (tool) {
        "color" -> BibleySheet("Text color", close) {
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RichText.COLORS.forEach { (k, _) -> Chip(k.replaceFirstChar { it.uppercase() }, false, { apply { v, s, e -> RichText.color(v, s, e, k) } }, dot = inkColor(k, c.isDark)) }
            }
        }
        "mark" -> BibleySheet("Highlighter", close) {
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                RichText.HIGHLIGHTS.forEach { (k, v) -> Chip(k.replaceFirstChar { it.uppercase() }, false, { apply { t, s, e -> RichText.highlight(t, s, e, k) } }, dot = Color(v)) }
            }
        }
        "size" -> BibleySheet("Text size", close) {
            val now = body?.let { RichText.sizeAt(it.text, it.selection.min) } ?: "normal"
            RichText.SIZES.forEach { (k, l) ->
                val sz = when (k) { "small" -> 14.sp; "large" -> 21.sp; "huge" -> 27.sp; else -> 17.sp }
                MenuRow(l, now == k, { apply { v, s, e -> RichText.size(v, s, e, k) } }) { Text(l, fontFamily = BibleyFonts.SourceSerif, fontSize = sz, color = c.ink) }
            }
            Hint("Applies to the selected text, or to what you type next.")
        }
        "font" -> BibleySheet("Font", close) {
            val now = body?.let { RichText.fontAt(it.text, it.selection.min) } ?: "default"
            MenuRow("Default (Source Serif 4)", now == "default", { apply { v, s, e -> RichText.font(v, s, e, null) } }) {
                Text("Default", fontFamily = BibleyFonts.SourceSerif, fontSize = 17.sp, color = c.ink)
                Text("  Source Serif 4", style = MaterialTheme.typography.labelSmall)
            }
            RichText.FONTS.forEach { (k, name) ->
                MenuRow(name, now == k, { apply { v, s, e -> RichText.font(v, s, e, k) } }) {
                    Text(name, fontFamily = noteFont(k) ?: FontFamily.Serif, fontSize = if (RichText.fontKind(k) == "script") 20.sp else 17.sp, color = c.ink)
                }
            }
            Hint("Applies to the selected text, or to what you type next. On the web each font downloads the first time you use it; here Bibley shows the nearest font on this device.")
        }
        "symbols" -> BibleySheet("Insert symbol", close) {
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                RichText.SYMBOLS.forEach { x ->
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)).border(1.dp, c.border, RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button) { apply { v, s, e -> RichText.insert(v, s, e, x) } }.semantics { contentDescription = "Insert $x" },
                        contentAlignment = Alignment.Center) { Text(x, fontSize = 18.sp, color = c.ink) }
                }
            }
        }
        "link" -> BibleySheet("Insert link", close) {
            val picked = body?.let { RichText.stripInline(it.text.substring(it.selection.min.coerceIn(0, it.text.length), it.selection.max.coerceIn(0, it.text.length))).replace("\n", " ") } ?: ""
            var label by remember { mutableStateOf(picked.take(160)) }
            var url by remember { mutableStateOf("") }
            var err by remember { mutableStateOf<String?>(null) }
            Column(Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) {
                Text("Link text", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
                InputField(label, { if (it.length <= 160) label = it }, "Link text")
                Spacer(Modifier.height(10.dp))
                Text("Web or email URL", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
                InputField(url, { url = it; err = null }, "Web or email URL", "https://\u2026")
                err?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.danger, modifier = Modifier.padding(top = 4.dp)) }
                Spacer(Modifier.height(12.dp))
                PillButton("Insert link", {
                    when {
                        label.isBlank() -> err = "Add the link text."
                        RichText.safeLink(url) == null -> err = "Use an https, http or mailto link."
                        else -> apply { v, s, e -> RichText.link(v, s, e, label, url) }
                    }
                }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
            }
        }
        "table" -> BibleySheet("Insert table", close) {
            var cols by remember { mutableStateOf("3") }
            var rows by remember { mutableStateOf("2") }
            Column(Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) {
                Text("Columns", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
                InputField(cols, { if (it.length <= 2 && it.all(Char::isDigit)) cols = it }, "Columns", "1 to 8")
                Spacer(Modifier.height(10.dp))
                Text("Body rows", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
                InputField(rows, { if (it.length <= 2 && it.all(Char::isDigit)) rows = it }, "Body rows", "0 to 30")
                Spacer(Modifier.height(12.dp))
                val n = cols.toIntOrNull(); val r = rows.toIntOrNull()
                val ok = n != null && n in 1..8 && r != null && r in 0..30
                PillButton("Insert table", { if (ok) apply { v, s, e -> RichText.insertTable(v, s, e, n!!, r!!) } }, primary = ok, small = false, modifier = Modifier.fillMaxWidth())
            }
        }
        else -> {}
    }
}

@Composable
private fun MenuRow(label: String, on: Boolean, onClick: () -> Unit, sample: @Composable () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = 20.dp, vertical = 10.dp).semantics { contentDescription = label + if (on) ", selected" else "" },
        verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) { sample() }
        if (on) Icon(NotesIcons.Tick, null, tint = c.gold, modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun Hint(text: String) = Text(text, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))

/** Move / Tag for the selected notes (the web's bulkNotes form). */
@Composable
internal fun BulkSheet(c0: NotebookController, s: NotebookState, action: String) {
    val n = c0.selected.size
    if (action == "move") BibleySheet("Move selected notes", { c0.sheet = null }) {
        Text("$n ${if (n == 1) "note" else "notes"} selected", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
        (s.notebooks.map { it.id to it.name } + ("" to "No notebook")).forEach { (id, nm) ->
            Row(Modifier.fillMaxWidth().clickable { c0.bulk("move", id) }.padding(horizontal = 20.dp, vertical = 12.dp).semantics { contentDescription = "Move notes to $nm" }, verticalAlignment = Alignment.CenterVertically) {
                Dot(Color(notebookColor(s.notebook(id)?.color)), 10); Spacer(Modifier.width(12.dp))
                Text(nm, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            }
        }
    } else BibleySheet("Tag selected notes", { c0.sheet = null }) {
        var tags by remember { mutableStateOf("") }
        Column(Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) {
            Text("Add tags (comma-separated)", style = MaterialTheme.typography.labelMedium); Spacer(Modifier.height(4.dp))
            InputField(tags, { if (it.length <= 160) tags = it }, "Add tags", "faith, prayer")
            Spacer(Modifier.height(12.dp))
            PillButton("Add tags", { if (tags.isNotBlank()) c0.bulk("tag", tags) }, primary = tags.isNotBlank(), small = false, modifier = Modifier.fillMaxWidth())
        }
    }
}
