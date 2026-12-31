package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Verse text by chapter: the app's BibleRepository in the app, a fake in tests. Returns verse number to text. */
fun interface VerseSource {
    suspend fun chapter(version: String, bookIdx: Int, chapter: Int): Map<Int, String>
}

/** "John 3:16" / "Psalm 23:1-3" -> book, chapter, first and last verse. Books.indexOf knows the web's names. */
data class VerseRef(val b: Int, val c: Int, val from: Int, val to: Int)

fun parseRef(text: String): VerseRef? {
    val m = Regex("^\\s*(.+?)\\s+(\\d+)(?::(\\d+)(?:\\s*[-\u2013\u2014]\\s*(\\d+))?)?\\s*$").find(text) ?: return null
    var b = Books.indexOf(m.groupValues[1])
    if (b < 0) { val n = m.groupValues[1].lowercase(); if (n.length >= 2) b = Books.all.indexOfFirst { it.key.lowercase().startsWith(n) || it.name.lowercase().startsWith(n) } }
    if (b < 0) return null
    val c = m.groupValues[2].toInt(); if (c < 1 || c > Books[b].chapters) return null
    val from = m.groupValues[3].toIntOrNull() ?: 1
    val to = m.groupValues[4].toIntOrNull()?.coerceAtLeast(from) ?: from
    return VerseRef(b, c, from, to)
}

/** Verse of the day: the same list and pick as bibley-features.js (votdRef/getVotd), cached in bibley_votd_v1. */
object Votd {
    val LIST = listOf("Jeremiah 29:11", "Philippians 4:13", "Isaiah 41:10", "Joshua 1:9", "Romans 8:28", "Proverbs 3:5", "Proverbs 3:6", "Psalm 23:1", "Matthew 11:28", "John 3:16",
        "2 Corinthians 5:17", "Psalm 46:1", "Romans 15:13", "Isaiah 40:31", "Psalm 118:24", "Lamentations 3:22", "Lamentations 3:23", "Philippians 4:6", "Philippians 4:7", "1 Peter 5:7",
        "Psalm 27:1", "Hebrews 11:1", "Romans 8:38", "Romans 8:39", "Galatians 6:9", "Psalm 119:105", "Matthew 6:33", "John 14:27", "John 16:33", "Deuteronomy 31:6",
        "Psalm 34:18", "Isaiah 26:3", "2 Timothy 1:7", "Romans 12:2", "Ephesians 2:8", "Ephesians 2:10", "Colossians 3:23", "1 Corinthians 16:14", "Micah 6:8", "Zephaniah 3:17",
        "Psalm 37:4", "Psalm 16:8", "Psalm 121:2", "Psalm 139:14", "Proverbs 16:3", "James 1:5", "1 John 4:19", "1 John 1:9", "John 15:5", "John 8:12",
        "Matthew 5:16", "Psalm 55:22", "Nahum 1:7", "Isaiah 43:2", "Psalm 91:1", "Romans 5:8", "Hebrews 13:8", "Psalm 145:18", "2 Corinthians 12:9", "Psalm 62:1",
        "Numbers 6:24", "Psalm 32:8", "Isaiah 12:2", "Mark 10:27", "Luke 1:37", "Psalm 103:2", "Psalm 4:8", "1 Thessalonians 5:16", "1 Thessalonians 5:17", "1 Thessalonians 5:18",
        "Proverbs 18:10", "Psalm 28:7", "Matthew 28:20", "Romans 10:9", "Psalm 51:10", "Colossians 3:15", "Psalm 19:14", "James 1:17", "Hebrews 4:16", "Psalm 147:3")

    fun ref(day: String): String {
        val n = Days.utcDayNumber(day); val l = LIST.size.toLong()
        return LIST[(((n * 7) % l + l) % l).toInt()]
    }

    data class Verse(val ref: String, val text: String, val version: String, val date: String)

    fun cached(raw: String?, day: String, version: String): Verse? {
        val o = objOf(raw)["$day|$version"] as? JsonObject ?: return null
        return Verse(o.str("ref") ?: return null, o.str("text") ?: return null, o.str("version") ?: version, o.str("date") ?: day)
    }

