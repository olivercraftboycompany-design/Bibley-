package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.SimpleDateFormat
import java.util.Locale

/** Math.round in JavaScript (halves go up). */
internal fun jsRound(x: Double): Long = Math.floor(x + 0.5).toLong()

/**
 * The Plan maker (bibley-planmaker.js), line for line: passage and day-list parsing against the KJV verse table,
 * the scheduler (pace by days, chapters a day or end date, rest weekdays), the saved record in bibley_myplans_v1,
 * export as text, the AI plan format, and the "Help me build a plan" answers.
 */
object PlanMaker {
    const val QUIZ_KEY = "bibley_planquiz_v1"
    private const val NB = 66
    private const val OT_N = 39
    const val MIN_PER_CH = 4
    val WD = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
    val WD1 = listOf("S", "M", "T", "W", "T", "F", "S")
    val ALLWD = listOf(0, 1, 2, 3, 4, 5, 6)
    private val VC get() = Progress.VC

    fun bname(b: Int): String = Books[b].displayName
    private fun nc(b: Int) = VC[b].size

    /** One reading unit: items are chapters (Ch.part = only some verses), label for verse ranges, weight in chapters. */
    data class PUnit(val items: List<Ch>, val label: String?, val w: Double, val whole: Boolean = false)
    data class Parsed(val units: List<PUnit>, val errors: List<String>)
    data class Day(val items: List<Ch>, val label: String?, val title: String, val w: Double)
    data class DayList(val days: List<Day>, val errors: List<String>, val dropped: Int, val name: String = "", val none: Boolean = false)

    private fun chs(b0: Int, b1: Int): List<Ch> = (b0..b1).flatMap { b -> (1..nc(b)).map { Ch(b, it) } }
    private fun books(list: List<Int>): List<Ch> = list.flatMap { b -> (1..nc(b)).map { Ch(b, it) } }
    private fun findBook(n: String): Int = runCatching { Books.indexOf(n) }.getOrDefault(-1).let { if (it in 0 until NB) it else -1 }
    private fun norm(t: String?): String = (t ?: "").replace(Regex("[\u2012-\u2015\u2212]"), "-").replace(Regex("\\s+"), " ").trim()

    private class Ctx { var b: Int? = null; var c: Int? = null }
    private sealed class One { class Ok(val u: PUnit) : One(); class Err(val text: String) : One() }

    private val RANGE = "\\d+(?:\\s*[:.]\\s*\\d+)?(?:\\s*-\\s*\\d+(?:\\s*[:.]\\s*\\d+)?)?"

    private fun parseOne(tok0: String, ctx: Ctx?): One? {
        val tok = norm(tok0).replace(Regex("^[*\\-\u2022]+\\s*"), "").replace(Regex("[.;,]+$"), "")
        if (tok.isEmpty()) return null
        var b: Int; var rest: String
        if (Regex("^$RANGE$").matches(tok) && ctx?.b != null) {
            b = ctx.b!!; rest = tok
            if (ctx.c != null && !tok.contains(Regex("[:.]"))) rest = "${ctx.c}:$tok"
        } else {
            val m = Regex("^(.+?)\\s*($RANGE)?$").find(tok) ?: return One.Err(tok)
            b = findBook(m.groupValues[1]); rest = m.groupValues[2]
            if (b < 0) { val m2 = Regex("^(.+?)\\s*$").find(tok); b = if (m2 != null) findBook(m2.groupValues[1]) else -1; rest = if (b >= 0) "" else rest }
            if (b < 0) return One.Err(tok)
        }
        rest = rest.replace(Regex("\\s+"), "").replace(".", ":")
        val n = nc(b); fun nv(c: Int) = VC[b][c - 1]
        if (ctx != null) { ctx.b = b; ctx.c = null }
        if (rest.isEmpty()) return One.Ok(PUnit(chs(b, b), null, n.toDouble(), whole = true))
        if (n == 1 && Regex("^\\d+(?:-\\d+)?$").matches(rest) && rest != "1") rest = "1:$rest"
        Regex("^(\\d+)(?:-(\\d+))?$").find(rest)?.let { m ->
            val c1 = m.groupValues[1].toInt(); val c2 = m.groupValues[2].toIntOrNull() ?: c1
            if (c1 < 1 || c2 > n || c2 < c1) return One.Err("$tok (${bname(b)} has $n chapter" + (if (n == 1) "" else "s") + ")")
            val items = (c1..c2).map { Ch(b, it) }
            return One.Ok(PUnit(items, null, items.size.toDouble()))
        }
        Regex("^(\\d+):(\\d+)(?:-(\\d+))?$").find(rest)?.let { m ->
            val c = m.groupValues[1].toInt(); val v1 = m.groupValues[2].toInt(); val v2 = m.groupValues[3].toIntOrNull() ?: v1
            if (c < 1 || c > n) return One.Err("$tok (${bname(b)} has $n chapters)")
            if (v1 < 1 || v2 < v1 || v2 > nv(c)) return One.Err("$tok (${bname(b)} $c has ${nv(c)} verses)")
            if (ctx != null) ctx.c = c
            val full = v1 == 1 && v2 == nv(c)
            return One.Ok(PUnit(listOf(Ch(b, c, !full)), if (full) null else Books[b].name + " " + c + ":" + v1 + (if (v2 > v1) "\u2013$v2" else ""),
                if (full) 1.0 else maxOf(0.2, (v2 - v1 + 1) / 25.0)))
        }
        Regex("^(\\d+):(\\d+)-(\\d+):(\\d+)$").find(rest)?.let { m ->
            val c1 = m.groupValues[1].toInt(); val v1 = m.groupValues[2].toInt(); val c2 = m.groupValues[3].toInt(); val v2 = m.groupValues[4].toInt()
            if (c1 < 1 || c2 > n || c2 < c1 || v1 < 1 || v1 > nv(c1) || v2 < 1 || v2 > nv(c2) || (c1 == c2 && v2 < v1)) return One.Err(tok)
            val items = ArrayList<Ch>(); var verses = 0
            for (c in c1..c2) { val a = if (c == c1) v1 else 1; val z = if (c == c2) v2 else nv(c); verses += z - a + 1; items += Ch(b, c, !(a == 1 && z == nv(c))) }
            if (ctx != null) ctx.c = c2
            return One.Ok(PUnit(items, Books[b].name + " " + c1 + ":" + v1 + "\u2013" + c2 + ":" + v2, maxOf(0.2, verses / 25.0)))
        }
        return One.Err(tok)
    }

