package com.bibley.feature.notebook.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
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
import com.bibley.feature.notebook.data.Markdown
import com.bibley.feature.notebook.data.NOTEBOOK_COLORS
import com.bibley.feature.notebook.data.Notebook
import com.bibley.feature.notebook.data.NoteSource
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.StudyNote
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.Templates
import com.bibley.feature.notebook.data.notebookColor
import com.bibley.feature.notebook.openVerse
import kotlinx.coroutines.launch

/**
 * The Study Notebook (bibley-study-notebook.js): "Your study" navigation (All Notes, Pinned, Archive, Trash, notebooks,
 * tags), the note library (search, sort, templates, reorder) and the editor. On a phone one pane shows at a time and
 * navigation is a drawer; from 840 dp the library and editor sit side by side, like the web.
 */
@Composable
fun NotebookScreen(c0: NotebookController, nav: Navigator, platform: NotebookPlatform) {
    val c = Bibley.colors
    val s = c0.state
    NotebookBackHandler(enabled = c0.sheet != null || c0.drawer || c0.draft != null || c0.writings.post != null || c0.side != null || (c0.tab == "book")) {
        when {
            c0.writings.post != null -> c0.writings.closePost()
            c0.sheet != null -> c0.sheet = null
            c0.drawer -> c0.drawer = false
            c0.side != null -> c0.side = null
            c0.insertOpen -> c0.insertOpen = false
            c0.dictationOpen -> c0.dictationOpen = false
            c0.focus -> c0.focus = false
            c0.draft != null -> c0.closeEditor()
            else -> c0.select("all")
        }
    }
    BoxWithConstraints(Modifier.fillMaxSize().background(c.background)) {
        val mw = maxWidth
        val wide = mw >= 840.dp
        if (s == null) return@BoxWithConstraints
        if (wide) {
            Row(Modifier.fillMaxSize()) {
                if (!c0.focus) {
                    if (mw >= 1200.dp) { Box(Modifier.width(260.dp).fillMaxHeight()) { Sidebar(c0, s, nav) }; VerticalDivider(color = c.border) }
                    Box(Modifier.width(380.dp).fillMaxHeight()) { if (c0.tab == "book") BookPane(c0, nav, showMenu = mw < 1200.dp) else LibraryPane(c0, s, nav, showMenu = mw < 1200.dp, platform = platform) }
                    VerticalDivider(color = c.border)
                }
                Box(Modifier.weight(1f).fillMaxHeight()) {
                    val d = c0.draft
                    if (d != null) NoteEditorPane(c0, s, d, nav, platform, wide = true) else EditorEmpty(c0)
                }
            }
        } else {
            val d = c0.draft
            if (d != null) NoteEditorPane(c0, s, d, nav, platform, wide = false) else if (c0.tab == "book") BookPane(c0, nav, showMenu = true) else LibraryPane(c0, s, nav, showMenu = true, platform = platform)
        }
        if (c0.drawer) Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = .38f)).clickable(interactionSource = null, indication = null) { c0.drawer = false }) {
            Box(Modifier.width(300.dp).fillMaxHeight().background(c.background).clickable(interactionSource = null, indication = null) {}) { Sidebar(c0, s, nav) }
        }
        NbSheets(c0, s, nav, platform)
        ToolSheets(c0, s, nav, platform)
        BookSheets(c0, nav, platform)
        PostSheet(c0.writings, onOpenWriting = { id -> c0.writings.closePost(); nav.open(com.bibley.feature.notebook.NotebookRoutes.WRITINGS, mapOf(com.bibley.feature.notebook.NotebookRoutes.ARG_WRITING to id)) },
            onSignIn = { c0.writings.closePost(); nav.open(Routes.web("account")) }, platform = platform)
        c0.confirm?.let { q ->
            BibleyDialog(q.title, q.message, confirmLabel = q.ok, danger = q.danger,
                onConfirm = { c0.confirm = null; c0.scope.launch { q.action() } }, onDismiss = { c0.confirm = null })
        }
        NoticeBar(c0.notice ?: c0.writings.notice, Modifier.align(Alignment.BottomCenter))
    }
}

