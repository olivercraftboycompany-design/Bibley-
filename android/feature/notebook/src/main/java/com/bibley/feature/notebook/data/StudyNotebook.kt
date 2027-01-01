package com.bibley.feature.notebook.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlin.random.Random

/**
 * The Study Notebook's localStorage keys (bibley-study-notebook.js) and the older note stores it shows as imported.
 * The data layer started as a copy of feature:notes' repository (modules can't depend on each other); the KMP move puts one
 * copy in core.
 */
object NotebookKeys {
    const val NOTEBOOKS = "bibley_nb_v1_notebooks"
    const val NOTES = "bibley_nb_v1_notes"
    const val META = "bibley_nb_v1_meta"
    const val BOOKS = "bibley_nb_v1_books"
    /** Verse notes written in the reader (bibley-features.js K.NOTES). */
    const val VERSE_NOTES = "bibley_notes_v1"
    /** The classic notes pages (bibley-notes.js). */
    const val OLD_NOTEBOOK = "bibley_notebook_v1"
    /** Chapter notes from the old split screen (bibley-split.js). */
    const val PASSAGE_NOTES = "bibley_passnotes_v1"
}

/** A notebook (folder) as the web keeps it: {id, name, color, created}. Virtual ones hold imported notes. */
data class Notebook(val id: String, val name: String, val color: String, val imported: Boolean = false, val sub: String? = null)

enum class NoteSource { NEW, LEGACY, PASSAGE, OLD }

/**
 * One note in the list. [source] NEW is a Study Notebook note (editable); the others are the older notes the web shows as
 * "Imported" (read only, with "Edit as study note"). [raw] is the stored object, so a save keeps every field we don't know.
 */
data class StudyNote(
    val id: String,
    val notebook: String,
    val title: String,
    val body: String,
    val tags: List<String>,
    val pinned: Boolean,
    val template: String,
    val created: Long,
    val updated: Long,
    val trash: Boolean = false,
    val archive: Boolean = false,
    val locked: Boolean = false,
    val shared: Boolean = false,
    val color: String? = null,
    val rank: Double? = null,
    val source: NoteSource = NoteSource.NEW,
    val verseText: String = "",
    val version: String? = null,
    val ref0: Ref? = null,
    val raw: JsonObject = JsonObject(emptyMap()),
) {
    val imported: Boolean get() = source != NoteSource.NEW
    /** Locked (passcode) and live-shared notes stay in the web editor: encryption and co-editing live there. */
    val needsWeb: Boolean get() = locked || shared
    val refs: List<Ref> by lazy { if (locked) emptyList() else Refs.unique(listOfNotNull(ref0) + Refs.find(title + "\n" + body).map { it.ref }) }
}

/** The notebook colours (bibley-study-notebook.js COLORS). */
val NOTEBOOK_COLORS: List<Pair<String, Long>> = listOf(
    "gold" to 0xFFC9A867, "sage" to 0xFF8FA58A, "sky" to 0xFF7FA3B8, "slate" to 0xFF8590A8,
    "clay" to 0xFFB98A6E, "rose" to 0xFFB88A96, "lavender" to 0xFF9C90B8,
)
/** The web's PAPERS (editor backgrounds). */
val PAPERS: List<Pair<String, String>> = listOf("clean" to "Clean", "parchment" to "Parchment", "lined" to "Lined")
fun notebookColor(name: String?): Long = (NOTEBOOK_COLORS.firstOrNull { it.first == name } ?: NOTEBOOK_COLORS[0]).second

/** A note template (bibley-study-notebook.js TPL), with the same bodies so a native note matches a web one. */
data class NoteTemplate(val id: String, val name: String, val description: String, val body: (verse: VerseQuote?) -> String)
data class VerseQuote(val ref: String, val text: String?)

