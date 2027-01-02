package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/**
 * Recap (bibley-recap.js data side): the day index built from every record the web keeps (chapters read, streak
 * days, plan days, the day log of time and opened chapters, notes, highlights, saved/liked verses, memory verses,
 * writings), aggregates for a day / week / month / year, the headline and text versions. The page's lang is
 * always "en", so only the English strings are used.
 */
object RecapKeys {
    const val NOTES = "bibley_notes_v1"; const val HL = "bible_highlights_v2"; const val VBM = "bibley_vbm_v1"; const val LIKES = "bibley_likes_v1"
    const val MEM = "bibley_memorize_v1"; const val MEMV = "bibley_memverses_v1"; const val SNB = "bibley_nb_v1_notes"; const val NB = "bibley_notebook_v1"
    const val LOG = "bibley_daylog_v1"; const val PREF = "bibley_recap_v1"; const val DEV = "bibley_recap_device_v1"; const val WR = "bibley_writings_posts_v1"
    const val FAST = "bibley_fasts_v1"; const val HL_LABELS = "bibley_hl_labels_v1"
    val ALL = listOf(PlanKeys.READ, PlanKeys.ACTIVITY, PlanKeys.PLAN, NOTES, HL, VBM, LIKES, MEM, MEMV, SNB, NB, LOG, PREF, WR, FAST, HL_LABELS)
}

/** A note, highlight, saved verse… as Recap shows it (the web's at(o, extra)). */
data class RItem(val ref: String, val b: Int?, val c: Int?, val v: Int?, val q: String, val t: Long, val kind: String? = null,
                 val body: String? = null, val color: String? = null, val f: String = "")

class RDay {
    val read = ArrayList<Pair<Int, Int>>(); val opened = LinkedHashSet<String>(); var secs = 0.0
    val notes = ArrayList<RItem>(); val hls = ArrayList<RItem>(); val saved = ArrayList<RItem>(); val likes = ArrayList<RItem>()
    val memAdded = ArrayList<RItem>(); val memPr = ArrayList<RItem>(); val plan = ArrayList<Int>(); var act = false
    var fs = 0.0; val fo = LinkedHashSet<String>(); var im = 0.0; val pf = LinkedHashSet<String>(); val wr = ArrayList<String>()
}

class RIndex(val days: Map<String, RDay>, val readMap: JsonObject, val first: String?, val planId: String?)

data class RListDay(val day: String, val x: RDay?, val future: Boolean, val active: Boolean, val n: Int, val secs: Double)

class RAgg(val from: String, val to: String) {
    val list = ArrayList<RListDay>(); val read = ArrayList<Triple<Int, Int, String>>(); val opened = LinkedHashSet<String>(); var secs = 0.0
    var notes = listOf<RItem>(); var hls = listOf<RItem>(); var saved = listOf<RItem>(); var likes = listOf<RItem>(); var memAdded = listOf<RItem>(); var memPr = listOf<RItem>()
    var plan = listOf<Int>(); var active = 0; var best = 0; var total = 0; var fs = 0.0; var fo = 0; var im = 0.0; val pf = ArrayList<String>(); var wr = 0
    val months = LinkedHashMap<String, Int>(); val wdays = IntArray(7); val wact = IntArray(7); var bestDay: Pair<String, Int>? = null
    var openedOnly = listOf<Pair<Int, Int>>(); var top = listOf<Pair<Int, Int>>(); var finished = listOf<Int>(); var marks = 0; var verses: Int? = null
    val any get() = active > 0
    val readChs get() = read.map { it.first to it.second }
}

data class RStreak(val n: Int, val today: Boolean)