/** "Your study": the web's drawSide(). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Sidebar(c0: NotebookController, s: NotebookState, nav: Navigator) {
    val c = Bibley.colors
    val live = s.notes.filter { !it.trash && !it.archive }
    val counts = live.groupingBy { it.notebook }.eachCount()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 24.dp)) {
        Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 14.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Your study", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            if (c0.drawer) IconBtn(BibleyIcons.Close, "Close navigation", { c0.drawer = false })
        }
        NavRow(BibleyIcons.Book, "All Notes", live.size, c0.nb == "all" && c0.tag == null) { c0.select("all") }
        NavRow(NotesIcons.Pin, "Pinned", live.count { it.pinned }, c0.nb == "pinned" && c0.tag == null) { c0.select("pinned") }
        NavRow(NotesIcons.Marker, "Highlights & Bookmarks", null, false) { c0.drawer = false; nav.open(Routes.MY_BIBLE) }
        NavRow(NotesIcons.Archive, "Archive", s.notes.count { it.archive && !it.trash }, c0.nb == "archive" && c0.tag == null) { c0.select("archive") }
        NavRow(NotesIcons.Trash, "Trash", s.notes.count { it.trash }, c0.nb == "trash" && c0.tag == null) { c0.select("trash") }
        SideSection("Notebooks", "New notebook") { c0.sheet = NbSheet.NotebookForm(null) }
        s.notebooks.forEach { b -> NotebookRow(b, counts[b.id] ?: 0, c0.nb == b.id && c0.tag == null, onClick = { c0.select(b.id) }, onEdit = { c0.sheet = NbSheet.NotebookForm(b.id) }) }
        SideSection("Books", "New book") { c0.sheet = NbSheet.BookForm(null) }
        if (c0.bookList.isEmpty()) NavRow(NotesIcons.BookOpen, "New book", null, false, sub = "Write a book chapter by chapter") { c0.sheet = NbSheet.BookForm(null) }
        BookRows(c0)
        if (s.virtual.isNotEmpty()) {
            SideSection("From earlier versions", null, null)
            s.virtual.forEach { b -> NotebookRow(b, counts[b.id] ?: 0, c0.nb == b.id && c0.tag == null, onClick = { c0.select(b.id) }, onEdit = null) }
        }
        val tags = s.tags
        if (tags.isNotEmpty()) {
            SideSection("Tags", null, null)
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                tags.forEach { t -> Chip(t, c0.tag == t, { c0.selectTag(t) }, icon = NotesIcons.Tag) }
            }
        }
    }
}

@Composable
private fun NavRow(icon: androidx.compose.ui.graphics.vector.ImageVector, label: String, count: Int?, on: Boolean, sub: String? = null, onClick: () -> Unit) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 1.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.gold.copy(alpha = .14f) else Color.Transparent)
        .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).padding(horizontal = 10.dp, vertical = 10.dp).semantics { contentDescription = label },
        verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, tint = if (on) c.gold else c.inkSoft, modifier = Modifier.size(19.dp))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(label, style = MaterialTheme.typography.bodyMedium, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        if (count != null) Text(count.toString(), style = MaterialTheme.typography.labelSmall, color = c.inkSoft)
    }
}

@Composable
private fun NotebookRow(b: Notebook, count: Int, on: Boolean, onClick: () -> Unit, onEdit: (() -> Unit)?) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 1.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.gold.copy(alpha = .14f) else Color.Transparent)
        .clickable(role = Role.Button, onClickLabel = b.name, onClick = onClick).padding(start = 12.dp, end = 0.dp).semantics { contentDescription = b.name },
        verticalAlignment = Alignment.CenterVertically) {
        Dot(Color(notebookColor(b.color)), 10)
        Spacer(Modifier.width(13.dp))
        Text(b.name, style = MaterialTheme.typography.bodyMedium, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1, overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).padding(vertical = 10.dp))
        Text(count.toString(), style = MaterialTheme.typography.labelSmall, color = c.inkSoft, modifier = Modifier.padding(horizontal = 8.dp))
        if (onEdit != null) IconBtn(BibleyIcons.More, "Notebook options for ${b.name}", onEdit) else Spacer(Modifier.width(10.dp))
    }
}

@Composable
private fun SideSection(title: String, addLabel: String?, onAdd: (() -> Unit)?) {
    Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 6.dp, top = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title.uppercase(), style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f).padding(vertical = 8.dp))
        if (onAdd != null && addLabel != null) IconBtn(NotesIcons.Plus, addLabel, onAdd)
    }
}

/** The note library: the web's drawList() + drawItems(). */
@Composable
private fun LibraryPane(c0: NotebookController, s: NotebookState, nav: Navigator, showMenu: Boolean, platform: NotebookPlatform) {
    val c = Bibley.colors
    val list = c0.items()
    val special = c0.nb == "trash" || c0.nb == "archive"
    val ownNb = s.notebooks.any { it.id == c0.nb }
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back to Bible reader", { nav.back() })
            Text("Notebook", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
            PillButton("Writings", { nav.open(com.bibley.feature.notebook.NotebookRoutes.WRITINGS) }, icon = NotesIcons.Pen)
            Spacer(Modifier.width(4.dp))
            if (showMenu) IconBtn(NotesIcons.Menu, "Navigation", { c0.drawer = true })
        }
        HorizontalDivider(color = c.border)
        LazyColumn(Modifier.weight(1f), contentPadding = ListPadding) {
            item {
                Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("NOTE LIBRARY", style = MaterialTheme.typography.labelSmall)
                        Text(c0.listTitle, style = MaterialTheme.typography.headlineSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    Text("${list.size} ${if (list.size == 1) "note" else "notes"}", style = MaterialTheme.typography.labelSmall)
                    if (ownNb) IconBtn(BibleyIcons.More, "Notebook options", { c0.sheet = NbSheet.NotebookForm(c0.nb) })
                }
                SearchField(c0.query, { c0.query = it }, "Search notes, tags, verses")
                when {
                    c0.nb == "trash" -> Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("Notes in Trash are deleted for good after ${StudyNotebookRepository.TRASH_DAYS} days.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                        Spacer(Modifier.width(8.dp))
                        PillButton("Empty Trash", { c0.askEmptyTrash() }, danger = true)
                    }
                    special -> {}
                    else -> Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        PillButton("New note", { c0.sheet = NbSheet.Templates() }, primary = true, icon = NotesIcons.Plus)
                        Spacer(Modifier.weight(1f))
                        val sortName = NotebookController.SORTS.firstOrNull { it.first == s.sort }?.second ?: "Recent"
                        PillButton("Sort: $sortName", { c0.sheet = NbSheet.Sort })
                    }
                }
                if (c0.tag != null) Row(Modifier.padding(horizontal = 16.dp, vertical = 2.dp)) { PillButton("Clear tag", { c0.clearTag() }) }
                if (!special) {
                    // the web's snbx-library-tools: Select notes / Import file, and the bulk bar while selecting
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        PillButton(if (c0.selecting) "Done selecting" else "Select notes", { c0.toggleSelecting() }, icon = NotesIcons.Select)
                        PillButton("Import file", { c0.importFile(platform) }, icon = NotesIcons.Import)
                    }
                    if (c0.selecting) Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp).semantics { contentDescription = "Selected notes" },
                        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        val n = c0.selected.size
                        Text("$n selected", style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                        val on = n > 0
                        PillButton("Move", { if (on) c0.sheet = NbSheet.Bulk("move") }, primary = on)
                        PillButton("Tag", { if (on) c0.sheet = NbSheet.Bulk("tag") }, primary = on)
                        PillButton("Trash", { if (on) c0.bulk("trash") }, danger = on)
                    }
                }
            }
            if (list.isEmpty()) item {
                val filtered = c0.query.isNotBlank() || c0.tag != null
                Empty(
                    when { filtered -> "No matching notes"; c0.nb == "pinned" -> "No pinned notes yet"; c0.nb == "trash" -> "Trash is empty"; c0.nb == "archive" -> "No archived notes"; else -> "Start your first note" },
                    when { filtered -> "Try a different search or clear your filters."; c0.nb == "pinned" -> "Pin a note from its More menu to find it here."; else -> "Start blank, or use a template for your study." },
                )
                if (filtered) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) { PillButton("Clear filters", { c0.query = ""; c0.clearTag() }) }
            }
            items(list, key = { it.id }) { n ->
                val pick = c0.selectable(n)
                NoteCard(n, s, c0.clock(), selected = c0.draft?.id == n.id, canReorder = c0.canReorder(n) && !c0.selecting,
                    onOpen = { if (pick) c0.toggleSelected(n.id) else c0.open(n) }, onRef = { r -> nav.openVerse(r) }, onReorder = { c0.sheet = NbSheet.Reorder(n) },
                    check = if (pick) (n.id in c0.selected) else null)
            }
        }
    }
}

