package com.bibley.feature.notebook.ui

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.bibley.feature.notebook.data.BooksRepository
import com.bibley.feature.notebook.data.Markdown
import com.bibley.feature.notebook.data.NOTEBOOK_COLORS
import com.bibley.feature.notebook.data.NoteLock
import com.bibley.feature.notebook.data.NoteSource
import com.bibley.feature.notebook.data.NotebookState
import com.bibley.feature.notebook.data.Ref
import com.bibley.feature.notebook.data.StudyBook
import com.bibley.feature.notebook.data.StudyNote
import com.bibley.feature.notebook.data.StudyNotebookRepository
import com.bibley.feature.notebook.data.Templates
import com.bibley.feature.notebook.data.VerseQuote
import com.bibley.feature.notebook.data.filtered
import com.bibley.feature.notebook.data.p
import com.bibley.feature.notebook.data.str
import com.bibley.feature.notebook.data.truthy
import com.bibley.feature.notebook.live.FellowshipNotes
import com.bibley.feature.notebook.live.LiveDoc
import com.bibley.feature.notebook.live.NotebookAi
import com.bibley.feature.notebook.writings.WritingsController
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject

/** Saves that must finish after the editor has left the screen (back, tab switch). */
internal object NotebookSaveScope : CoroutineScope by CoroutineScope(SupervisorJob() + Dispatchers.Default)

