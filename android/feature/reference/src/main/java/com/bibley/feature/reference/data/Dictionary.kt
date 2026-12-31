package com.bibley.feature.reference.data

/** One Easton entry name in the index: [kind] bit 1 = person, bit 2 = place (Theographic links). */
data class DictHit(val term: String, val kind: Int, val rank: Int, val inText: Boolean = false) {
    val kindLabel: String get() = if (kind and 1 != 0) "Person" else if (kind and 2 != 0) "Place" else ""
}

data class DictEntry(val term: String, val body: String, val kind: Int)

/** A run of entry text: plain, or a verse link. */
sealed interface Span {
    data class Text(val text: String) : Span
    data class Link(val text: String, val ref: VerseRef) : Span
}

/**
 * Easton's Bible Dictionary, ported from bibley-tools-worker.js (dict.search / dict.entry) and bibley-dictionary.js
 * (bodyHtml). Reads `eastons-dictionary-index.json` and `eastons-dictionary-N.json`.
 */
class EastonDictionary(private val files: RefFiles) {
    private data class Row(val term: String, val file: Int, val kind: Int, val folded: String)

    @Volatile private var index: List<Row>? = null
    @Volatile private var fileCount = 5

    private suspend fun index(): List<Row> {
        index?.let { return it }
        val ix = files.json("eastons-dictionary-index.json")
        fileCount = ix["files"].int().takeIf { it > 0 } ?: 5
        return ix["t"].arr().map { Row(it[0].str(), it[1].int(), it[2].int(), fold(it[0].str())) }.also { index = it }
    }

    suspend fun search(query: String, full: Boolean = false): List<DictHit> {
        val rows = index()
        val q = fold(query).trim()
        if (q.isEmpty()) return emptyList()
        val starts = ArrayList<DictHit>()
        val has = ArrayList<DictHit>()
        for (r in rows) {
            if (r.folded == q || r.folded.startsWith(q)) starts += DictHit(r.term, r.kind, if (r.folded == q) 0 else 1)
            else if (r.folded.contains(q)) has += DictHit(r.term, r.kind, 2)
        }
        starts.sortWith(compareBy<DictHit> { it.rank }.thenBy { it.term.length })
        val hits = (starts + has).take(60).toMutableList()
        if (full && q.length >= 3 && hits.size < 60) {
            val seen = hits.map { it.term }.toMutableSet()
            val ws = words(q)
            var i = 1
            while (i <= fileCount && hits.size < 80) {
                val ch = files.json("eastons-dictionary-$i.json")
                for (e in ch["e"].arr()) {
                    val t = e[0].str()
                    if (t in seen) continue
                    val fb = fold(e[1].str())
                    if (ws.all { fb.contains(it) }) {
                        hits += DictHit(t, 0, 3, inText = true); seen += t
                        if (hits.size >= 80) break
                    }
                }
                i++
            }
        }
        return hits
    }

    /** Entries starting with [letter] (the A–Z chips): the web searches the letter and keeps names starting with it. */
    suspend fun byLetter(letter: Char): List<DictHit> =
        search(letter.toString()).filter { it.term.uppercase().startsWith(letter.uppercaseChar()) }

    suspend fun entry(term: String): DictEntry? {
        val rows = index()
        val row = rows.firstOrNull { it.term == term } ?: rows.firstOrNull { it.folded == fold(term) } ?: return null
        val ch = files.json("eastons-dictionary-${row.file}.json")
        val e = ch["e"].arr().firstOrNull { it[0].str() == row.term } ?: return null
        return DictEntry(e[0].str(), e[1].str(), row.kind)
    }

    companion object {
        val OSIS = listOf("Gen", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1Sam", "2Sam", "1Kgs", "2Kgs", "1Chr", "2Chr", "Ezra", "Neh", "Esth", "Job", "Ps", "Prov", "Eccl", "Song", "Isa", "Jer", "Lam", "Ezek", "Dan", "Hos", "Joel", "Amos", "Obad", "Jonah", "Mic", "Nah", "Hab", "Zeph", "Hag", "Zech", "Mal",
            "Matt", "Mark", "Luke", "John", "Acts", "Rom", "1Cor", "2Cor", "Gal", "Eph", "Phil", "Col", "1Thess", "2Thess", "1Tim", "2Tim", "Titus", "Phlm", "Heb", "Jas", "1Pet", "2Pet", "1John", "2John", "3John", "Jude", "Rev")
        private val LINK = Regex("\\[\\[([^\\]|]+)\\|([A-Za-z0-9]+)\\.(\\d+)\\.(\\d+)]]")

        /** bodyHtml: paragraphs split on newlines; `[[Ex. 6:20|Exod.6.20]]` becomes a verse link. */
        fun paragraphs(body: String): List<List<Span>> = body.split("\n").filter { it.isNotEmpty() }.map { par ->
            val out = ArrayList<Span>()
            var i = 0
            for (m in LINK.findAll(par)) {
                if (m.range.first > i) out += Span.Text(par.substring(i, m.range.first))
                val b = OSIS.indexOf(m.groupValues[2])
                val v = m.groupValues[4].toInt()
                out += if (b >= 0) Span.Link(m.groupValues[1], VerseRef(b, m.groupValues[3].toInt(), v, v)) else Span.Text(m.groupValues[1])
                i = m.range.last + 1
            }
            if (i < par.length) out += Span.Text(par.substring(i))
            out
        }
    }
}

/**
 * Webster's dictionary (the English word list the web's offline assistant uses): `webster-dictionary-N.json`, each a
 * `{word: definition}` object; files split alphabetically at the same words as bibley-offline-assistant.js.
 */
class WebsterDictionary(private val files: RefFiles) {
    data class Hit(val word: String, val def: String)

    suspend fun search(query: String, limit: Int = 60): List<Hit> {
        val q = fold(query).trim()
        if (q.isEmpty()) return emptyList()
        val d = files.json(fileFor(q)).obj()
        val exact = d[q]?.let { listOf(Hit(q, it.str())) } ?: emptyList()
        val starts = d.keys.filter { it != q && it.startsWith(q) }.sorted().take(limit).map { Hit(it, d[it].str()) }
        return exact + starts
    }

    suspend fun define(word: String): String? {
        val w = fold(word).trim()
        return files.json(fileFor(w)).obj()[w]?.str()
    }

    companion object {
        val SPLITS = listOf("a" to 1, "deceit" to 2, "influence" to 3, "prussian" to 4, "tuck" to 5)
        fun fileFor(word: String): String = "webster-dictionary-" + (SPLITS.lastOrNull { word >= it.first }?.second ?: 1) + ".json"

        /** Numbered senses ("1. … 2. …") as separate lines, like the web's firstSense splitting. */
        fun senses(def: String): List<String> = def.split(Regex("(?=\\b\\d{1,2}\\. )")).map { it.trim() }.filter { it.isNotEmpty() }
    }
}
