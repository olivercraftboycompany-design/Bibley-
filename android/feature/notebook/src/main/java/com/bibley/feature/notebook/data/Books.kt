package com.bibley.feature.notebook.data

import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** One page of a book: {id, chapter, title, body, created, updated}. A non-empty [chapter] starts a chapter there. */
data class BookPage(val id: String, val chapter: String, val title: String, val body: String, val created: Long, val updated: Long, val raw: JsonObject) {
    /** The web's pageLabel(). */
    val label: String get() = title.trim().ifEmpty { Markdown.snippet(body, 70) }.ifEmpty { "Untitled page" }
    val words: Int get() = BooksRepository.wcount(body)
}

/** A book (bibley_nb_v1_books): {id, title, subtitle, author, cover, created, updated, pages[]}; [raw] keeps unknown fields. */
data class StudyBook(
    val id: String, val title: String, val subtitle: String, val author: String, val cover: String,
    val created: Long, val updated: Long, val pages: List<BookPage>, val raw: JsonObject,
) {
    data class Chapter(val title: String, val pages: List<Pair<BookPage, Int>>)

    /** The web's chaptersOf(): pages grouped by chapter, each with its 1-based page number. */
    fun chapters(): List<Chapter> {
        val out = ArrayList<Pair<String, MutableList<Pair<BookPage, Int>>>>()
        pages.forEachIndexed { i, p ->
            val ch = p.chapter.trim()
            if (ch.isNotEmpty() || out.isEmpty()) out += ch to mutableListOf()
            out.last().second += p to i + 1
        }
        return out.map { Chapter(it.first, it.second) }
    }

    /** The web's chapterAt(): the chapter the page at [i] is in. */
    fun chapterAt(i: Int): String {
        var k = minOf(i, pages.size - 1)
        while (k >= 0) { val c = pages[k].chapter.trim(); if (c.isNotEmpty()) return c; k-- }
        return ""
    }

    val chapterCount: Int get() = chapters().count { it.title.isNotEmpty() }
    val words: Int get() = pages.sumOf { it.words }
    val displayTitle: String get() = title.ifEmpty { "Untitled book" }
}

/** The book covers (the web's COVERS): key, name, gradient start and end. */
data class BookCover(val key: String, val name: String, val from: Long, val to: Long, val angle: Int = 155)

/**
 * Books as bibley-study-notebook.js keeps them (bks / saveBk / newPage / addPage / movePage / deletePage / bookMd).
 * Pure Kotlin on [KvStore]; every write keeps fields we don't know.
 */