    fun parsePassages(text: String?): Parsed {
        val units = ArrayList<PUnit>(); val errors = ArrayList<String>(); val ctx = Ctx()
        norm((text ?: "").replace("\n", ";")).split(Regex("[;,]")).forEach { t ->
            if (t.isBlank()) return@forEach
            when (val r = parseOne(t, ctx)) {
                null -> {}
                is One.Err -> errors += r.text
                is One.Ok -> if (r.u.label == null) r.u.items.forEach { units += PUnit(listOf(it), null, 1.0) } else units += r.u
            }
        }
        return Parsed(units, errors)
    }

    fun clip(s: String?, n: Int): String {
        val t = (s ?: "").replace(Regex("\\s+"), " ").trim()
        return if (t.length > n) t.substring(0, n - 1).trim() + "\u2026" else t
    }

    private val THINK = Regex("<think>[\\s\\S]*?(</think>|$)")

    fun parseDayList(text: String?): DayList {
        val lines = (text ?: "").replace(THINK, "").replace("\r", "").split("\n")
        val days = ArrayList<Day>(); val errors = ArrayList<String>(); var dropped = 0
        val re = Regex("^(?:[-*\u2022]\\s*)?day\\s*(\\d+)\\s*[:.)\\-\u2013\u2014]\\s*(.*)$", RegexOption.IGNORE_CASE)
        lines.forEach { l0 ->
            val l = l0.replace("**", "").trim()
            val m = re.find(l) ?: return@forEach
            var body = m.groupValues[2]; var title = ""
            val bar = body.split("|").map { it.trim() }
            if (bar.size >= 2) { title = bar[0]; body = bar.drop(1).joinToString(";") }
            val r = parsePassages(body.replace(Regex("\\band\\b", RegexOption.IGNORE_CASE), ";"))
            dropped += r.errors.size; r.errors.forEach { errors += "Day ${m.groupValues[1]}: $it" }
            if (r.units.isEmpty()) { if (body.isNotBlank() || title.isNotEmpty()) errors += "Day ${m.groupValues[1]}: no valid reading, skipped"; return@forEach }
            days += mergeUnits(r.units, clip(title, 80))
        }
        return DayList(days, errors, dropped)
    }

    private fun mergeUnits(units: List<PUnit>, title: String): Day {
        val items = ArrayList<Ch>(); val seen = HashMap<String, Int>()
        units.forEach { u -> u.items.forEach { it ->
            val k = "${it.b}:${it.c}"
            val at = seen[k]
            if (at != null) { if (!it.part) items[at] = items[at].copy(part = false); return@forEach }
            seen[k] = items.size; items += it
        } }
        val anyLabel = units.any { it.label != null }
        val label = if (anyLabel) units.joinToString(" \u00b7 ") { it.label ?: PlanCatalog.summarize(it.items) } else null
        return Day(items, label, title, units.sumOf { it.w })
    }

