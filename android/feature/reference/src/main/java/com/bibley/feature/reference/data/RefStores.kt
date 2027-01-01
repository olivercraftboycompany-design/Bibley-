package com.bibley.feature.reference.data

import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import com.bibley.core.model.memory.MemSched
import com.bibley.core.model.memory.SchedClock
import java.time.LocalDate
import java.time.ZoneOffset

/** The web's localStorage keys for the reference tools (all mirrored by WebKeys.isMirrored: they start with "bibley"). */
object RefKeys {
    const val WISDOM_DAYS = "bibley_wisdom_days_v1"
    const val WISDOM_SAVED = "bibley_wisdom_saved_v1"
    const val FATHERS_PREFS = "bibley_fathers_v1"
    const val FATHERS_LAST = "bibley_fathers_last"
    const val FATHERS_SIZE = "bibley_fathers_size"
    const val LOST_LAST = "bibley_lostbooks_last"
    const val LOST_SIZE = "bibley_lostbooks_size"
    const val ALPHA = "bibley_alpha_v1"
}

private val J = Json { isLenient = true; ignoreUnknownKeys = true }
private fun parse(raw: String?): JsonElement? = raw?.let { runCatching { J.parseToJsonElement(it) }.getOrNull() }
private fun JsonElement.text() = J.encodeToString(JsonElement.serializer(), this)

/** Text size step −2…4 for the Fathers and Lost Books readers (stored as a plain number string, like the web). */
class TextSize(private val kv: KvStore, private val key: String) {
    fun observe(): Flow<Int> = kv.observe(key).map(::decode)
    suspend fun get(): Int = decode(kv.get(key))
    suspend fun step(by: Int) { kv.put(key, (get() + by).coerceIn(-2, 4).toString()) }
    private fun decode(raw: String?) = (raw?.trim()?.toDoubleOrNull()?.toInt() ?: 0).coerceIn(-2, 4)
}

/** "Continue reading" for the Fathers library: `{k:"w",w,s}` or `{k:"st",p,q,a}`. Other fields survive. */
class FathersStore(private val kv: KvStore) {
    sealed interface Last {
        data class Work(val w: String, val s: Int) : Last
        data class Summa(val p: String, val q: String, val a: Int) : Last
    }
    val size = TextSize(kv, RefKeys.FATHERS_SIZE)

    fun observeLast(): Flow<Last?> = kv.observe(RefKeys.FATHERS_LAST).map(::decode)
    suspend fun last(): Last? = decode(kv.get(RefKeys.FATHERS_LAST))
    suspend fun setWork(w: String, s: Int) = kv.put(RefKeys.FATHERS_LAST, buildJsonObject { put("k", "w"); put("w", w); put("s", s) }.text())
    suspend fun setSumma(p: String, q: String, a: Int) = kv.put(RefKeys.FATHERS_LAST, buildJsonObject { put("k", "st"); put("p", p); put("q", q); put("a", a) }.text())

    /** Settings > Church Fathers / Summa switches (`{fathers, summa}`, both on by default). */
    fun observeShelves(): Flow<Pair<Boolean, Boolean>> = kv.observe(RefKeys.FATHERS_PREFS).map { raw ->
        val o = parse(raw) as? JsonObject
        ((o?.get("fathers") as? JsonPrimitive)?.content?.toBooleanStrictOrNull() ?: true) to ((o?.get("summa") as? JsonPrimitive)?.content?.toBooleanStrictOrNull() ?: true)
    }

    private fun decode(raw: String?): Last? {
        val o = parse(raw) as? JsonObject ?: return null
        return when (o["k"].str()) {
            "w" -> Last.Work(o["w"].str(), o["s"].int())
            "st" -> Last.Summa(o["p"].str(), o["q"].str(), o["a"].int())
            else -> null
        }
    }
}

/** Lost Books "Continue reading" `{id, c}` and text size. */
class LostBooksStore(private val kv: KvStore) {
    val size = TextSize(kv, RefKeys.LOST_SIZE)
    fun observeLast(): Flow<Pair<String, Int>?> = kv.observe(RefKeys.LOST_LAST).map(::decode)
    suspend fun setLast(id: String, c: Int) = kv.put(RefKeys.LOST_LAST, buildJsonObject { put("id", id); put("c", c) }.text())
    private fun decode(raw: String?): Pair<String, Int>? {
        val o = parse(raw) as? JsonObject ?: return null
        val id = o["id"].str(); return if (id.isEmpty()) null else id to o["c"].int()
    }
}

