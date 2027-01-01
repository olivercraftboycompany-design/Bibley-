package com.bibley.feature.reader

import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.ReadingHooks
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

private const val READ = "bibley_read_v1"
private const val ACTIVITY = "bibley_activity_v1"
private const val PROGRESS = "bibley_progress_v1"
private const val PLAN = "bibley_plan_v1"
private const val DAYLOG = "bibley_daylog_v1"
private const val DEVICE = "bibley_recap_device_v1"

internal val READING_KEYS = listOf(READ, PROGRESS, PLAN)

private fun parse(raw: String?): JsonElement? = raw?.let { runCatching { BibleyJson.parseToJsonElement(it) }.getOrNull() }
private fun obj(raw: String?): JsonObject = parse(raw) as? JsonObject ?: JsonObject(emptyMap())
private fun JsonElement?.asObj(): JsonObject = this as? JsonObject ?: JsonObject(emptyMap())
private fun JsonElement?.strings(): List<String> = (this as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }.orEmpty()
private fun JsonElement?.number(): Double = (this as? JsonPrimitive)?.content?.toDoubleOrNull() ?: 0.0
private fun JsonElement?.truthy(): Boolean = when {
    this == null || this is kotlinx.serialization.json.JsonNull -> false
    this !is JsonPrimitive -> true
    isString -> content.isNotEmpty()
    else -> booleanOrNull ?: (doubleOrNull != 0.0)
}

private fun readKey(b: Int, c: Int) = "${Books[b].key}-$c"

/** dayStr(): the phone's local date, "YYYY-MM-DD". */
internal fun localDay(t: Long, zone: TimeZone = TimeZone.getDefault()): String {
    val c = Calendar.getInstance(zone, Locale.US).apply { timeInMillis = t }
    return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH))
}

/** What the end-of-chapter "Mark chapter read" box shows. */
data class DoneState(val read: Boolean = false, val hint: String = "")

/** "Mark chapter read", as bibley-features.js does it: same keys, same shapes, unknown fields kept. */
class ReadingLog(private val kv: KvStore, private val clock: () -> Long) {
    private suspend fun marked(b: Int, c: Int) = obj(kv.get(READ))[readKey(b, c)].truthy()

    /** Verses read and the chapter's total, from the Progress screen's marks. Without the plans module: whole marks only. */
    private suspend fun progress(b: Int, c: Int): Pair<Int, Int> = ReadingHooks.plans?.chapter(kv, b, c) ?: run {
        val d = obj(kv.get(PROGRESS))
        val k = readKey(b, c)
        val whole = d["c"].asObj()[k].number() == 1.0 || marked(b, c) ||
            (d["g"].asObj().values.any { k in it.strings() } && !d["x"].asObj()[k].truthy())
        (if (whole) 1 else 0) to 1
    }

    suspend fun readKeys(): Set<String> = obj(kv.get(READ)).filterValues { it.truthy() }.keys

    suspend fun isRead(b: Int, c: Int): Boolean = marked(b, c) || progress(b, c).let { it.first >= it.second }

    suspend fun state(b: Int, c: Int): DoneState {
        val read = isRead(b, c)
        val inPlan = ReadingHooks.plans?.inToday(kv, b, c) == true
        val (n, of) = if (read) 0 to 0 else progress(b, c)
        val hint = when {
            inPlan -> if (read) "Counted toward today's plan reading" else "This chapter is part of today's plan"
            read -> "Tap again to un-mark"
            n > 0 && n < of -> "$n of $of verses marked read"
            else -> "Counts toward your reading streak"
        }
        return DoneState(read, hint)
    }

    /** The button: marks or un-marks. Returns the web's toast line after marking, null after un-marking. */
    suspend fun toggle(b: Int, c: Int): String? {
        val k = readKey(b, c)
        if (isRead(b, c)) {
            unmark(b, c)
            return null
        }
        val today = localDay(clock())
        kv.edit(READ) { raw -> JsonObject(obj(raw) + (k to JsonPrimitive(today))).toString() }
        markActive(today)
        val plan = ReadingHooks.plans?.chapterRead(kv, b, c)
        plan?.message?.let { return it }
        val streak = ReadingHooks.plans?.streak(kv) ?: streakNow(today)
        return if (plan?.inPlan == true) "Read \u2713 \u00b7 counted for today's plan \u00b7 $streak-day streak" else "Chapter read \u2713 \u00b7 $streak-day streak"
    }