    val GOSPELS = listOf(39, 40, 41, 42)
    val SOURCES = listOf("bible" to "Whole Bible", "ot" to "Old Testament", "nt" to "New Testament", "gospels" to "Gospels", "pp" to "Psalms & Proverbs",
        "mix" to "Mix it up", "books" to "Choose books", "passages" to "Passages", "daylist" to "Day by day")
    private val SRC_NAME = SOURCES.toMap()
    val TRACKS = listOf("ot" to "Old Testament", "nt" to "New Testament", "ps" to "Psalms", "pr" to "Proverbs", "gos" to "Gospels")

    private fun trackList(t: String, sel: List<String>): List<Ch> {
        val has = { k: String -> k in sel }
        return when (t) {
            "ot" -> { val ex = setOf(if (has("ps")) 18 else -1, if (has("pr")) 19 else -1); books((0 until OT_N).filter { it !in ex }) }
            "nt" -> books((OT_N until NB).filter { !(has("gos") && it in GOSPELS) })
            "ps" -> chs(18, 18)
            "pr" -> chs(19, 19)
            "gos" -> books(GOSPELS)
            else -> emptyList()
        }
    }

    private fun unitsFor(cfg: PlanCfg): Parsed {
        fun one(list: List<Ch>) = Parsed(list.map { PUnit(listOf(it), null, 1.0) }, emptyList())
        return when (cfg.src) {
            "bible" -> one(chs(0, 65)); "ot" -> one(chs(0, OT_N - 1)); "nt" -> one(chs(OT_N, 65))
            "gospels" -> one(books(GOSPELS)); "pp" -> one(books(listOf(18, 19)))
            "books" -> one(books(cfg.books.filter { it in 0 until NB }.sorted()))
            "passages" -> parsePassages(cfg.passages)
            else -> Parsed(emptyList(), emptyList())
        }
    }

    fun wdays(cfg: PlanCfg): List<Int> { val w = cfg.weekdays.filter { it in 0..6 }; return w.ifEmpty { ALLWD } }

    fun datesFor(clock: PlansClock, start: String, n: Int, wd: List<Int>): List<String> {
        val out = ArrayList<String>(); var d = if (Days.isDay(start)) start else clock.day(); var guard = 0
        while (out.size < n && guard++ < 40000) { if (clock.weekday(d) in wd) out += d; d = clock.addDays(d, 1) }
        return out
    }

    fun readingDaysUntil(clock: PlansClock, start: String, end: String, wd: List<Int>): Int {
        if (!Days.isDay(end)) return 0
        var n = 0; var d = if (Days.isDay(start)) start else clock.day(); var guard = 0
        while (d <= end && guard++ < 40000) { if (clock.weekday(d) in wd) n++; d = clock.addDays(d, 1) }
        return n
    }

    private fun <T> splitN(list: List<T>, n: Int): List<List<T>> =
        (0 until n).map { d -> list.subList(Math.floor(d.toDouble() * list.size / n).toInt(), Math.floor((d + 1).toDouble() * list.size / n).toInt()) }

    private fun splitUnits(units: List<PUnit>, n: Int): List<List<PUnit>> {
        val total = units.sumOf { it.w }; val out = List(n) { ArrayList<PUnit>() }; var acc = 0.0
        units.forEach { u -> val mid = acc + u.w / 2; acc += u.w; val d = minOf(n - 1, Math.floor(mid / total * n).toInt()); out[d] += u }
        for (d in 0 until n) if (out[d].isEmpty()) {
            val src = out.withIndex().indexOfFirst { (j, x) -> x.size > 1 && j != d }
            if (src < 0) break
            if (src < d) out[d].add(0, out[src].removeAt(out[src].size - 1)) else out[d].add(out[src].removeAt(0))
        }
        return out
    }

    data class Built(val days: List<Day>, val dates: List<String>, val total: Double, val perDay: Double, val minutes: Int, val end: String,
                     val start: String, val weekdays: List<Int>, val errors: List<String>, val warn: String)

