package com.bibley.feature.notebook.data

/**
 * [[note links]] as bibley-study-notebook.js keeps them: `[[note-id|title when linked]]`, or `[[Title]]` typed by hand.
 * Stored as text in the note; a chip always shows the linked note's current title. Pure Kotlin.
 */
object NoteLinks {
    val RX = Regex("\\[\\[([^\\[\\]\\n|]{1,120})(?:\\|([^\\[\\]\\n]{0,200}))?\\]\\]")

    enum class State { OK, TRASH, LOCKED, ARCHIVED, GONE, MISSING, UNRESOLVED }
    data class Resolved(val id: String?, val title: String, val state: State)

    private fun normT(t: String?) = (t ?: "").trim().replace(Regex("\\s+"), " ").lowercase()

    /** The web's resolveLink(ref, label). [label] null means the link had no "|title" part. */
    fun resolve(s: NotebookState, purged: Set<String>, ref: String, label: String?): Resolved {
        val r = ref.trim()
        val own = s.notes.filter { it.source == NoteSource.NEW }
        var n = own.firstOrNull { it.id == r }
        if (n == null && r in purged) return Resolved(r, label?.ifEmpty { null } ?: "Deleted note", State.GONE)
        if (n == null && label == null) {
            val k = normT(r)
            n = own.filter { normT(it.title) == k && k.isNotEmpty() }.let { m -> m.firstOrNull { !it.trash } ?: m.firstOrNull() }
        }
        if (n == null) return if (label == null) Resolved(null, r, State.UNRESOLVED) else Resolved(r, label.ifEmpty { r }, State.MISSING)
        return Resolved(n.id, n.title.ifEmpty { "Untitled" }, when { n.trash -> State.TRASH; n.locked -> State.LOCKED; n.archive -> State.ARCHIVED; else -> State.OK })
    }

    /** True when [body] links to the note [id] (by id, or by its [title] in a hand-typed [[Title]]). */
    fun linksTo(body: String, id: String, title: String): Boolean {
        val t = normT(title)
        return RX.findAll(body).any { m -> m.groupValues[1].trim() == id || (m.groups[2] == null && t.isNotEmpty() && normT(m.groupValues[1]) == t) }
    }

    data class Backlink(val note: StudyNote, val snippet: String, val locked: Boolean)

    /** "Linked from": the notes (not in Trash) that link to [id]. Locked notes show by title only. */
    fun backlinks(s: NotebookState, id: String, title: String): List<Backlink> = s.notes
        .filter { it.source == NoteSource.NEW && it.id != id && !it.trash }
        .mapNotNull { n ->
            if (n.locked) {
                val links = (n.raw["lock"] as? kotlinx.serialization.json.JsonObject)?.get("links") as? kotlinx.serialization.json.JsonArray
                val hit = links?.any { (it as? kotlinx.serialization.json.JsonPrimitive)?.content == id } ?: linksTo(n.raw.str("body") ?: "", id, title)
                if (hit) Backlink(n, "Locked note", true) else null
            } else {
                val m = RX.findAll(n.body).firstOrNull { mm -> linksTo(mm.value, id, title) } ?: return@mapNotNull null
                Backlink(n, snippet(n.body, m.range.first, m.value.length), false)
            }
        }

    private fun snippet(body: String, i: Int, len: Int): String {
        val a = body.lastIndexOf('\n', (i - 1).coerceAtLeast(0)).let { if (it < 0 || i == 0) 0 else it + 1 }
        val z = body.indexOf('\n', i + len).let { if (it < 0) body.length else it }
        var line = Markdown.plain(body.substring(maxOf(a, i - 90), minOf(z, i + len + 90))).replace(Regex("\\s+"), " ").trim()
        if (line.length > 150) line = line.take(147) + "\u2026"
        return (if (i - 90 > a) "\u2026" else "") + line
    }

    /** Ids of notes deleted for good (tombstones), so a link to one says "deleted" instead of "missing". */
    fun purgedIds(rawNotes: String?): Set<String> = arr(rawNotes).mapNotNull { (it as? kotlinx.serialization.json.JsonObject)?.takeIf { o -> o.truthy("purged") }?.str("id") }.toSet()

    /** Replaces a hand-typed [[Title]] with [[id|Title]] once that note exists (the web's followLink → create). */
    fun bindTitle(body: String, title: String, id: String): String =
        body.replace("[[" + title + "]]", "[[" + id + "|" + title.replace(Regex("[\\[\\]|\\n]"), " ") + "]]")
}