/**
 * The note (or book page) being written. Saved like the web's commit(): an existing note only when something changed, a new one
 * unless it has no title and no text of its own. A locked note carries its [lockKey] (in memory only) and is sealed on every save; a book page ([bookId]) saves
 * into its book.
 */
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
    /** The open locked note's key (the web's lockKeys); null for an unlocked note. */
    val lockKey: NoteLock.Key? = null,
    /** A book page: the book it belongs to. */
    val bookId: String? = null,
    val books: BooksRepository? = null,
    chapter: String = "",
    /** The note's `shared` object ({id, v, base, gone}) when it is shared with Fellowship friends. */
    shared: JsonObject? = null,
) {
    var notebook by mutableStateOf(notebook)
    var title by mutableStateOf(TextFieldValue(title))
    var body by mutableStateOf(TextFieldValue(body, TextRange(body.length)))
    var tags by mutableStateOf(tags)
    var pinned by mutableStateOf(pinned)
    var chapter by mutableStateOf(chapter)
    var shared by mutableStateOf(shared)
    var saved by mutableStateOf(true)
    var saveError by mutableStateOf(false)
    /** Set by the first change. The autosave waits for it. */
    var dirty = false
    private val lock = Mutex()
    private val initial = signature()
    private var savedSig = initial
    val locked: Boolean get() = lockKey != null
    val isPage: Boolean get() = bookId != null
    val sharedId: String? get() = shared?.takeIf { !it.truthy("gone") }?.str("id")
    fun signature() = listOf(this.title.text, this.body.text, this.tags, this.notebook, this.pinned.toString(), this.chapter).joinToString("\u0000")
    fun markIfChanged() { if (!dirty && signature() != initial) dirty = true }
    fun tagList(): List<String> = tags.split(",").map { it.trim() }.filter { it.isNotEmpty() }

    /**
     * Writes the note if the web's commit() would. The write cannot be cancelled part way: the autosave is cancelled by
     * the next keystroke, and stopping between the store write and `id =` would save a new note a second time.
     */
    suspend fun commit(state: NotebookState?): String? = lock.withLock { withContext(NonCancellable) { write(state) } }

    private suspend fun write(state: NotebookState?): String? {
        if (imported != null) return id
        markIfChanged()
        // a note that exists is written only after a change; a new one with a title is kept on leaving, as on the web
        // (the autosave only calls this once something changed)
        if (!dirty && id != null) { saved = true; return id }
        val t = title.text.trim()
        val b = body.text
        val sig = signature()
        val bid = bookId
        if (bid != null) {
            if (sig == savedSig) { saved = true; return id }
            val ok = runCatching { books!!.savePage(bid, id!!, title.text, b, chapter) }.getOrDefault(false)
            if (ok) { savedSig = sig; saved = true; saveError = false } else { saved = false; saveError = true }
            return id
        }
        val key = lockKey
        val lockedId = id
        if (key != null && lockedId != null) {
            if (sig == savedSig) { saved = true; return id }
            try {
                repo.saveLocked(lockedId, key, notebook, t, b, tagList(), pinned, NoteLock.linkIds(b, state))
                savedSig = sig; saved = true; saveError = false
            } catch (e: Exception) { saveError = true; saved = false }
            return id
        }
        val existing = id?.let { state?.note(it) }
        if (id == null && t.isEmpty() && (b.isBlank() || b.trim() == templateBody.trim())) { saved = true; return null }
        if (id != null && existing != null && !repo.changed(existing, notebook, t, b, tagList(), pinned)) { saved = true; return id }
        try {
            if (notebook.isNotEmpty() && state != null && state.notebooks.none { it.id == notebook }) notebook = repo.ensureDefaultNotebook()
            id = repo.save(id, notebook, t, b, tagList(), pinned, template, created, from)
            savedSig = sig; saved = true; saveError = false
        } catch (e: Exception) {
            saveError = true; saved = false
        }
        return id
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
    /** Passcode: [setting] a new lock, [removing] the lock of the open note, or neither = open a locked note. */
    data class Passcode(val note: StudyNote, val setting: Boolean, val removing: Boolean = false) : NbSheet
    data object FindReplace : NbSheet
    data object Contents : NbSheet
    data object Grammar : NbSheet
    data object Feedback : NbSheet
    data object Proverb : NbSheet
    data object ShareLive : NbSheet
    data class BookForm(val id: String?) : NbSheet
    data class BookMenu(val id: String) : NbSheet
    data class PageMenu(val bookId: String, val pageId: String) : NbSheet
    data class BookContents(val id: String) : NbSheet
    data class VersePop(val ref: Ref) : NbSheet
    /** A rich text picker of the format bar: color, mark, size, font, symbols, link, table. */
    data class Rich(val tool: String) : NbSheet
    /** Move / Tag several selected notes (the web's bulkNotes modal). */
    data class Bulk(val action: String) : NbSheet
}

/** A confirm question (drawn with BibleyDialog). */
data class NbConfirm(val title: String, val message: String, val ok: String, val danger: Boolean, val action: suspend () -> Unit)

/** The open live session's state (the web's LIVE + live bar). */
data class LiveState(val status: String, val kind: String, val peers: List<com.bibley.feature.notebook.live.LivePeer>)

/** Where the Bible side view is (the web's sideRef). */
data class SideRef(val b: Int, val c: Int, val v: Int? = null, val ve: Int? = null)

/**
 * The Study Notebook screen's state, ported from bibley-study-notebook.js (st, cur, filtered, open/commit, changeNote,
 * editBook, books, lock, live…). Compose state only, no Android, so it can move to commonMain.
 */
@Stable
class NotebookController(
    val scope: CoroutineScope,
    val repo: StudyNotebookRepository,
    val writings: WritingsController,
    val clock: () -> Long = System::currentTimeMillis,
    val books: BooksRepository = BooksRepository(repo.kv, clock),
    val fellowship: FellowshipNotes? = null,
    val ai: NotebookAi? = null,
    val speaker: NoteSpeaker? = null,
    val dictation: Dictation? = null,
    val verses: VerseSource? = null,
) {
    var state by mutableStateOf<NotebookState?>(null); private set
    var bookList by mutableStateOf<List<StudyBook>>(emptyList()); private set
    var purged by mutableStateOf<Set<String>>(emptySet()); private set
    /** "all", "pinned", "archive", "trash" or a notebook id (the web's st.nb). */
    var nb by mutableStateOf("all"); private set
    /** "notes" or "book" (the web's st.tab) and the open book (st.book). */
    var tab by mutableStateOf("notes"); private set
    var bookId by mutableStateOf<String?>(null); private set
    var tag by mutableStateOf<String?>(null); private set
    var query by mutableStateOf("")
    var draft by mutableStateOf<NoteDraft?>(null); private set
    var drawer by mutableStateOf(false)
    var sheet by mutableStateOf<NbSheet?>(null)
    var confirm by mutableStateOf<NbConfirm?>(null)
    var mode by mutableStateOf("write")
    var notice by mutableStateOf<String?>(null); private set
    var focus by mutableStateOf(false)
    var speaking by mutableStateOf(false); private set
    var insertOpen by mutableStateOf(false)
    var dictationOpen by mutableStateOf(false)
    var side by mutableStateOf<SideRef?>(null)
    var live by mutableStateOf<LiveState?>(null); private set
    /** "Select notes" in the library (the web's selecting / selected). */
    var selecting by mutableStateOf(false); private set
    var selected by mutableStateOf<Set<String>>(emptySet()); private set
    /** Find next: where the last match ended (the web's c.findEnd). */
    var findEnd = 0
    private var liveDoc: LiveDoc? = null
    private var noticeJob: Job? = null
    private var lastSharedSync = 0L

    fun say(msg: String) {
        notice = msg
        noticeJob?.cancel()
        noticeJob = scope.launch { delay(2600); if (notice == msg) notice = null }
    }

    /** Opens like the web's open(): purge Trash older than 30 days, make "My Study" when there is none, then follow the data. */
    fun start(initialNb: String? = null) {
        initialNb?.let { nb = it }
        scope.launch {
            runCatching { repo.purgeOld() }
            repo.ensureDefaultNotebook()
            repo.observe().collect { s ->
                if (state == null) mode = s.mode
                val had = state?.allNotebooks?.any { it.id == nb } == true
                state = s
                if (nb !in SPECIAL && had && s.allNotebooks.none { it.id == nb }) nb = "all"
            }
        }
        scope.launch { repo.observePurged().collect { purged = it } }
        scope.launch { books.observe().collect { bl -> bookList = bl; if (tab == "book" && bl.none { it.id == bookId }) { tab = "notes"; bookId = null } } }
        syncShared()
    }

    val listTitle: String get() = when {
        tab == "book" -> bookList.firstOrNull { it.id == bookId }?.displayTitle ?: "Book"
        nb == "all" -> tag?.let { "#$it" } ?: "All Notes"
        nb == "pinned" -> "Pinned"; nb == "trash" -> "Trash"; nb == "archive" -> "Archive"
        else -> state?.notebookName(nb) ?: "Notebook"
    }

    fun items(): List<StudyNote> = state?.filtered(nb, query, tag) ?: emptyList()
    fun openBookObj(): StudyBook? = bookList.firstOrNull { it.id == bookId }

    fun canReorder(n: StudyNote): Boolean = state?.sort == "manual" && query.isBlank() && tag == null && nb != "pinned" && n.source == NoteSource.NEW && !n.trash && !n.archive

    fun select(newNb: String) { saveDraftThen { selecting = false; selected = emptySet(); tab = "notes"; bookId = null; nb = newNb; tag = null; query = ""; drawer = false; switchDraft(null) } }
    fun selectTag(t: String) { saveDraftThen { tab = "notes"; bookId = null; tag = if (tag == t) null else t; nb = "all"; query = ""; drawer = false; switchDraft(null) } }
    fun clearTag() { tag = null }

    private fun saveDraftThen(block: () -> Unit) {
        val d = draft
        if (d == null) { block(); return }
        scope.launch { d.commit(state); block() }
    }

    /** Every change of the open note goes through here, so read-aloud, dictation and live editing follow it. */
    private fun switchDraft(d: NoteDraft?) {
        if (draft === d) return
        liveDoc?.stop(NotebookSaveScope); liveDoc = null; live = null
        if (speaking) stopReading()
        insertOpen = false; dictationOpen = false; findEnd = 0
        dictation?.stop()
        draft = d
        if (d == null) focus = false
        d?.let { attachLive(it) }
        com.bibley.core.ui.nav.NoteEditor.target = d?.takeIf { it.imported == null }?.let { editorTarget }
    }

    /** What other features hand the open note (feature:ai's writing helper Insert), see core's NoteEditor. */
    private val editorTarget = object : com.bibley.core.ui.nav.NoteEditor.Target {
        override val noteId: String? get() = draft?.id
        override fun insert(markdown: String): Boolean {
            val d = draft ?: return false
            if (d.imported != null || markdown.isBlank()) return false
            appendBlock(markdown.trim())
            say("Inserted into your note")
            return true
        }
    }

    // ---- opening notes ------------------------------------------------------------------------------------------

    /** A card tap: Trash/Archive ask to restore; locked notes ask for the passcode; everything else opens here. */
    fun open(n: StudyNote, @Suppress("UNUSED_PARAMETER") openWeb: (String) -> Unit = {}) {
        when {
            n.trash || n.archive -> sheet = NbSheet.Restore(n)
            n.locked -> saveDraftThen { sheet = NbSheet.Passcode(n, setting = false) }
            else -> saveDraftThen { switchDraft(draftOf(n)); mode = if (n.imported) "preview" else state?.mode ?: "write" }
        }
    }

    fun openById(id: String, openWeb: (String) -> Unit = {}) { state?.note(id)?.let { open(it, openWeb) } }

    private fun draftOf(n: StudyNote, key: NoteLock.Key? = null, body: String? = null) =
        if (n.imported) NoteDraft(repo, n.id, n.notebook, n.title, n.body, "", n.pinned, "blank", n.created, null, "", imported = n)
        else NoteDraft(repo, n.id, n.notebook, n.title, body ?: n.body, n.tags.joinToString(", "), n.pinned, n.template, n.created, null, "",
            lockKey = key, shared = n.raw["shared"] as? JsonObject)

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
            tab = "notes"; bookId = null
            switchDraft(NoteDraft(repo, null, book, title, body, "", false, t.id, null, null, t.body(null)))
            mode = "write"
        }
    }

    fun convert(n: StudyNote) {
        val s = state ?: return
        val book = s.notebooks.firstOrNull { it.id == nb }?.id ?: s.notebooks.firstOrNull()?.id ?: "nb_main"
        switchDraft(NoteDraft(repo, null, book, n.title, repo.convertBody(n), "", n.pinned, "blank", n.created.takeIf { it > 0 } ?: clock(), n.id, ""))
        mode = "write"
    }

    fun closeEditor() { val d = draft ?: return; focus = false; scope.launch { d.commit(state); switchDraft(null) } }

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
            if (id == null) { if (leave) { switchDraft(null); say("Empty draft discarded") } else say("Write something first"); return@launch }
            repo.change(id, *fields)
            if (leave) switchDraft(null)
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
            val key = d.lockKey
            val nid = if (key != null) repo.duplicateLocked(n, key, d.body.text, NoteLock.linkIds(d.body.text, state)) else repo.duplicate(n) ?: return@launch
            repo.state().note(nid)?.let { switchDraft(draftOf(it, key, if (key != null) d.body.text else null)) }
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

    fun askTrash() { confirm = NbConfirm("Move this note to Trash?", "You can restore it from Trash.", "Move to Trash", true) { trash() } }

    fun setSort(s: String) { sheet = null; scope.launch { repo.setSort(s) } }

    fun setEditorMode(m: String) { mode = m; if (draft?.imported == null) scope.launch { repo.setMode(m) } }

    fun setPaper(p: String) { scope.launch { repo.setMeta("paper", p) } }

    fun reorder(n: StudyNote, step: Int) {
        sheet = null
        val list = items().filter { canReorder(it) }
        val at = list.indexOfFirst { it.id == n.id }
        val target = list.getOrNull(at + step) ?: return
        scope.launch { repo.reorder(n.id, target.id); say("Note reordered") }
    }

    /** The web's toggleLine(): ticks a checklist item in Preview. */
    fun toggleCheck(line: Int) {
        val d = draft ?: return
        val nb = Markdown.toggleCheck(d.body.text, line)
        d.body = d.body.copy(text = nb, selection = TextRange(nb.length)); onEdit()
    }

    /** Called on every edit of the open note's words (live editing sends them). */
    fun onEdit() { liveDoc?.input() }

    // ---- notebooks (the web's editBook) -------------------------------------------------------------------------

    fun saveNotebook(id: String?, name: String, color: String) {
        if (name.isBlank()) return
        sheet = null
        scope.launch {
            if (id == null) {
                val nid = repo.addNotebook(name, color) ?: return@launch
                draft?.commit(state); switchDraft(null); tab = "notes"; bookId = null; nb = nid; tag = null; query = ""; drawer = false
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

    fun nextColor(): String = NOTEBOOK_COLORS[(state?.notebooks?.size ?: 0) % NOTEBOOK_COLORS.size].first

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

    /** The open note as it is now (unsaved edits included): the web's curItem(). */
    fun draftNote(): StudyNote? {
        val d = draft ?: return null
        val n = d.imported ?: StudyNote(d.id ?: "", d.notebook, d.title.text, d.body.text, d.tagList(), d.pinned, d.template, d.created ?: clock(), clock(),
            color = d.id?.let { state?.note(it)?.color })
        return if (d.imported != null) n else n.copy(title = d.title.text, body = d.body.text)
    }

    fun draftText(): String { val s = state ?: return ""; return draftNote()?.let { noteText(it, s) } ?: "" }

    /** The notes "Notebook export" covers (the web's listNow): the open list, without locked or trashed notes. */
    fun listNow(): List<StudyNote> = items().filter { !it.locked && !it.trash }

    /** Post to Writings from the editor (the web's postNote / postPage). */
    fun post() {
        val d = draft ?: return
        if (d.imported != null || d.locked) return
        scope.launch {
            val id = d.commit(state)
            if (d.isPage) {
                val b = openBookObj() ?: return@launch
                val i = b.pages.indexOfFirst { it.id == d.id }
                if (d.body.text.isBlank()) { say("Write something first, then Post"); return@launch }
                val title = d.title.text.trim().ifEmpty { listOf(b.title, b.chapterAt(i)).filter { it.isNotEmpty() }.joinToString(" \u00b7 ") }.ifEmpty { "Page ${i + 1}" }
                writings.postFromNote(WritingsController.NoteToPost(d.id!!, title, d.body.text)); return@launch
            }
            if (id == null) { say("Write something first, then Post"); return@launch }
            writings.postFromNote(WritingsController.NoteToPost(id, d.title.text, d.body.text))
        }
    }

    fun followLink(ref: String, label: String?, openWeb: (String) -> Unit = {}) {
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
                    repo.state().note(nid)?.let { switchDraft(draftOf(it)); mode = "write" }
                    say("Note created")
                }
            }
            com.bibley.feature.notebook.data.NoteLinks.State.TRASH -> s.note(r.id!!)?.let { sheet = NbSheet.Restore(it) }
            else -> openById(r.id!!, openWeb)
        }
    }

    // ---- passcode lock (the web's lockAction / passcodeBox / unlockOpen) ----------------------------------------

    /**
     * The passcode sheet's submit. Returns an error line for the sheet, or null when done. PBKDF2 runs off the main thread.
     */
    suspend fun submitPasscode(sh: NbSheet.Passcode, pin: String, again: String): String? {
        if (pin.length < 4) return "Use at least 4 characters."
        if (sh.setting) {
            if (pin != again) return "The passcodes don't match."
            val d = draft ?: return null
            val id = d.commit(state) ?: return "Write something first"
            val key = kotlinx.coroutines.withContext(Dispatchers.Default) { NoteLock.key(pin, NoteLock.newSalt()) }
            return try {
                repo.lockNote(id, key, d.body.text, NoteLock.linkIds(d.body.text, state))
                sheet = null; switchDraft(null); say("Note locked and encrypted"); null
            } catch (e: Exception) { "Couldn't encrypt the note" }
        }
        val raw = repo.rawNote(sh.note.id) ?: return "This note is no longer here."
        val lock = raw["lock"] as? JsonObject ?: return "This note isn't locked."
        val r = kotlinx.coroutines.withContext(Dispatchers.Default) { runCatching { NoteLock.unlock(pin, lock, sh.note.id, raw.str("body") ?: "") }.getOrNull() }
            ?: return "Incorrect passcode."
        if (sh.removing) {
            val d = draft?.takeIf { it.id == sh.note.id }
            val words = d?.body?.text ?: r.body
            d?.commit(state)
            repo.unlockNote(sh.note.id, words)
            sheet = null
            repo.state().note(sh.note.id)?.let { switchDraft(draftOf(it)) }
            say("Passcode removed"); return null
        }
        if (r is NoteLock.Unlocked.Upgrade) {
            try { repo.lockNote(sh.note.id, r.key, r.body, NoteLock.linkIds(r.body, state)) } catch (e: Exception) { return "Couldn't encrypt the note" }
        }
        sheet = null
        val n = repo.state().note(sh.note.id) ?: return null
        tab = "notes"; bookId = null
        switchDraft(draftOf(n, r.key, r.body)); mode = state?.mode ?: "write"
        return null
    }

    fun askLock() {
        val d = draft ?: return
        val n = d.id?.let { state?.note(it) }
        if (n == null) { say("Write something first"); return }
        sheet = if (d.locked) NbSheet.Passcode(n, setting = false, removing = true) else NbSheet.Passcode(n, setting = true)
    }

    // ---- read aloud (the web's readNote) ------------------------------------------------------------------------

    fun readAloud() {
        if (speaking) { stopReading(); say("Stopped reading"); return }
        val n = draftNote() ?: return
        val text = listOf(n.title, Markdown.plain(n.body)).filter { it.isNotBlank() }.joinToString(". ").trim()
        if (text.isEmpty()) { say("This note is empty"); return }
        val sp = speaker
        if (sp == null || !sp.available) { say("No read-aloud voice is available here"); return }
        val parts = ArrayList<String>(); var rest = text
        while (rest.length > 230) { val cut = maxOf(rest.lastIndexOf(' ', 230), 80); parts += rest.substring(0, cut); rest = rest.substring(cut).trimStart() }
        if (rest.isNotEmpty()) parts += rest
        speaking = true
        // one voice at a time: Bible playback pauses now, and stops this when it plays again (core's Playback)
        com.bibley.core.ui.nav.Playback.otherSpeech(bibleTookOver)
        sp.speak(parts, object : NoteSpeaker.Listener {
            override fun onDone() { scope.launch { speaking = false; com.bibley.core.ui.nav.Playback.otherSpeechDone(bibleTookOver) } }
            override fun onError() { scope.launch { if (speaking) { speaking = false; com.bibley.core.ui.nav.Playback.otherSpeechDone(bibleTookOver); say("Couldn't read the note aloud") } } }
        })
        say("Reading note aloud")
    }

    private val bibleTookOver: () -> Unit = { scope.launch { if (speaking) { speaking = false; speaker?.stop() } } }

    fun stopReading() { speaking = false; speaker?.stop(); com.bibley.core.ui.nav.Playback.otherSpeechDone(bibleTookOver) }

    // ---- editing helpers used by the tools ---------------------------------------------------------------------

    /** Puts [text] at the caret as its own block (the web's insertAt(text, true)). */
    fun insertBlock(text: String) {
        val d = draft ?: return
        val v = d.body.text
        val s = minOf(d.body.selection.min, v.length); val e = minOf(d.body.selection.max, v.length)
        val (out, caret) = com.bibley.feature.notebook.data.VerseQuotes.insertBlock(v, s, e, text)
        d.body = TextFieldValue(out, TextRange(caret)); onEdit()
    }

    /** Puts [text] at the end, as its own block (Writing helper suggestions). */
    fun appendBlock(text: String) {
        val d = draft ?: return
        val end = d.body.text.trimEnd().length
        d.body = d.body.copy(selection = TextRange(end)); insertBlock(text)
    }

    /** Dictation's insert (the web's D.mount insert): joins with a space, or a new paragraph when the note changed meanwhile. */
    fun insertDictation(text: String, at: Int, unchanged: Boolean) {
        val d = draft ?: return
        val v = d.body.text
        val pos = if (unchanged) minOf(at, v.length) else v.length
        val left = v.substring(0, pos); val right = v.substring(pos)
        val before = if (left.isNotEmpty() && !left.last().isWhitespace() && !Regex("^[,.;:!?]").containsMatchIn(text)) (if (unchanged) " " else "\n\n") else ""
        val after = if (right.isNotEmpty() && !Regex("^[\\s,.;:!?)]").containsMatchIn(right)) " " else ""
        val ins = before + text + after
        d.body = TextFieldValue(left + ins + right, TextRange(pos + ins.length)); onEdit()
        dictationOpen = false
        say("Dictation added to note")
    }

    // ---- Bible side view ----------------------------------------------------------------------------------------

    fun toggleBible() {
        if (side != null) { side = null; return }
        scope.launch {
            val pos = com.bibley.feature.notebook.ReaderJump.position
            val p = runCatching { pos?.get() }.getOrNull()
            side = SideRef(p?.bookIdx ?: 42, p?.chapter ?: 1)
        }
    }

    fun showInBible(r: Ref) { side = SideRef(r.b, r.c, r.v, r.ve ?: r.v) }

    fun stepBible(dir: Int) {
        val s0 = side ?: return
        var b = s0.b; var c = s0.c + dir
        val all = com.bibley.core.model.Books.all
        if (c < 1) { if (b == 0) return; b--; c = all[b].chapters }
        if (c > all[b].chapters) { if (b == all.size - 1) return; b++; c = 1 }
        side = SideRef(b, c)
    }

    // ---- books (the web's openBook / openPage / addPage / turnPage / movePage / deletePage / bookForm) ----------

    fun openBook(id: String) {
        saveDraftThen { tab = "book"; bookId = id; tag = null; query = ""; drawer = false; switchDraft(null) }
    }

    fun openPage(bid: String, pid: String) {
        saveDraftThen {
            val b = bookList.firstOrNull { it.id == bid } ?: return@saveDraftThen
            val pg = b.pages.firstOrNull { it.id == pid } ?: return@saveDraftThen
            tab = "book"; bookId = bid; drawer = false
            switchDraft(NoteDraft(repo, pg.id, "", pg.title, pg.body, "", false, "blank", pg.created, null, "", bookId = bid, books = books, chapter = pg.chapter))
            mode = state?.mode ?: "write"
        }
    }

    /** "Open book" / "Start writing": the first page, or a first page titled "Chapter 1". */
    fun readBook(bid: String) {
        val b = bookList.firstOrNull { it.id == bid } ?: return
        if (b.pages.isNotEmpty()) openPage(bid, b.pages[0].id) else addPage(bid, "Chapter 1")
    }

    fun addPage(bid: String, chapter: String = "", after: Boolean = false) {
        val d = draft
        scope.launch {
            d?.commit(state)
            val pid = books.addPage(bid, chapter, if (after && d?.bookId == bid) d.id else null) ?: return@launch
            bookList = books.all()
            openPage(bid, pid)
        }
    }

    fun nextChapterName(bid: String): String = "Chapter " + ((bookList.firstOrNull { it.id == bid }?.chapterCount ?: 0) + 1)

    fun turnPage(d: Int) {
        val dr = draft ?: return
        val bid = dr.bookId ?: return
        val b = openBookObj() ?: return
        val i = b.pages.indexOfFirst { it.id == dr.id }; val j = i + d
        if (j < 0) { say("This is the first page"); return }
        if (j >= b.pages.size) { say("This is the last page"); return }
        openPage(bid, b.pages[j].id)
    }

    fun movePage(bid: String, pid: String, d: Int) {
        sheet = null
        scope.launch {
            draft?.commit(state)
            val j = books.movePage(bid, pid, d)
            if (j == null) say(if (d < 0) "Already the first page" else "Already the last page") else say("Moved to page ${j + 1}")
            val dr = draft
            if (dr != null && dr.bookId == bid) books.book(bid)?.pages?.firstOrNull { it.id == dr.id }?.let { dr.chapter = it.chapter }
        }
    }

    fun askDeletePage(bid: String, pid: String) {
        sheet = null
        val pg = bookList.firstOrNull { it.id == bid }?.pages?.firstOrNull { it.id == pid } ?: return
        confirm = NbConfirm("Delete this page?", "\u201c${pg.label}\u201d will be removed from this book. This can't be undone.", "Delete", true) {
            val open = draft?.takeIf { it.bookId == bid && it.id == pid }
            if (open == null) draft?.commit(state)
            val i = books.deletePage(bid, pid)
            if (i != null) {
                say("Page deleted")
                if (open != null) switchDraft(null)
                bookList = books.all()
                if (open != null) bookList.firstOrNull { it.id == bid }?.pages?.let { ps -> ps.getOrNull(minOf(i, ps.size - 1))?.let { openPage(bid, it.id) } }
            }
        }
    }

    fun saveBook(id: String?, title: String, subtitle: String, author: String, cover: String): Boolean {
        if (title.isBlank()) return false
        sheet = null
        scope.launch {
            if (id == null) { draft?.commit(state); val nid = books.create(title, subtitle, author, cover); bookList = books.all(); say("Book created"); openBook(nid) }
            else { books.editDetails(id, title, subtitle, author, cover); say("Book saved") }
        }
        return true
    }

    fun askDeleteBook(id: String) {
        val b = bookList.firstOrNull { it.id == id } ?: return
        sheet = null
        val n = b.pages.size
        confirm = NbConfirm("Delete book?", "Delete the book \"${b.title}\" and its $n page${if (n == 1) "" else "s"}? This can't be undone. Your notes and notebooks are not affected.", "Delete", true) {
            if (draft?.bookId == id) switchDraft(null) else draft?.commit(state)
            books.delete(id)
            if (tab == "book" && bookId == id) { tab = "notes"; nb = "all"; bookId = null }
            say("Book deleted")
        }
    }

    fun postBook(bid: String) {
        sheet = null
        scope.launch {
            draft?.commit(state)
            val b = books.book(bid) ?: return@launch
            if (b.pages.none { it.body.isNotBlank() }) { say("Write something in the book first"); return@launch }
            writings.postFromNote(WritingsController.NoteToPost(b.id, b.displayTitle, BooksRepository.markdown(b).replace(Regex("^# .*\\n+"), "")))
        }
    }

    // ---- live editing with friends (the web's liveAttach / shareModal / shareNow / syncShared / openShared) -----

    private fun attachLive(d: NoteDraft) {
        val api = fellowship ?: return
        val sid = d.sharedId ?: return
        if (d.imported != null || d.locked || d.isPage) return
        live = LiveState("Connecting\u2026", "", emptyList())
        scope.launch {
            if (!api.hasAccount()) { if (draft === d) live = LiveState("Sign in to Fellowship to edit this together", "err", emptyList()); return@launch }
            if (draft !== d) return@launch
            val sh = d.shared
            val base = sh?.get("base") as? JsonObject
            val v = (sh?.get("v") as? kotlinx.serialization.json.JsonPrimitive)?.content?.toDoubleOrNull()?.toLong()
            val first = if (base != null && v != null && v > 0) com.bibley.feature.notebook.live.LiveBase(v, base.str("title") ?: "", base.str("body") ?: "") else null
            liveDoc = LiveDoc(api, sid, scope,
                get = { com.bibley.feature.notebook.live.LiveText(d.title.text, d.body.text) },
                caret = { d.body.selection.min to d.body.selection.max },
                set = { v, map ->
                    if (draft === d) {
                        if (d.title.text != v.title) d.title = TextFieldValue(v.title, TextRange(minOf(d.title.selection.min, v.title.length)))
                        if (d.body.text != v.body) d.body = TextFieldValue(v.body, TextRange(map(d.body.selection.min), map(d.body.selection.max)))
                    }
                },
                onBase = { b ->
                    val cur = d.shared ?: JsonObject(emptyMap())
                    val next = if (b == null) cur else JsonObject(cur + mapOf("v" to p(b.version), "base" to JsonObject(mapOf("title" to p(b.title), "body" to p(b.body)))))
                    d.shared = next
                    d.id?.let { id -> NotebookSaveScope.launch { repo.putFields(id, "shared" to next) } }
                },
                onPeers = { ps -> live = live?.copy(peers = ps) },
                onStatus = { t, k -> if (draft === d) live = (live ?: LiveState(t, k, emptyList())).copy(status = t, kind = k) },
                onGone = {
                    val next = JsonObject((d.shared ?: JsonObject(emptyMap())) + mapOf("gone" to p(true)))
                    d.shared = next
                    d.id?.let { id -> NotebookSaveScope.launch { repo.putFields(id, "shared" to next) } }
                },
                clock = clock,
            ).start(first)
        }
    }

    /** Share the open note with friends (the web's shareNow). */
    suspend fun shareWith(usernames: List<String>): String? {
        val api = fellowship ?: return "Live editing is unavailable"
        val d = draft ?: return null
        if (usernames.isEmpty()) return "Pick a friend."
        val id = d.commit(state) ?: return "Write something first"
        val title = d.title.text.trim().ifEmpty { "Untitled" }
        return try {
            val sid = d.sharedId
            if (sid == null) {
                val made = api.create(title, d.body.text, usernames)
                val sh = JsonObject(mapOf("id" to p(made.id), "v" to p(made.version), "base" to JsonObject(mapOf("title" to p(made.title), "body" to p(made.body)))))
                repo.putFields(id, "shared" to sh, "updated" to p(clock()))
                d.shared = sh
                attachLive(d)
            } else api.share(sid, usernames)
            sheet = null
            say("Shared with ${usernames.size}" + if (usernames.size == 1) " friend" else " friends")
            null
        } catch (e: Exception) { e.message ?: "Couldn't share" }
    }

    /** The "Shared with me" notebook mirrors every Fellowship shared note (the web's syncShared, at most every 15 s). */
    fun syncShared() {
        val api = fellowship ?: return
        if (clock() - lastSharedSync < 15_000) return
        lastSharedSync = clock()
        scope.launch {
            if (!api.hasAccount()) return@launch
            val list = runCatching { api.notes() }.getOrNull() ?: return@launch
            val have = repo.state().notes.mapNotNull { (it.raw["shared"] as? JsonObject)?.str("id") }.toSet()
            val add = list.filter { it.id !in have }
            if (add.isEmpty()) return@launch
            val nb = repo.sharedBook()
            repo.addRaw(add.map { x ->
                val t = x.updated.takeIf { it > 0 } ?: clock()
                JsonObject(linkedMapOf("id" to p(repo.newId()), "nb" to p(nb), "title" to p(x.title.ifEmpty { "Shared note" }), "body" to p(x.preview), "tags" to kotlinx.serialization.json.JsonArray(emptyList()),
                    "pinned" to p(false), "tpl" to p("blank"), "created" to p(t), "updated" to p(t), "shared" to JsonObject(mapOf("id" to p(x.id)))))
            })
        }
    }

    /** "Open in Notebook" from a Fellowship message (the web's openShared): the local copy, made first when needed. */
    fun openShared(sharedId: String) {
        val api = fellowship ?: return
        scope.launch {
            if (!api.hasAccount()) { say("Sign in to Fellowship to open shared notes"); return@launch }
            var local = repo.state().notes.firstOrNull { (it.raw["shared"] as? JsonObject)?.str("id") == sharedId }
            if (local == null) {
                val r = try { api.note(sharedId) } catch (e: Exception) { say(e.message ?: "Couldn't open that note"); return@launch }
                val nb = repo.sharedBook(); val id = repo.newId()
                repo.addRaw(listOf(JsonObject(linkedMapOf("id" to p(id), "nb" to p(nb), "title" to p(r.title.ifEmpty { "Shared note" }), "body" to p(r.body),
                    "tags" to kotlinx.serialization.json.JsonArray(emptyList()), "pinned" to p(false), "tpl" to p("blank"), "created" to p(clock()), "updated" to p(r.updated.takeIf { it > 0 } ?: clock()),
                    "shared" to JsonObject(mapOf("id" to p(sharedId), "v" to p(r.version), "base" to JsonObject(mapOf("title" to p(r.title), "body" to p(r.body)))))))))
                local = repo.state().note(id)
            }
            local?.let { open(it) }
        }
    }

    /** The screen is gone: leave the live note, stop reading and dictation. */
    fun dispose() {
        liveDoc?.stop(NotebookSaveScope); liveDoc = null; stopReading(); dictation?.stop()
        if (com.bibley.core.ui.nav.NoteEditor.target === editorTarget) com.bibley.core.ui.nav.NoteEditor.target = null
    }

    // ---- rich text tools, multi-select and import (the web's extraTool, bulkNotes, importNoteFile) ----------------

    /** Runs a [RichText] tool on the open note's text and selection; its message (if any) shows as a notice. */
    fun rich(tool: (text: String, start: Int, end: Int) -> com.bibley.feature.notebook.data.RichText.Edit) {
        val d = draft ?: return
        if (d.imported != null) return
        val v = d.body
        val r = tool(v.text, v.selection.min, v.selection.max)
        if (r.text != v.text) { d.body = TextFieldValue(r.text, TextRange(r.start, r.end)); onEdit() }
        r.message?.let(::say)
    }

    /** True when the caret is on a table line (the web shows the row / column tools then). */
    fun caretInTable(): Boolean {
        val v = draft?.body ?: return false
        val s = v.selection.min.coerceIn(0, v.text.length)
        val a = if (s == 0) 0 else v.text.lastIndexOf('\n', s - 1) + 1
        val b = v.text.indexOf('\n', s).let { if (it < 0) v.text.length else it }
        return com.bibley.feature.notebook.data.RichText.tableCells(v.text.substring(a, b)) != null
    }

    fun toggleSelecting() { selecting = !selecting; selected = emptySet() }

    /** Only Study Notebook notes that are not in Trash, archived or locked can be selected (the web's checkbox rule). */
    fun selectable(n: StudyNote): Boolean = selecting && n.source == NoteSource.NEW && !n.trash && !n.archive && !n.locked

    fun toggleSelected(id: String) { selected = if (id in selected) selected - id else selected + id }

    /** Move / Tag / Trash on the selected notes (the web's bulkNotes); Trash asks first. */
    fun bulk(action: String, value: String = "") {
        val ids = selected
        val n = ids.size
        if (n == 0) return
        if (action == "trash") {
            confirm = NbConfirm("Move $n ${if (n == 1) "note" else "notes"} to Trash?", "You can restore them from Trash.", "Move to Trash", true) { runBulk(ids, action, value) }
            return
        }
        scope.launch { runBulk(ids, action, value) }
    }

    private suspend fun runBulk(ids: Set<String>, action: String, value: String) {
        draft?.commit(state)
        val count = repo.bulk(ids, action, value)
        if (count == 0) return
        val open = draft
        if (open?.id != null && open.id in ids) {
            if (action == "trash") switchDraft(null)
            else if (action == "move") open.notebook = value
            else repo.state().note(open.id!!)?.let { n -> open.tags = n.tags.joinToString(", ") }
        }
        selected = emptySet(); selecting = false; sheet = null
        say("$count ${if (count == 1) "note" else "notes"} updated")
    }

    /** Import file: a .md / .txt becomes a note in the open notebook (or the first one) and opens, like the web. */
    fun importFile(platform: NotebookPlatform) {
        saveDraftThen {
            platform.pickFile(listOf("text/markdown", "text/plain", "text/x-markdown", "application/octet-stream"), 1048576) { f ->
                if (f == null) return@pickFile
                scope.launch {
                    val s = state
                    val nbId = s?.notebooks?.firstOrNull { it.id == nb }?.id ?: repo.ensureDefaultNotebook()
                    val (id, err) = repo.importFile(f.name, f.bytes, nbId)
                    if (id == null) { say(err ?: "Could not read this file."); return@launch }
                    tab = "notes"; bookId = null; nb = "all"; query = ""; tag = null
                    repo.state().note(id)?.let { n -> switchDraft(draftOf(n)); mode = state?.mode ?: "write" }
                    say("Note imported")
                }
            }
        }
    }

    companion object {
        val SPECIAL = setOf("all", "pinned", "archive", "trash")
        val SORTS = listOf("recent" to "Recent", "title" to "Title", "book" to "Book order", "manual" to "Manual")
    }
}