    fun build(cfg: PlanCfg, clock: PlansClock): Built {
        val wd = wdays(cfg); val start = if (Days.isDay(cfg.start)) cfg.start else clock.day()
        var days: List<Day> = emptyList(); val errors = ArrayList<String>(); var warn = ""
        fun paceN(w: Double): Int = when (cfg.pace) {
            "cpd" -> Math.ceil(w / maxOf(0.5, cfg.cpd.takeIf { it != 0.0 && !it.isNaN() } ?: 1.0)).toInt()
            "end" -> readingDaysUntil(clock, start, cfg.end, wd)
            else -> jsRound(if (cfg.days.isNaN()) 0.0 else cfg.days).toInt()
        }
        if (cfg.src == "daylist") {
            val r = parseDayList(cfg.daylist); days = r.days; errors += r.errors
        } else if (cfg.src == "mix") {
            val sel = cfg.tracks.filter { t -> TRACKS.any { it.first == t } }
            if (sel.isEmpty()) errors += "Pick at least one part to mix"
            val lists = sel.map { trackList(it, sel) }; val longest = lists.maxOfOrNull { it.size } ?: 0
            var n = if (cfg.pace == "cpd") Math.ceil(longest.toDouble() / maxOf(1L, jsRound(cfg.cpd.takeIf { it != 0.0 && !it.isNaN() } ?: 1.0))).toInt() else paceN(longest.toDouble())
            if (cfg.pace == "end" && !Days.isDay(cfg.end)) errors += "Pick an end date"
            n = maxOf(0, minOf(n, 3650))
            if (n > 0 && longest > 0) {
                val parts = lists.mapIndexed { i, l ->
                    if ((sel[i] == "ps" || sel[i] == "pr") && l.size < n) List(n) { d -> listOf(l[d % l.size]) } else splitN(l, n)
                }
                val out = ArrayList<Day>()
                for (d in 0 until n) { val items = parts.flatMap { it[d] }; if (items.isNotEmpty()) out += Day(items, null, "", items.size.toDouble()) }
                days = out
                if (lists.withIndex().any { (i, l) -> (sel[i] == "ps" || sel[i] == "pr") && l.size < n }) warn = "Psalms and Proverbs start over when they run out."
            }
        } else {
            val r = unitsFor(cfg); errors += r.errors.map { "Not found: $it" }
            val units = r.units; val w = units.sumOf { it.w }
            if (cfg.src == "books" && units.isEmpty()) errors += "Pick at least one book"
            if (cfg.src == "passages" && units.isEmpty() && errors.isEmpty()) errors += "Type the passages to read, like John 1-5, Romans 8, Psalm 23"
            if (cfg.pace == "end" && !Days.isDay(cfg.end)) errors += "Pick an end date"
            else if (cfg.pace == "end" && cfg.end < start) errors += "The end date is before the start"
            var n = paceN(w)
            if (units.isNotEmpty() && n > units.size) {
                warn = "Only ${units.size} reading" + (if (units.size == 1) "" else "s") + " to share out, so the plan is ${units.size} day" + (if (units.size == 1) "" else "s") + "."
                n = units.size
            }
            n = maxOf(0, minOf(n, 3650))
            if (n > 0 && units.isNotEmpty()) days = splitUnits(units, n).map { mergeUnits(it, "") }
        }
        days = days.filter { it.items.isNotEmpty() }
        val dates = datesFor(clock, start, days.size, wd)
        val total = days.sumOf { it.w }; val perDay = if (days.isNotEmpty()) total / days.size else 0.0
        return Built(days, dates, total, perDay, jsRound(perDay * MIN_PER_CH).toInt(), dates.lastOrNull() ?: "", start, wd, errors, warn)
    }

    fun perDayText(x: Double): String {
        val r = if (x < 1) jsRound(x * 10) / 10.0 else jsRound(x).toDouble()
        return "~" + (if (x < 1) (if (x <= 0.6) "a short passage" else "1 chapter") else r.toLong().toString() + " chapter" + (if (r == 1.0) "" else "s")) + " a day"
    }

    fun fmtDay(clock: PlansClock, s: String, long: Boolean = false): String {
        if (!Days.isDay(s)) return ""
        val f = SimpleDateFormat(if (long) "EEE, MMM d, yyyy" else "EEE, MMM d", Locale.getDefault()).apply { timeZone = clock.zone() }
        return f.format(clock.startOf(s) + 12 * 3_600_000L)
    }

    fun summaryLine(b: Built, clock: PlansClock): String {
        if (b.days.isEmpty()) return ""
        return "${b.days.size} day" + (if (b.days.size == 1) "" else "s") + ", " + perDayText(b.perDay) + (if (b.minutes > 0) " (about ${b.minutes} min)" else "") + ", finishes " + fmtDay(clock, b.end)
    }

    fun dayText(d: Day): String = d.label ?: PlanCatalog.summarize(d.items)

    fun blurbOf(cfg: PlanCfg, b: Built): String {
        val what = when {
            cfg.src == "mix" -> cfg.tracks.joinToString(" + ") { t -> TRACKS.firstOrNull { it.first == t }?.second ?: t }
            cfg.src == "books" -> if (cfg.books.size == 1) bname(cfg.books[0]) else "${cfg.books.size} books"
            cfg.src == "ai" || (cfg.src == "daylist" && !cfg.ai.isNullOrEmpty()) -> "Made with AI"
            else -> SRC_NAME[cfg.src] ?: ""
        }
        val wd = wdays(cfg)
        val wdT = if (wd.size == 7) "" else " \u00b7 " + (if (wd.size == 5 && 0 !in wd && 6 !in wd) "weekdays" else wd.joinToString(" ") { WD[it] })
        return (if (what.isNotEmpty()) "$what \u00b7 " else "") + "${b.days.size} days \u00b7 " + perDayText(b.perDay) + wdT
    }

