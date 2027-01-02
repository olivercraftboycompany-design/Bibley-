package com.bibley.feature.notes.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.notes.NotesRoutes
import com.bibley.feature.notes.WebLinks
import com.bibley.feature.notes.data.HighlightColors
import com.bibley.feature.notes.data.Markdown
import com.bibley.feature.notes.data.MyBibleRepository
import com.bibley.feature.notes.data.MyBibleState
import com.bibley.feature.notes.data.NotebookState
import com.bibley.feature.notes.data.StudyNote
import com.bibley.feature.notes.data.StudyNotebookRepository
import com.bibley.feature.notes.data.VerseQuote
import com.bibley.feature.notes.data.filtered
import com.bibley.feature.notes.data.notebookColor
import com.bibley.feature.notes.openVerse
import kotlinx.coroutines.launch

/**
 * The Notes tab: the Study Notebook's notes (bibley-study-notebook.js), with its Highlights and Saved panes.
 * Locked and live-shared notes, books, dictation and exports open the web notebook.
 */
@Composable
fun NotesScreen(nav: Navigator, repo: StudyNotebookRepository, myBible: MyBibleRepository, now: Long = System.currentTimeMillis()) {
    val state by repo.observe().collectAsState(initial = null)
    val mb by myBible.observe().collectAsState(initial = null)
    var tab by rememberSaveable { mutableStateOf("notes") }
    var nb by rememberSaveable { mutableStateOf("all") }
    var q by rememberSaveable { mutableStateOf("") }
    var tag by rememberSaveable { mutableStateOf<String?>(null) }
    var picker by remember { mutableStateOf<VerseQuote?>(null) }
    var showPicker by remember { mutableStateOf(false) }
    var restore by remember { mutableStateOf<StudyNote?>(null) }
    var hlColor by rememberSaveable { mutableStateOf<String?>(null) }
    var legend by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val s = state

    val list = if (s == null) emptyList() else s.filtered(nb, q, tag)
    LazyColumn(Modifier.fillMaxSize(), contentPadding = ListPadding) {
        item {
            ScreenTitle("Notes", if (tab == "notes") "${list.size} ${if (list.size == 1) "note" else "notes"}" else null) {
                PillButton("New note", { picker = null; showPicker = true }, primary = true, icon = NotesIcons.Plus)
            }
            Segmented(listOf("notes" to "Notes", "hl" to "Highlights", "saved" to "Saved"), tab, { tab = it },
                Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp))
            SearchField(q, { q = it }, if (tab == "notes") "Search notes, tags or a verse" else "Search")
        }
        when (tab) {
            "notes" -> {
                if (s != null) item { NotebookChips(s, nb, tag, onNb = { nb = it; tag = null }, onTag = { tag = if (tag == it) null else it }) }
                if (s != null && list.isEmpty()) item {
                    when {
                        q.isNotEmpty() || tag != null -> Empty("No matching notes", "Try a different search or clear your filters.")
                        nb == "pinned" -> Empty("No pinned notes yet", "Pin a note from the editor to find it here.")
                        nb == "trash" -> Empty("Trash is empty")
                        nb == "archive" -> Empty("No archived notes")
                        else -> Empty("Start your first note", "Start blank, or use a template for your study, sermon or prayer notes.")
                    }
                }
                if (s != null) items(list, key = { it.id }) { n ->
                    NoteCard(n, s, now, onOpen = {
                        when {
                            n.trash || n.archive -> restore = n
                            n.needsWeb -> nav.openWeb(WebLinks.note(n.id))
                            else -> nav.open(NotesRoutes.NOTE, mapOf(NotesRoutes.ARG_ID to n.id))
                        }
                    }, onRef = { nav.openVerse(it) })
                }
                item { MoreInNotebook(nav, nb) }
            }
            "hl" -> if (mb != null) highlightsPane(this, mb!!, q, hlColor, { hlColor = it }, nav, onNote = { picker = it; showPicker = true }, onRename = { legend = true })
            else -> if (mb != null) savedPane(this, mb!!, q, now, nav)
        }
    }

    if (showPicker && s != null) TemplatePicker(verse = picker, onDismiss = { showPicker = false }) { tpl ->
        showPicker = false
        val args = buildMap {
            put(NotesRoutes.ARG_TEMPLATE, tpl)
            if (s.notebooks.any { it.id == nb }) put(NotesRoutes.ARG_NOTEBOOK, nb)
            picker?.let { put(NotesRoutes.ARG_VERSE_REF, it.ref); it.text?.let { t -> put(NotesRoutes.ARG_VERSE_TEXT, t) } }
        }
        nav.open(NotesRoutes.NOTE, args)
    }
    if (legend && mb != null) LegendSheet(mb!!, myBible, onDismiss = { legend = false }, onShow = { cl -> legend = false; tab = "hl"; hlColor = cl })
    restore?.let { n ->
        BibleyDialog(
            title = if (n.trash) "Restore this note?" else "Unarchive this note?",
            message = if (n.trash) "It's in Trash. Restore it to open and edit it again." else "It's archived. Move it back to your notes to edit it.",
            confirmLabel = "Restore",
            onConfirm = { restore = null; scope.launch { repo.restore(n.id) } },
            onDismiss = { restore = null },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NotebookChips(s: NotebookState, nb: String, tag: String?, onNb: (String) -> Unit, onTag: (String) -> Unit) {
    ChipRow {
        Chip("All notes", nb == "all", { onNb("all") })
        Chip("Pinned", nb == "pinned", { onNb("pinned") }, icon = NotesIcons.Pin)
        s.notebooks.forEach { b -> Chip(b.name, nb == b.id, { onNb(b.id) }, dot = Color(notebookColor(b.color))) }
        s.virtual.forEach { b -> Chip(b.name, nb == b.id, { onNb(b.id) }, dot = Color(notebookColor(b.color))) }
        if (s.notes.any { it.archive && !it.trash }) Chip("Archive", nb == "archive", { onNb("archive") })
        if (s.notes.any { it.trash }) Chip("Trash", nb == "trash", { onNb("trash") }, icon = NotesIcons.Trash)
    }
    val tags = s.tags
    if (tags.isNotEmpty()) ChipRow { tags.take(24).forEach { t -> Chip("#$t", tag == t, { onTag(t) }) } }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun NoteCard(n: StudyNote, s: NotebookState, now: Long, onOpen: () -> Unit, onRef: (com.bibley.feature.notes.data.Ref) -> Unit) {
    val c = Bibley.colors
    val nbk = s.notebook(n.notebook)
    BCard(onClick = onOpen) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                Dot(Color(notebookColor(nbk?.color)))
                Spacer(Modifier.width(6.dp))
                Text(nbk?.name ?: "No notebook", style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                if (n.pinned) { Spacer(Modifier.width(6.dp)); Icon(NotesIcons.Pin, "Pinned", tint = c.gold, modifier = Modifier.size(14.dp)) }
                if (n.shared) { Spacer(Modifier.width(6.dp)); Icon(NotesIcons.People, "Shared", tint = c.gold, modifier = Modifier.size(14.dp)) }
            }
            Text(fmtDate(n.updated, now), style = MaterialTheme.typography.labelSmall)
        }
        Spacer(Modifier.height(4.dp))
        Text(n.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (n.color != null) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 2.dp)) {
            Dot(Color(notebookColor(n.color))); Spacer(Modifier.width(5.dp)); Text(n.color, style = MaterialTheme.typography.labelSmall)
        }
        if (n.trash) Text("${daysLeft(n, now)} ${if (daysLeft(n, now) == 1) "day" else "days"} left in Trash", style = MaterialTheme.typography.labelSmall, color = c.danger)
        val snip = Markdown.snippet(n.body)
        when {
            n.locked -> Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 3.dp)) {
                Icon(NotesIcons.Lock, null, tint = c.inkSoft, modifier = Modifier.size(14.dp)); Spacer(Modifier.width(5.dp))
                Text("Passcode required", style = MaterialTheme.typography.bodySmall)
            }
            snip.isNotEmpty() -> Text(snip, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
            n.verseText.isNotEmpty() -> Text(n.verseText.take(140), style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, fontStyle = FontStyle.Italic), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 3.dp))
        }
        if (n.refs.isNotEmpty() || n.tags.isNotEmpty()) FlowRow(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            n.refs.take(3).forEach { r -> RefChip(r.label) { onRef(r) } }
            if (n.refs.size > 3) Text("+${n.refs.size - 3}", style = MaterialTheme.typography.labelSmall, modifier = Modifier.align(Alignment.CenterVertically))
            n.tags.take(3).forEach { t -> Text("#$t", style = MaterialTheme.typography.labelSmall, color = c.gold, modifier = Modifier.align(Alignment.CenterVertically)) }
        }
    }
}

