package com.bibley.feature.grow.data

import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.util.Calendar
import java.util.TimeZone
import kotlin.math.roundToInt

/** localStorage keys of the calendar and fasting screens. Same names as the web. */
object GrowKeys {
    const val CALENDAR = "bibley_calendar_v1"
    const val CALENDAR_PREFS = "bibley_cal_prefs_v1"
    const val FASTS = "bibley_fasts_v1"
}

internal fun parseObj(raw: String?): JsonObject =
    raw?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: JsonObject(emptyMap())

internal fun JsonObject.text(k: String): String {
    val p = this[k] as? JsonPrimitive ?: return ""
    return if (p is JsonNull) "" else p.content
}

internal fun JsonObject.num(k: String): Double = text(k).toDoubleOrNull() ?: 0.0
internal fun JsonObject.flag(k: String): Boolean = text(k).let { it.isNotEmpty() && it != "false" && it != "0" }

/** "Today" and the clock, injectable for tests. Days are "yyyy-MM-dd", as the web writes them. */
class GrowClock(
    val now: () -> Long = System::currentTimeMillis,
    private val zone: () -> TimeZone = { TimeZone.getDefault() },
) {
    private fun cal(ms: Long) = Calendar.getInstance(zone()).apply { timeInMillis = ms }

    fun day(ms: Long = now()): String = cal(ms).let { Dates.fmt(it.get(Calendar.YEAR), it.get(Calendar.MONTH) + 1, it.get(Calendar.DAY_OF_MONTH)) }

    /** "8:05 PM" */
    fun time(ms: Long): String = cal(ms).let { Dates.hm(it.get(Calendar.HOUR_OF_DAY), it.get(Calendar.MINUTE)) }
}

/** Calendar-date arithmetic on "yyyy-MM-dd" (no time zones involved, so no daylight-saving drift). */
object Dates {
    val MONTHS = listOf("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
    val WEEKDAYS = listOf("Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday")

    fun pad(n: Int) = n.toString().padStart(2, '0')
    fun fmt(y: Int, m: Int, d: Int) = "$y-${pad(m)}-${pad(d)}"
    fun hm(h: Int, m: Int) = "${if (h % 12 == 0) 12 else h % 12}:${pad(m)} ${if (h < 12) "AM" else "PM"}"

    private fun utc(day: String): Calendar {
        val p = day.split("-").map { it.toIntOrNull() ?: 0 }
        return Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear(); set(p.getOrElse(0) { 1970 }, p.getOrElse(1) { 1 }.coerceAtLeast(1) - 1, p.getOrElse(2) { 1 }.coerceAtLeast(1))
        }
    }

    private fun of(c: Calendar) = fmt(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))

    fun add(day: String, n: Int) = of(utc(day).apply { add(Calendar.DAY_OF_MONTH, n) })
    fun diff(a: String, b: String): Int = ((utc(b).timeInMillis - utc(a).timeInMillis) / 86_400_000.0).roundToInt()
    /** 0 = Sunday, as JS getDay(). */
    fun weekday(day: String): Int = utc(day).get(Calendar.DAY_OF_WEEK) - 1
    fun daysIn(year: Int, month: Int): Int = utc(fmt(year, month, 1)).getActualMaximum(Calendar.DAY_OF_MONTH)
    /** "yyyy-MM" moved by [n] months. */
    fun addMonths(month: String, n: Int): String = of(utc("$month-01").apply { add(Calendar.MONTH, n) }).take(7)
    /** Epoch millis at UTC midnight (what the date picker works in) and back. */
    fun utcMillis(day: String): Long = utc(day).timeInMillis
    fun ofUtcMillis(ms: Long): String = of(Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = ms })

    /** BibleyTen.dates.fmtDay: wd 0 none, 3 "Thu", 9 "Thursday". */
    fun label(day: String, weekdayLen: Int = 0, short: Boolean = false, year: Boolean = false): String {
        val c = utc(day)
        return (if (weekdayLen > 0) WEEKDAYS[weekday(day)].take(weekdayLen) + ", " else "") +
            MONTHS[c.get(Calendar.MONTH)].take(if (short) 3 else 9) + " " + c.get(Calendar.DAY_OF_MONTH) +
            (if (year) ", ${c.get(Calendar.YEAR)}" else "")
    }
}

/** One writer at a time: every write reads the whole key and writes it back, so two at once would lose one. */
private val writes = Mutex()

/**
 * BibleyTen.store(): one JSON object of records by id. Deletes leave a tombstone {id, deleted, updated} so Cloud Sync
 * removes the record everywhere; tombstones are dropped after 400 days. Fields this app doesn't know are kept.
 */
class WebRecords(private val kv: KvStore, private val key: String, private val clock: GrowClock) {
    private val tombDays = 400L

    fun list(raw: String?): List<JsonObject> =
        parseObj(raw).values.mapNotNull { it as? JsonObject }.filter { !it.flag("deleted") && it.text("id").isNotEmpty() }

    suspend fun get(id: String): JsonObject? = (parseObj(kv.get(key))[id] as? JsonObject)?.takeIf { !it.flag("deleted") }

    /** put(): [fields] are laid over the stored record with this id (a new id when null). */
    suspend fun put(id: String?, fields: Map<String, JsonElement>): JsonObject = writes.withLock { write(id, fields) }

    /** put() only if the record is still there: a late save never brings a deleted one back. */
    suspend fun update(id: String, fields: (JsonObject) -> Map<String, JsonElement>?) {
        writes.withLock {
            val cur = get(id) ?: return@withLock
            fields(cur)?.let { write(id, it) }
        }
    }

    private suspend fun write(id: String?, fields: Map<String, JsonElement>): JsonObject {
        val all = LinkedHashMap<String, JsonElement>(parseObj(kv.get(key)))
        val rid = id ?: newId()
        val prev = all[rid] as? JsonObject
        val now = clock.now()
        val r = LinkedHashMap<String, JsonElement>()
        prev?.takeIf { !it.flag("deleted") }?.let { r.putAll(it) }
        r.putAll(fields)
        r["id"] = JsonPrimitive(rid)
        r["updated"] = JsonPrimitive(maxOf(now, (prev?.num("updated")?.toLong() ?: 0L).let { if (it > 0) it + 1 else 0L }))
        if ((r["created"] as? JsonPrimitive)?.content?.toDoubleOrNull().let { it == null || it == 0.0 }) {
            r["created"] = prev?.get("created") ?: JsonPrimitive(now)
        }
        val rec = JsonObject(r)
        all[rid] = rec
        kv.put(key, JsonObject(all).toString())
        return rec
    }

    suspend fun delete(id: String): Unit = writes.withLock {
        val all = LinkedHashMap<String, JsonElement>(parseObj(kv.get(key)))
        val old = all[id] as? JsonObject ?: return@withLock
        all[id] = JsonObject(linkedMapOf("id" to JsonPrimitive(id), "deleted" to JsonPrimitive(true),
            "updated" to JsonPrimitive(maxOf(clock.now(), old.num("updated").toLong() + 1))))
        val cut = clock.now() - tombDays * 86_400_000L
        all.entries.removeAll { (_, v) -> (v as? JsonObject)?.let { it.flag("deleted") && it.num("updated") < cut } == true }
        kv.put(key, JsonObject(all).toString())
    }

    /** uid(): the web's prefix is key.slice(7, 8): "c" for the calendar, "f" for fasts. */
    private fun newId(): String = key.substring(7, 8) + clock.now().toString(36) +
        (1..5).map { "0123456789abcdefghijklmnopqrstuvwxyz".random() }.joinToString("")
}
