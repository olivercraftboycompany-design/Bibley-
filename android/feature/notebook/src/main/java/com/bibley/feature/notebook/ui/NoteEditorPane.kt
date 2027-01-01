package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notebook.data.Markdown
import com.bibley.feature.notebook.data.NoteLinks
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.Refs
import com.bibley.feature.notebook.data.Templates
import com.bibley.feature.notebook.data.notebookColor
import com.bibley.feature.notebook.openVerse
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/** The editor (the web's drawEditor): actions, formatting bar, title, notebook, body (Write / Split / Preview), linked verses, "Linked from", tags, word count. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NoteEditorPane(c0: NotebookController, s: NotebookState, d: NoteDraft, nav: Navigator, platform: NotebookPlatform, wide: Boolean) {
    val c = Bibley.colors
    val imp = d.imported
    val latest = remember { arrayOf(s) }.also { it[0] = s }
    LaunchedEffect(d, d.title.text, d.body.text, d.tags, d.notebook, d.pinned) {
        if (imp != null) return@LaunchedEffect
        d.markIfChanged()
        if (!d.dirty) return@LaunchedEffect
        d.saved = false
        delay(650)
        d.commit(latest[0])
    }
    DisposableEffect(d) { onDispose { NotebookSaveScope.launch { d.commit(latest[0]) } } }
    val mode = if (imp != null) "preview" else if (!wide && c0.mode == "split") "write" else c0.mode
    val openWeb: (String) -> Unit = nav::openWeb

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (!wide) {
                IconBtn(BibleyIcons.Back, "Back to notes", { c0.closeEditor() })
                Text("Notes", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.clickable { c0.closeEditor() })
            }
            Spacer(Modifier.weight(1f))
            if (imp == null) {
                val modes = if (wide) listOf("write" to "Write", "split" to "Split", "preview" to "Preview") else listOf("write" to "Write", "preview" to "Preview")
                Segmented(modes, mode, { c0.setEditorMode(it) }, Modifier.width(if (wide) 240.dp else 160.dp))
                IconBtn(NotesIcons.Share, "Post to Writings", { c0.post() })
            }
            IconBtn(NotesIcons.Pin, if (d.pinned) "Unpin note" else "Pin note", { c0.togglePin() }, on = d.pinned)
            IconBtn(BibleyIcons.More, "More actions", { c0.sheet = NbSheet.NoteMenu })
        }
        HorizontalDivider(color = c.border)
        if (imp == null && mode != "preview") FormatBar(d)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 14.dp)) {
            if (imp != null) {
                Text(d.title.text.ifEmpty { "Untitled" }, style = MaterialTheme.typography.headlineSmall)
                BCard(Modifier.padding(top = 10.dp)) {
                    Text("Imported from your earlier notes. The original is kept as it was.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp))
                    Spacer(Modifier.height(10.dp))
                    PillButton("Edit as study note", { c0.convert(imp) }, primary = true, icon = NotesIcons.Edit)
                }
                if (imp.verseText.isNotEmpty()) Column(Modifier.padding(top = 12.dp)) {
                    Text("\u201c" + imp.verseText + "\u201d", style = MaterialTheme.typography.bodyMedium.copy(fontStyle = FontStyle.Italic))
                    imp.ref0?.let { r -> RefChip(r.label + (imp.version?.let { " \u00b7 " + it.uppercase() } ?: "")) { nav.openVerse(r) } }
                }
            } else {
                Box {
                    if (d.title.text.isEmpty()) Text("Title", style = MaterialTheme.typography.headlineSmall, color = c.inkSoft.copy(alpha = .6f))
                    BasicTextField(d.title, { if (it.text.length <= 100) d.title = it }, textStyle = MaterialTheme.typography.headlineSmall.copy(color = c.ink),
                        cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Title" })
                }
            }
            Row(Modifier.padding(top = 8.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                if (imp == null) {
                    val book = s.notebook(d.notebook)
                    Chip(book?.name ?: "No notebook", false, { c0.sheet = NbSheet.MoveTo }, dot = Color(notebookColor(book?.color)))
                    Spacer(Modifier.width(10.dp))
                }
                val tplName = Templates.all("").firstOrNull { it.id == d.template && it.id != "blank" }?.name
                val created = d.created ?: imp?.created
                Text(listOfNotNull(tplName, if (d.id != null || created != null) fmtDate(created ?: c0.clock(), c0.clock()) else "New note").joinToString(" \u00b7 "),
                    style = MaterialTheme.typography.labelSmall)
            }
            val noteTitle: (String, String?) -> String? = { nid, label -> s.note(nid)?.title?.ifEmpty { "Untitled" } ?: label }
            val preview: @Composable () -> Unit = {
                if (d.body.text.isBlank()) Text("Nothing written yet", style = MaterialTheme.typography.bodySmall)
                MarkdownView(d.body.text, noteTitle = noteTitle,
                    onRef = { r -> c0.scope.launch { c0.commitNow(); nav.openVerse(r) } },
                    onNote = { nid -> c0.followLink(nid, s.note(nid)?.title ?: "", openWeb) },
                    onCheck = if (imp != null) null else { line -> val nb = Markdown.toggleCheck(d.body.text, line); d.body = d.body.copy(text = nb, selection = TextRange(nb.length)) })
            }
            when (mode) {
                "preview" -> preview()
                else -> {
                    Box(Modifier.fillMaxWidth().heightIn(min = 280.dp)) {
                        if (d.body.text.isEmpty()) Text("Write here. Verse references like John 3:16 become links.", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft.copy(alpha = .7f))
                        BasicTextField(d.body, { d.body = it }, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink, fontSize = 17.sp, lineHeight = 27.sp),
                            cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().heightIn(min = 280.dp).semantics { contentDescription = "Note" })
                    }
                    if (mode == "split") {
                        HorizontalDivider(Modifier.padding(vertical = 12.dp), color = c.border)
                        Text("PREVIEW", style = MaterialTheme.typography.labelSmall)
                        preview()
                    }
                }
            }
            // Linked verses (the web's linked())
            val refs = remember(d.title.text, d.body.text) { Refs.unique(listOfNotNull(imp?.ref0) + Refs.find(d.title.text + "\n" + d.body.text).map { it.ref }) }
            if (refs.isNotEmpty()) {
                Text("LINKED VERSES", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) { refs.take(12).forEach { r -> RefChip(r.label) { c0.scope.launch { c0.commitNow(); nav.openVerse(r) } } } }
            }
            if (imp == null) {
                // Linked from (the web's backlinks())
                Text("LINKED FROM", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                val id = d.id
                if (id == null) Text("Save this note to see which notes link to it.", style = MaterialTheme.typography.bodySmall)
                else {
                    val from = remember(s, id, d.title.text) { NoteLinks.backlinks(s, id, d.title.text.trim()) }
                    if (from.isEmpty()) Text("No notes link here yet. Type [[ in another note to link to this one.", style = MaterialTheme.typography.bodySmall)
                    from.forEach { b ->
                        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(6.dp)).clickable { c0.open(b.note, openWeb) }.padding(vertical = 6.dp).semantics { contentDescription = "Linked from " + b.note.title }) {
                            Text(b.note.title.ifEmpty { "Untitled" } + if (b.note.archive) " (archived)" else "", style = MaterialTheme.typography.bodyMedium)
                            Text(b.snippet, style = MaterialTheme.typography.bodySmall, maxLines = 2)
                        }
                    }
                }
                Text("Tags", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 18.dp, bottom = 4.dp))
                InputField(d.tags, { d.tags = it }, "Tags", "faith, prayer, youth group")
            }
        }
        HorizontalDivider(color = c.border)
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp)) {
            val t = d.body.text
            val w = Regex("[A-Za-z0-9\\u00c0-\\u024f']+").findAll(t).count()
            Text("$w word${if (w == 1) "" else "s"} \u00b7 ${t.length} character${if (t.length == 1) "" else "s"} \u00b7 ${maxOf(1, (w + 199) / 200)} min read",
                style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f), maxLines = 1)
            Text(when { imp != null -> "Read only"; d.saveError -> "Could not save"; d.id == null -> "Not saved yet"; !d.saved -> "Saving\u2026"; else -> "Saved on this device" },
                style = MaterialTheme.typography.labelSmall, color = if (d.saveError) c.danger else c.inkSoft)
        }
    }
}

/** The formatting bar: Markdown edits on the text, the same marks the web's toolbar writes. */
@Composable
private fun FormatBar(d: NoteDraft) {
    val c = Bibley.colors
    fun set(v: TextFieldValue) { d.body = v }
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).background(c.surface).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBtn(NotesIcons.Bold, "Bold", { set(MdEdit.wrap(d.body, "**")) })
        IconBtn(NotesIcons.Italic, "Italic", { set(MdEdit.wrap(d.body, "*")) })
        IconBtn(NotesIcons.Underline, "Underline", { set(MdEdit.wrapTag(d.body, "<u>", "</u>")) })
        IconBtn(NotesIcons.Strike, "Strikethrough", { set(MdEdit.wrap(d.body, "~~")) })
        IconBtn(NotesIcons.Heading, "Heading", { set(MdEdit.linePrefix(d.body, "## ")) })
        IconBtn(NotesIcons.Quote, "Blockquote", { set(MdEdit.linePrefix(d.body, "> ")) })
        IconBtn(NotesIcons.Callout, "Callout", { set(MdEdit.insert(d.body, "\n> [!NOTE] ")) })
        IconBtn(NotesIcons.Code, "Code block", { set(MdEdit.insert(d.body, "\n```\n\n```\n")) })
        IconBtn(NotesIcons.List, "Bullet list", { set(MdEdit.linePrefix(d.body, "- ")) })
        IconBtn(NotesIcons.Numbered, "Numbered list", { set(MdEdit.linePrefix(d.body, "1. ")) })
        IconBtn(NotesIcons.Checklist, "Checklist", { set(MdEdit.linePrefix(d.body, "- [ ] ")) })
        IconBtn(NotesIcons.Rule, "Divider", { set(MdEdit.insert(d.body, "\n---\n")) })
        IconBtn(NotesIcons.Link, "Link to a note", { set(MdEdit.insert(d.body, "[[")) })
        IconBtn(NotesIcons.Clock, "Insert date and time", { set(MdEdit.insert(d.body, DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date()))) })
    }
    HorizontalDivider(color = c.border)
}