/** One card (the web's card()). */
@Composable
private fun NoteCard(n: StudyNote, s: NotebookState, now: Long, selected: Boolean, canReorder: Boolean, onOpen: () -> Unit, onRef: (com.bibley.feature.notebook.data.Ref) -> Unit, onReorder: () -> Unit, check: Boolean? = null) {
    val c = Bibley.colors
    val book = s.notebook(n.notebook)
    BCard(Modifier.semantics { contentDescription = "Note: " + n.title.ifEmpty { "Untitled" } }.then(if (selected) Modifier.border(0.dp, Color.Transparent) else Modifier), onClick = onOpen,
        stripe = if (selected) c.gold else null) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Dot(Color(notebookColor(book?.color)))
            Spacer(Modifier.width(6.dp))
            Text(book?.name ?: "No notebook", style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            if (n.pinned) Icon(NotesIcons.Pin, "Pinned", tint = c.gold, modifier = Modifier.size(14.dp).padding(end = 2.dp))
            Text(fmtDate(n.updated, now), style = MaterialTheme.typography.labelSmall)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (check != null) Box(Modifier.padding(top = 4.dp, end = 10.dp).size(22.dp).clip(RoundedCornerShape(5.dp))
                .background(if (check) c.action else Color.Transparent).border(1.5.dp, if (check) c.action else c.inkSoft, RoundedCornerShape(5.dp))
                .semantics { contentDescription = (if (check) "Selected: " else "Select ") + n.title.ifEmpty { "Untitled" } }, contentAlignment = Alignment.Center) {
                if (check) Icon(NotesIcons.Check2, null, tint = c.background, modifier = Modifier.size(16.dp))
            }
            Text(n.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f).padding(top = 4.dp))
            if (canReorder) Box(Modifier.size(36.dp).clip(CircleShape).clickable(onClickLabel = "Reorder", onClick = onReorder).semantics { contentDescription = "Reorder ${n.title}" }, contentAlignment = Alignment.Center) {
                Text("\u283f", color = c.inkSoft, fontSize = 18.sp)
            }
        }
        val label = n.color?.takeIf { it.isNotEmpty() }
        if (label != null) Row(Modifier.padding(top = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Dot(Color(notebookColor(label))); Spacer(Modifier.width(5.dp)); Text(label, style = MaterialTheme.typography.labelSmall)
        }
        if (n.trash) { val d = StudyNotebookRepository.daysLeft(n, now); Text("$d ${if (d == 1) "day" else "days"} left in Trash", style = MaterialTheme.typography.labelSmall, color = c.danger, modifier = Modifier.padding(top = 3.dp)) }
        val snip = if (n.locked) "Passcode required" else Markdown.snippet(n.body).ifEmpty { n.verseText.take(140) }
        if (snip.isNotEmpty()) Text(snip, style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp, lineHeight = 20.sp), maxLines = 3, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 4.dp))
        if (n.refs.isNotEmpty() || n.tags.isNotEmpty()) Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            n.refs.take(3).forEach { r -> RefChip(r.label) { onRef(r) } }
            if (n.refs.size > 3) Text("+${n.refs.size - 3}", style = MaterialTheme.typography.labelSmall)
            n.tags.take(3).forEach { t -> Text("#$t", style = MaterialTheme.typography.labelSmall, color = c.inkSoft) }
        }
    }
}