/** Daily dose of wisdom (bibley-wisdom.js): the day's pick, the opened-days streak and the saved list. */
class WisdomStore(private val kv: KvStore) {
    data class Item(val ref: String, val text: String, val note: String, val date: String = "")
    data class Saved(val item: Item, val at: Long)

    suspend fun markOpened(date: String) {
        val days = days(kv.get(RefKeys.WISDOM_DAYS))
        if (date in days) return
        kv.put(RefKeys.WISDOM_DAYS, JsonArray((days + date).sorted().takeLast(400).map { JsonPrimitive(it) }).text())
    }
    fun observeDays(): Flow<Set<String>> = kv.observe(RefKeys.WISDOM_DAYS).map { days(it).toSet() }

    fun observeSaved(): Flow<List<Saved>> = kv.observe(RefKeys.WISDOM_SAVED).map { raw ->
        savedMap(raw).values.mapNotNull { v ->
            val o = v as? JsonObject ?: return@mapNotNull null
            Saved(Item(o["ref"].str(), o["text"].str(), o["note"].str(), o["day"].str()), (o["at"] as? JsonPrimitive)?.longOrNull ?: 0)
        }.sortedByDescending { it.at }
    }

    /** Adds or removes by reference, like toggleSave. Returns true when it is now saved. */
    suspend fun toggle(w: Item, now: Long): Boolean {
        val m = savedMap(kv.get(RefKeys.WISDOM_SAVED)).toMutableMap()
        val on = if (m.containsKey(w.ref)) { m.remove(w.ref); false } else {
            m[w.ref] = buildJsonObject { put("ref", w.ref); put("text", w.text); put("note", w.note); put("day", w.date); put("at", now) }; true
        }
        kv.put(RefKeys.WISDOM_SAVED, JsonObject(m).text())
        return on
    }

    private fun days(raw: String?): List<String> = (parse(raw) as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content } ?: emptyList()
    private fun savedMap(raw: String?): Map<String, JsonElement> = (parse(raw) as? JsonObject) ?: emptyMap()

    companion object {
        /** pick(): step 53 raised until coprime with n, i = (dayNum·step + 11) mod n, dayNum = UTC days of the local date. */
        fun pickIndex(date: LocalDate, n: Int): Int {
            var step = 53
            while (gcd(step, n) != 1) step++
            val dayNum = date.atStartOfDay(ZoneOffset.UTC).toEpochSecond() / 86400
            return Math.floorMod(dayNum * step + 11, n.toLong()).toInt()
        }
        private tailrec fun gcd(a: Int, b: Int): Int = if (b == 0) a else gcd(b, a % b)

        fun streak(days: Set<String>, today: LocalDate): Int {
            var d = if (today.toString() in days) today else today.minusDays(1)
            var n = 0
            while (d.toString() in days) { n++; d = d.minusDays(1) }
            return n
        }

        fun parseItems(text: String): List<Item> = (parse(text)?.get("items")).arr().map { Item(it["ref"].str(), it["text"].str(), it["note"].str()) }
    }
}

/** Hebrew & Greek letter cards (`bibley_alpha_v1`, the memory-verse scheduler's card shape). Read-only here. */
class AlphaStore(private val kv: KvStore) {
    data class Card(val id: String, val state: String, val ivl: Int, val due: Long, val firstDay: String) {
        /** BibleyMemSched.kind */
        val kind: String get() = if (state == "review") (if (ivl >= 21) "mastered" else "learned") else if (state == "new") "new" else "learning"
    }

    fun observe(): Flow<Map<String, Card>> = kv.observe(RefKeys.ALPHA).map { raw ->
        ((parse(raw) as? JsonObject) ?: emptyMap()).mapNotNull { (k, v) ->
            val o = v as? JsonObject ?: return@mapNotNull null
            if ((o["deleted"] as? JsonPrimitive)?.content == "true" || o["id"].str().isEmpty()) return@mapNotNull null
            k to Card(o["id"].str(), o["state"].str(), o["ivl"].int(), (o["due"] as? JsonPrimitive)?.longOrNull ?: 0, o["firstDay"].str())
        }.toMap()
    }