object Templates {
    private fun vq(v: VerseQuote?): String = when { v == null -> ""; !v.text.isNullOrEmpty() -> "> \"${v.text}\" \u2014 ${v.ref}"; else -> v.ref }
    fun all(today: String): List<NoteTemplate> = listOf(
        NoteTemplate("blank", "Blank", "A clean page") { "" },
        NoteTemplate("soap", "SOAP Study", "Scripture, Observation, Application, Prayer") { v -> "## Scripture\n${vq(v)}\n\n## Observation\n\n\n## Application\n\n\n## Prayer\n" },
        NoteTemplate("sermon", "Sermon Notes", "Speaker, passage, main points") { v -> "# Sermon\nSpeaker: \nDate: $today\nPassage: ${v?.ref ?: ""}\n\n## Main points\n1. \n\n## Key verses\n${vq(v)}\n\n## Takeaways\n- [ ] " },
        NoteTemplate("verse", "Verse Breakdown", "One verse, phrase by phrase") { v -> "## The verse\n${vq(v)}\n\n## Key words & phrases\n- \n\n## Context (before & after)\n\n\n## Cross-references\n- \n\n> [!KEY] What it means\n\n\n## Living it out\n- [ ] " },
        NoteTemplate("prayer", "Prayer Notes", "Praise, confess, thanks, requests") { v -> "# $today\n${if (v != null) vq(v) + "\n" else ""}\n## Praise\n\n\n## Confess\n\n\n## Thanks\n\n\n## Asking for\n- [ ] \n\n## Answered\n" },
        NoteTemplate("char", "Character Study", "A person in Scripture") { v -> "# Who\n\n\n## Key passages\n${vq(v)}\n\n## Strengths\n- \n\n## Struggles\n- \n\n## What God did through them\n\n\n## Lessons for me\n" },
        NoteTemplate("chapter", "Chapter Summary", "Big idea, outline, key verse") { v -> "# Chapter: ${v?.ref?.replace(Regex(":\\d+.*$"), "") ?: ""}\n\n## Big idea\n\n\n## Outline\n1. \n\n## Key verse\n${vq(v)}\n\n## Questions\n- \n\n---\n## One thing to remember\n" },
        NoteTemplate("devo", "Devotional Reflection", "Read, reflect, respond") { v -> "# Devotional \u00b7 $today\n\n## Read\n${vq(v)}\n\n## Reflect\n\n\n> [!PRAYER] Respond in prayer\n\n\n## Carry it today\n- [ ] " },
        NoteTemplate("word", "Word Study", "One word, its meaning and uses") { v -> "## Word\n\n\n## Original language\nHebrew or Greek: \n\n## Where it appears\n${v?.ref ?: ""}\n\n## Meaning in context\n\n\n## Takeaway\n" },
    )
}

/** Everything the Notes screen shows, read in one go. */
data class NotebookState(
    val notebooks: List<Notebook>, val virtual: List<Notebook>, val notes: List<StudyNote>, val sort: String, val mode: String = "write",
    /** meta.paper: "clean", "parchment" or "lined" (the web's PAPERS). */
    val paper: String = "clean",
    /** meta.insTr: the Insert verse translation, "kjv" or "asv". */
    val insTr: String = "kjv",
) {
    val allNotebooks: List<Notebook> get() = notebooks + virtual
    fun notebookName(id: String): String = allNotebooks.firstOrNull { it.id == id }?.name ?: "No notebook"
    fun notebook(id: String): Notebook? = allNotebooks.firstOrNull { it.id == id }
    fun note(id: String): StudyNote? = notes.firstOrNull { it.id == id }
    val tags: List<String> get() = notes.filter { !it.trash && !it.archive }.flatMap { it.tags }.distinct().sorted()
}

/**
 * Reads and writes the Study Notebook exactly as bibley-study-notebook.js does (same keys, same JSON, tombstones kept,
 * unknown fields kept). Pure Kotlin on [KvStore]: the WebView sees every change before its next screen opens.
 */
