package com.bibley.feature.notes.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** The five highlight colours, their hex (bibley-legend.js HEX) and the suggested names (DEF). */
object HighlightColors {
    val ALL = listOf("yellow", "green", "blue", "pink", "purple")
    val HEX = mapOf("yellow" to 0xFFE9CF7AL, "green" to 0xFF9FCFAEL, "blue" to 0xFF9DBDE6L, "pink" to 0xFFE3A9C3L, "purple" to 0xFFB9ADDFL)
    val DEFAULT_NAMES = mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy")
    const val LABELS_KEY = "bibley_hl_labels_v1"
    fun hex(c: String?): Long = HEX[c] ?: HEX.getValue("yellow")
}

/** One row of My Bible (bibley-features.js myBibleItems): a verse with any of highlight / note / bookmark, or a bookmarked chapter. */
data class MyBibleItem(
    val chapterOnly: Boolean,
    val key: String?,
    val b: Int,
    val c: Int,
    val v: Int?,
    val verses: List<Int>?,
    val ref: String,
    val text: String,
    val color: String?,
    val note: String?,
    val bookmarked: Boolean,
    val t: Long,
) {
    val readerRef: Ref get() = Ref(b, c, v, verses?.takeIf { it.size > 1 }?.last())
}

data class MyBibleState(val items: List<MyBibleItem>, val labels: Map<String, String>) {
    val counts: Map<String, Int> get() = mapOf(
        "all" to items.size, "hl" to items.count { it.color != null }, "notes" to items.count { it.note != null }, "bm" to items.count { it.bookmarked },
    )
    /** Highlights per colour (bibley-legend.js counts()). */
    val colorCounts: Map<String, Int> get() = HighlightColors.ALL.associateWith { c -> items.count { it.color == c } }
    fun label(color: String): String = labels[color] ?: HighlightColors.DEFAULT_NAMES[color] ?: color

    /** The web's draw(): filter ("all" | "hl" | "notes" | "bm"), colour (in hl), search, newest first. */
    fun filtered(filter: String, color: String?, query: String): List<MyBibleItem> {
        var list = items.filter {
            filter == "all" || (filter == "hl" && it.color != null && (color == null || it.color == color)) ||
                (filter == "notes" && it.note != null) || (filter == "bm" && it.bookmarked)
        }
        val q = query.trim().lowercase()
        if (q.isNotEmpty()) list = list.filter { (it.ref + " " + it.text + " " + (it.note ?: "")).lowercase().contains(q) }
        return list.sortedByDescending { it.t }
    }
}

private fun refOf(b: Int, c: Int, v: Int?) = Books[b].name + " " + c + (if (v != null && v > 0) ":$v" else "")

