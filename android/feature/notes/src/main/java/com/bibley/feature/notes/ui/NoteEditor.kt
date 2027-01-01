package com.bibley.feature.notes.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.Stable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notes.NotesRoutes
import com.bibley.feature.notes.WebLinks
import com.bibley.feature.notes.data.Markdown
import com.bibley.feature.notes.data.NotebookState
import com.bibley.feature.notes.data.StudyNote
import com.bibley.feature.notes.data.StudyNotebookRepository
import com.bibley.feature.notes.data.Templates
import com.bibley.feature.notes.data.VerseQuote
import com.bibley.feature.notes.data.notebookColor
import com.bibley.feature.notes.openVerse
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** Saves that must finish after the editor has left the screen (back, tab switch). */
internal object NotesSaveScope : CoroutineScope by CoroutineScope(SupervisorJob() + Dispatchers.Default)

/** The note being written. Saved like the web's commit(): an existing note only when something changed, a new one unless it has no title and no text of its own. */
@Stable
class NoteDraft(
    val repo: StudyNotebookRepository,
    var id: String?,
    notebook: String,
    title: String,
    body: String,
    tags: String,
    pinned: Boolean,
    val template: String,
    val created: Long?,
    val from: String?,
    private val templateBody: String,
) {
    var notebook by mutableStateOf(notebook)
    var title by mutableStateOf(TextFieldValue(title))
    var body by mutableStateOf(TextFieldValue(body, TextRange(body.length)))
    var tags by mutableStateOf(tags)
    var pinned by mutableStateOf(pinned)
    var saved by mutableStateOf(true)
    var saveError by mutableStateOf(false)
    /** Set by the first change. The autosave waits for it. */
    var dirty = false
    private val lock = Mutex()
    private val initial = signature()
    fun signature() = listOf(this.title.text, this.body.text, this.tags, this.notebook, this.pinned.toString()).joinToString("\u0000")
    fun markIfChanged() { if (!dirty && signature() != initial) dirty = true }

    fun tagList(): List<String> = tags.split(",").map { it.trim() }.filter { it.isNotEmpty() }

    /**
     * Writes the note if the web's commit() would. The write cannot be cancelled part way: the autosave is cancelled by
     * the next keystroke, and stopping between the store write and `id =` would save a new note a second time.
     */
    suspend fun commit(state: NotebookState?): String? = lock.withLock { withContext(NonCancellable) { write(state) } }

    private suspend fun write(state: NotebookState?): String? {
        markIfChanged()
        // a note that exists is written only after a change; a new one with a title is kept on leaving, as on the web
        // (the autosave only calls this once something changed)
        if (!dirty && id != null) { saved = true; return id }
        val t = title.text.trim()
        val b = body.text
        val existing = id?.let { state?.note(it) }
        if (id == null && t.isEmpty() && (b.isBlank() || b.trim() == templateBody.trim())) { saved = true; return null }
        if (id != null && existing != null && !repo.changed(existing, notebook, t, b, tagList(), pinned)) { saved = true; return id }
        try {
            if (notebook.isNotEmpty() && state != null && state.notebooks.none { it.id == notebook }) notebook = repo.ensureDefaultNotebook()
            id = repo.save(id, notebook, t, b, tagList(), pinned, template, created, from)
            saved = true; saveError = false
        } catch (e: Exception) {
            saveError = true; saved = false
        }
        return id
    }
}