@Composable
fun RefChip(label: String, onClick: () -> Unit) {
    val c = Bibley.colors
    Text(label, color = c.gold, fontFamily = BibleyFonts.SourceSerif, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, maxLines = 1,
        modifier = Modifier.clickable(onClickLabel = "Open $label", onClick = onClick).padding(vertical = 2.dp))
}

@Composable
private fun EditorEmpty(c0: NotebookController) {
    Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Icon(NotesIcons.Edit, null, tint = Bibley.colors.inkSoft, modifier = Modifier.size(28.dp))
        Spacer(Modifier.height(8.dp))
        Text("Open a note to keep writing", style = MaterialTheme.typography.titleMedium)
        Text("Choose a note from the list, or start a new one.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp, bottom = 12.dp))
        PillButton("New note", { c0.sheet = NbSheet.Templates() }, primary = true, icon = NotesIcons.Plus)
    }
}

/** Every overlay of the notebook (templates, notebook form, sort, note menu, colour label, move, restore, reorder). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun NbSheets(c0: NotebookController, s: NotebookState, nav: Navigator, platform: NotebookPlatform) {
    val c = Bibley.colors
    val close = { c0.sheet = null }
    when (val sh = c0.sheet) {
        null -> {}
        is NbSheet.Templates -> BibleySheet("Study templates", close) {
            if (sh.verse != null) Text(sh.verse.ref, style = MaterialTheme.typography.labelMedium, color = c.gold, modifier = Modifier.padding(horizontal = 20.dp))
            Text("Start with a structure, or choose Blank.", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
            Templates.all("").forEach { t -> LinkRow(if (t.id == "blank") NotesIcons.Edit else BibleyIcons.Notes, t.name, t.description) { c0.startTemplate(t.id, sh.verse) } }
        }
        is NbSheet.NotebookForm -> NotebookForm(c0, s, sh.id, platform)
        NbSheet.Sort -> BibleySheet("Sort notes", close) {
            NotebookController.SORTS.forEach { (k, l) ->
                Row(Modifier.fillMaxWidth().clickable { c0.setSort(k) }.padding(horizontal = 20.dp, vertical = 13.dp).semantics { contentDescription = "Sort by $l" }, verticalAlignment = Alignment.CenterVertically) {
                    Text(l, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    if (s.sort == k) Icon(NotesIcons.Tick, "Selected", tint = c.gold, modifier = Modifier.size(18.dp))
                }
            }
        }
        NbSheet.NoteMenu -> NoteMenuSheet(c0, s, nav, platform)
        NbSheet.ColorLabel -> BibleySheet("Color label", close) {
            FlowRow(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                PillButton("No label", { c0.setLabel("") })
                NOTEBOOK_COLORS.forEach { (k, v) -> Chip(k.replaceFirstChar { it.uppercase() }, false, { c0.setLabel(k) }, dot = Color(v)) }
            }
        }
        NbSheet.MoveTo -> BibleySheet("Move to notebook", close) {
            val cur = c0.draft?.notebook
            (s.notebooks.map { it.id to it.name } + ("" to "No notebook")).forEach { (id, nm) ->
                Row(Modifier.fillMaxWidth().clickable { c0.moveTo(id) }.padding(horizontal = 20.dp, vertical = 12.dp).semantics { contentDescription = "Move to $nm" }, verticalAlignment = Alignment.CenterVertically) {
                    Dot(Color(notebookColor(s.notebook(id)?.color)), 10); Spacer(Modifier.width(12.dp))
                    Text(nm, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    if (id == cur) Icon(NotesIcons.Tick, "Selected", tint = c.gold, modifier = Modifier.size(18.dp))
                }
            }
        }
        is NbSheet.Restore -> BibleySheet(if (sh.note.trash) "Restore from Trash" else "Restore from Archive", close) {
            Column(Modifier.padding(horizontal = 20.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(sh.note.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.bodyMedium)
                if (sh.note.trash) { val d = StudyNotebookRepository.daysLeft(sh.note, c0.clock()); Text("$d ${if (d == 1) "day" else "days"} left before it is deleted for good.", style = MaterialTheme.typography.bodySmall) }
                PillButton("Restore note", { c0.restore(sh.note) }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
                if (sh.note.trash) PillButton("Delete forever", { c0.deleteForever(sh.note) }, danger = true, small = false, modifier = Modifier.fillMaxWidth())
            }
        }
        is NbSheet.Reorder -> BibleySheet("Reorder note", close) {
            val list = c0.items().filter { c0.canReorder(it) }
            val at = list.indexOfFirst { it.id == sh.note.id }
            Row(Modifier.padding(horizontal = 20.dp, vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (at > 0) PillButton("Move up", { c0.reorder(sh.note, -1) })
                if (at in 0 until list.size - 1) PillButton("Move down", { c0.reorder(sh.note, 1) })
            }
        }
        else -> {}
    }
}

/** New notebook / Notebook (the web's editBook()). */
@Composable
private fun NotebookForm(c0: NotebookController, s: NotebookState, id: String?, platform: NotebookPlatform) {
    val c = Bibley.colors
    val book = id?.let { i -> s.notebooks.firstOrNull { it.id == i } }
    var name by remember(id) { mutableStateOf(book?.name ?: "") }
    var color by remember(id) { mutableStateOf(book?.color ?: c0.nextColor()) }
    BibleySheet(if (book != null) "Notebook" else "New notebook", { c0.sheet = null }) {
        Column(Modifier.padding(horizontal = 20.dp, vertical = 6.dp)) {
            Text("Name", style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(4.dp))
            InputField(name, { if (it.length <= 40) name = it }, "Notebook name", "e.g. Romans study, Youth group")
            Spacer(Modifier.height(12.dp))
            Text("Colour", style = MaterialTheme.typography.labelMedium)
            Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                NOTEBOOK_COLORS.forEach { (k, v) ->
                    Box(Modifier.size(30.dp).clip(CircleShape).background(Color(v)).border(2.dp, if (k == color) c.ink else Color.Transparent, CircleShape)
                        .clickable(role = Role.RadioButton) { color = k }.semantics { contentDescription = k })
                }
            }
            PillButton(if (book != null) "Save" else "Create notebook", { c0.saveNotebook(id, name, color) }, primary = name.isNotBlank(), small = false, modifier = Modifier.fillMaxWidth())
            if (book != null) {
                val n = s.notes.count { it.notebook == book.id && !it.trash && !it.locked }
                Text("This notebook \u00b7 $n note${if (n == 1) "" else "s"}", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(top = 16.dp, bottom = 8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PillButton("Share as text", { if (n > 0) platform.share(book.name, c0.notebookText(book.id)) else c0.say("This notebook is empty") }, icon = NotesIcons.Share)
                    PillButton("Copy all", { if (n > 0) { platform.copy(c0.notebookText(book.id)); c0.say("Copied") } else c0.say("This notebook is empty") }, icon = NotesIcons.Copy)
                }
                Spacer(Modifier.height(8.dp))
                PillButton("Delete", { c0.askDeleteNotebook(book.id) }, danger = true, icon = NotesIcons.Trash)
            }
        }
    }
}