/** My Bible's data: highlights, verse notes, verse bookmarks, chapter bookmarks and the colour names, on the web's keys. */
class MyBibleRepository(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    fun observe(): Flow<MyBibleState> = combine(
        kv.observe(WebKeys.HIGHLIGHTS), kv.observe(NotebookKeys.VERSE_NOTES), kv.observe(WebKeys.VERSE_BOOKMARKS),
        kv.observe(WebKeys.BOOKMARKS), kv.observe(HighlightColors.LABELS_KEY),
    ) { hl, notes, vbm, bm, labels -> decode(hl, notes, vbm, bm, labels) }

    suspend fun state(): MyBibleState = decode(kv.get(WebKeys.HIGHLIGHTS), kv.get(NotebookKeys.VERSE_NOTES), kv.get(WebKeys.VERSE_BOOKMARKS),
        kv.get(WebKeys.BOOKMARKS), kv.get(HighlightColors.LABELS_KEY))

    /** Removes a row the way the web's removeItem() does: a chapter bookmark, or the verse's highlight + note + bookmark. */
    suspend fun remove(item: MyBibleItem) {
        if (item.chapterOnly) {
            val a = arr(kv.get(WebKeys.BOOKMARKS)).filterNot { val o = it as? JsonObject; o?.int("bookIdx") == item.b && o.int("chapter") == item.c }
            kv.put(WebKeys.BOOKMARKS, JsonArray(a).enc())
            return
        }
        val key = item.key ?: return
        for (k in listOf(WebKeys.HIGHLIGHTS, NotebookKeys.VERSE_NOTES, WebKeys.VERSE_BOOKMARKS)) {
            val o = obj(kv.get(k))
            if (o.containsKey(key)) kv.put(k, JsonObject(o - key).enc())
        }
    }

    /** bibley-legend.js setLabel(): {name (max 24), updated}. Other colours' entries and unknown fields stay. */
    suspend fun setLabel(color: String, name: String) {
        val all = obj(kv.get(HighlightColors.LABELS_KEY))
        val prev = all[color] as? JsonObject ?: JsonObject(emptyMap())
        kv.put(HighlightColors.LABELS_KEY, all.with(color to prev.with("name" to p(name.trim().take(24)), "updated" to p(clock()))).enc())
    }

    /** "Use the suggested names". */
    suspend fun resetLabels() {
        val now = clock()
        kv.put(HighlightColors.LABELS_KEY, JsonObject(HighlightColors.ALL.associateWith {
            JsonObject(mapOf("name" to p(HighlightColors.DEFAULT_NAMES.getValue(it)), "updated" to p(now)))
        }).enc())
    }

    private fun decode(hlRaw: String?, notesRaw: String?, vbmRaw: String?, bmRaw: String?, labelsRaw: String?): MyBibleState {
        val hls = obj(hlRaw); val ns = obj(notesRaw); val bms = obj(vbmRaw)
        val out = ArrayList<MyBibleItem>()
        val keys = LinkedHashSet<String>().apply { addAll(hls.keys); addAll(ns.keys); addAll(bms.keys) }
        for (k in keys) {
            val a = hls[k] as? JsonObject; val n = ns[k] as? JsonObject; val m = bms[k] as? JsonObject
            val any = a ?: n ?: m ?: continue
            val b = any.int("bookIdx") ?: continue
            if (b !in Books.all.indices) continue
            val c = any.int("chapter") ?: continue
            val v = any.int("verseNum")
            val rng = listOf(m, n, a).firstOrNull { x -> ((x?.get("verses") as? JsonArray)?.size ?: 0) > 1 }
            val verses = (rng?.get("verses") as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() }
            val color = a?.str("color")?.takeIf { it.isNotEmpty() }
            val note = n?.str("text")?.takeIf { it.isNotEmpty() }
            out += MyBibleItem(
                chapterOnly = false, key = k, b = b, c = c, v = v, verses = verses,
                ref = rng?.str("ref")?.takeIf { it.isNotEmpty() } ?: refOf(b, c, v),
                text = a?.str("text")?.takeIf { it.isNotEmpty() } ?: n?.str("verseText")?.takeIf { it.isNotEmpty() } ?: m?.str("text") ?: "",
                color = color, note = note, bookmarked = m != null,
                t = maxOf(a?.long("added") ?: 0, n?.long("updated") ?: 0, m?.long("added") ?: 0),
            )
        }
        for (e in arr(bmRaw)) {
            val o = e as? JsonObject ?: continue
            val b = o.int("bookIdx") ?: continue
            if (b !in Books.all.indices) continue
            val c = o.int("chapter") ?: continue
            out += MyBibleItem(true, null, b, c, null, null, refOf(b, c, null), "Bookmarked chapter", null, null, true, o.long("added") ?: 0)
        }
        val lab = obj(labelsRaw)
        val labels = HighlightColors.ALL.associateWith { c -> (lab[c] as? JsonObject)?.str("name")?.trim()?.takeIf { it.isNotEmpty() } ?: HighlightColors.DEFAULT_NAMES.getValue(c) }
        return MyBibleState(out, labels)
    }
}