@Composable
fun NoteEditorScreen(nav: Navigator, repo: StudyNotebookRepository, args: Map<String, String>, now: Long = System.currentTimeMillis()) {
    val state by repo.observe().collectAsState(initial = null)
    val s = state ?: return
    val id = args[NotesRoutes.ARG_ID]
    val note = id?.let { s.note(it) }
    if (id != null && note == null) {
        Column(Modifier.fillMaxSize()) {
            Row(Modifier.padding(4.dp), verticalAlignment = Alignment.CenterVertically) { IconBtn(BibleyIcons.Back, "Back to notes", { nav.back() }) }
            Empty("This note isn't here any more", "It may have been deleted on another device.")
        }
        return
    }
    if (note != null && note.imported) { ImportedNote(nav, s, note, now); return }
    if (note != null && note.needsWeb) {
        LaunchedEffect(note.id) { nav.back(); nav.openWeb(WebLinks.note(note.id)) }
        return
    }
    val draft = remember(id, args) {
        if (note != null) NoteDraft(repo, note.id, note.notebook, note.title, note.body, note.tags.joinToString(", "), note.pinned, note.template, note.created, null, "")
        else {
            val from = args[NotesRoutes.ARG_FROM]?.let { s.note(it) }
            val tplId = args[NotesRoutes.ARG_TEMPLATE] ?: "blank"
            val tpl = Templates.all(fmtToday(now)).firstOrNull { it.id == tplId } ?: Templates.all(fmtToday(now))[0]
            val verse = args[NotesRoutes.ARG_VERSE_REF]?.let { VerseQuote(it, args[NotesRoutes.ARG_VERSE_TEXT]) }
            val nb = args[NotesRoutes.ARG_NOTEBOOK]?.takeIf { a -> s.notebooks.any { it.id == a } } ?: s.notebooks.firstOrNull()?.id ?: "nb_main"
            if (from != null) NoteDraft(repo, null, nb, from.title, repo.convertBody(from), "", from.pinned, "blank", from.created.takeIf { it > 0 } ?: now, from.id, "")
            else {
                val title = if (tpl.id == "blank") verse?.ref ?: "" else tpl.name + " \u00b7 " + (verse?.ref ?: fmtDate(now, now))
                val body = tpl.body(verse) + if (tpl.id == "blank" && verse != null) (if (verse.text.isNullOrEmpty()) verse.ref else "> \"${verse.text}\" \u2014 ${verse.ref}") + "\n\n" else ""
                NoteDraft(repo, null, nb, title, body, "", false, tpl.id, null, null, tpl.body(null))
            }
        }
    }
    NoteEditor(nav, s, draft, note, now)
}

@Composable
private fun NoteEditor(nav: Navigator, s: NotebookState, d: NoteDraft, note: StudyNote?, now: Long) {
    val c = Bibley.colors
    var mode by rememberSaveable { mutableStateOf(if (note == null) "write" else s.mode) }
    var menu by remember { mutableStateOf(false) }
    var pickNb by remember { mutableStateOf(false) }
    var confirmTrash by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val latest = rememberUpdatedStateCompat(s)

    LaunchedEffect(d.title.text, d.body.text, d.tags, d.notebook, d.pinned) {
        d.markIfChanged()
        if (!d.dirty) return@LaunchedEffect
        d.saved = false
        delay(700)
        d.commit(latest())
    }
    DisposableEffect(d) { onDispose { NotesSaveScope.launch { d.commit(latest()) } } }

    fun leaveThen(block: () -> Unit) { scope.launch { d.commit(latest()); block() } }

    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back to notes", { leaveThen { nav.back() } })
            Text("Notes", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft, modifier = Modifier.clickable { leaveThen { nav.back() } })
            Spacer(Modifier.weight(1f))
            Segmented(listOf("write" to "Write", "preview" to "Preview"), mode, { mode = it; scope.launch { d.repo.setMode(it) } }, Modifier.width(170.dp))
            IconBtn(NotesIcons.Pin, if (d.pinned) "Unpin note" else "Pin note", { d.pinned = !d.pinned }, on = d.pinned)
            IconBtn(BibleyIcons.More, "More actions", { menu = true })
        }
        HorizontalDivider(color = c.border)
        if (mode == "write") FormatBar(d)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 14.dp)) {
            Box {
                if (d.title.text.isEmpty()) Text("Title", style = MaterialTheme.typography.headlineSmall, color = c.inkSoft.copy(alpha = .6f))
                BasicTextField(d.title, { if (it.text.length <= 100) d.title = it }, singleLine = false,
                    textStyle = MaterialTheme.typography.headlineSmall.copy(color = c.ink), cursorBrush = SolidColor(c.gold),
                    modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Title" })
            }
            Row(Modifier.padding(top = 8.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                val nb = s.notebook(d.notebook)
                Chip(nb?.name ?: "No notebook", false, { pickNb = true }, dot = Color(notebookColor(nb?.color)))
                Spacer(Modifier.width(10.dp))
                val tplName = Templates.all("").firstOrNull { it.id == d.template && it.id != "blank" }?.name
                Text(listOfNotNull(tplName, if (d.created != null || note != null) fmtDate(note?.created ?: d.created ?: now, now) else "New note").joinToString(" \u00b7 "),
                    style = MaterialTheme.typography.labelSmall)
            }
            if (mode == "write") {
                Box(Modifier.fillMaxWidth().heightIn(min = 280.dp)) {
                    if (d.body.text.isEmpty()) Text("Write here. Verse references like John 3:16 become links.", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft.copy(alpha = .7f))
                    BasicTextField(d.body, { d.body = it }, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink, fontSize = 17.sp, lineHeight = 27.sp),
                        cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().heightIn(min = 280.dp).semantics { contentDescription = "Note" })
                }
            } else {
                if (d.body.text.isBlank()) Text("Nothing written yet. Switch to Write to start.", style = MaterialTheme.typography.bodySmall)
                MarkdownView(d.body.text,
                    noteTitle = { nid, label -> s.note(nid)?.title?.ifEmpty { "Untitled" } ?: label },
                    onRef = { r -> leaveThen { nav.openVerse(r) } },
                    onNote = { nid -> leaveThen { nav.open(NotesRoutes.NOTE, mapOf(NotesRoutes.ARG_ID to nid)) } },
                    onCheck = { line -> val nb = Markdown.toggleCheck(d.body.text, line); d.body = d.body.copy(text = nb, selection = TextRange(nb.length)) })
            }
            Spacer(Modifier.height(18.dp))
            Text("Tags", style = MaterialTheme.typography.labelMedium)
            Box(Modifier.fillMaxWidth().padding(top = 4.dp).clip(RoundedCornerShape(10.dp)).border(1.dp, c.border, RoundedCornerShape(10.dp)).background(c.surface).padding(12.dp)) {
                if (d.tags.isEmpty()) Text("faith, prayer, youth group", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft.copy(alpha = .7f))
                BasicTextField(d.tags, { d.tags = it }, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink),
                    cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "Tags" })
            }
        }
        HorizontalDivider(color = c.border)
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp)) {
            val w = Markdown.words(d.body.text)
            Text("$w ${if (w == 1) "word" else "words"}", style = MaterialTheme.typography.labelSmall, modifier = Modifier.weight(1f))
            Text(when { d.saveError -> "Could not save"; d.id == null -> "Not saved yet"; !d.saved -> "Saving\u2026"; else -> "Saved on this device" },
                style = MaterialTheme.typography.labelSmall, color = if (d.saveError) c.danger else c.inkSoft)
        }
    }

    if (menu) BibleySheet("This note", { menu = false }) {
        LinkRow(NotesIcons.Pin, if (d.pinned) "Unpin note" else "Pin note") { d.pinned = !d.pinned; menu = false }
        LinkRow(NotesIcons.Open, "Open in the full notebook", "Dictation, sharing with friends, passcode, export, grammar") {
            menu = false
            leaveThen { val nid = d.id; nav.back(); nav.openWeb(if (nid != null) WebLinks.note(nid) else WebLinks.studyNotebook()) }
        }
        if (d.id != null) LinkRow(NotesIcons.Trash, "Move to Trash", "You can restore it from Trash") { menu = false; confirmTrash = true }
    }
    if (pickNb) NotebookPicker(s, d.notebook, onDismiss = { pickNb = false }, onPick = { d.notebook = it; pickNb = false }, repo = d.repo)
    if (confirmTrash) BibleyDialog("Move this note to Trash?", "You can restore it from Trash.", confirmLabel = "Move to Trash", danger = true,
        onConfirm = {
            confirmTrash = false
            scope.launch { d.commit(latest()); d.id?.let { d.repo.moveToTrash(it) }; nav.back() }
        }, onDismiss = { confirmTrash = false })
}