    /** getVotd(version): the cached copy, else the reader's version, then WEB, then KJV. Null = nothing loaded. */
    suspend fun load(kv: KvStore, source: VerseSource, clock: PlansClock, version: String): Verse? {
        val date = clock.day(); val ref = ref(date)
        cached(kv.get(PlanKeys.VOTD), date, version)?.let { return it }
        val r = parseRef(ref) ?: return null
        var out: Verse? = null
        for (ver in listOf(version, "web", "kjv").distinct()) {
            val text = runCatching { source.chapter(ver, r.b, r.c)[r.from] }.getOrNull()?.replace(Regex("\\s+"), " ")?.trim()
            if (!text.isNullOrEmpty()) { out = Verse(ref, text, ver, date); break }
        }
        out ?: return null
        val store = objOf(kv.get(PlanKeys.VOTD))
        val keep = LinkedHashMap<String, JsonElement>(); store.filterKeys { it.startsWith(date) }.forEach { (k, v) -> keep[k] = v }
        keep["$date|$version"] = JsonObject(linkedMapOf("ref" to JsonPrimitive(out.ref), "text" to JsonPrimitive(out.text),
            "version" to JsonPrimitive(out.version), "date" to JsonPrimitive(date)))
        kv.put(PlanKeys.VOTD, JsonObject(keep).encode())
        return out
    }
}

/** Daily dose of wisdom (bibley-wisdom.js): pick, opened-days streak and saved passages. */
class Wisdom(val all: List<Passage>) {
    data class Passage(val ref: String, val text: String, val note: String)
    data class Daily(val passage: Passage, val date: String)

    fun pick(day: String): Daily {
        val l = all.size; var step = 53
        while (gcd(step, l) != 1) step++
        val i = Math.floorMod(Days.utcDayNumber(day) * step + 11, l.toLong()).toInt()
        return Daily(all[i], day)
    }

    companion object {
        private tailrec fun gcd(a: Int, b: Int): Int = if (b != 0) gcd(b, a % b) else a

        fun parse(json: String): Wisdom = Wisdom(arrOf(json).mapNotNull { it as? JsonObject }.map {
            Passage(it.str("ref") ?: "", it.str("text") ?: "", it.str("note") ?: "")
        })

        fun days(raw: String?): Set<String> = arrOf(raw).mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }.toSet()

        fun streak(raw: String?, clock: PlansClock): Int {
            val set = days(raw); var d = clock.day(); if (d !in set) d = clock.addDays(d, -1)
            var n = 0; while (d in set) { n++; d = clock.addDays(d, -1) }; return n
        }

        fun saved(raw: String?): JsonObject = objOf(raw)

        suspend fun markOpened(kv: KvStore, day: String) {
            val cur = days(kv.get(PlanKeys.WISDOM_DAYS)); if (day in cur) return
            kv.put(PlanKeys.WISDOM_DAYS, JsonArray((cur + day).sorted().takeLast(400).map(::JsonPrimitive)).encode())
        }

        /** toggleSave(w): returns true when it is saved now. */
        suspend fun toggleSave(kv: KvStore, w: Daily, now: Long): Boolean {
            val m = saved(kv.get(PlanKeys.WISDOM_SAVED))
            if (m[w.passage.ref] != null) { kv.put(PlanKeys.WISDOM_SAVED, m.edit { remove(w.passage.ref) }.encode()); return false }
            kv.put(PlanKeys.WISDOM_SAVED, m.edit {
                this[w.passage.ref] = JsonObject(linkedMapOf("ref" to JsonPrimitive(w.passage.ref), "text" to JsonPrimitive(w.passage.text),
                    "note" to JsonPrimitive(w.passage.note), "day" to JsonPrimitive(w.date), "at" to JsonPrimitive(now)))
            }.encode())
            return true
        }

        fun shareText(p: Passage): String = "\u201c${p.text}\u201d \u2014 ${p.ref} (WEB)\n\nReflection: ${p.note}\n\nDaily Dose of Wisdom \u00b7 Bibley"
    }
}