private fun daysLeft(n: StudyNote, now: Long): Int {
    val at = (n.raw["trashedAt"] as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()?.toLong() ?: n.updated
    return maxOf(0, Math.ceil((at + 30 * 864e5 - now) / 864e5).toInt())
}

@Composable
fun RefChip(label: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Text(label, color = c.gold, fontFamily = BibleyFonts.SourceSerif, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.clickable(onClickLabel = "Open $label", onClick = onClick).padding(vertical = 2.dp))
}

@Composable
private fun MoreInNotebook(nav: Navigator, nb: String) {
    Spacer(Modifier.height(10.dp))
    SectionLabel("More in the Study Notebook")
    BCard {
        Column(Modifier.padding(vertical = 0.dp)) {
            LinkRow(BibleyIcons.Notes, "Full Study Notebook", "Books, locked notes, dictation, sharing and exports") {
                // feature:notebook (native); it opens on this notebook like the web did
                nav.open(Routes.NOTEBOOK, nb.takeUnless { it == "pinned" }?.let { mapOf("nb" to it) } ?: emptyMap())
            }
            LinkRow(BibleyIcons.Book, "Books", "Write a book chapter by chapter") { nav.openWeb(WebLinks.studyNotebook(tab = "book")) }
            LinkRow(NotesIcons.Pen, "Writings", "Post and read writings") { nav.open(Routes.WRITINGS) }
        }
    }
}

/** The notebook's Highlights pane: colour chips with the legend names, newest first, a note button on each. */
fun highlightsPane(
    scope: androidx.compose.foundation.lazy.LazyListScope, mb: MyBibleState, q: String, color: String?, onColor: (String?) -> Unit,
    nav: Navigator, onNote: (VerseQuote) -> Unit, onRename: () -> Unit,
) = with(scope) {
    val counts = mb.colorCounts
    item {
        ChipFlow {
            Chip("All colours", color == null, { onColor(null) })
            HighlightColors.ALL.forEach { cl -> Chip(mb.label(cl), color == cl, { onColor(if (color == cl) null else cl) }, dot = Color(HighlightColors.hex(cl)), count = counts[cl]) }
            Chip("Rename", false, onRename, icon = NotesIcons.Edit)
        }
        Text("Tap a verse in the reader, then pick a colour to highlight it.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 18.dp, vertical = 4.dp))
    }
    val list = mb.filtered("hl", color, q)
    if (list.isEmpty()) item { Empty(if (q.isNotEmpty()) "No highlights match." else "No highlights yet.") }
    items(list, key = { "hl:" + it.key }) { x ->
        BCard(onClick = { nav.openVerse(x.readerRef, x.verses) }, stripe = Color(HighlightColors.hex(x.color))) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                    Text(x.ref, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    Spacer(Modifier.width(6.dp)); Pill(mb.label(x.color!!))
                }
                IconBtn(NotesIcons.Edit, "Start a note on this verse", { onNote(VerseQuote(x.ref, x.text.ifEmpty { null })) })
            }
            if (x.text.isNotEmpty()) Text(x.text, style = MaterialTheme.typography.bodyMedium, maxLines = 4, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** The notebook's Saved pane: bookmarked verses, then bookmarked chapters. */
fun savedPane(scope: androidx.compose.foundation.lazy.LazyListScope, mb: MyBibleState, q: String, now: Long, nav: Navigator) = with(scope) {
    val ql = q.trim().lowercase()
    val verses = mb.items.filter { it.bookmarked && !it.chapterOnly && (ql.isEmpty() || (it.text + " " + it.ref).lowercase().contains(ql)) }.sortedByDescending { it.t }
    val chapters = mb.items.filter { it.chapterOnly && (ql.isEmpty() || it.ref.lowercase().contains(ql)) }
    item { SectionLabel("Bookmarked verses") }
    if (verses.isEmpty()) item { Text("No bookmarked verses yet.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 18.dp, vertical = 6.dp)) }
    items(verses, key = { "bv:" + it.key }) { x ->
        BCard(onClick = { nav.openVerse(x.readerRef, x.verses) }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(BibleyIcons.Bookmark, null, tint = Bibley.colors.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(6.dp))
                Text(x.ref, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                Text(fmtDate(x.t, now), style = MaterialTheme.typography.labelSmall)
            }
            if (x.text.isNotEmpty()) Text(x.text, style = MaterialTheme.typography.bodyMedium, maxLines = 4, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
        }
    }
    item { SectionLabel("Bookmarked chapters") }
    if (chapters.isEmpty()) item { Text("No bookmarked chapters yet.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 18.dp, vertical = 6.dp)) }
    items(chapters, key = { "bc:${it.b}:${it.c}" }) { x ->
        BCard(onClick = { nav.openVerse(x.readerRef) }) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(BibleyIcons.Bookmark, null, tint = Bibley.colors.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(8.dp))
                Text(x.ref, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                Icon(BibleyIcons.Chevron, null, tint = Bibley.colors.inkSoft, modifier = Modifier.size(16.dp))
            }
        }
    }
}