class Recap(val clock: PlansClock) {
    companion object {
        val PLAN_LEN = mapOf("gospels30" to 30, "pp31" to 31, "nt90" to 90, "year365" to 365)
        val PLAN_NAMES = mapOf("gospels30" to "Gospels in 30 days", "pp31" to "Psalms & Proverbs in 31 days", "nt90" to "New Testament in 90 days", "year365" to "Bible in a year")
        const val TOTAL_VERSES = 31102

        fun bookName(b: Int) = Books[b].displayName
        fun refOf(b: Int, c: Int) = Books[b].name + " " + c
        fun parseCh(k: String): Pair<Int, Int>? {
            val i = k.lastIndexOf('-'); if (i < 1) return null
            val code = k.substring(0, i); val c = k.substring(i + 1).toIntOrNull() ?: return null
            val b = Books.all.indexOfFirst { it.key == code }
            return if (b >= 0 && c >= 1 && c <= Books[b].chapters) b to c else null
        }

        fun plural(n: Int, one: String, many: String) = (if (n == 1) one else many).replace("{n}", n.toString())

        fun dur(sec: Double): String {
            val m = jsRound(sec / 60).toInt()
            if (m < 1) return if (sec > 0) "less than a minute" else "0 min"
            if (m < 60) return "$m min"
            val hh = m / 60; val mm = m % 60
            return if (mm > 0) "$hh h $mm min" else "$hh h"
        }

        fun durShort(sec: Double): String { val m = jsRound(sec / 60).toInt(); if (m < 60) return "${m}m"; val hh = m / 60; val mm = m % 60; return "${hh}h" + (if (mm > 0) " ${mm}m" else "") }

        /** summarize(chs): "Genesis 1–3 · Psalm 23" (Psalms for a run). */
        fun summarize(chs: List<Pair<Int, Int>>): String {
            val s = chs.sortedWith(compareBy({ it.first }, { it.second })); val parts = ArrayList<String>(); var i = 0
            while (i < s.size) {
                val b = s[i].first; var j = i
                while (j + 1 < s.size && s[j + 1].first == b && s[j + 1].second == s[j].second + 1) j++
                val nm = bookName(b).let { if (it == "Psalms") (if (s[i].second == s[j].second) "Psalm" else "Psalms") else it }
                parts += nm + " " + s[i].second + (if (j > i) "\u2013" + s[j].second else ""); i = j + 1
            }
            return parts.joinToString(" \u00b7 ")
        }

        fun quoteOf(x: RItem): String { val q = x.q.trim(); return if (q.replace(Regex("[.\\s\u2026]"), "").length >= 3) q else "" }

        fun andList(xs: List<String>) = if (xs.size < 2) xs.joinToString("") else xs.dropLast(1).joinToString(", ") + " and " + xs.last()

        fun pctStr(v: Double): String = when {
            v >= 10 || v == 0.0 -> jsRound(v).toString()
            v >= 1 -> String.format(Locale.US, "%.1f", v)
            v > 0 -> String.format(Locale.US, "%.2f", v)
            else -> "0"
        }
    }

    fun isDay(s: String?) = Days.isDay(s)
    fun today() = clock.day()
    fun addDays(d: String, n: Int) = clock.addDays(d, n)
    fun monthOf(d: String) = d.take(7)
    fun monthStart(m: String) = "$m-01"
    fun monthEnd(m: String): String { val (y, mo) = m.split("-").map { it.toInt() }; val c = Calendar.getInstance(clock.zone()); c.clear(); c.set(y, mo, 0, 12, 0); return m + "-" + "%02d".format(c.get(Calendar.DAY_OF_MONTH)) }
    fun shiftMonth(m: String, n: Int): String { val (y, mo) = m.split("-").map { it.toInt() }; val c = Calendar.getInstance(clock.zone()); c.clear(); c.set(y, mo - 1 + n, 1, 12, 0); return "%04d-%02d".format(c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1) }

    fun tsDay(t: JsonElement?): Pair<String, Long>? {
        val p = t as? JsonPrimitive ?: return null
        val ms: Long = if (!p.isString) p.numberOrNull()?.toLong() ?: return null else parseDate(p.content) ?: return null
        return if (ms > 0) clock.day(ms) to ms else null
    }