    fun defaultName(c: PlanCfg, b: Built): String = when {
        c.src == "books" && c.books.size == 1 -> bname(c.books[0]) + " in ${b.days.size} days"
        c.src == "mix" -> "Mixed plan \u00b7 ${b.days.size} days"
        SRC_NAME[c.src] != null && c.src != "passages" && c.src != "daylist" -> SRC_NAME[c.src] + " in ${b.days.size} days"
        else -> "My reading plan"
    }

    // ---- saved plans (bibley_myplans_v1) ----

    fun list(raw: String?): List<JsonObject> = arrOf(raw).mapNotNull { it as? JsonObject }.filter { it["id"].truthy() }
    fun idOf(o: JsonObject): String = (o["id"] as? JsonPrimitive)?.content ?: ""

    fun newId(now: Long): String {
        val rnd = java.lang.Long.toString((Math.random() * Long.MAX_VALUE).toLong(), 36).padStart(4, '0').take(4)
        return "my-" + java.lang.Long.toString(now, 36) + rnd
    }

    /** toRecord(cfg, b, prev). */
    fun toRecord(cfg: PlanCfg, b: Built, prev: JsonObject?, clock: PlansClock): JsonObject {
        val days = JsonArray(b.days.map { d -> JsonArray(d.items.map { it.json() }) })
        val labels = b.days.map { it.label }; val titles = b.days.map { it.title }
        val wd = wdays(cfg); val now = clock.now()
        return JsonObject(linkedMapOf(
            "id" to JsonPrimitive(if (prev != null) idOf(prev) else newId(now)),
            "v" to JsonPrimitive(1),
            "name" to JsonPrimitive(clip(cfg.name.ifEmpty { "My reading plan" }, 60).ifEmpty { "My reading plan" }),
            "days" to days,
            "labels" to if (labels.any { !it.isNullOrEmpty() }) JsonArray(labels.map { if (it.isNullOrEmpty()) JsonNull else JsonPrimitive(it) }) else JsonNull,
            "titles" to if (titles.any { it.isNotEmpty() }) JsonArray(titles.map { JsonPrimitive(it) }) else JsonNull,
            "weekdays" to if (wd.size == 7) JsonNull else JsonArray(wd.map { JsonPrimitive(it) }),
            "start" to if (Days.isDay(cfg.start) && cfg.start > clock.day()) JsonPrimitive(cfg.start) else JsonNull,
            "blurb" to JsonPrimitive(blurbOf(cfg, b)),
            "cfg" to cfg.toJson(),
            "created" to (prev?.get("created") ?: JsonPrimitive(now)),
            "updated" to JsonPrimitive(now),
        ))
    }

    private fun Ch.json(): JsonArray = JsonArray(if (part) listOf(JsonPrimitive(b), JsonPrimitive(c), JsonPrimitive(1)) else listOf(JsonPrimitive(b), JsonPrimitive(c)))

    suspend fun save(kv: KvStore, rec: JsonObject): JsonObject {
        val all = list(kv.get(PlanKeys.MY_PLANS)).toMutableList()
        val i = all.indexOfFirst { idOf(it) == idOf(rec) }
        if (i >= 0) all[i] = rec else all.add(0, rec)
        kv.put(PlanKeys.MY_PLANS, JsonArray(all).encode())
        return rec
    }

    suspend fun rename(kv: KvStore, id: String, name: String, now: Long) {
        val x = list(kv.get(PlanKeys.MY_PLANS)).firstOrNull { idOf(it) == id } ?: return
        save(kv, x.edit { this["name"] = JsonPrimitive(name); this["updated"] = JsonPrimitive(now) })
    }

    suspend fun remove(kv: KvStore, id: String) {
        kv.put(PlanKeys.MY_PLANS, JsonArray(list(kv.get(PlanKeys.MY_PLANS)).filter { idOf(it) != id }).encode())
        val act = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject
        if (act != null && (act["id"] as? JsonPrimitive)?.content == id) kv.put(PlanKeys.PLAN, null)
        val s = objOf(kv.get(PlanKeys.STASH)); if (s.containsKey(id)) kv.put(PlanKeys.STASH, s.edit { remove(id) }.encode())
    }

