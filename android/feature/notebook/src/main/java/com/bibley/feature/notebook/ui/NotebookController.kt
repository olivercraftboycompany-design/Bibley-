package com.bibley.feature.notebook.ui

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.bibley.feature.notebook.data.Markdown
import com.bibley.feature.notebook.data.NOTEBOOK_COLORS
import com.bibley.feature.notebook.data.NoteSource
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.StudyNote
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.Templates
import com.bibley.feature.notebook.data.VerseQuote
import com.bibley.feature.notebook.data.filtered
import com.bibley.feature.notebook.data.p
import com.bibley.feature.notebook.writings.WritingsController
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Saves that must finish after the editor has left the screen (back, tab switch). */
internal object NotebookSaveScope : CoroutineScope by CoroutineScope(SupervisorJob() + Dispatchers.Default)

/** The note being written. Saved like the web's commit(): only when something changed, and never an untouched template. */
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
    /** An imported note: read only, with "Edit as study note". */
    val imported: StudyNote? = null,
) {
    var notebook by mutableStateOf(notebook)
    var title by mutableStateOf(TextFieldValue(title))
    var body by mutableStateOf(TextFieldValue(body, TextRange(body.length)))
    var tags by mutableStateOf(tags)
    var pinned by mutableStateOf(pinned)
    var saved by mutableStateOf(true)
    var saveError by mutableStateOf(false)
    /** Nothing is saved until the person changes something (opening a template and leaving makes no note). */
    var dirty = false
    private val lock = Mutex()
    private val initial = signature()
    fun signature() = listOf(this.title.text, this.body.text, this.tags, this.notebook, this.pinned.toString()).joinToString("\u0000")
    fun markIfChanged() { if (!dirty && signature() != initial) dirty = true }
    fun tagList(): List<String> = tags.split(",").map { it.trim() }.filter { it.isNotEmpty() }

    suspend fun commit(state: NotebookState?): String? = lock.withLock {
        if (imported != null) return id
        markIfChanged()
        if (!dirty) { saved = true; return id }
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
        id
    }
}

/** The overlays the notebook draws over itself (the web's snbx-modal contents). */
sealed interface NbSheet {
    data class Templates(val verse: VerseQuote? = null) : NbSheet
    data class NotebookForm(val id: String?) : NbSheet
    data object Sort : NbSheet
    data object NoteMenu : NbSheet
    data object ColorLabel : NbSheet
    data object MoveTo : NbSheet
    data class Restore(val note: StudyNote) : NbSheet
    data class Reorder(val note: StudyNote) : NbSheet
}

/** A confirm question (drawn with BibleyDialog). */
data class NbConfirm(val title: String, val message: String, val ok: String, val danger: Boolean, val action: suspend () -> Unit)

/**
 * The Study Notebook screen's state, ported from bibley-study-notebook.js (st, cur, filtered, open/commit, changeNote,
 * editBook…). Compose state only, no Android, so it can move to commonMain.
 */
