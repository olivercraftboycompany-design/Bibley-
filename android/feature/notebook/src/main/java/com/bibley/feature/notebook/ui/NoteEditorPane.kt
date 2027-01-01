package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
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
import com.bibley.feature.notebook.data.NoteLinks
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.Refs
import com.bibley.feature.notebook.data.RichText
import com.bibley.feature.notebook.data.Templates
import com.bibley.feature.notebook.data.notebookColor
import com.bibley.feature.notebook.openVerse
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/** Paper backgrounds (the web's data-paper: clean, warm parchment, lined). */
private fun Modifier.paper(kind: String, dark: Boolean, line: Color): Modifier = when (kind) {
    "parchment" -> background(if (dark) Color(0xFF2A2419) else Color(0xFFF6EEDB))
    "lined" -> drawBehind {
        val step = 27.sp.toPx()
        var y = step + 14.dp.toPx()
        while (y < size.height) { drawLine(line.copy(alpha = .35f), Offset(0f, y), Offset(size.width, y), 1f); y += step }
    }
    else -> this
}

/**
 * The editor (the web's drawEditor): actions (Write / Split / Preview, Bible, Share, Dictate, Grammar, Post, Pin, Focus, More),
 * the formatting bar with Insert verse and the writing helpers, book page navigation, the live bar, title, notebook, body,
 * linked verses, "Linked from", tags and the word count. The Bible side view sits beside it when wide, over it on a phone.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NoteEditorPane(c0: NotebookController, s: NotebookState, d: NoteDraft, nav: Navigator, platform: NotebookPlatform, wide: Boolean) {
    val c = Bibley.colors
    val imp = d.imported
    val book = d.bookId?.let { id -> c0.bookList.firstOrNull { it.id == id } }
    val latest = remember { arrayOf(s) }.also { it[0] = s }
    LaunchedEffect(d, d.title.text, d.body.text, d.tags, d.notebook, d.pinned, d.chapter) {
        if (imp != null) return@LaunchedEffect
        d.markIfChanged()
        if (!d.dirty) return@LaunchedEffect
        d.saved = false
        delay(650)
        d.commit(latest[0])
    }
    DisposableEffect(d) { onDispose { NotebookSaveScope.launch { d.commit(latest[0]) } } }
    val mode = if (imp != null) "preview" else if (!wide && c0.mode == "split") "write" else c0.mode
    val prefs = rememberWritePrefs(c0)

    Row(Modifier.fillMaxSize()) {
        Box(Modifier.weight(1f).fillMaxHeight()) {
            Column(Modifier.fillMaxSize()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (c0.focus) PillButton("Exit focus", { c0.focus = false }, icon = NotesIcons.Focus)
                    else if (!wide) {
                        // the back label keeps its own width (a book title is capped), the tools scroll in what is left
                        IconBtn(BibleyIcons.Back, if (book != null) "Back to book" else "Back to notes", { c0.closeEditor() })
                        Text(if (book != null) book.displayTitle else "Notes", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, maxLines = 1,
                            softWrap = false, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                            modifier = Modifier.widthIn(max = 120.dp).clickable { c0.closeEditor() }.padding(end = 4.dp))
                    }
                    Box(Modifier.weight(1f), contentAlignment = Alignment.CenterEnd) {
                    Row(Modifier.horizontalScroll(rememberScrollState()), verticalAlignment = Alignment.CenterVertically) {
                        if (imp == null) {
                            val modes = if (wide) listOf("write" to "Write", "split" to "Split", "preview" to "Preview") else listOf("write" to "Write", "preview" to "Preview")
                            Segmented(modes, mode, { c0.setEditorMode(it) }, Modifier.width(if (wide) 240.dp else 150.dp))
                        }
                        IconBtn(NotesIcons.BookOpen, "Bible", { c0.toggleBible() }, on = c0.side != null)
                        if (imp == null && book == null && !d.locked) IconBtn(NotesIcons.People, if (d.sharedId != null) "Shared: add people" else "Share with friends", { c0.sheet = NbSheet.ShareLive }, on = d.sharedId != null)
                        if (imp == null) IconBtn(NotesIcons.Mic, "Dictate", { c0.dictationOpen = !c0.dictationOpen }, on = c0.dictationOpen)
                        if (imp == null && wide) IconBtn(NotesIcons.Spark, "Check spelling and grammar", { c0.sheet = NbSheet.Grammar })
                        if (imp == null && !d.locked && wide) IconBtn(NotesIcons.Share, "Post to Writings", { c0.post() })
                        // As on the website: on a phone, Pin, Grammar and Post to Writings are in the \u22ee menu.
                        if (book == null && wide) IconBtn(NotesIcons.Pin, if (d.pinned) "Unpin note" else "Pin note", { c0.togglePin() }, on = d.pinned)
                        IconBtn(BibleyIcons.More, "More actions", { c0.sheet = if (book != null) NbSheet.BookMenu(book.id) else NbSheet.NoteMenu })
                    }
                    }
                }
                HorizontalDivider(color = c.border)
                if (imp == null && mode != "preview" && !c0.focus) FormatBar(c0, d, prefs)
                if (c0.insertOpen && imp == null) InsertVersePanel(c0, s.insTr)
                if (book != null) { PageNav(c0, book, d.id); HorizontalDivider(color = c.border) }
                if (c0.live != null && book == null && imp == null) LiveBar(c0, d.body.text)
                if (c0.dictationOpen && imp == null) DictationPanel(c0)
                Column(Modifier.weight(1f).paper(s.paper, c.isDark, c.border).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 14.dp)) {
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
                        if (book != null) Box(Modifier.padding(bottom = 6.dp)) {
                            if (d.chapter.isEmpty()) Text("Chapter title (starts a new chapter here)", style = MaterialTheme.typography.labelLarge, color = c.inkSoft.copy(alpha = .6f))
                            BasicTextField(d.chapter, { if (it.length <= 100) d.chapter = it }, textStyle = MaterialTheme.typography.labelLarge.copy(color = c.gold), singleLine = true,
                                cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Chapter title" })
                        }
                        Box {
                            if (d.title.text.isEmpty()) Text(if (book != null) "Page title" else "Title", style = MaterialTheme.typography.headlineSmall, color = c.inkSoft.copy(alpha = .6f))
                            BasicTextField(d.title, { if (it.text.length <= 100) { d.title = it; c0.onEdit() } }, textStyle = MaterialTheme.typography.headlineSmall.copy(color = c.ink),
                                cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = if (book != null) "Page title" else "Title" })
                        }
                    }
                    Row(Modifier.padding(top = 8.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (book != null) {
                            Text(book.displayTitle, style = MaterialTheme.typography.labelMedium, color = c.gold)
                            Spacer(Modifier.width(10.dp))
                            Text("Page ${book.pages.indexOfFirst { it.id == d.id } + 1} of ${book.pages.size}", style = MaterialTheme.typography.labelSmall)
                        } else {
                            if (imp == null) {
                                val nbk = s.notebook(d.notebook)
                                Chip(nbk?.name ?: "No notebook", false, { c0.sheet = NbSheet.MoveTo }, dot = Color(notebookColor(nbk?.color)))
                                Spacer(Modifier.width(10.dp))
                            }
                            if (d.locked) { Icon(NotesIcons.Lock, "Locked", tint = c.gold, modifier = Modifier.padding(end = 6.dp)); Spacer(Modifier.width(2.dp)) }
                            val tplName = Templates.all("").firstOrNull { it.id == d.template && it.id != "blank" }?.name
                            val created = d.created ?: imp?.created
                            Text(listOfNotNull(tplName, if (d.id != null || created != null) fmtDate(created ?: c0.clock(), c0.clock()) else "New note").joinToString(" \u00b7 "),
                                style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    val noteTitle: (String, String?) -> String? = { nid, label -> s.note(nid)?.title?.ifEmpty { "Untitled" } ?: label }
                    val preview: @Composable () -> Unit = {
                        if (d.body.text.isBlank()) Text("Nothing written yet", style = MaterialTheme.typography.bodySmall)
                        MarkdownView(d.body.text, noteTitle = noteTitle,
                            onRef = { r -> c0.sheet = NbSheet.VersePop(r) },
                            onNote = { nid -> c0.followLink(nid, s.note(nid)?.title ?: "") },
                            onCheck = if (imp != null) null else { line -> c0.toggleCheck(line) })
                    }
                    when (mode) {
                        "preview" -> preview()
                        else -> {
                            Box(Modifier.fillMaxWidth().heightIn(min = 280.dp)) {
                                if (d.body.text.isEmpty()) Text("Write here. Verse references like John 3:16 become links. Use Insert verse to add Scripture.", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft.copy(alpha = .7f))
                                BasicTextField(d.body, { d.body = it; c0.onEdit() }, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink, fontSize = 17.sp, lineHeight = 27.sp),
                                    cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().heightIn(min = 280.dp).semantics { contentDescription = "Note" })
                            }
                            if (mode == "split") {
                                HorizontalDivider(Modifier.padding(vertical = 12.dp), color = c.border)
                                Text("PREVIEW", style = MaterialTheme.typography.labelSmall)
                                preview()
                            }
                        }
                    }
                    val refs = remember(d.title.text, d.body.text) { Refs.unique(listOfNotNull(imp?.ref0) + Refs.find(d.title.text + "\n" + d.body.text).map { it.ref }) }
                    if (refs.isNotEmpty() && !c0.focus) {
                        Text("LINKED VERSES", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) { refs.take(12).forEach { r -> RefChip(r.label) { c0.sheet = NbSheet.VersePop(r) } } }
                    }
                    if (imp == null && book == null && !c0.focus) {
                        Text("LINKED FROM", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                        val id = d.id
                        if (id == null) Text("Save this note to see which notes link to it.", style = MaterialTheme.typography.bodySmall)
                        else {
                            val from = remember(s, id, d.title.text) { NoteLinks.backlinks(s, id, d.title.text.trim()) }
                            if (from.isEmpty()) Text("No notes link here yet. Type [[ in another note to link to this one.", style = MaterialTheme.typography.bodySmall)
                            from.forEach { b ->
                                Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { c0.open(b.note) }.padding(vertical = 6.dp).semantics { contentDescription = "Linked from " + b.note.title }) {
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
                Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    val t = d.body.text
                    val w = Regex("[A-Za-z0-9\\u00c0-\\u024f']+").findAll(t).count()
                    Text("$w word${if (w == 1) "" else "s"} \u00b7 ${t.length} character${if (t.length == 1) "" else "s"} \u00b7 ${maxOf(1, (w + 199) / 200)} min read",
                        style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f), maxLines = 1)
                    // The website saves by itself and has no Save button; the spec's Save sits with the save status.
                    if (d.saveError) PillButton("Retry save", { c0.scope.launch { d.commit(s) } })
                    else if (imp == null && !c0.focus) PillButton("Save", {
                        c0.scope.launch {
                            d.commit(latest[0])
                            c0.say(when { d.saveError -> "Could not save"; d.id == null -> "Write something first"; else -> "Saved" })
                        }
                    }, modifier = Modifier.padding(end = 10.dp))
                    Text(when {
                        imp != null -> "Read only"; d.saveError -> "Could not save"; d.id == null -> "Not saved yet"; !d.saved -> "Saving\u2026"
                        d.locked -> "Encrypted on this device"; else -> "Saved on this device"
                    }, style = MaterialTheme.typography.labelSmall, color = if (d.saveError) c.danger else c.inkSoft)
                }
            }
            if (c0.side != null && !wide) BibleSidePanel(c0, Modifier.fillMaxSize())
        }
        if (c0.side != null && wide) { VerticalDivider(color = c.border); BibleSidePanel(c0, Modifier.width(360.dp).fillMaxHeight()) }
    }
}

/** The formatting bar: Markdown edits on the text (the same marks the web's toolbar writes), Insert verse and the writing helpers. */
@Composable
private fun FormatBar(c0: NotebookController, d: NoteDraft, prefs: Pair<Boolean, Boolean>) {
    val c = Bibley.colors
    fun set(v: TextFieldValue) { d.body = v; c0.onEdit() }
    val inTable = remember(d.body.text, d.body.selection) { c0.caretInTable() }
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).background(c.surface).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        PillButton("Verse", { c0.insertOpen = !c0.insertOpen }, icon = NotesIcons.BookOpen)
        IconBtn(NotesIcons.Bold, "Bold", { set(MdEdit.wrap(d.body, "**")) })
        IconBtn(NotesIcons.Italic, "Italic", { set(MdEdit.wrap(d.body, "*")) })
        IconBtn(NotesIcons.Underline, "Underline", { set(MdEdit.wrapTag(d.body, "<u>", "</u>")) })
        IconBtn(NotesIcons.Strike, "Strikethrough", { set(MdEdit.wrap(d.body, "~~")) })
        IconBtn(NotesIcons.Marker, "Highlight text", { c0.sheet = NbSheet.Rich("mark") })
        IconBtn(NotesIcons.TextColor, "Text color", { c0.sheet = NbSheet.Rich("color") })
        IconBtn(NotesIcons.TextSize, "Text size", { c0.sheet = NbSheet.Rich("size") })
        IconBtn(NotesIcons.Font, "Font", { c0.sheet = NbSheet.Rich("font") })
        IconBtn(NotesIcons.Clear, "Clear formatting", { c0.rich { v, s, e -> RichText.clear(v, s, e) } })
        IconBtn(NotesIcons.Heading, "Heading", { set(MdEdit.linePrefix(d.body, "## ")) })
        IconBtn(NotesIcons.Quote, "Blockquote", { set(MdEdit.linePrefix(d.body, "> ")) })
        IconBtn(NotesIcons.Callout, "Callout", { set(MdEdit.insert(d.body, "\n> [!NOTE] ")) })
        IconBtn(NotesIcons.Code, "Code block", { set(MdEdit.insert(d.body, "\n```\n\n```\n")) })
        IconBtn(NotesIcons.List, "Bullet list", { set(MdEdit.linePrefix(d.body, "- ")) })
        IconBtn(NotesIcons.Numbered, "Numbered list", { set(MdEdit.linePrefix(d.body, "1. ")) })
        IconBtn(NotesIcons.Checklist, "Checklist", { set(MdEdit.linePrefix(d.body, "- [ ] ")) })
        IconBtn(NotesIcons.Indent, "Indent list item", { c0.rich { v, s, e -> RichText.indent(v, s, e, out = false) } })
        IconBtn(NotesIcons.Outdent, "Outdent list item", { c0.rich { v, s, e -> RichText.indent(v, s, e, out = true) } })
        IconBtn(NotesIcons.Rule, "Divider", { set(MdEdit.insert(d.body, "\n---\n")) })
        if (!d.isPage) IconBtn(NotesIcons.Link, "Link to a note", { set(MdEdit.insert(d.body, "[[")) })
        IconBtn(NotesIcons.Globe, "Insert link", { c0.sheet = NbSheet.Rich("link") })
        IconBtn(NotesIcons.Omega, "Insert symbol", { c0.sheet = NbSheet.Rich("symbols") })
        IconBtn(NotesIcons.Table, "Insert table", { c0.sheet = NbSheet.Rich("table") })
        if (inTable) {
            IconBtn(NotesIcons.RowAdd, "Add table row", { c0.rich { v, s, _ -> RichText.tableOp(v, s, "trow+") } })
            IconBtn(NotesIcons.RowDel, "Remove table row", { c0.rich { v, s, _ -> RichText.tableOp(v, s, "trow-") } })
            IconBtn(NotesIcons.ColAdd, "Add table column", { c0.rich { v, s, _ -> RichText.tableOp(v, s, "tcol+") } })
            IconBtn(NotesIcons.ColDel, "Remove table column", { c0.rich { v, s, _ -> RichText.tableOp(v, s, "tcol-") } })
        }
        IconBtn(NotesIcons.Clock, "Insert date and time", { set(MdEdit.insert(d.body, DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT).format(Date()))) })
        IconBtn(NotesIcons.Spark, "Grammar", { c0.sheet = NbSheet.Grammar })
        if (prefs.first) IconBtn(NotesIcons.Feedback, "Get feedback", { c0.sheet = NbSheet.Feedback })
        if (prefs.second) IconBtn(NotesIcons.Proverb, "Proverb maker", { c0.sheet = NbSheet.Proverb })
    }
    HorizontalDivider(color = c.border)
}