    private fun parseDate(s: String): Long? {
        for (pat in listOf("yyyy-MM-dd'T'HH:mm:ss.SSSX", "yyyy-MM-dd'T'HH:mm:ssX", "yyyy-MM-dd'T'HH:mm:ss.SSS", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd")) {
            runCatching { val f = SimpleDateFormat(pat, Locale.US); if (!pat.endsWith("X")) f.timeZone = if (pat == "yyyy-MM-dd") java.util.TimeZone.getTimeZone("UTC") else clock.zone(); return f.parse(s)?.time }
        }
        return null
    }

    /** weekStartDay(): bibley_recap_v1.ws "0" / "1", else the locale's first day. */
    fun weekStart(prefRaw: String?): Int = when (objOf(prefRaw).str("ws")) {
        "0" -> 0; "1" -> 1
        else -> Calendar.getInstance(Locale.getDefault()).firstDayOfWeek - 1
    }

    fun weekOf(day: String, ws: Int): String { val dow = clock.weekday(day); return addDays(day, -((dow - ws + 7) % 7)) }

    suspend fun load(kv: KvStore): Map<String, String?> = RecapKeys.ALL.associateWith { kv.get(it) }

    fun buildIndex(raw: Map<String, String?>): RIndex {
        val days = HashMap<String, RDay>()
        fun D(day: String) = days.getOrPut(day) { RDay() }
        val readMap = objOf(raw[PlanKeys.READ])
        readMap.forEach { (k, v) -> val day = (v as? JsonPrimitive)?.takeIf { it.isString }?.content; val ch = parseCh(k); if (isDay(day) && ch != null) D(day!!).read += ch }
        arrOf(raw[PlanKeys.ACTIVITY]).forEach { d -> (d as? JsonPrimitive)?.takeIf { it.isString }?.content?.let { if (isDay(it)) D(it).act = true } }
        val plan = parseJson(raw[PlanKeys.PLAN]) as? JsonObject
        (plan?.get("done") as? JsonObject)?.forEach { (i, d) -> val ds = (d as? JsonPrimitive)?.takeIf { it.isString }?.content; if (isDay(ds)) D(ds!!).plan += ((i.toIntOrNull() ?: 0) + 1) }
        val log = readLog(raw[RecapKeys.LOG])
        (log["d"] as JsonObject).forEach { (day, dd) ->
            if (!isDay(day)) return@forEach
            (dd as? JsonObject)?.values?.forEach { r0 ->
                val r = r0 as? JsonObject ?: return@forEach; val x = D(day)
                x.secs += maxOf(0.0, r.num("s") ?: 0.0)
                (r["o"] as? JsonArray)?.forEach { k -> (k as? JsonPrimitive)?.content?.let { if (parseCh(it) != null) x.opened += it } }
                x.fs += maxOf(0.0, r.num("fs") ?: 0.0); x.im += maxOf(0.0, r.num("im") ?: 0.0)
                (r["fo"] as? JsonArray)?.forEach { k -> (k as? JsonPrimitive)?.content?.let { x.fo += it } }
                (r["pf"] as? JsonArray)?.forEach { k -> (k as? JsonPrimitive)?.content?.let { x.pf += it } }
            }
        }
        fun at(o: JsonObject, t: Long, kind: String? = null, q: String? = null, body: String? = null, color: String? = null, refOverride: String? = null): RItem {
            val bi = o.int("bookIdx"); val ok = bi != null && bi in Books.all.indices
            val v = o.int("verseNum")
            val ref = refOverride ?: o.str("ref")?.ifEmpty { null } ?: if (ok) refOf(bi!!, o.int("chapter") ?: 0) + (if (v != null && v != 0) ":$v" else "") else ""
            val qq = q ?: (o.str("verseText") ?: o.str("text") ?: "")
            return RItem(ref, if (ok) bi else null, o.int("chapter"), v, qq, t, kind, body, color)
        }
        objOf(raw[RecapKeys.NOTES]).values.forEach { n0 ->
            val n = n0 as? JsonObject ?: return@forEach; if (!n["text"].truthy()) return@forEach
            val (d, t) = tsDay(n["added"]?.takeIf { it.truthy() } ?: n["updated"]) ?: return@forEach
            D(d).notes += at(n, t, "verse", n.str("verseText") ?: "", n.str("text"))
        }
        arrOf(raw[RecapKeys.SNB]).forEach { n0 ->
            val n = n0 as? JsonObject ?: return@forEach; if (!n["id"].truthy()) return@forEach
            val (d, t) = tsDay(n["created"]) ?: return@forEach
            D(d).notes += RItem((n.str("title") ?: "").trim().ifEmpty { "Note" }, null, null, null, "", t, "nb")
        }
        ((parseJson(raw[RecapKeys.NB]) as? JsonObject)?.get("notes") as? JsonArray)?.forEach { n0 ->
            val n = n0 as? JsonObject ?: return@forEach; if (!n["id"].truthy()) return@forEach
            val (d, t) = tsDay(n["created"]) ?: return@forEach
            val bi = n.int("bookIdx")
            D(d).notes += if (bi != null && bi in Books.all.indices) at(n, t, "page", "") else RItem((n.str("title") ?: n.str("ref") ?: "").trim().ifEmpty { "Note" }, null, null, null, "", t, "page")
        }
        objOf(raw[RecapKeys.HL]).values.forEach { x0 -> val x = x0 as? JsonObject ?: return@forEach; val (d, t) = tsDay(x["added"]) ?: return@forEach; D(d).hls += at(x, t, color = x.str("color")) }
        objOf(raw[RecapKeys.VBM]).values.forEach { x0 -> val x = x0 as? JsonObject ?: return@forEach; val (d, t) = tsDay(x["added"]) ?: return@forEach; D(d).saved += at(x, t) }
        objOf(raw[RecapKeys.LIKES]).values.forEach { x0 -> val x = x0 as? JsonObject ?: return@forEach; val (d, t) = tsDay(x["added"]) ?: return@forEach; D(d).likes += at(x, t) }
        val mv = (parseJson(raw[RecapKeys.MEM]) as? JsonObject)?.get("verses") as? JsonObject ?: JsonObject(emptyMap())
        mv.values.forEach { x0 -> val x = x0 as? JsonObject ?: return@forEach
            tsDay(x["added"])?.let { (a, t) -> D(a).memAdded += at(x, t) }; tsDay(x["practiced"])?.let { (p, t) -> D(p).memPr += at(x, t) } }
        val mc = (parseJson(raw[RecapKeys.MEMV]) as? JsonObject)?.get("cards") as? JsonObject ?: JsonObject(emptyMap())
        mc.forEach { (k, x0) ->
            val x = x0 as? JsonObject ?: return@forEach; if (x["del"].truthy() || !x["ref"].truthy() || mv.containsKey(k)) return@forEach
            val vs = (x["vs"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.numberOrNull()?.toInt() }
            val o = JsonObject(buildMap { put("ref", x["ref"]!!); x["b"]?.let { put("bookIdx", it) }; x["c"]?.let { put("chapter", it) }
                vs?.firstOrNull()?.let { put("verseNum", JsonPrimitive(it)) }; x["text"]?.let { put("text", it) } })
            tsDay(x["added"])?.let { (a, t) -> D(a).memAdded += at(o, t) }; tsDay(x["last"])?.let { (p, t) -> D(p).memPr += at(o, t) }
        }
        objOf(raw[RecapKeys.WR]).values.forEach { x0 -> val x = x0 as? JsonObject ?: return@forEach; if (!x["id"].truthy()) return@forEach
            val (d, _) = tsDay(x["first"]?.takeIf { it.truthy() } ?: x["at"]) ?: return@forEach; D(d).wr += ((x["id"] as? JsonPrimitive)?.content ?: "") }
        days.values.forEach { x -> listOf(x.notes, x.hls, x.saved, x.likes, x.memAdded, x.memPr).forEach { l -> l.sortBy { it.t } } }
        val keys = days.keys.sorted()
        val pid = (plan?.get("id") as? JsonPrimitive)?.content?.takeIf { PLAN_NAMES.containsKey(it) }
        return RIndex(days, readMap, keys.firstOrNull(), pid)
    }

    fun readLog(raw: String?): JsonObject {
        val l = parseJson(raw) as? JsonObject
        return if (l != null && l["d"] is JsonObject) l else JsonObject(mapOf("v" to JsonPrimitive(1), "d" to JsonObject(emptyMap())))
    }

    fun isActive(x: RDay?): Boolean = x != null && (x.act || x.read.isNotEmpty() || x.secs >= 60 || x.opened.isNotEmpty() || x.fs >= 60 || x.fo.isNotEmpty() ||
        x.im > 0 || x.wr.isNotEmpty() || x.pf.isNotEmpty() || x.notes.size + x.hls.size + x.saved.size + x.likes.size + x.memAdded.size + x.memPr.size + x.plan.size > 0)

    fun currentStreak(idx: RIndex): RStreak {
        val today = today(); fun has(d: String) = idx.days[d]?.act == true
        var d = if (has(today)) today else addDays(today, -1); var n = 0
        while (has(d)) { n++; d = addDays(d, -1) }
        return RStreak(n, has(today))
    }

    fun aggregate(idx: RIndex, from: String, to: String): RAgg {
        val today = today(); val last = if (to < today) to else today
        val out = RAgg(from, to); var run = 0
        val notes = ArrayList<RItem>(); val hls = ArrayList<RItem>(); val saved = ArrayList<RItem>(); val likes = ArrayList<RItem>()
        val memAdded = ArrayList<RItem>(); val memPr = ArrayList<RItem>(); val plan = ArrayList<Int>()
        var d = from; var guard = 0
        while (d <= to && guard++ < 800) {
            val x = idx.days[d]; val future = d > last; val on = !future && isActive(x)
            out.list += RListDay(d, x, future, on, x?.read?.size ?: 0, x?.secs ?: 0.0)
            if (!future) {
                out.total++
                if (on) out.active++
                if (x?.act == true) { run++; out.best = maxOf(out.best, run) } else run = 0
                if (x != null) {
                    x.read.forEach { out.read += Triple(it.first, it.second, d) }
                    out.opened += x.opened; out.secs += x.secs
                    out.fs += x.fs; out.fo += x.fo.size; out.im += x.im; out.wr += x.wr.size; x.pf.forEach { if (it !in out.pf) out.pf += it }
                    val mo = d.take(7); val wd = clock.weekday(d); val n = x.read.size
                    out.months[mo] = (out.months[mo] ?: 0) + n; out.wdays[wd] += n; if (on) out.wact[wd]++
                    if (n > 0 && (out.bestDay == null || n > out.bestDay!!.second)) out.bestDay = d to n
                    notes += x.notes; hls += x.hls; saved += x.saved; likes += x.likes; memAdded += x.memAdded; memPr += x.memPr; plan += x.plan
                }
            }
            d = addDays(d, 1)
        }
        out.notes = notes; out.hls = hls; out.saved = saved; out.likes = likes; out.memAdded = memAdded; out.memPr = memPr; out.plan = plan
        val readSet = out.read.map { chKey(it.first, it.second) }.toSet()
        out.openedOnly = out.opened.filter { it !in readSet }.mapNotNull(::parseCh)
        val counts = LinkedHashMap<Int, Int>(); out.read.forEach { counts[it.first] = (counts[it.first] ?: 0) + 1 }
        out.top = counts.keys.sortedWith(compareByDescending<Int> { counts[it] }.thenBy { it }).map { it to counts.getValue(it) }
        val fin = ArrayList<Int>()
        out.read.map { it.first }.distinct().sorted().forEach { b ->
            var lastDay: String? = ""
            for (c in 1..Books[b].chapters) {
                val dd = (idx.readMap[chKey(b, c)] as? JsonPrimitive)?.takeIf { it.isString }?.content
                if (!isDay(dd)) { lastDay = null; break }
                if (dd!! > lastDay!!) lastDay = dd
            }
            if (lastDay != null && lastDay >= from && lastDay <= last) fin += b
        }
        out.finished = fin
        out.marks = out.notes.size + out.hls.size + out.saved.size + out.likes.size + out.memAdded.size
        out.verses = out.read.sumOf { (b, c, _) -> Progress.VC.getOrNull(b)?.getOrNull(c - 1) ?: 0 }
        return out
    }

    // ---- labels ----

    /** "EEEEE" / "MMMMM" are the web's narrow weekday / month (SimpleDateFormat has no narrow form: it would print the full name). */
    private fun fmt(day: String, pattern: String): String = when (pattern) {
        "EEEEE" -> fmt(day, "EEE").take(1)
        "MMMMM" -> fmt(day, "MMM").take(1)
        else -> SimpleDateFormat(pattern, Locale.getDefault()).apply { timeZone = clock.zone() }.format(clock.startOf(day) + 12 * 3_600_000L)
    }
    fun fmtDay(day: String, pattern: String) = fmt(day, pattern)
    fun yearOf(day: String) = day.take(4)

    fun rangeLabel(a: String, b: String, withYear: Boolean): String {
        val sameMonth = a.take(7) == b.take(7); val sameYear = a.take(4) == b.take(4)
        return if (sameMonth) fmt(a, "MMM d") + " \u2013 " + fmt(b, "d") + (if (withYear) ", " + yearOf(b) else "")
        else if (sameYear || !withYear) fmt(a, "MMM d") + " \u2013 " + fmt(b, "MMM d") + (if (withYear) ", " + yearOf(b) else "")
        else fmt(a, "MMM d, yyyy") + " \u2013 " + fmt(b, "MMM d, yyyy")
    }

    data class Period(val tab: String, val day: String, val week: String, val month: String, val year: String) {
        fun from(r: Recap) = when (tab) { "day" -> day; "week" -> week; "year" -> "$year-01-01"; else -> r.monthStart(month) }
        fun to(r: Recap) = when (tab) { "day" -> day; "week" -> r.addDays(week, 6); "year" -> "$year-12-31"; else -> r.monthEnd(month) }
    }

    fun labels(p: Period, ws: Int): Pair<String, String> {
        val today = today(); val yest = addDays(today, -1); val curYear = today.take(4)
        return when (p.tab) {
            "day" -> {
                val main = if (p.day == today) "Today" else if (p.day == yest) "Yesterday" else fmt(p.day, "EEEE")
                val sub = if (p.day == today || p.day == yest) fmt(p.day, if (p.day.take(4) == curYear) "EEEE, MMMM d" else "EEEE, MMMM d, yyyy")
                    else fmt(p.day, if (p.day.take(4) == curYear) "MMMM d" else "MMMM d, yyyy")
                main to sub
            }
            "week" -> {
                val end = addDays(p.week, 6); val cur = weekOf(today, ws)
                val main = if (p.week == cur) "This week" else if (p.week == addDays(cur, -7)) "Last week" else rangeLabel(p.week, end, false)
                main to rangeLabel(p.week, end, true) + (if (p.week == cur) " \u00b7 so far" else "")
            }
            "year" -> p.year to (if (p.year == curYear) "so far" else "")
            else -> fmt(monthStart(p.month), "MMMM yyyy") to (if (p.month == monthOf(today)) "so far" else "")
        }
    }

    /** defaultPeriod(): the year recap in December / early January, last month in the first week, else today. */
    fun defaultPeriod(idx: RIndex, ws: Int): Period {
        val today = today(); val (y, m, d) = today.split("-").map { it.toInt() }
        fun has(a: String, b: String) = aggregate(idx, a, b).any
        val base = Period("day", today, weekOf(today, ws), monthOf(today), today.take(4))
        if (m == 12 || (m == 1 && d <= 15)) { val yy = (if (m == 1) y - 1 else y).toString(); if (has("$yy-01-01", "$yy-12-31")) return base.copy(tab = "year", year = yy) }
        if (d <= 7) { val pm = shiftMonth(monthOf(today), -1); if (has(monthStart(pm), monthEnd(pm))) return base.copy(tab = "month", month = pm, year = pm.take(4)) }
        return base
    }

    fun studyCounts(a: RAgg): MutableList<String> {
        val bits = ArrayList<String>()
        if (a.notes.isNotEmpty()) bits += plural(a.notes.size, "{n} note", "{n} notes")
        if (a.hls.isNotEmpty()) bits += plural(a.hls.size, "{n} highlight", "{n} highlights")
        if (a.saved.isNotEmpty()) bits += plural(a.saved.size, "{n} saved verse", "{n} saved verses")
        if (a.likes.isNotEmpty()) bits += plural(a.likes.size, "{n} liked verse", "{n} liked verses")
        if (a.memAdded.isNotEmpty()) bits += plural(a.memAdded.size, "{n} memory verse added", "{n} memory verses added")
        if (a.plan.isNotEmpty()) bits += plural(a.plan.size, "{n} plan day completed", "{n} plan days completed")
        if (a.openedOnly.isNotEmpty()) bits += plural(a.openedOnly.size, "{n} chapter opened", "{n} chapters opened")
        return bits
    }

    /** The headline as plain runs: (text, emphasised). */
    fun headline(a: RAgg, isDay: Boolean): List<Pair<String, Boolean>> {
        val days = plural(a.active, "{n} day", "{n} days").replace(' ', '\u00a0'); val t = if (a.secs >= 60) dur(a.secs).replace(' ', '\u00a0') else ""
        val out = ArrayList<Pair<String, Boolean>>()
        if (a.read.isNotEmpty()) {
            if (isDay) { out += "You read " to false; out += summarize(a.readChs) to true }
            else { out += "You read " to false; out += plural(a.read.size, "{n} chapter", "{n} chapters").replace(' ', '\u00a0') to true; out += " across " to false; out += days to true }
        } else if (t.isNotEmpty()) {
            out += "You spent " to false; out += t to true; out += " in Bibley" to false
            if (!isDay) { out += " across " to false; out += days to true }
        } else if (isDay) out += "You opened Bibley and kept up your study" to false
        else { out += "You opened Bibley on " to false; out += days to true }
        if (a.read.isNotEmpty() && t.isNotEmpty()) { out += ", and spent " to false; out += t to true; out += " in Bibley" to false }
        out += "." to false
        return out
    }

    fun lede(idx: RIndex, a: RAgg, isDay: Boolean, isToday: Boolean): String {
        val l = ArrayList<String>()
        if (!isDay && a.top.isNotEmpty()) {
            val b = a.top[0].first
            l += "Most of it was in ${bookName(b)}" + (if (b in a.finished) ", which you finished" else "") + "."
            val others = a.finished.filter { it != b }.map(::bookName)
            if (others.isNotEmpty()) l += "You finished ${andList(others)}."
        } else if (a.finished.isNotEmpty()) l += "You finished ${andList(a.finished.map(::bookName))}."
        if (isDay && isToday) { val s = currentStreak(idx); if (s.n > 1) l += "That keeps a ${s.n}-day streak going." }
        else if (!isDay && a.best > 1) l += "Your best run was ${plural(a.best, "{n} day", "{n} days")}."
        return l.joinToString(" ")
    }

    /** keptVerses(a, max): the newest highlights, notes, saved, liked and memory verses, one per reference. */
    fun keptVerses(a: RAgg, max: Int): List<RItem> {
        val out = ArrayList<RItem>()
        listOf("hls" to a.hls, "notes" to a.notes, "saved" to a.saved, "likes" to a.likes, "memAdded" to a.memAdded).forEach { (f, l) -> l.forEach { out += it.copy(f = f) } }
        val sorted = out.sortedByDescending { it.t }; val seen = HashSet<String>()
        return sorted.filter { val k = it.ref + "|" + (if (it.kind == "nb" || it.kind == "page") it.t.toString() else ""); seen.add(k) }.take(max)
    }

    val KIND = mapOf("hls" to "Highlighted", "saved" to "Saved", "likes" to "Liked", "notes" to "Note", "memAdded" to "Memorizing")

    fun dayLine(d: RListDay): Pair<String?, String> {
        val x = d.x
        if (x == null || !d.active) return null to "Nothing recorded"
        var read: String? = null
        if (x.read.isNotEmpty()) read = summarize(x.read) else if (x.opened.isNotEmpty()) read = "Also spent time in " + summarize(x.opened.mapNotNull(::parseCh))
        val bits = ArrayList<String>()
        if (x.hls.isNotEmpty()) bits += plural(x.hls.size, "{n} highlight", "{n} highlights")
        if (x.notes.isNotEmpty()) bits += plural(x.notes.size, "{n} note", "{n} notes")
        if (x.saved.isNotEmpty()) bits += plural(x.saved.size, "{n} saved verse", "{n} saved verses")
        if (x.likes.isNotEmpty()) bits += plural(x.likes.size, "{n} liked verse", "{n} liked verses")
        if (x.memAdded.isNotEmpty()) bits += plural(x.memAdded.size, "{n} memory verse added", "{n} memory verses added")
        if (x.plan.isNotEmpty()) bits += x.plan.joinToString(", ") { "Day $it completed" }
        if (x.secs >= 60) bits += dur(x.secs)
        val meta = bits.joinToString(" \u00b7 ")
        return read to (if (read == null && meta.isEmpty()) "Active" else meta)
    }

    fun lvlOf(d: RListDay) = if (d.n >= 4) 4 else if (d.n >= 2) 3 else if (d.n == 1) 2 else if (d.active) 1 else 0

    fun dayTip(d: RListDay) = fmt(d.day, "EEEE, MMM d") + ": " + plural(d.n, "{n} chapter", "{n} chapters") + (if (d.secs >= 60) ", " + dur(d.secs) else "")

    fun recapText(idx: RIndex, p: Period, ws: Int): String {
        val from = p.from(this); val to = p.to(this); val a = aggregate(idx, from, to); val (main, sub) = labels(p, ws); val today = today()
        val l = ArrayList<String>()
        val title = when (p.tab) {
            "day" -> if (p.day == today || p.day == addDays(today, -1)) sub else fmt(p.day, "EEEE, MMMM d, yyyy")
            "week" -> "Week of " + rangeLabel(from, to, true)
            else -> main
        }
        l += "Bibley recap \u00b7 " + title + (if (p.tab != "day" && to >= today) " (so far)" else "")
        if (!a.any) { l += when (p.tab) { "day" -> "Nothing recorded for this day"; "week" -> "Nothing recorded this week"; "year" -> "Nothing recorded this year"; else -> "Nothing recorded this month" }; return l.joinToString("\n") }
        l += ""
        val nums = arrayListOf(plural(a.read.size, "{n} chapter", "{n} chapters") + " read")
        if (p.tab != "day") nums += "${a.active} of ${a.total} active days"
        if (a.secs >= 60) nums += dur(a.secs) + " in Bibley"
        l += nums.joinToString(" \u00b7 ")
        if (p.tab == "day" && a.read.isNotEmpty()) l += "Read: " + summarize(a.readChs)
        if (p.tab == "day" && p.day == today) { val s = currentStreak(idx); if (s.n > 0) l += "${s.n}-day streak" }
        if (p.tab != "day" && a.best > 0) l += "Best streak: " + plural(a.best, "{n} day", "{n} days")
        if (p.tab != "day" && a.top.isNotEmpty()) l += "Most read: " + a.top.take(if (p.tab == "week") 3 else 5).joinToString(", ") { (b, n) -> bookName(b) + " ($n)" }
        if (a.finished.isNotEmpty()) l += "Finished: " + a.finished.joinToString(", ") { bookName(it) }
        val bits = studyCounts(a)
        if (a.wr > 0) bits += plural(a.wr, "{n} writing posted", "{n} writings posted")
        if (a.im > 0) bits += plural(a.im.toInt(), "{n} verse image made", "{n} verse images made")
        if (a.fo > 0) bits += "Church Fathers & Summa: " + plural(a.fo, "{n} section read", "{n} sections read")
        if (a.pf.isNotEmpty()) bits += "Plan finished: " + a.pf.joinToString(", ") { PLAN_NAMES[it.substringBefore("@")] ?: it }
        if (bits.isNotEmpty()) l += bits.joinToString(" \u00b7 ")
        if (p.tab == "week") { l += ""; l += a.list.joinToString("  ") { d -> fmt(d.day, "EEE") + " " + (if (d.future) "\u00b7" else if (d.n > 0) d.n.toString() else if (d.active) "\u2713" else "\u2013") } }
        return l.joinToString("\n")
    }

    // ---- the day log (writeDev) ----

    private suspend fun devId(kv: KvStore, now: Long): String {
        val id = kv.get(RecapKeys.DEV)
        if (id != null && Regex("^[a-z0-9]{4,24}$").matches(id)) return id
        val n = "d" + java.lang.Long.toString(now, 36) + java.lang.Long.toString((Math.random() * 60466176).toLong(), 36).padStart(5, '0')
        kv.put(RecapKeys.DEV, n); return n
    }

    /** writeDev(day, fn): edits this device's record for a day in bibley_daylog_v1 (keeps the last 800 days). */
    suspend fun writeDev(kv: KvStore, day: String, fn: (MutableMap<String, JsonElement>) -> Unit) {
        val dev = devId(kv, clock.now())
        val l = readLog(kv.get(RecapKeys.LOG))
        val d = LinkedHashMap(l["d"] as JsonObject)
        val dd = LinkedHashMap((d[day] as? JsonObject) ?: JsonObject(emptyMap()))
        val rec = LinkedHashMap((dd[dev] as? JsonObject) ?: JsonObject(mapOf("s" to JsonPrimitive(0), "o" to JsonArray(emptyList()))))
        if (rec["o"] !is JsonArray) rec["o"] = JsonArray(emptyList())
        fn(rec)
        dd[dev] = JsonObject(rec); d[day] = JsonObject(dd)
        val days = d.keys.filter(::isDay).sorted(); if (days.size > 800) days.take(days.size - 800).forEach { d.remove(it) }
        kv.put(RecapKeys.LOG, l.edit { this["v"] = JsonPrimitive(1); this["d"] = JsonObject(d) }.encode())
    }

    /** "bibley:image-made": one more verse image today. */
    suspend fun imageMade(kv: KvStore) = writeDev(kv, today()) { r -> r["im"] = jsNum(maxOf(0.0, (r["im"] as? JsonPrimitive)?.numberOrNull() ?: 0.0) + 1) }

    /** notePlanDone(): a finished built-in plan is logged once (pf) on the day its last reading was done. */
    suspend fun notePlanDone(kv: KvStore) {
        val p = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject ?: return
        val id = (p["id"] as? JsonPrimitive)?.content ?: return; val len = PLAN_LEN[id] ?: return
        val done = p["done"] as? JsonObject ?: return
        val ds = done.values.mapNotNull { (it as? JsonPrimitive)?.takeIf { x -> x.isString }?.content }.filter(::isDay)
        if (ds.size < len || done.keys.count { k -> (k.toIntOrNull() ?: -1) in 0 until len } < len) return
        val day = ds.sorted().last(); val tag = id + "@" + (p.str("started")?.takeIf(::isDay) ?: "")
        val l = readLog(kv.get(RecapKeys.LOG))
        val logged = (l["d"] as JsonObject).values.any { dd -> (dd as? JsonObject)?.values?.any { r -> ((r as? JsonObject)?.get("pf") as? JsonArray)?.any { (it as? JsonPrimitive)?.content == tag } == true } == true }
        if (logged) return
        writeDev(kv, day) { r -> r["pf"] = JsonArray(((r["pf"] as? JsonArray)?.toList() ?: emptyList()) + JsonPrimitive(tag)) }
    }
}