    /** exportText(id): the plan as "DAY n: title | refs" lines, which Day by day imports again. */
    fun exportText(r: JsonObject): String {
        val def = PlanCatalog.custom(r)
        val wd = def.weekdays?.takeIf { it.size < 7 }?.joinToString(", ") { WD[it] } ?: "every day"
        val lines = arrayListOf("Bibley reading plan: " + def.name, "${def.days.size} days \u00b7 reading $wd", "")
        def.days.forEachIndexed { i, d ->
            val t = def.titles?.getOrNull(i)
            val lab = def.labels?.getOrNull(i)
            val refs = (if (!lab.isNullOrEmpty()) lab else PlanCatalog.summarize(d)).replace(" \u00b7 ", "; ").replace("\u2013", "-")
            lines += "DAY ${i + 1}: " + (if (!t.isNullOrEmpty()) "$t | " else "") + refs
        }
        return lines.joinToString("\n")
    }

    fun toDayList(r: JsonObject): String = exportText(r).split("\n").filter { it.startsWith("DAY ") }.joinToString("\n")

    /** open(id): the builder's settings for editing a saved plan. */
    fun cfgFor(r: JsonObject, clock: PlansClock): PlanCfg {
        val base = (r["cfg"] as? JsonObject)
        var c = if (base != null) PlanCfg.fromJson(base, clock) else PlanCfg.def(clock).copy(src = "daylist", daylist = toDayList(r))
        c = c.copy(name = r.str("name") ?: "")
        if (c.src == "ai") c = c.copy(src = "daylist")
        if (c.daylist.isEmpty() && c.src == "daylist") c = c.copy(daylist = toDayList(r))
        if (!Days.isDay(c.start)) c = c.copy(start = clock.day())
        return c
    }

    // ---- AI ----

    const val AI_SYSTEM = "You design Bible reading plans as a careful, denominationally neutral Bible teacher.\n" +
        "The user describes the plan they want (a topic, a part of the Bible, a length). Make a day-by-day plan that fits it. If no length is given, make 30 days. Never more than 120 days.\n" +
        "Use the 66-book Protestant canon, standard English book names (Genesis, Psalms, Song of Solomon, 1 Corinthians, Revelation) and King James Version chapter and verse numbering. Only give references you are completely sure exist.\n" +
        "Each day has 1 to 4 readings: whole chapters (John 15), chapter ranges (Romans 1-3) or verse ranges (Matthew 6:5-15). Keep each day to about 5-20 minutes of reading unless asked otherwise.\n" +
        "For a topic, pick the passages that teach it best, in a sensible order. For a book or section, read it in order.\n\n" +
        "Reply with ONLY lines in this exact format and nothing else (no numbering, headings, notes or explanation):\n" +
        "NAME: <a short plan name>\n" +
        "DAY <n>: <a short title for the day> | <reference>; <reference>\n\n" +
        "If the request has nothing to do with the Bible or reading plans, reply with exactly: NONE"

    fun parseAI(text: String?): DayList {
        val t = (text ?: "").replace(THINK, "")
        if (Regex("^\\s*NONE\\b", RegexOption.IGNORE_CASE).containsMatchIn(t)) return DayList(emptyList(), emptyList(), 0, "", none = true)
        val nm = Regex("^\\s*\\**\\s*NAME\\s*\\**\\s*:\\s*(.+)$", setOf(RegexOption.IGNORE_CASE, RegexOption.MULTILINE)).find(t)
        val r = parseDayList(t)
        return r.copy(name = if (nm != null) clip(nm.groupValues[1].replace("**", ""), 60) else "")
    }

    class AiError(val code: String) : Exception(code)
    data class AiPlan(val name: String, val daylist: String, val days: List<Day>, val dropped: Int, val errors: List<String>)

    /** aiBuild(request). [ask] is the app's AI (system, user, maxTokens, accept) -> text; it throws AiError("safety"/"offline") itself. */
    suspend fun aiBuild(request: String, ask: (suspend (String, String, Int, (String) -> Boolean) -> String)?): AiPlan {
        if (ask == null) throw AiError("no-ai")
        val q = clip(request, 400)
        val m = Regex("(\\d{1,3})\\s*days?", RegexOption.IGNORE_CASE).find(q)
        val want = if (m != null) minOf(120, m.groupValues[1].toInt()) else if (Regex("\\bmonth\\b", RegexOption.IGNORE_CASE).containsMatchIn(q)) 30
            else if (Regex("\\bweek\\b", RegexOption.IGNORE_CASE).containsMatchIn(q)) 7 else 30
        val text = ask(AI_SYSTEM, "Make a Bible reading plan: $q", minOf(4000, 260 + want * 34)) { t -> Regex("\\bNONE\\b").containsMatchIn(t) || parseAI(t).days.isNotEmpty() }
        val r = parseAI(text)
        if (r.none) throw AiError("none")
        if (r.days.isEmpty()) throw AiError("empty")
        val daylist = r.days.mapIndexed { i, d -> "DAY ${i + 1}: " + (if (d.title.isNotEmpty()) d.title + " | " else "") + (d.label ?: PlanCatalog.summarize(d.items)).replace(" \u00b7 ", "; ").replace("\u2013", "-") }.joinToString("\n")
        return AiPlan(r.name, daylist, r.days, r.dropped, r.errors)
    }

