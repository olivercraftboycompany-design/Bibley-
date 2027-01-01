package com.bibley.feature.grow.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

data class CalEvent(
    val id: String?,
    val title: String = "",
    val date: String,
    val time: String = "",
    val ref: String = "",
    val note: String = "",
    val remind: String = "",
    val repeat: String = "none",
) {
    /** "All day · every week · reminder 10 minutes before · bring snacks" */
    fun subtitle(): String = listOf(
        if (time.isNotEmpty()) Calendars.time12(time) else "All day",
        when (repeat) { "weekly" -> "every week"; "yearly" -> "every year"; else -> "" },
        if (remind.isNotEmpty()) "reminder " + Calendars.remindLabel(remind) else "",
        note,
    ).filter { it.isNotEmpty() }.joinToString(" · ")
}

/** A passage typed or linked: 0-based book, chapter, verse (0 = whole chapter). */
data class Passage(val b: Int, val c: Int, val v: Int = 0, val v2: Int = 0)

/** What the calendar needs to know about the active reading plan (bibley-features.js planState). */
data class PlanInfo(
    val name: String,
    val started: String,
    val weekdays: List<Int>?,
    val days: List<PlanDayInfo>,
    val done: Set<Int>,
)

data class PlanDayInfo(val chapters: List<Pair<Int, Int>>, val label: String)

sealed interface PlanOnDay {
    val name: String
    data class Rest(override val name: String) : PlanOnDay
    data class Reading(override val name: String, val day: Int, val info: PlanDayInfo, val done: Boolean) : PlanOnDay
}

object Calendars {
    val REMIND = listOf("" to "No reminder", "0" to "At the time", "10" to "10 minutes before", "30" to "30 minutes before",
        "60" to "1 hour before", "1440" to "1 day before")
    val REPEAT = listOf("none" to "Never", "weekly" to "Every week", "yearly" to "Every year")

    fun remindLabel(m: String) = (REMIND.firstOrNull { it.first == m }?.second ?: "$m min before").lowercase()

    fun time12(hm: String): String {
        val p = hm.split(":")
        val h = p.getOrNull(0)?.toIntOrNull() ?: return hm
        return Dates.hm(h, p.getOrNull(1)?.toIntOrNull() ?: 0)
    }

    fun event(o: JsonObject) = CalEvent(o.text("id"), o.text("title"), o.text("date"), o.text("time"), o.text("ref"), o.text("note"),
        o.text("remind"), o.text("repeat").ifEmpty { "none" })

    fun eventsOn(events: List<CalEvent>, day: String): List<CalEvent> = events.filter { e ->
        when {
            e.date.isEmpty() -> false
            e.date == day -> true
            day < e.date -> false
            e.repeat == "weekly" -> Dates.diff(e.date, day) % 7 == 0
            e.repeat == "yearly" -> e.date.drop(5) == day.drop(5)
            else -> false
        }
    }.sortedBy { it.time.ifEmpty { "99" } }

    fun planOn(plan: PlanInfo?, day: String): PlanOnDay? {
        if (plan == null || day < plan.started) return null
        val wd = plan.weekdays?.takeIf { it.isNotEmpty() && it.size < 7 }
        val idx = if (wd == null) Dates.diff(plan.started, day) else {
            if (Dates.weekday(day) !in wd) return PlanOnDay.Rest(plan.name)
            var n = 0
            var d = plan.started
            while (d < day && n < plan.days.size) { if (Dates.weekday(d) in wd) n++; d = Dates.add(d, 1) }
            n
        }
        val info = plan.days.getOrNull(idx) ?: return null
        return PlanOnDay.Reading(plan.name, idx + 1, info, idx in plan.done)
    }

    private val REF = Regex("""^((?:[1-3]\s?)?[A-Za-z][A-Za-z .]*?)\s*(\d{1,3})(?:\s*[:.]\s*(\d{1,3})(?:\s*[-\u2013]\s*(\d{1,3}))?)?$""")

    /** BibleyTen.parseRef. */
    fun parseRef(t: String): Passage? {
        val m = REF.find(t.trim()) ?: return null
        val b = Books.indexOf(m.groupValues[1].removeSuffix(".").trim())
        if (b < 0) return null
        val c = m.groupValues[2].toInt()
        if (c < 1 || c > Books[b].chapters) return null
        val v = m.groupValues[3].toIntOrNull() ?: 0
        return Passage(b, c, v, m.groupValues[4].toIntOrNull() ?: v)
    }

    /** BibleyTen.refOf: "Psalm 118:24". */
    fun refOf(b: Int, c: Int): String = "${Books[b].name} $c"
}

class CalendarRepository(kv: KvStore, private val clock: GrowClock) {
    private val store = WebRecords(kv, GrowKeys.CALENDAR, clock)
    private val kvStore = kv

    fun events(raw: String?): List<CalEvent> = store.list(raw).map(Calendars::event)

    suspend fun save(e: CalEvent): CalEvent = Calendars.event(store.put(e.id, mapOf(
        "date" to JsonPrimitive(e.date.ifEmpty { clock.day() }), "time" to JsonPrimitive(e.time), "title" to JsonPrimitive(e.title.trim()),
        "note" to JsonPrimitive(e.note.trim()), "ref" to JsonPrimitive(e.ref.trim()), "remind" to JsonPrimitive(e.remind),
        "repeat" to JsonPrimitive(e.repeat),
    )))

    suspend fun delete(id: String) = store.delete(id)

    fun orthodox(prefsRaw: String?): Boolean = parseObj(prefsRaw).flag("orthodox")

    suspend fun setOrthodox(on: Boolean) {
        val next = LinkedHashMap(parseObj(kvStore.get(GrowKeys.CALENDAR_PREFS)))
        next["orthodox"] = JsonPrimitive(on)
        next["updated"] = JsonPrimitive(clock.now())
        kvStore.put(GrowKeys.CALENDAR_PREFS, JsonObject(next).toString())
    }
}