@Stable
class NotebookController(
    val scope: CoroutineScope,
    val repo: StudyNotebookRepository,
    val writings: WritingsController,
    val clock: () -> Long = System::currentTimeMillis,
) {
    var state by mutableStateOf<NotebookState?>(null); private set
    var purged by mutableStateOf<Set<String>>(emptySet()); private set
    /** "all", "pinned", "archive", "trash" or a notebook id (the web's st.nb). */
    var nb by mutableStateOf("all"); private set
    var tag by mutableStateOf<String?>(null); private set
    var query by mutableStateOf("")
    var draft by mutableStateOf<NoteDraft?>(null); private set
    var drawer by mutableStateOf(false)
    var sheet by mutableStateOf<NbSheet?>(null)
    var confirm by mutableStateOf<NbConfirm?>(null)
    var mode by mutableStateOf("write")
    var notice by mutableStateOf<String?>(null); private set
    private var noticeJob: Job? = null

    fun say(msg: String) {
        notice = msg
        noticeJob?.cancel()
        noticeJob = scope.launch { delay(2600); if (notice == msg) notice = null }
    }

    /** Opens like the web's open(): purge Trash older than 30 days, make "My Study" when there is no notebook, then follow the data. */
    fun start(initialNb: String? = null) {
        initialNb?.let { nb = it }
        scope.launch {
            runCatching { repo.purgeOld() }
            repo.ensureDefaultNotebook()
            repo.observe().collect { s ->
                if (state == null) mode = s.mode
                val had = state?.allNotebooks?.any { it.id == nb } == true
                state = s
                // the open notebook was deleted (here or on another device): back to All Notes, like the web
                if (nb !in SPECIAL && had && s.allNotebooks.none { it.id == nb }) nb = "all"
            }
        }
        scope.launch { repo.observePurged().collect { purged = it } }
    }

    val listTitle: String get() = when (nb) {
        "all" -> tag?.let { "#$it" } ?: "All Notes"
        "pinned" -> "Pinned"; "trash" -> "Trash"; "archive" -> "Archive"
        else -> state?.notebookName(nb) ?: "Notebook"
    }

    fun items(): List<StudyNote> = state?.filtered(nb, query, tag) ?: emptyList()

    /** Notes that show the reorder handle (the web's canReorder). */
    fun canReorder(n: StudyNote): Boolean = state?.sort == "manual" && query.isBlank() && tag == null && nb != "pinned" && n.source == NoteSource.NEW && !n.trash && !n.archive

    fun select(newNb: String) { saveDraftThen { nb = newNb; tag = null; query = ""; drawer = false; draft = null } }
    fun selectTag(t: String) { saveDraftThen { tag = if (tag == t) null else t; nb = "all"; query = ""; drawer = false; draft = null } }
    fun clearTag() { tag = null }

    private fun saveDraftThen(block: () -> Unit) {
        val d = draft
        if (d == null) { block(); return }
        scope.launch { d.commit(state); block() }
    }

    // ---- opening notes ------------------------------------------------------------------------------------------

    /** What happens on a card tap: Trash/Archive ask to restore; locked/shared notes open in the web editor; the rest here. */
    fun open(n: StudyNote, openWeb: (String) -> Unit) {
        when {
            n.trash || n.archive -> sheet = NbSheet.Restore(n)
            n.needsWeb -> saveDraftThen { openWeb(com.bibley.feature.notebook.WebLinks.note(n.id)) }
            else -> saveDraftThen { draft = draftOf(n); mode = if (n.imported) "preview" else state?.mode ?: "write" }
        }
    }

    fun openById(id: String, openWeb: (String) -> Unit) { state?.note(id)?.let { open(it, openWeb) } }

    private fun draftOf(n: StudyNote) =
        if (n.imported) NoteDraft(repo, n.id, n.notebook, n.title, n.body, "", n.pinned, "blank", n.created, null, "", imported = n)
        else NoteDraft(repo, n.id, n.notebook, n.title, n.body, n.tags.joinToString(", "), n.pinned, n.template, n.created, null, "")

    /** The web's startTemplate(): title "SOAP Study · John 3:16" (or today's date), body from the template. */
    fun startTemplate(tplId: String, verse: VerseQuote? = null) {
        sheet = null
        saveDraftThen {
            val now = clock()
            val all = Templates.all(fmtToday(now))
            val t = all.firstOrNull { it.id == tplId } ?: all[0]
            val s = state
            val book = s?.notebooks?.firstOrNull { it.id == nb }?.id ?: s?.notebooks?.firstOrNull()?.id ?: "nb_main"
            val title = if (t.id == "blank") verse?.ref ?: "" else t.name + " \u00b7 " + (verse?.ref ?: fmtDate(now, now))
            val body = t.body(verse) + if (t.id == "blank" && verse != null) (if (verse.text.isNullOrEmpty()) verse.ref else "> \"${verse.text}\" \u2014 ${verse.ref}") + "\n\n" else ""
            draft = NoteDraft(repo, null, book, title, body, "", false, t.id, null, null, t.body(null))
            mode = "write"
        }
    }

    /** "Edit as study note" on an imported note. */
    fun convert(n: StudyNote) {
        val s = state ?: return
        val book = s.notebooks.firstOrNull { it.id == nb }?.id ?: s.notebooks.firstOrNull()?.id ?: "nb_main"
        draft = NoteDraft(repo, null, book, n.title, repo.convertBody(n), "", n.pinned, "blank", n.created.takeIf { it > 0 } ?: clock(), n.id, "")
        mode = "write"
    }

    /** Back from the editor to the list (saving first). */
    fun closeEditor() { val d = draft ?: return; scope.launch { d.commit(state); draft = null } }

    /** Saves the open note now (back, leaving, before a menu action). */
    suspend fun commitNow(): String? = draft?.commit(state)

    // ---- note actions (the web's moreMenu / changeNote) ---------------------------------------------------------

    fun togglePin() {
        val d = draft ?: return
        val imp = d.imported
        if (imp != null) scope.launch { repo.setPinned(imp, !d.pinned); d.pinned = !d.pinned; say(if (d.pinned) "Note pinned" else "Note unpinned") }
        else { d.pinned = !d.pinned; say(if (d.pinned) "Note pinned" else "Note unpinned") }
    }

    private fun changeNote(msg: String, leave: Boolean, vararg fields: Pair<String, kotlinx.serialization.json.JsonElement?>) {
        val d = draft ?: return
        scope.launch {
            val id = d.commit(state)
            if (id == null) { if (leave) { draft = null; say("Empty draft discarded") } else say("Write something first"); return@launch }
            repo.change(id, *fields)
            if (leave) draft = null
            say(msg)
        }
    }

    fun archive() = changeNote("Note archived", true, "archive" to p(true))
    fun trash() = changeNote("Note moved to Trash", true, "trash" to p(true), "trashedAt" to p(clock()))
    fun setLabel(color: String) { sheet = null; changeNote(if (color.isNotEmpty()) "Color label set" else "Color label removed", false, "color" to p(color)) }

    fun moveTo(nbId: String) {
        val d = draft ?: return
        sheet = null
        d.notebook = nbId
        scope.launch { d.commit(state); say("Moved to " + (state?.notebook(nbId)?.name ?: "No notebook")) }
    }

    fun duplicate() {
        val d = draft ?: return
        scope.launch {
            val id = d.commit(state) ?: run { say("Write something first"); return@launch }
            val n = repo.state().note(id) ?: return@launch
            val nid = repo.duplicate(n) ?: return@launch
            val s = repo.state()
            s.note(nid)?.let { draft = draftOf(it) }
            say("Note duplicated")
        }
    }

    fun restore(n: StudyNote) { sheet = null; scope.launch { repo.restore(n.id); say("Note restored to All Notes") } }

    fun deleteForever(n: StudyNote) {
        sheet = null
        confirm = NbConfirm("Delete this note forever?", "This can't be undone.", "Delete forever", true) { repo.purge(listOf(n.id)); say("Note deleted forever") }
    }

    fun askEmptyTrash() {
        val count = state?.notes?.count { it.source == NoteSource.NEW && it.trash } ?: 0
        if (count == 0) return
        confirm = NbConfirm("Empty Trash?", "$count ${if (count == 1) "note" else "notes"} will be deleted for good. This can't be undone.", "Delete forever", true) {
            repo.emptyTrash(); say("Trash emptied")
        }
    }

    fun askTrash() {
        confirm = NbConfirm("Move this note to Trash?", "You can restore it from Trash.", "Move to Trash", true) { trash() }
    }

    fun setSort(s: String) { sheet = null; scope.launch { repo.setSort(s) } }

    fun setEditorMode(m: String) { mode = m; if (draft?.imported == null) scope.launch { repo.setMode(m) } }

    /** Moves [n] one step up (-1) or down (+1) in manual order. */
    fun reorder(n: StudyNote, step: Int) {
        sheet = null
        val list = items().filter { canReorder(it) }
        val at = list.indexOfFirst { it.id == n.id }
        val target = list.getOrNull(at + step) ?: return
        scope.launch { repo.reorder(n.id, target.id); say("Note reordered") }
    }

    // ---- notebooks (the web's editBook) -------------------------------------------------------------------------

    /** Saves the notebook form. A new notebook opens its list. */
    fun saveNotebook(id: String?, name: String, color: String) {
        if (name.isBlank()) return
        sheet = null
        scope.launch {
            if (id == null) {
                val nid = repo.addNotebook(name, color) ?: return@launch
                draft?.commit(state); draft = null; nb = nid; tag = null; query = ""; drawer = false
                say("Notebook created")
            } else { repo.editNotebook(id, name, color); say("Notebook saved") }
        }
    }

    fun askDeleteNotebook(id: String) {
        val s = state ?: return
        val book = s.notebooks.firstOrNull { it.id == id } ?: return
        val n = s.notes.count { it.source == NoteSource.NEW && it.notebook == id }
        sheet = null
        confirm = NbConfirm("Delete notebook?", "Delete the notebook \"${book.name}\"?" + if (n > 0) " Its $n note${if (n > 1) "s" else ""} will be kept under All notes." else "", "Delete", true) {
            draft?.commit(state)
            repo.deleteNotebook(id)
            draft?.let { if (it.notebook == id) it.notebook = "" }
            if (nb == id) nb = "all"
            say("Notebook deleted")
        }
    }

    /** A colour for a new notebook: the next in the web's list. */
    fun nextColor(): String = NOTEBOOK_COLORS[(state?.notebooks?.size ?: 0) % NOTEBOOK_COLORS.size].first

    /** Text of every note in a notebook, for Share as text / Copy all (the web's noteText joined). */
    fun notebookText(id: String): String {
        val s = state ?: return ""
        val book = s.notebook(id) ?: return ""
        val notes = s.notes.filter { it.notebook == id && !it.trash && !it.locked }
        return (listOf(book.name.uppercase(), "") + notes.joinToString("\n\n\u2014\u2014\u2014\n\n") { noteText(it, s) }).joinToString("\n")
    }

    /** The web's noteText(): title, notebook · date, verse, plain body, tags. */
    fun noteText(n: StudyNote, s: NotebookState = state!!): String {
        val lines = mutableListOf(n.title.ifEmpty { "Untitled" }, s.notebookName(n.notebook) + " \u00b7 " + fmtDate(n.updated, clock()))
        if (n.verseText.isNotEmpty() && n.ref0 != null) lines += listOf("", "\"${n.verseText}\" (${n.ref0.label}${n.version?.let { ", " + it.uppercase() } ?: ""})")
        lines += listOf("", Markdown.plain(n.body).trim())
        if (n.tags.isNotEmpty()) lines += listOf("", n.tags.joinToString(" ") { "#$it" })
        return lines.joinToString("\n").replace(Regex("\n{3,}"), "\n\n").trim()
    }

    /** The open note's text as it is now (unsaved edits included), for Copy and Share. */
    fun draftText(): String {
        val d = draft ?: return ""
        val s = state ?: return ""
        val n = d.imported ?: StudyNote(d.id ?: "", d.notebook, d.title.text, d.body.text, d.tagList(), d.pinned, d.template, d.created ?: clock(), clock())
        return noteText(n.copy(title = if (d.imported != null) n.title else d.title.text, body = if (d.imported != null) n.body else d.body.text), s)
    }

    /** Post to Writings from the editor (the web's postNote). */
    fun post() {
        val d = draft ?: return
        if (d.imported != null) return
        scope.launch {
            val id = d.commit(state)
            if (id == null) { say("Write something first, then Post"); return@launch }
            writings.postFromNote(WritingsController.NoteToPost(id, d.title.text, d.body.text))
        }
    }

    /** A [[link]] tap: open the note, create it, or say why not (the web's followLink). */
    fun followLink(ref: String, label: String?, openWeb: (String) -> Unit) {
        val s = state ?: return
        val r = com.bibley.feature.notebook.data.NoteLinks.resolve(s, purged, ref, label)
        when (r.state) {
            com.bibley.feature.notebook.data.NoteLinks.State.GONE -> say("That note was deleted for good")
            com.bibley.feature.notebook.data.NoteLinks.State.MISSING -> say("That note isn't in your notebook")
            com.bibley.feature.notebook.data.NoteLinks.State.UNRESOLVED -> {
                val d = draft ?: return
                if (d.imported != null) return
                confirm = NbConfirm("Create this note?", "There's no note called \u201c${r.title}\u201d yet.", "Create note", false) {
                    val nid = repo.newLinkedNote(r.title, d.notebook)
                    d.body = d.body.copy(text = com.bibley.feature.notebook.data.NoteLinks.bindTitle(d.body.text, ref, nid))
                    d.commit(state)
                    repo.state().note(nid)?.let { draft = draftOf(it); mode = "write" }
                    say("Note created")
                }
            }
            com.bibley.feature.notebook.data.NoteLinks.State.TRASH -> s.note(r.id!!)?.let { sheet = NbSheet.Restore(it) }
            else -> openById(r.id!!, openWeb)
        }
    }

    companion object {
        val SPECIAL = setOf("all", "pinned", "archive", "trash")
        val SORTS = listOf("recent" to "Recent", "title" to "Title", "book" to "Book order", "manual" to "Manual")
    }
}