@Composable
private fun rememberUpdatedStateCompat(s: NotebookState): () -> NotebookState {
    val holder = remember { arrayOf(s) }
    holder[0] = s
    return { holder[0] }
}

/** Markdown shortcuts for the plain-text editor (the web toolbar's most used buttons). */
@Composable
private fun FormatBar(d: NoteDraft) {
    val c = Bibley.colors
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).background(c.surface).padding(horizontal = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        IconBtn(NotesIcons.Bold, "Bold", { d.body = MdEdit.wrap(d.body, "**") })
        IconBtn(NotesIcons.Italic, "Italic", { d.body = MdEdit.wrap(d.body, "*") })
        IconBtn(NotesIcons.Heading, "Heading", { d.body = MdEdit.linePrefix(d.body, "## ") })
        IconBtn(NotesIcons.List, "Bullet list", { d.body = MdEdit.linePrefix(d.body, "- ") })
        IconBtn(NotesIcons.Checklist, "Checklist", { d.body = MdEdit.linePrefix(d.body, "- [ ] ") })
        IconBtn(NotesIcons.Quote, "Quote", { d.body = MdEdit.linePrefix(d.body, "> ") })
        IconBtn(NotesIcons.Rule, "Divider", { d.body = MdEdit.insert(d.body, "\n---\n") })
    }
    HorizontalDivider(color = c.border)
}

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

    fun insert(v: TextFieldValue, text: String): TextFieldValue {
        val s = minOf(v.selection.start, v.selection.end); val e = maxOf(v.selection.start, v.selection.end)
        val nt = v.text.substring(0, s) + text + v.text.substring(e)
        return TextFieldValue(nt, TextRange(s + text.length))
    }
}