class StudyNotebookRepository(val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {

    fun observe(): Flow<NotebookState> = combine(
        kv.observe(NotebookKeys.NOTEBOOKS), kv.observe(NotebookKeys.NOTES), kv.observe(NotebookKeys.META),
        combine(kv.observe(NotebookKeys.VERSE_NOTES), kv.observe(NotebookKeys.OLD_NOTEBOOK), kv.observe(NotebookKeys.PASSAGE_NOTES)) { a, b, c -> Triple(a, b, c) },
    ) { nbs, notes, meta, old -> decode(nbs, notes, meta, old.first, old.second, old.third) }

    /** Ids of notes deleted for good (their tombstones), for [[links]] to them. */
    fun observePurged(): Flow<Set<String>> = kv.observe(NotebookKeys.NOTES).map { NoteLinks.purgedIds(it) }

    suspend fun state(): NotebookState = decode(
        kv.get(NotebookKeys.NOTEBOOKS), kv.get(NotebookKeys.NOTES), kv.get(NotebookKeys.META),
        kv.get(NotebookKeys.VERSE_NOTES), kv.get(NotebookKeys.OLD_NOTEBOOK), kv.get(NotebookKeys.PASSAGE_NOTES),
    )

    fun newId(prefix: String = "sn_"): String =
        prefix + clock().toString(36) + (1..5).map { "0123456789abcdefghijklmnopqrstuvwxyz"[Random.nextInt(36)] }.joinToString("")

    /** The web's ensureDefault(): a first note needs a notebook, so "My Study" is made when there is none. */
    suspend fun ensureDefaultNotebook(): String {
        val a = arr(kv.get(NotebookKeys.NOTEBOOKS)).filter { (it as? JsonObject)?.str("id") != null }
        if (a.isNotEmpty()) return (a[0] as JsonObject).str("id")!!
        val nb = JsonObject(mapOf("id" to p("nb_main"), "name" to p("My Study"), "color" to p("gold"), "created" to p(clock())))
        kv.put(NotebookKeys.NOTEBOOKS, JsonArray(listOf(nb)).enc())
        return "nb_main"
    }

    /**
     * Saves a note the way the web's commit() + saveNote() do: a new note goes first in the list, an existing one is
     * replaced in place keeping its unknown fields; deleted-note tombstones stay. Returns the saved note's id.
     */
    suspend fun save(
        id: String?, notebook: String, title: String, body: String, tags: List<String>, pinned: Boolean, template: String,
        created: Long?, from: String? = null,
    ): String {
        val now = clock()
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val idx = if (id == null) -1 else raw.indexOfFirst { (it as? JsonObject)?.str("id") == id }
        val prev = (raw.getOrNull(idx) as? JsonObject) ?: JsonObject(emptyMap())
        if (prev.truthy("lock")) error("Locked notes are edited in the web editor")
        val newId = id ?: newId()
        val cleanTags = tags.map { it.trim().removePrefix("#").lowercase() }.filter { it.isNotEmpty() }.distinct().take(12)
        var n = prev.with(
            "id" to p(newId), "nb" to p(notebook), "title" to p(title.trim().take(100)), "body" to p(body.trimEnd()),
            "tags" to JsonArray(cleanTags.map { p(it) }), "pinned" to p(pinned), "tpl" to p(template.ifEmpty { "blank" }),
            "created" to p(created ?: prev.long("created") ?: now), "updated" to p(now),
        )
        if (from != null && idx < 0) n = n.with("from" to p(from))
        if (!n.truthy("trash")) n = n.with("trashedAt" to null)
        if (idx >= 0) raw[idx] = n else raw.add(0, n)
        putNotes(raw)
        if (from != null && idx < 0) markConverted(from, newId)
        return newId
    }

    /** True when the note would change (the web saves only then, so `updated` does not move on a plain open/close). */
    fun changed(note: StudyNote?, notebook: String, title: String, body: String, tags: List<String>, pinned: Boolean): Boolean {
        if (note == null) return title.isNotBlank() || body.isNotBlank()
        val cleanTags = tags.map { it.trim().removePrefix("#").lowercase() }.filter { it.isNotEmpty() }.distinct().take(12)
        return note.title != title.trim() || note.body != body.trimEnd() || note.notebook != notebook || note.pinned != pinned || note.tags != cleanTags
    }

    /** Fields the web's changeNote() sets (trash, archive, pinned…), with `updated` moved on. */
    suspend fun change(id: String, vararg fields: Pair<String, JsonElement?>) {
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val i = raw.indexOfFirst { (it as? JsonObject)?.str("id") == id && !(it as JsonObject).truthy("purged") }
        if (i < 0) return
        var n = (raw[i] as JsonObject).with(*fields).with("updated" to p(clock()))
        if (!n.truthy("trash")) n = n.with("trashedAt" to null)
        raw[i] = n
        putNotes(raw)
    }

    suspend fun moveToTrash(id: String) = change(id, "trash" to p(true), "trashedAt" to p(clock()))
    suspend fun restore(id: String) = change(id, "trash" to null, "archive" to null)

    /** Pinning an imported note is kept in meta.pins, as on the web. */
    suspend fun setPinned(note: StudyNote, pinned: Boolean) {
        if (note.imported) {
            val m = obj(kv.get(NotebookKeys.META))
            val pins = (m["pins"] as? JsonObject ?: JsonObject(emptyMap())).with(note.id to if (pinned) p(1) else null)
            kv.put(NotebookKeys.META, m.with("pins" to pins).enc())
        } else change(note.id, "pinned" to p(pinned))
    }

    /** The editor view the web remembers in meta.mode ("write" | "split" | "preview"). */
    suspend fun setMode(mode: String) {
        val m = obj(kv.get(NotebookKeys.META))
        if (m.str("mode") != mode) kv.put(NotebookKeys.META, m.with("mode" to p(mode)).enc())
    }

    private suspend fun markConverted(from: String, to: String) {
        val m = obj(kv.get(NotebookKeys.META))
        val conv = (m["converted"] as? JsonObject ?: JsonObject(emptyMap())).with(from to JsonObject(mapOf("to" to p(to), "at" to p(clock()))))
        kv.put(NotebookKeys.META, m.with("converted" to conv).enc())
    }

    suspend fun addNotebook(name: String, color: String = "gold"): String? {
        val nm = name.trim().take(40).ifEmpty { return null }
        val id = newId("nb_")
        val a = arr(kv.get(NotebookKeys.NOTEBOOKS)).toMutableList()
        a += JsonObject(mapOf("id" to p(id), "name" to p(nm), "color" to p(color), "created" to p(clock())))
        kv.put(NotebookKeys.NOTEBOOKS, JsonArray(a).enc())
        return id
    }

    /** The body an imported note starts with when it becomes a study note (the web's "Edit as study note"). */
    fun convertBody(n: StudyNote): String {
        val head = when {
            n.verseText.isNotEmpty() && n.ref0 != null -> "> \"${n.verseText}\" \u2014 ${n.ref0.label}\n\n"
            n.ref0 != null -> n.ref0.label + "\n\n"
            else -> ""
        }
        return head + n.body
    }


    // ---- the full notebook: tombstones, Trash, notebooks, order --------------------------------------------------

    /**
     * Every write of the notes list goes through here, like the web's wr(KT): deleted-forever tombstones
     * ({id, purged, updated}) stay for [TOMBSTONE_DAYS] days so a cloud merge never brings a note back, then drop out.
     */
    private suspend fun putNotes(raw: List<JsonElement>) {
        val now = clock()
        val keep = raw.filter { e ->
            val o = e as? JsonObject ?: return@filter false
            !o.truthy("purged") || now - (o.long("updated") ?: 0) < TOMBSTONE_DAYS * DAY
        }
        kv.put(NotebookKeys.NOTES, JsonArray(keep).enc())
    }

    /** The web's purgeNotes(): the notes become tombstones. */
    suspend fun purge(ids: Collection<String>) {
        if (ids.isEmpty()) return
        val set = ids.toSet()
        val now = clock()
        val raw = arr(kv.get(NotebookKeys.NOTES)).filter { (it as? JsonObject)?.str("id") != null }.map { e ->
            val o = e as JsonObject
            if (o.str("id") in set && !o.truthy("purged")) JsonObject(mapOf("id" to p(o.str("id")!!), "purged" to p(true), "updated" to p(now))) else o
        }
        putNotes(raw)
    }

    /** Notes in Trash for more than [TRASH_DAYS] days are deleted for good when the notebook opens (the web's purgeOld). */
    suspend fun purgeOld(): Int {
        val now = clock()
        val old = state().notes.filter { it.source == NoteSource.NEW && it.trash && now - trashedAt(it) > TRASH_DAYS * DAY }.map { it.id }
        purge(old)
        return old.size
    }

    suspend fun emptyTrash(): Int {
        val ids = state().notes.filter { it.source == NoteSource.NEW && it.trash }.map { it.id }
        purge(ids)
        return ids.size
    }

    /** Renames / recolours a notebook in place (unknown fields kept). */
    suspend fun editNotebook(id: String, name: String, color: String): Boolean {
        val nm = name.trim().take(40).ifEmpty { return false }
        val a = arr(kv.get(NotebookKeys.NOTEBOOKS)).map { e ->
            val o = e as? JsonObject
            if (o?.str("id") == id) o.with("name" to p(nm), "color" to p(color)) else e
        }
        kv.put(NotebookKeys.NOTEBOOKS, JsonArray(a).enc())
        return true
    }

    /** The web's notebook Delete: its notes move to "No notebook" (nb ""), then the notebook goes. */
    suspend fun deleteNotebook(id: String) {
        val raw = arr(kv.get(NotebookKeys.NOTES))
        if (raw.any { (it as? JsonObject)?.str("nb") == id }) {
            putNotes(raw.map { e -> val o = e as? JsonObject; if (o != null && o.str("nb") == id && !o.truthy("purged")) o.with("nb" to p("")) else e })
        }
        kv.put(NotebookKeys.NOTEBOOKS, JsonArray(arr(kv.get(NotebookKeys.NOTEBOOKS)).filter { (it as? JsonObject)?.str("id") != id }).enc())
    }

    /** The web's duplicateNote(): "(copy)", unpinned, same notebook, tags, label and template. */
    suspend fun duplicate(n: StudyNote): String? {
        if (n.locked || n.imported) return null
        val now = clock()
        val id = newId()
        val o = JsonObject(buildMap {
            put("id", p(id)); put("nb", p(n.notebook)); put("title", p(n.title.ifEmpty { "Untitled" }.take(93) + " (copy)")); put("body", p(n.body))
            put("tags", JsonArray(n.tags.map { p(it) })); n.color?.let { put("color", p(it)) }; put("pinned", p(false)); put("tpl", p(n.template))
            put("created", p(now)); put("updated", p(now))
        })
        putNotes(listOf<JsonElement>(o) + arr(kv.get(NotebookKeys.NOTES)))
        return id
    }

    /** A new empty note with a title, for a [[link]] to a note that doesn't exist yet (the web's newLinkedNote). */
    suspend fun newLinkedNote(title: String, notebook: String): String =
        save(null, notebook, title, "", emptyList(), false, "blank", null)

    suspend fun setSort(sort: String) {
        val m = obj(kv.get(NotebookKeys.META))
        if (m.str("sort") != sort) kv.put(NotebookKeys.META, m.with("sort" to p(sort)).enc())
    }

    /**
     * Manual order (the web's wireReorder move): every live note gets rank 0..n in the current manual order, with [id]
     * moved to where [targetId] was. Only notes whose rank changes get a new `updated`, as on the web.
     */
    suspend fun reorder(id: String, targetId: String) {
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val live = raw.withIndex().filter { (_, e) -> val o = e as? JsonObject; o != null && o.str("id") != null && !o.truthy("purged") && !o.truthy("trash") && !o.truthy("archive") }
        val order = live.sortedWith(compareBy<IndexedValue<JsonElement>> { (it.value as JsonObject).double("rank") ?: Double.MAX_VALUE }
            .thenByDescending { (it.value as JsonObject).long("updated") ?: 0 }).toMutableList()
        val from = order.indexOfFirst { (it.value as JsonObject).str("id") == id }
        val to = order.indexOfFirst { (it.value as JsonObject).str("id") == targetId }
        if (from < 0 || to < 0 || from == to) return
        order.add(to, order.removeAt(from))
        val now = clock()
        order.forEachIndexed { j, iv ->
            val o = iv.value as JsonObject
            if (o.double("rank") != j.toDouble()) raw[iv.index] = o.with("rank" to p(j), "updated" to p(now))
        }
        putNotes(raw)
    }

    /** Edit-in-Notebook from Writings (the web's openWritingDraft): the note already posted as [w], or a new one with its text. */
    suspend fun noteForWriting(existingIds: List<String>, title: String, body: String): String {
        val own = state().notes.firstOrNull { it.source == NoteSource.NEW && it.id in existingIds && !it.trash }
        if (own != null) return own.id
        val nb = ensureDefaultNotebook()
        return save(null, nb, title.ifEmpty { "Untitled" }, body, emptyList(), false, "blank", null)
    }

    // ---- passcode lock (NoteLock): the same fields the web writes ----------------------------------------------------

    suspend fun rawNote(id: String): JsonObject? =
        arr(kv.get(NotebookKeys.NOTES)).firstOrNull { (it as? JsonObject)?.str("id") == id && !(it as JsonObject).truthy("purged") } as? JsonObject

    /**
     * Saves an open locked note (the web's commit + queueSeal): the words are sealed with the note's key, `body` stays ""
     * and `updated` always moves forward. Returns the id.
     */
    suspend fun saveLocked(id: String, key: NoteLock.Key, notebook: String, title: String, body: String, tags: List<String>, pinned: Boolean, links: List<String>): String {
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val i = raw.indexOfFirst { (it as? JsonObject)?.str("id") == id }
        val prev = raw.getOrNull(i) as? JsonObject ?: error("Note not found")
        val lock = NoteLock.seal(key, body.trimEnd(), id, links)
        val cleanTags = tags.map { it.trim().removePrefix("#").lowercase() }.filter { it.isNotEmpty() }.distinct().take(12)
        raw[i] = prev.with(
            "nb" to p(notebook), "title" to p(title.trim().take(100)), "body" to p(""), "tags" to JsonArray(cleanTags.map { p(it) }),
            "pinned" to p(pinned), "lock" to lock, "updated" to p(maxOf(clock(), (prev.long("updated") ?: 0) + 1)),
        )
        putNotes(raw)
        return id
    }

    /** "Lock with a passcode": the words move into the sealed lock, the body becomes "". */
    suspend fun lockNote(id: String, key: NoteLock.Key, body: String, links: List<String>) =
        change(id, "lock" to NoteLock.seal(key, body.trimEnd(), id, links), "body" to p(""))

    /** "Remove passcode lock": the words go back into the body. */
    suspend fun unlockNote(id: String, body: String) = change(id, "lock" to null, "body" to p(body))

    /** The web's duplicateNote for a locked v2 note: the copy is sealed again with the same key under its own id. */
    suspend fun duplicateLocked(n: StudyNote, key: NoteLock.Key, body: String, links: List<String>): String {
        val now = clock()
        val id = newId()
        val o = JsonObject(buildMap {
            put("id", p(id)); put("nb", p(n.notebook)); put("title", p(n.title.ifEmpty { "Untitled" }.take(93) + " (copy)")); put("body", p(""))
            put("tags", JsonArray(n.tags.map { p(it) })); n.color?.let { put("color", p(it)) }; put("pinned", p(false)); put("tpl", p(n.template))
            put("created", p(now)); put("updated", p(now)); put("lock", NoteLock.seal(key, body, id, links))
        })
        putNotes(listOf<JsonElement>(o) + arr(kv.get(NotebookKeys.NOTES)))
        return id
    }

    /** Writes whole fields of a note as given (live editing's base, a shared-note mirror). */
    suspend fun putFields(id: String, vararg fields: Pair<String, JsonElement?>) {
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val i = raw.indexOfFirst { (it as? JsonObject)?.str("id") == id && !(it as JsonObject).truthy("purged") }
        if (i < 0) return
        raw[i] = (raw[i] as JsonObject).with(*fields)
        putNotes(raw)
    }

    /**
     * The web's bulkNotes(): changes each of [ids] that is a Study Notebook note not in Trash, not archived and not locked,
     * with `updated` moved on, in one write. [action] is "move" (to notebook [value], "" = No notebook), "tag" (adds the
     * comma-separated tags in [value], at most 12 per note) or "trash". Returns how many notes changed.
     */
    suspend fun bulk(ids: Set<String>, action: String, value: String = ""): Int {
        val now = clock()
        val raw = arr(kv.get(NotebookKeys.NOTES)).toMutableList()
        val add = value.split(",").map { it.trim().removePrefix("#").lowercase() }.filter { it.isNotEmpty() }
        var count = 0
        for (i in raw.indices) {
            val o = raw[i] as? JsonObject ?: continue
            val id = o.str("id") ?: continue
            if (id !in ids || o.truthy("purged") || o.truthy("trash") || o.truthy("archive") || o.truthy("lock")) continue
            raw[i] = when (action) {
                "move" -> o.with("nb" to p(value))
                "tag" -> {
                    val old = (o["tags"] as? JsonArray)?.mapNotNull { (it as? kotlinx.serialization.json.JsonPrimitive)?.contentOrNull } ?: emptyList()
                    o.with("tags" to JsonArray((old + add).distinct().take(12).map { p(it) }))
                }
                "trash" -> o.with("trash" to p(true), "trashedAt" to p(now))
                else -> continue
            }.with("updated" to p(now))
            count++
        }
        if (count > 0) putNotes(raw)
        return count
    }

    /**
     * The web's importNoteFile(): a UTF-8 .md or .txt file (up to 1 MB) becomes a new note titled by the file name, in
     * [notebook]. Returns the new note's id, or null with the web's message when the file can't be used.
     */
    suspend fun importFile(fileName: String, bytes: ByteArray, notebook: String): Pair<String?, String?> {
        if (!Regex("\\.(md|txt)$", RegexOption.IGNORE_CASE).containsMatchIn(fileName) || bytes.size > 1048576) return null to "Choose a .md or .txt file under 1 MB."
        val text = runCatching { bytes.decodeToString() }.getOrNull() ?: return null to "Could not read this file."
        val now = clock(); val id = newId()
        val title = fileName.replace(Regex("\\.(md|txt)$", RegexOption.IGNORE_CASE), "").take(100)
        addRaw(listOf(JsonObject(linkedMapOf("id" to p(id), "nb" to p(notebook), "title" to p(title), "body" to p(text.removePrefix("\uFEFF").replace(Regex("\r\n?"), "\n")),
            "tags" to JsonArray(emptyList()), "tpl" to p("blank"), "created" to p(now), "updated" to p(now)))))
        return id to null
    }

    /** Adds notes at the top of the list (imports, shared-note mirrors). */
    suspend fun addRaw(notes: List<JsonObject>) { if (notes.isNotEmpty()) putNotes(notes + arr(kv.get(NotebookKeys.NOTES))) }

    /** The "Shared with me" notebook (the web's sharedBook()). */
    suspend fun sharedBook(): String {
        val a = arr(kv.get(NotebookKeys.NOTEBOOKS))
        if (a.none { (it as? JsonObject)?.str("id") == SHARED_NB }) {
            val nb = JsonObject(mapOf("id" to p(SHARED_NB), "name" to p("Shared with me"), "color" to p("sky"), "created" to p(clock())))
            kv.put(NotebookKeys.NOTEBOOKS, JsonArray(a + nb).enc())
        }
        return SHARED_NB
    }

    /** meta.paper ("clean" | "parchment" | "lined") and meta.insTr ("kjv" | "asv"), as the web keeps them. */
    suspend fun setMeta(key: String, value: String) {
        val m = obj(kv.get(NotebookKeys.META))
        if (m.str(key) != value) kv.put(NotebookKeys.META, m.with(key to p(value)).enc())
    }
    suspend fun meta(key: String): String? = obj(kv.get(NotebookKeys.META)).str(key)

    companion object {
        const val TRASH_DAYS = 30
        const val SHARED_NB = "nb_shared"
        const val TOMBSTONE_DAYS = 400
        const val DAY = 86_400_000L
        fun trashedAt(n: StudyNote): Long = n.raw.long("trashedAt") ?: n.updated
        fun daysLeft(n: StudyNote, now: Long): Int = maxOf(0, kotlin.math.ceil((trashedAt(n) + TRASH_DAYS * DAY - now) / DAY.toDouble()).toInt())
    }

    // ---- decoding -------------------------------------------------------------------------------------------------

    private fun decode(nbs: String?, notes: String?, meta: String?, verseNotes: String?, oldNb: String?, passage: String?): NotebookState {
        val m = obj(meta)
        val pins = (m["pins"] as? JsonObject)?.keys ?: emptySet()
        val converted = m["converted"] as? JsonObject ?: JsonObject(emptyMap())
        fun conv(id: String, upd: Long?): Boolean {
            val c = converted[id] as? JsonObject ?: return false
            return upd == null || upd == 0L || upd <= (c.long("at") ?: 0)
        }
        val books = arr(nbs).mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            val id = o.str("id") ?: return@mapNotNull null
            Notebook(id, o.str("name") ?: "Notebook", o.str("color") ?: "gold")
        }
        val own = arr(notes).mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            val id = o.str("id") ?: return@mapNotNull null
            if (o.truthy("purged")) return@mapNotNull null
            val lock = o.truthy("lock")
            StudyNote(
                id = id, notebook = o.str("nb") ?: "", title = o.str("title") ?: "", body = if (lock) "" else o.str("body") ?: "",
                tags = (o["tags"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content } ?: emptyList(),
                pinned = o.truthy("pinned"), template = o.str("tpl") ?: "blank", created = o.long("created") ?: 0, updated = o.long("updated") ?: o.long("created") ?: 0,
                trash = o.truthy("trash"), archive = o.truthy("archive"), locked = lock, shared = o.truthy("shared"), color = o.str("color"),
                rank = (o["rank"] as? JsonPrimitive)?.content?.toDoubleOrNull(), raw = o,
            )
        }
        val imported = ArrayList<StudyNote>()
        val virtual = ArrayList<Notebook>()
        val legacy = obj(verseNotes)
        for ((k, v) in legacy) {
            val n = v as? JsonObject ?: continue
            val text = n.str("text")?.takeIf { it.isNotEmpty() } ?: continue
            val id = "leg:$k"
            if (conv(id, n.long("updated"))) continue
            val b = n.int("bookIdx")
            val r = if (b != null && b in Books.all.indices) Ref(b, n.int("chapter") ?: 1, n.int("verseNum")?.takeIf { it > 0 }, n.int("verseEnd")?.takeIf { it > 0 }) else null
            imported += StudyNote(id, "leg", n.str("ref") ?: "Verse note", text, emptyList(), id in pins, "blank",
                n.long("added") ?: n.long("updated") ?: 0, n.long("updated") ?: n.long("added") ?: 0,
                source = NoteSource.LEGACY, verseText = n.str("verseText") ?: "", version = n.str("version"), ref0 = r, raw = n)
        }
        if (imported.isNotEmpty() || legacy.isNotEmpty()) virtual += Notebook("leg", "Verse notes", "slate", true, "Notes you wrote on verses in the reader")
        var anyPassage = false
        for ((_, v) in obj(passage)) {
            val n = v as? JsonObject ?: continue
            if (n.truthy("deleted")) continue
            val text = n.str("text")?.takeIf { it.isNotEmpty() } ?: continue
            val b = n.int("b") ?: continue
            val c = n.int("c") ?: continue
            if (b !in Books.all.indices || c < 1) continue
            val id = "passage:" + (n.str("id") ?: continue)
            if (conv(id, n.long("updated"))) continue
            anyPassage = true
            imported += StudyNote(id, "passage", Books[b].name + " " + c, text, emptyList(), id in pins, "blank",
                n.long("created") ?: 0, n.long("updated") ?: n.long("created") ?: 0, source = NoteSource.PASSAGE, ref0 = Ref(b, c), raw = n)
        }
        if (anyPassage) virtual += Notebook("passage", "Chapter notes", "slate", true, "From the old split screen")
        val old = obj(oldNb)
        val pages = (old["pages"] as? JsonArray)?.mapNotNull { (it as? JsonObject)?.takeIf { p -> p.str("id") != null } } ?: emptyList()
        val pids = pages.map { it.str("id")!! }.toSet()
        val first = pages.firstOrNull()?.str("id") ?: "main"
        val usedPages = HashSet<String>()
        for (e in (old["notes"] as? JsonArray) ?: JsonArray(emptyList())) {
            val n = e as? JsonObject ?: continue
            val nid = n.str("id") ?: continue
            val id = "old:$nid"
            if (conv(id, n.long("updated"))) continue
            val parts = ArrayList<String>()
            n.str("summary")?.takeIf { it.isNotEmpty() }?.let { parts += (if (n.str("kind") == "chapter") "## AI chapter summary\n" else "## AI summary\n") + it }
            n.str("thoughts")?.takeIf { it.isNotEmpty() }?.let { parts += (if (n.str("kind") == "free") "" else "## My thoughts\n") + it }
            val b = n.int("bookIdx")
            val ch = n.int("chapter")
            val r = if (b != null && b in Books.all.indices && ch != null && ch > 0) Ref(b, ch, n.int("verseNum")?.takeIf { it > 0 }) else null
            val page = n.str("pageId")?.takeIf { it in pids } ?: first
            usedPages += page
            imported += StudyNote(id, "old:$page", n.str("title")?.takeIf { it.isNotEmpty() } ?: n.str("ref")?.takeIf { it.isNotEmpty() } ?: "Note",
                parts.joinToString("\n\n"), emptyList(), id in pins, "blank", n.long("created") ?: 0, n.long("updated") ?: n.long("created") ?: 0,
                source = NoteSource.OLD, verseText = n.str("verseText") ?: "", version = n.str("version"), ref0 = r, raw = n)
        }
        for (pg in pages) { val pid = pg.str("id")!!; if (pid in usedPages) virtual += Notebook("old:$pid", pg.str("name") ?: "Notes", "slate", true, "From your earlier notebook pages") }
        return NotebookState(books, virtual, own + imported, m.str("sort") ?: "recent", m.str("mode")?.takeIf { it == "split" || it == "preview" } ?: "write",
            m.str("paper")?.takeIf { it in PAPERS.map { p -> p.first } } ?: "clean", if (m.str("insTr") == "asv") "asv" else "kjv")
    }
}