class BooksRepository(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    private val ids = StudyNotebookRepository(kv, clock)

    fun observe(): Flow<List<StudyBook>> = kv.observe(NotebookKeys.BOOKS).map { decode(it) }
    suspend fun all(): List<StudyBook> = decode(kv.get(NotebookKeys.BOOKS))
    suspend fun book(id: String): StudyBook? = all().firstOrNull { it.id == id }

    private fun rawList(s: String?): MutableList<JsonElement> = arr(s).toMutableList()

    /** The web's saveBk(b): replaces the book in place (or adds it) with `updated` moved on. */
    private suspend fun write(id: String, f: (JsonObject) -> JsonObject?) {
        val a = rawList(kv.get(NotebookKeys.BOOKS))
        val i = a.indexOfFirst { (it as? JsonObject)?.str("id") == id }
        if (i < 0) return
        val next = f(a[i] as JsonObject)
        if (next == null) a.removeAt(i) else a[i] = next.with("updated" to p(clock()))
        kv.put(NotebookKeys.BOOKS, JsonArray(a).enc())
    }

    private fun pagesOf(b: JsonObject): MutableList<JsonObject> =
        ((b["pages"] as? JsonArray) ?: JsonArray(emptyList())).mapNotNull { (it as? JsonObject)?.takeIf { p -> p.str("id") != null } }.toMutableList()

    private fun newPage(chapter: String = ""): JsonObject {
        val t = clock()
        return JsonObject(linkedMapOf("id" to p(ids.newId("pg_")), "chapter" to p(chapter), "title" to p(""), "body" to p(""), "created" to p(t), "updated" to p(t)))
    }

    /** "Create book": a first page titled "Chapter 1". Returns the book id. */
    suspend fun create(title: String, subtitle: String, author: String, cover: String): String {
        val t = clock()
        val id = ids.newId("bk_")
        val b = JsonObject(linkedMapOf("id" to p(id), "title" to p(title.trim().take(80)), "subtitle" to p(subtitle.trim().take(120)), "author" to p(author.trim().take(80)),
            "cover" to p(cover), "created" to p(t), "updated" to p(t), "pages" to JsonArray(listOf(newPage("Chapter 1")))))
        kv.put(NotebookKeys.BOOKS, JsonArray(rawList(kv.get(NotebookKeys.BOOKS)) + b).enc())
        return id
    }

    suspend fun editDetails(id: String, title: String, subtitle: String, author: String, cover: String) = write(id) {
        it.with("title" to p(title.trim().take(80)), "subtitle" to p(subtitle.trim()), "author" to p(author.trim()), "cover" to p(cover))
    }

    suspend fun delete(id: String) = write(id) { null }

    /** Adds a page (after [afterPage] when given, else at the end). Returns the new page id. */
    suspend fun addPage(bookId: String, chapter: String = "", afterPage: String? = null): String? {
        var pid: String? = null
        write(bookId) { b ->
            val ps = pagesOf(b)
            val np = newPage(chapter); pid = np.str("id")
            val i = if (afterPage != null) ps.indexOfFirst { it.str("id") == afterPage } else -1
            if (i >= 0) ps.add(i + 1, np) else ps.add(np)
            b.with("pages" to JsonArray(ps))
        }
        return pid
    }

    /** The web's commitPage(): saves only when something changed. Returns false when the page is gone. */
    suspend fun savePage(bookId: String, pageId: String, title: String, body: String, chapter: String): Boolean {
        val b = book(bookId) ?: return false
        val pg = b.pages.firstOrNull { it.id == pageId } ?: return false
        val t = title.trim(); val text = body.trimEnd(); val ch = chapter.trim()
        if (t == pg.title && text == pg.body && ch == pg.chapter) return true
        write(bookId) { o ->
            val ps = pagesOf(o).map { if (it.str("id") == pageId) it.with("title" to p(t), "body" to p(text), "chapter" to p(ch), "updated" to p(clock())) else it }
            o.with("pages" to JsonArray(ps))
        }
        return true
    }

    /** The web's movePage(): swaps with the neighbour; a chapter title stays where the chapter starts. */
    suspend fun movePage(bookId: String, pageId: String, d: Int): Int? {
        var moved: Int? = null
        write(bookId) { o ->
            val ps = pagesOf(o)
            val i = ps.indexOfFirst { it.str("id") == pageId }; val j = i + d
            if (i < 0 || j < 0 || j >= ps.size) return@write o
            val lo = minOf(i, j)
            var a = ps[lo]; var b = ps[lo + 1]
            val la = (a.str("chapter") ?: "").trim(); val lb = (b.str("chapter") ?: "").trim()
            if (la.isNotEmpty() && lb.isEmpty()) { b = b.with("chapter" to a["chapter"]); a = a.with("chapter" to p("")) }
            ps[lo] = b; ps[lo + 1] = a
            moved = j
            o.with("pages" to JsonArray(ps))
        }
        return moved
    }

    /** The web's deletePage(): a chapter title moves to the next page when that page has none. Returns the index removed. */
    suspend fun deletePage(bookId: String, pageId: String): Int? {
        var at: Int? = null
        write(bookId) { o ->
            val ps = pagesOf(o)
            val i = ps.indexOfFirst { it.str("id") == pageId }
            if (i < 0) return@write o
            val gone = ps.removeAt(i)
            val nx = ps.getOrNull(i)
            if ((gone.str("chapter") ?: "").trim().isNotEmpty() && nx != null && (nx.str("chapter") ?: "").trim().isEmpty()) ps[i] = nx.with("chapter" to gone["chapter"])
            at = i
            o.with("pages" to JsonArray(ps))
        }
        return at
    }

    companion object {
        val COVERS = listOf(
            BookCover("gold", "Gold", 0xFFC9A867, 0xFF6B4F12), BookCover("sage", "Sage", 0xFF8FA58A, 0xFF13291D), BookCover("sky", "Sky", 0xFF7FA3B8, 0xFF0C2A40),
            BookCover("lavender", "Lavender", 0xFF9C90B8, 0xFF1B1233), BookCover("rose", "Rose", 0xFFB88A96, 0xFF2C0C12), BookCover("clay", "Clay", 0xFFB98A6E, 0xFF7B501B),
            BookCover("slate", "Slate", 0xFF8590A8, 0xFF141B2E), BookCover("sunset", "Sunset", 0xFF321355, 0xFF9D4719, 135), BookCover("aurora", "Aurora", 0xFF0B5560, 0xFF4B2A85, 135),
            BookCover("black", "True black", 0xFF141B2E, 0xFF000000),
        )
        fun cover(key: String?): BookCover = COVERS.firstOrNull { it.key == key } ?: COVERS[0]

        fun decode(s: String?): List<StudyBook> = arr(s).mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            val id = o.str("id") ?: return@mapNotNull null
            val pages = ((o["pages"] as? JsonArray) ?: JsonArray(emptyList())).mapNotNull { pe ->
                val po = pe as? JsonObject ?: return@mapNotNull null
                val pid = po.str("id") ?: return@mapNotNull null
                BookPage(pid, po.str("chapter") ?: "", po.str("title") ?: "", po.str("body") ?: "", po.long("created") ?: 0, po.long("updated") ?: 0, po)
            }
            StudyBook(id, o.str("title") ?: "", o.str("subtitle") ?: "", o.str("author") ?: "", o.str("cover") ?: "gold",
                o.long("created") ?: 0, o.long("updated") ?: 0, pages, o)
        }

        fun wcount(t: String): Int = Regex("[A-Za-z0-9\\u00c0-\\u024f']+").findAll(t).count()

        /** The web's bookMd(): title, subtitle, author, contents, then each chapter and page. */
        fun markdown(b: StudyBook): String {
            val l = mutableListOf("# " + b.displayTitle)
            if (b.subtitle.isNotEmpty()) l += listOf("", "_" + b.subtitle + "_")
            if (b.author.isNotEmpty()) l += listOf("", "by " + b.author)
            val chs = b.chapters()
            l += listOf("", "## Contents", "")
            chs.forEach { ch ->
                if (ch.title.isNotEmpty()) l += "- ${ch.title} \u00b7 p. ${ch.pages[0].second}"
                ch.pages.forEach { (pg, n) -> if (pg.title.trim().isNotEmpty()) l += (if (ch.title.isNotEmpty()) "  " else "") + "- ${pg.title.trim()} \u00b7 p. $n" }
            }
            chs.forEach { ch ->
                if (ch.title.isNotEmpty()) l += listOf("", "---", "", "## " + ch.title)
                ch.pages.forEach { (pg, n) ->
                    l += ""
                    if (pg.title.trim().isNotEmpty()) l += listOf("### " + pg.title.trim(), "")
                    val body = pg.body.trim()
                    if (body.isNotEmpty()) l += listOf(body, "")
                    l += "_\u2014 $n \u2014_"
                }
            }
            return l.joinToString("\n").replace(Regex("\n{3,}"), "\n\n").trim() + "\n"
        }
    }
}
