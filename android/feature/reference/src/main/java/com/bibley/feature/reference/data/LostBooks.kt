package com.bibley.feature.reference.data

import kotlinx.serialization.json.Json

/**
 * Lost Books (lostbooks.js). The catalog (books, shelves, notes, what is missing) is bundled as
 * `lost-books-catalog.json`, generated from lostbooks.js; the texts are the web's `lost-books-*.json` files.
 */
class LostBooks(private val files: RefFiles) {
    data class Book(val id: String, val title: String, val group: String, val file: String, val intro: String, val credit: String,
                    val chapterLabel: String, val parts: List<String>, val lost: Boolean) {
        val partsLabel: String get() = if (lost) "Reference entry" else parts.size.toString() + " " + when {
            parts.size == 1 -> "part"; chapterLabel == "Chapter" -> "chapters"; else -> "parts"
        }
        fun label(c: Int) = if (parts.size == 1) title else title + " " + parts.getOrElse(c) { "" }
    }
    data class Catalog(val groups: List<String>, val groupNote: Map<String, String>, val skipped: List<Pair<String, String>>, val books: List<Book>) {
        fun book(id: String) = books.firstOrNull { it.id == id }
        val full: Int get() = books.count { !it.lost }
        val lost: Int get() = books.size - full

        /** The library search: every word must be in the title, shelf, intro or credit. */
        fun filter(query: String, shelf: String = "all"): List<Pair<String, List<Book>>> {
            val ws = fold(query).trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
            fun match(b: Book) = ws.isEmpty() || fold(b.title + " " + b.group + " " + b.intro + " " + b.credit).let { t -> ws.all { t.contains(it) } }
            return groups.filter { shelf == "all" || shelf == it }.map { g -> g to books.filter { it.group == g && match(it) } }.filter { it.second.isNotEmpty() }
        }
    }
    /** A verse: `[number, text, heading]`. */
    data class Verse(val n: String, val text: String, val heading: String)
    data class Chapter(val heading: String, val pre: String, val verses: List<Verse>)

    @Volatile private var cat: Catalog? = null

    suspend fun catalog(): Catalog {
        cat?.let { return it }
        return parse(files.text("lost-books-catalog.json")).also { cat = it }
    }

    suspend fun chapter(b: Book, c: Int): Chapter? {
        val ch = files.json(b.file)[b.id][c] ?: return null
        return Chapter(ch["h"].str(), ch["pre"].str(), ch["v"].arr().map { Verse(it[0].str(), it[1].str(), it[2].str()) })
    }

    companion object {
        fun parse(text: String): Catalog {
            val r = Json.parseToJsonElement(text)
            return Catalog(
                r["groups"].arr().map { it.str() },
                r["groupNote"].obj().mapValues { it.value.str() },
                r["skipped"].arr().map { it[0].str() to it[1].str() },
                r["books"].arr().map { b ->
                    Book(b["id"].str(), b["t"].str(), b["g"].str(), b["f"].str(), b["i"].str(), b["cr"].str(), b["cl"].str(),
                        b["n"].arr().map { it.str() }, (b["lost"] as? kotlinx.serialization.json.JsonPrimitive)?.content.let { it != null && it != "false" && it != "0" && it != "" })
                },
            )
        }
    }
}