    fun aiErr(e: Throwable, offline: Boolean = false): String {
        val c = (e as? AiError)?.code ?: e.message
        return when {
            c == "safety" -> "Bibley showed help options instead of building a plan. You matter: in the US, call or text 988 any time."
            c == "offline" || offline -> "You're offline, so the AI can't be reached. The rest of the plan maker works offline."
            c == "no-ai" -> "The AI isn't available here."
            c == "none" -> "The AI couldn't make a reading plan from that. Try a topic or part of the Bible."
            c == "empty" -> "The AI's answer had no references Bibley could check. Try again or rephrase."
            else -> "Couldn't reach the AI right now. Try again in a moment."
        }
    }

    // ---- "Help me build a plan" ----

    val GOALS = listOf("bible" to "Read the whole Bible", "start" to "Just get started", "nt" to "The New Testament", "gospels" to "Know Jesus (the Gospels)", "pp" to "Psalms & Proverbs", "topic" to "Grow in a topic")
    val TOPICS = listOf("Prayer", "Anxiety & peace", "Faith", "Forgiveness", "Hope", "Love", "Wisdom", "Grief")
    val EXP = listOf("new" to "New to the Bible", "some" to "I've read some", "lots" to "I read it often")
    val MINS = listOf(5, 10, 15, 20, 30)
    val DPW = listOf(7 to "Every day", 6 to "6 days", 5 to "Weekdays", 3 to "3 days")
    val LEN = listOf(30 to "30 days", 90 to "90 days", 365 to "A year", 0 to "Custom")
    val WD_FOR = mapOf(7 to ALLWD, 6 to listOf(1, 2, 3, 4, 5, 6), 5 to listOf(1, 2, 3, 4, 5), 3 to listOf(1, 3, 5))
    private val STARTER = listOf(40, 42, 43, 49, 58, 44, 61, 47, 0, 39, 41, 19, 50, 52, 59, 48)

    data class QuizAnswers(var goal: String = "", var topic: String = "", var exp: String = "", var mins: Int = 10, var dpw: Int = 7, var len: Int = 30)

    fun lenName(n: Int): String = when (n) { 365 -> "a year"; 30 -> "30 days"; 90 -> "90 days"; else -> "$n days" }

    fun quizCfg(a: QuizAnswers, clock: PlansClock): PlanCfg {
        val wd = WD_FOR[a.dpw] ?: ALLWD; val start = clock.day()
        val len = maxOf(1, minOf(3650, if (a.len == 0) 30 else a.len)); val end = clock.addDays(start, len - 1)
        val readingDays = readingDaysUntil(clock, start, end, wd); val mins = if (a.mins == 0) 10 else a.mins
        val cpd = maxOf(1L, jsRound(mins.toDouble() / MIN_PER_CH)).toInt()
        val base = PlanCfg.def(clock).copy(start = start, weekdays = wd, pace = "end", end = end)
        when (a.goal) {
            "bible" -> return if (a.exp == "lots") base.copy(src = "bible", name = "Bible in " + lenName(len))
                else base.copy(src = "mix", tracks = if (mins >= 15) listOf("ot", "nt", "ps") else listOf("ot", "nt"), name = "Bible in " + lenName(len))
            "nt" -> return base.copy(src = if (a.exp == "new" && mins >= 10) "mix" else "nt", tracks = listOf("nt", "ps"), name = "New Testament in " + lenName(len))
            "gospels" -> return base.copy(src = "gospels", name = "The Gospels in " + lenName(len))
            "pp" -> return base.copy(src = "pp", name = "Psalms & Proverbs in " + lenName(len))
        }
        val want = maxOf(readingDays, minOf(cpd * readingDays, 1189)); val pick = ArrayList<Int>(); var n = 0
        val rest = (OT_N until NB).toList() + listOf(18) + (0 until OT_N).toList()
        for (b in (if (a.exp == "lots") listOf(44, 45, 46, 47, 48, 49, 50, 51, 22, 18) else emptyList()) + STARTER + rest) {
            if (n >= want) break
            if (b !in pick) { pick += b; n += nc(b) }
        }
        return base.copy(src = "passages", passages = pick.joinToString(", ") { bname(it) }, name = "Getting started")
    }