    /** due(langId) and quiz(): the letters to practice now, due ones first, then up to six new ones a day. */
    suspend fun queue(lang: String, sched: MemSched, now: Long, today: String): List<Letter> {
        val all = records(kv.get(RefKeys.ALPHA))
        val mine = Alphabets.of(lang)
        val due = mine.filter { l -> all[l.id]?.let { sched.isDueToday(it, now) } == true }
        val learnedToday = all.values.count { (it["id"].str()).take(2) == lang && it["firstDay"].str() == today }
        val fresh = mine.filter { all[it.id] == null }.take(maxOf(0, NEW_PER_DAY - learnedToday))
        return due + fresh
    }

    /**
     * Grades one answer like the web quiz: Good (3) when right, Again (1) when wrong, with the memory-verse scheduler,
     * then cards.put() (id, firstDay, created, updated). Fields the web or another device added survive.
     */
    suspend fun grade(l: Letter, ok: Boolean, sched: MemSched, now: Long, today: String) {
        val raw = (parse(kv.get(RefKeys.ALPHA)) as? JsonObject) ?: JsonObject(emptyMap())
        val prev = (raw[l.id] as? JsonObject)?.takeIf { !jsTruthy(it["deleted"]) }
        val firstDay = prev?.get("firstDay") ?: JsonPrimitive(today)
        val c0 = prev ?: JsonObject(sched.fresh(now, l.id) + ("firstDay" to firstDay))
        val g = LinkedHashMap<String, JsonElement>(sched.grade(c0, if (ok) 3 else 1, now))
        g["id"] = JsonPrimitive(l.id); g["firstDay"] = firstDay
        val prevUpdated = (prev?.get("updated") as? JsonPrimitive)?.longOrNull
        g["updated"] = JsonPrimitive(maxOf(now, if (prevUpdated != null) prevUpdated + 1 else 0))
        if (g["created"] == null) g["created"] = prev?.get("created") ?: JsonPrimitive(now)
        kv.put(RefKeys.ALPHA, JsonObject(raw + (l.id to JsonObject(g))).text())
    }

    private fun records(raw: String?): Map<String, JsonObject> = ((parse(raw) as? JsonObject) ?: emptyMap()).mapNotNull { (k, v) ->
        val o = v as? JsonObject ?: return@mapNotNull null
        if (jsTruthy(o["deleted"]) || o["id"].str().isEmpty()) null else k to o
    }.toMap()

    /** JavaScript truthiness (`!x.deleted`). */
    private fun jsTruthy(e: JsonElement?): Boolean = when (e) {
        null, kotlinx.serialization.json.JsonNull -> false
        is JsonPrimitive -> if (e.isString) e.content.isNotEmpty() else e.content != "false" && e.content != "0" && e.content != "null"
        else -> true
    }

    companion object {
        const val NEW_PER_DAY = 6

        /** due(): letters due today plus up to six new ones a day. */
        fun toPractice(lang: String, cards: Map<String, Card>, endOfToday: Long, today: String): Int {
            val mine = Alphabets.of(lang)
            val due = mine.count { l -> cards[l.id]?.let { it.due <= endOfToday } == true }
            val learnedToday = cards.values.count { it.id.startsWith(lang) && it.firstDay == today }
            val fresh = minOf(mine.count { cards[it.id] == null }, maxOf(0, NEW_PER_DAY - learnedToday))
            return due + fresh
        }
    }
}

/** The device's own calendar, which the web's scheduler counts days in. */
class DeviceSchedClock(private val zone: () -> java.util.TimeZone = java.util.TimeZone::getDefault) : SchedClock {
    override fun cal(t: Long): java.util.Calendar = java.util.Calendar.getInstance(zone(), java.util.Locale.US).apply { timeInMillis = t }
    override fun day(t: Long): String {
        val c = cal(t)
        return String.format(java.util.Locale.US, "%04d-%02d-%02d", c.get(java.util.Calendar.YEAR), c.get(java.util.Calendar.MONTH) + 1, c.get(java.util.Calendar.DAY_OF_MONTH))
    }
}