/** An imported note (verse notes, chapter notes, earlier notebook pages): read only, like the web, with "Edit as study note". */
@Composable
private fun ImportedNote(nav: Navigator, s: NotebookState, n: StudyNote, now: Long) {
    val c = Bibley.colors
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconBtn(BibleyIcons.Back, "Back to notes", { nav.back() })
            Text("Notes", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
        }
        HorizontalDivider(color = c.border)
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(20.dp)) {
            Text(n.title.ifEmpty { "Untitled" }, style = MaterialTheme.typography.headlineSmall)
            Text(s.notebookName(n.notebook) + " \u00b7 " + fmtDate(n.updated, now), style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(top = 4.dp))
            BCard(Modifier.padding(top = 12.dp)) {
                Text("Imported from your earlier notes. The original is kept as it was.", style = MaterialTheme.typography.bodySmall.copy(fontSize = 14.sp))
                Spacer(Modifier.height(10.dp))
                PillButton("Edit as study note", { nav.open(NotesRoutes.NOTE, mapOf(NotesRoutes.ARG_FROM to n.id)) }, primary = true, icon = NotesIcons.Edit)
            }
            if (n.verseText.isNotEmpty()) Column(Modifier.padding(top = 14.dp).fillMaxWidth().border(width = 0.dp, color = Color.Transparent).padding(start = 12.dp)) {
                Text("\u201c" + n.verseText + "\u201d", style = MaterialTheme.typography.bodyMedium.copy(fontStyle = FontStyle.Italic))
                n.ref0?.let { r -> Row(Modifier.padding(top = 4.dp)) { RefChip(r.label + (n.version?.let { " \u00b7 " + it.uppercase() } ?: "")) { nav.openVerse(r) } } }
            } else n.ref0?.let { r -> Row(Modifier.padding(top = 12.dp)) { RefChip("Go to " + r.label + " \u203a") { nav.openVerse(r) } } }
            Spacer(Modifier.height(12.dp))
            MarkdownView(n.body, onRef = { nav.openVerse(it) })
        }
    }
}

@Composable
fun TemplatePicker(verse: VerseQuote?, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    BibleySheet(if (verse != null) "New note on ${verse.ref}" else "New note", onDismiss) {
        Column(Modifier.heightIn(max = 520.dp).verticalScroll(rememberScrollState())) {
            Templates.all("").forEach { t -> LinkRow(if (t.id == "blank") NotesIcons.Edit else BibleyIcons.Notes, t.name, t.description) { onPick(t.id) } }
        }
    }
}

@Composable
private fun NotebookPicker(s: NotebookState, current: String, repo: StudyNotebookRepository, onDismiss: () -> Unit, onPick: (String) -> Unit) {
    val c = Bibley.colors
    var name by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    BibleySheet("Notebook", onDismiss) {
        Column(Modifier.heightIn(max = 520.dp).verticalScroll(rememberScrollState())) {
            (s.notebooks.map { it.id to it.name } + ("" to "No notebook")).forEach { (id, nm) ->
                Row(Modifier.fillMaxWidth().clickable { onPick(id) }.padding(horizontal = 20.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Dot(Color(notebookColor(s.notebook(id)?.color)), 10); Spacer(Modifier.width(12.dp))
                    Text(nm, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    if (id == current) Icon(NotesIcons.Tick, "Selected", tint = c.gold, modifier = Modifier.size(18.dp))
                }
            }
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).border(1.dp, c.border, RoundedCornerShape(10.dp)).padding(10.dp)) {
                    if (name.isEmpty()) Text("New notebook", style = MaterialTheme.typography.bodyMedium, color = c.inkSoft)
                    BasicTextField(name, { if (it.length <= 40) name = it }, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = c.ink),
                        cursorBrush = SolidColor(c.gold), modifier = Modifier.fillMaxWidth().semantics { contentDescription = "New notebook name" })
                }
                PillButton("Create", { scope.launch { repo.addNotebook(name)?.let(onPick) } }, primary = name.isNotBlank())
            }
        }
    }
}

/** Draws a note's Markdown (the web's Preview). */
@Composable
fun MarkdownView(
    body: String,
    noteTitle: (String, String?) -> String? = { _, l -> l },
    onRef: (com.bibley.feature.notes.data.Ref) -> Unit = {},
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

private val HL_BG = mapOf("yellow" to 0x66E9CF7AL, "green" to 0x669FCFAEL, "blue" to 0x669DBDE6L, "pink" to 0x66E3A9C3L, "purple" to 0x66B9ADDFL)

private fun annotated(spans: List<Markdown.Span>, c: com.bibley.core.ui.BibleyColors, onRef: (com.bibley.feature.notes.data.Ref) -> Unit, onNote: (String) -> Unit) =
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
                color = if (s.ref != null || s.noteId != null || s.url != null) c.gold else Color.Unspecified,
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