    /** The topic request the quiz sends the AI. */
    fun topicRequest(a: QuizAnswers, clock: PlansClock): Pair<String, Int> {
        val days = minOf(120, if (a.len == 0) 30 else a.len); val wd = WD_FOR[a.dpw] ?: ALLWD
        val today = clock.day()
        val readDays = minOf(days, readingDaysUntil(clock, today, clock.addDays(today, days - 1), wd))
        val who = mapOf("new" to "new to the Bible", "some" to "who has read some of the Bible", "lots" to "who knows the Bible well")[a.exp] ?: ""
        return "$readDays days on ${a.topic} for someone $who, about ${a.mins} minutes of reading a day" to readDays
    }

    /** markQuiz(how): {seen, done|skipped} in bibley_planquiz_v1. */
    suspend fun markQuiz(kv: KvStore, how: String, day: String) {
        val q = objOf(kv.get(QUIZ_KEY))
        kv.put(QUIZ_KEY, q.edit { if (!this["seen"].truthy()) this["seen"] = JsonPrimitive(day); this[how] = JsonPrimitive(day) }.encode())
    }

    /** The web's firstRun(): a fresh install with no data opens the quiz once. Returns true when it should open now (and records it). */
    suspend fun firstRunDue(kv: KvStore, day: String): Boolean {
        if (parseJson(kv.get(QUIZ_KEY)) != null) return false
        suspend fun has(k: String): Boolean { val v = kv.get(k); return !v.isNullOrEmpty() && v != "[]" && v != "{}" && v != "null" }
        val seenToday = kv.get(PlanKeys.TODAY_SEEN)
        val fresh = !has(PlanKeys.PLAN) && !has(PlanKeys.MY_PLANS) && !has(PlanKeys.ACTIVITY) && !has(PlanKeys.READ) && !has(PlanKeys.PROGRESS) &&
            !has("bibley_account_v1") && (seenToday == null || seenToday.contains(day))
        val kids = objOf(kv.get("bibley_settings_v2")).str("mode") == "kids"
        if (!fresh || kids) {
            kv.put(QUIZ_KEY, JsonObject(linkedMapOf("seen" to JsonPrimitive(day), "auto" to JsonPrimitive("existing"))).encode()); return false
        }
        kv.put(QUIZ_KEY, JsonObject(linkedMapOf("seen" to JsonPrimitive(day), "shown" to JsonPrimitive(day))).encode())
        return true
    }
}

/** The builder's settings (DEF_CFG in bibley-planmaker.js); saved as the record's cfg, unknown fields kept. */
data class PlanCfg(
    val name: String = "",
    val src: String = "nt",
    val books: List<Int> = emptyList(),
    val passages: String = "",
    val daylist: String = "",
    val tracks: List<String> = listOf("ot", "nt", "ps"),
    val pace: String = "days",
    val days: Double = 30.0,
    val cpd: Double = 3.0,
    val end: String = "",
    val start: String = "",
    val weekdays: List<Int> = PlanMaker.ALLWD,
    val ai: String? = null,
    val extra: JsonObject = JsonObject(emptyMap()),
) {
    fun toJson(): JsonObject = extra.edit {
        remove("id")
        put("name", JsonPrimitive(name)); put("src", JsonPrimitive(src)); put("books", JsonArray(books.map { JsonPrimitive(it) }))
        put("passages", JsonPrimitive(passages)); put("daylist", JsonPrimitive(daylist)); put("tracks", JsonArray(tracks.map { JsonPrimitive(it) }))
        put("pace", JsonPrimitive(pace)); put("days", jsNum(days)); put("cpd", jsNum(cpd)); put("end", JsonPrimitive(end)); put("start", JsonPrimitive(start))
        put("weekdays", JsonArray(weekdays.map { JsonPrimitive(it) }))
        if (ai != null) put("ai", JsonPrimitive(ai))
    }

    companion object {
        fun def(clock: PlansClock) = PlanCfg(start = clock.day())

        fun fromJson(o: JsonObject, clock: PlansClock): PlanCfg {
            val d = def(clock)
            fun ints(k: String) = (o[k] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.numberOrNull()?.toInt() }
            fun strs(k: String) = (o[k] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }
            fun numOf(k: String, dv: Double): Double { val p = o[k] as? JsonPrimitive ?: return dv; return p.numberOrNull() ?: p.content.toDoubleOrNull() ?: Double.NaN }
            return PlanCfg(o.str("name") ?: d.name, o.str("src") ?: d.src, ints("books") ?: d.books, o.str("passages") ?: d.passages, o.str("daylist") ?: d.daylist,
                strs("tracks") ?: d.tracks, o.str("pace") ?: d.pace, numOf("days", d.days), numOf("cpd", d.cpd), o.str("end") ?: d.end, o.str("start") ?: d.start,
                ints("weekdays") ?: d.weekdays, o.str("ai"), o)
        }
    }
}