/** The web's filtered(): which notes a list shows, in its order. [nb] is "all", "pinned", "archive", "trash" or a notebook id. */
fun NotebookState.filtered(nb: String, query: String, tag: String? = null): List<StudyNote> {
    var items = notes
    items = when (nb) {
        "trash" -> items.filter { it.trash }
        "archive" -> items.filter { it.archive && !it.trash }
        else -> items.filter { !it.trash && !it.archive }
    }
    if (nb == "pinned") items = items.filter { it.pinned } else if (nb !in setOf("all", "trash", "archive")) items = items.filter { it.notebook == nb }
    if (tag != null) items = items.filter { tag in it.tags }
    val q = query.trim().lowercase()
    if (q.isNotEmpty()) {
        val qr = Refs.find(query.trim().replaceFirstChar { it.uppercase() }).firstOrNull()?.ref
        items = items.filter { i ->
            val hay = (i.title + "\n" + (if (i.locked) "" else i.body + "\n" + i.verseText) + "\n" + i.tags.joinToString(" ") + "\n" + i.refs.joinToString(" ") { it.label }).lowercase()
            hay.contains(q) || (qr != null && i.refs.any { it.b == qr.b && it.c == qr.c })
        }
    }
    val bookKey = { i: StudyNote -> i.refs.firstOrNull()?.let { it.b * 1_000_000L + it.c * 1000L + (it.v ?: 0) } ?: 9_000_000_000L }
    val cmp: Comparator<StudyNote> = when (sort) {
        "manual" -> compareBy<StudyNote> { it.rank ?: Double.MAX_VALUE }.thenByDescending { it.updated }
        "title" -> compareByDescending<StudyNote> { it.pinned }.thenBy(String.CASE_INSENSITIVE_ORDER) { it.title }
        "book" -> compareByDescending<StudyNote> { it.pinned }.thenBy(bookKey).thenByDescending { it.updated }
        else -> compareByDescending<StudyNote> { it.pinned }.thenByDescending { it.updated }
    }
    return items.sortedWith(cmp)
}