    /** Delete the reader's mark, and BibleyProgress.setChapter(b, c, false). Activity days stay, as on the web. */
    private suspend fun unmark(b: Int, c: Int) {
        val k = readKey(b, c)
        kv.edit(READ) { raw -> obj(raw).let { if (k in it) JsonObject(it - k).toString() else raw } }
        kv.edit(PROGRESS) { raw ->
            val d = obj(raw)
            val g = d["g"].asObj()
            val x = d["x"].asObj()
            val excluded = if (g.values.any { k in it.strings() }) JsonObject(x + (k to JsonPrimitive(1))) else JsonObject(x - k)
            JsonObject(d + mapOf("v" to JsonPrimitive(1), "c" to JsonObject(d["c"].asObj() - k), "x" to excluded, "g" to g, "t" to JsonPrimitive(clock()))).toString()
        }
    }

    private suspend fun markActive(day: String) = kv.edit(ACTIVITY) { raw ->
        val a = parse(raw).strings()
        if (day in a) raw else JsonArray((a + day).sorted().takeLast(800).map(::JsonPrimitive)).toString()
    }

    private suspend fun streakNow(today: String): Int {
        val days = parse(kv.get(ACTIVITY)).strings().toSet()
        var t = clock()
        var n = 0
        if (today !in days) t -= 86_400_000L
        while (localDay(t) in days && n < 1200) { n++; t -= 86_400_000L }
        return n
    }
}

/**
 * Reading time and opened chapters for the recaps (bibley_daylog_v1), the ticker in bibley-recap.js: time counts while
 * the reader is on screen and was touched in the last 2 minutes (or is reading aloud), and a chapter counts as opened
 * after 30 seconds. This phone's record lives under its own device id, shared with the web page.
 */
class DayLog(private val kv: KvStore, private val clock: () -> Long) {
    private var lastTick = clock()
    private var lastAct = clock()
    private var pending = 0.0
    private var pendingDay = localDay(clock())
    private var current: String? = null
    private var currentSeconds = 0.0
    private var logged = false

    fun poke() { lastAct = clock() }

    /** The reader is back on screen. */
    fun resume() { lastTick = clock(); poke() }

    fun chapter(bookIdx: Int, chapter: Int) {
        val k = readKey(bookIdx, chapter)
        if (k != current) { current = k; currentSeconds = 0.0; logged = false }
    }

    suspend fun tick(speaking: Boolean = false) {
        val now = clock()
        val dt = ((now - lastTick) / 1000.0).coerceIn(0.0, 10.0)
        lastTick = now
        val today = localDay(now)
        if (today != pendingDay) { flush(); pendingDay = today }
        if (now - lastAct < 120_000 || speaking) {
            pending += dt
            val k = current
            if (k != null) {
                currentSeconds += dt
                if (!logged && currentSeconds >= 30) {
                    logged = true
                    write(today) { rec ->
                        val opened = (rec["o"] as? JsonArray).orEmpty()
                        if (JsonPrimitive(k) !in opened) rec["o"] = JsonArray(opened + JsonPrimitive(k))
                    }
                }
            }
        }
        if (pending >= 120) flush()
    }

    suspend fun flush() {
        val s = Math.round(pending)
        val day = pendingDay
        pending = 0.0
        if (s < 1) return
        write(day) { rec -> rec["s"] = JsonPrimitive(maxOf(0, Math.round(rec["s"].number())) + s) }
    }

    private suspend fun deviceId(): String {
        kv.get(DEVICE)?.takeIf { Regex("^[a-z0-9]{4,24}$").matches(it) }?.let { return it }
        val id = "d" + clock().toString(36) + (1..5).map { "0123456789abcdefghijklmnopqrstuvwxyz".random() }.joinToString("")
        kv.put(DEVICE, id)
        return id
    }

    private suspend fun write(day: String, change: (MutableMap<String, JsonElement>) -> Unit) {
        val dev = deviceId()
        kv.edit(DAYLOG) { raw ->
            val log = obj(raw)
            val days = LinkedHashMap(log["d"].asObj())
            val devices = LinkedHashMap(days[day].asObj())
            val rec = LinkedHashMap<String, JsonElement>((devices[dev] as? JsonObject) ?: mapOf("s" to JsonPrimitive(0), "o" to JsonArray(emptyList())))
            if (rec["o"] !is JsonArray) rec["o"] = JsonArray(emptyList())
            change(rec)
            devices[dev] = JsonObject(rec)
            days[day] = JsonObject(devices)
            val dated = days.keys.filter { Regex("\\d{4}-\\d{2}-\\d{2}").matches(it) }.sorted()
            dated.dropLast(800).forEach { days.remove(it) }
            JsonObject(log + mapOf("v" to JsonPrimitive(1), "d" to JsonObject(days))).toString()
        }
    }
}
