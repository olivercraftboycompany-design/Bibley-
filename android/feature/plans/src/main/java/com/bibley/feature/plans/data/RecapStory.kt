package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Recap stories (bibley-recap-story.js) and the Recap sheet's "More from this …" block (BibleyRecapMore in
 * bibley-stats.js), as data the screens draw.
 */
object RecapStory {
    val CLOSE = mapOf(
        "year" to ("Psalm 65:11" to "Thou crownest the year with thy goodness; and thy paths drop fatness."),
        "month" to ("Psalm 90:12" to "So teach us to number our days, that we may apply our hearts unto wisdom."),
        "week" to ("Psalm 119:105" to "Thy word is a lamp unto my feet, and a light unto my path."),
        "day" to ("Lamentations 3:22-23" to "It is of the LORD's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness."),
    )

    fun nf(n: Int): String = Progress.fmt(n)
    fun plural(n: Int, one: String, many: String) = nf(n) + " " + (if (n == 1) one else many)

    data class O(val tab: String, val from: String, val to: String)

    fun periodOf(r: Recap, p: Recap.Period): O = O(p.tab, p.from(r), p.to(r))

    data class Titles(val big: String, val sub: String, val short: String, val live: Boolean)

    fun titles(r: Recap, o: O): Titles {
        val today = r.today()
        return when (o.tab) {
            "year" -> Titles(o.from.take(4), "Your year in the Word", o.from.take(4), o.to >= today)
            "month" -> Titles(r.fmtDay(o.from, "MMMM"), r.fmtDay(o.from, "yyyy") + " \u00b7 your month in the Word", r.fmtDay(o.from, "MMMM yyyy"), o.to >= today)
            "week" -> Titles(if (o.from <= today && o.to >= today) "This week" else "Your week", r.fmtDay(o.from, "MMM d") + " \u2013 " + r.fmtDay(o.to, "MMM d, yyyy"),
                "Week of " + r.fmtDay(o.from, "MMM d"), o.to >= today)
            else -> {
                val isT = o.from == today; val isY = o.from == r.addDays(today, -1)
                Titles(if (isT) "Today so far" else if (isY) "Yesterday" else r.fmtDay(o.from, "EEEE"),
                    r.fmtDay(o.from, if (isT || isY) "EEEE, MMMM d, yyyy" else "MMMM d, yyyy"),
                    if (isT) "Today" else if (isY) "Yesterday" else r.fmtDay(o.from, "MMMM d, yyyy"), isT)
            }
        }
    }

    data class Fav(val b: Int, val c: Int, val v: Int, val ref: String, val kinds: LinkedHashSet<String>, var n: Int, var t: Long, var q: String, var color: String?, var count: Int = 0)

    fun favorite(a: RAgg): Fav? {
        val m = LinkedHashMap<String, Fav>()
        fun add(x: RItem, kind: String) {
            val b = x.b ?: return; val c = x.c ?: return; val v = x.v ?: return; if (v == 0 || b !in Books.all.indices) return
            val k = "$b:$c:$v"; val e = m.getOrPut(k) { Fav(b, c, v, x.ref, LinkedHashSet(), 0, 0, "", null) }
            e.n++; e.kinds += kind; e.t = maxOf(e.t, x.t); val q = Recap.quoteOf(x); if (q.isNotEmpty() && e.q.isEmpty()) e.q = q; if (x.color != null && e.color == null) e.color = x.color
        }
        a.hls.forEach { add(it, "Highlighted") }; a.notes.forEach { if (it.kind == "verse") add(it, "Noted") }; a.saved.forEach { add(it, "Saved") }
        a.likes.forEach { add(it, "Liked") }; a.memAdded.forEach { add(it, "Memorizing") }
        val all = m.values.toList(); if (all.isEmpty()) return null
        val f = all.sortedWith(compareByDescending<Fav> { it.kinds.size }.thenByDescending { it.n }.thenByDescending { it.t }).first()
        f.count = all.size; return f
    }

    data class Collected(val o: O, val idx: RIndex, val a: RAgg, val tt: Titles, val fav: Fav?, val topHl: Pair<Int, Int>?, val streak: RStreak?)

    fun collect(r: Recap, idx: RIndex, o: O): Collected {
        val a = r.aggregate(idx, o.from, o.to); val tt = titles(r, o); val fav = favorite(a)
        val hl = LinkedHashMap<Int, Int>(); a.hls.forEach { x -> x.b?.let { hl[it] = (hl[it] ?: 0) + 1 } }
        val top = hl.keys.sortedByDescending { hl[it] }.firstOrNull()
        val s = if (o.from <= r.today() && o.to >= r.today()) r.currentStreak(idx) else null
        return Collected(o, idx, a, tt, fav, top?.let { it to hl.getValue(it) }, s)
    }

    /** One line of a card: an icon key (clock, note, hl, mark, plan, col, ai, flame, check, book) with a title and subtitle. */
    data class Row(val icon: String, val title: String, val sub: String = "")
    data class Stat(val big: String, val label: String)
    data class Card(
        val kind: String, val eyebrow: String, val title: String? = null, val hero: String? = null, val sub: String? = null,
        val lead: List<Pair<String, Boolean>>? = null, val hint: String? = null, val big: Stat? = null, val pair: List<Stat>? = null,
        val rows: List<Row> = emptyList(), val books: List<Triple<Int, Int, Boolean>> = emptyList(), val booksMax: Int = 1,
        val grid: List<Triple<String, Int, String>> = emptyList(), val bars: List<Pair<String, Int>> = emptyList(), val barTop: Int = -1,
        val quote: String? = null, val quoteRef: String? = null, val quoteColor: String? = null, val fetchRef: String? = null, val votd: Boolean = false,
        val note: String? = null, val end: Boolean = false,
    )

    fun buildCards(r: Recap, x: Collected, ai: Int = 0, overallPct: Double? = null): List<Card> {
        val (o, _, a, tt, fav, _, streak) = x; val out = ArrayList<Card>()
        if (o.tab == "day") {
            var big: Stat? = null; var sub: String? = null
            if (a.read.isNotEmpty()) { big = Stat(nf(a.read.size), if (a.read.size == 1) "chapter read" else "chapters read"); sub = Recap.summarize(a.readChs) + (if ((a.verses ?: 0) > 0) " \u00b7 " + plural(a.verses!!, "verse", "verses") else "") }
            else if (a.openedOnly.isNotEmpty()) { big = Stat(nf(a.openedOnly.size), if (a.openedOnly.size == 1) "chapter opened" else "chapters opened"); sub = Recap.summarize(a.openedOnly) }
            val l = ArrayList<Row>()
            if (a.secs >= 60) l += Row("clock", Recap.dur(a.secs) + " in Bibley", if (a.read.isNotEmpty() && a.openedOnly.isNotEmpty()) plural(a.openedOnly.size, "more chapter opened", "more chapters opened") else "")
            if (a.notes.isNotEmpty()) l += Row("note", plural(a.notes.size, "note", "notes"))
            if (a.hls.isNotEmpty()) l += Row("hl", plural(a.hls.size, "highlight", "highlights"))
            val kept = a.saved.size + a.likes.size + a.memAdded.size
            if (kept > 0) l += Row("mark", plural(kept, "verse kept", "verses kept"), "Saved, liked or memorizing")
            if (a.plan.isNotEmpty()) l += Row("plan", if (a.plan.size == 1) "Plan day ${a.plan[0]} done" else plural(a.plan.size, "plan day", "plan days") + " done")
            if (a.fo > 0 || a.fs >= 60) l += Row("col", "Church Fathers & Summa", listOf(if (a.fo > 0) plural(a.fo, "section", "sections") else "", if (a.fs >= 60) Recap.dur(a.fs) else "").filter { it.isNotEmpty() }.joinToString(" \u00b7 "))
            if (ai > 0) l += Row("ai", plural(ai, "question", "questions") + " for Bibley AI")
            if (streak != null && o.from == r.today()) l += Row("flame", if (streak.n > 0) "${streak.n}-day streak" else "No streak yet",
                if (streak.n > 0) (if (streak.today) "You read today" else "Read today to keep it going") else "Mark a chapter read to start one")
            else if (a.list.firstOrNull()?.x?.act == true) l += Row("flame", "Streak day", "You kept your streak going")
            out += Card("day", tt.sub, title = tt.big, big = big, sub = sub, rows = l)
            if (fav != null) out += verseCard(fav, "A verse you kept")
            out += Card("end", "Verse of the day", votd = true, end = true)
            return out
        }
        val unit = when (o.tab) { "year" -> "year"; "month" -> "month"; else -> "week" }
        val lead = if (a.active > 0) buildList<Pair<String, Boolean>> { add("You were in the Word on " to false); add(plural(a.active, "day", "days") to true)
            if (a.read.isNotEmpty()) { add(" and read " to false); add(plural(a.read.size, "chapter", "chapters") to true) }; add("." to false) } else null
        out += Card("intro", "Bibley recap", hero = tt.big, sub = tt.sub + (if (tt.live) " \u00b7 so far" else ""), lead = lead, hint = "Tap to continue")
        val ovNote = overallPct?.let { "Overall: " + Recap.pctStr(it) + "% of the Bible read, counting what you marked yourself." }
        if (a.read.isNotEmpty()) {
            out += Card("read", "Reading", big = Stat(nf(a.read.size), if (a.read.size == 1) "chapter read" else "chapters read"),
                pair = a.verses?.let { listOf(Stat(nf(it), "verses"), Stat(Recap.pctStr(it.toDouble() / Recap.TOTAL_VERSES * 100) + "%", "of the Bible")) },
                sub = if (a.finished.isNotEmpty()) "Finished " + a.finished.joinToString(", ") { Recap.bookName(it) } else null, note = ovNote)
        } else if (a.openedOnly.isNotEmpty()) {
            out += Card("read", "Reading", big = Stat(nf(a.openedOnly.size), if (a.openedOnly.size == 1) "chapter opened" else "chapters opened"),
                sub = "Chapters you stayed with for 30 seconds or more", note = ovNote)
        }
        if (a.top.isNotEmpty()) {
            out += Card("books", if (a.top.size == 1) "Your book" else "Top books", books = a.top.take(5).map { (b, n) -> Triple(b, n, b in a.finished) }, booksMax = a.top[0].second,
                note = if (a.top.size > 5) plural(a.top.size, "book", "books") + " in all" else null)
        }
        if (a.active > 0) {
            out += Card("streak", "Showing up", big = Stat(nf(a.best), (if (a.best == 1) "day" else "days") + " longest streak"),
                pair = listOf(Stat(nf(a.active), "days in the Word"), Stat(jsRound(a.active.toDouble() / maxOf(1, a.total) * 100).toString() + "%", "of " + plural(a.total, "day", "days") + (if (tt.live) " so far" else ""))),
                note = if (streak != null && streak.n > 0) "Current streak: " + plural(streak.n, "day", "days") + (if (streak.today) "" else ". Read today to keep it going.") else null)
        }
        val wdName = { i: Int -> java.text.DateFormatSymbols.getInstance().weekdays[i + 1] }
        var wdBest = 0; for (i in 0 until 7) if (a.wdays[i] > a.wdays[wdBest]) wdBest = i
        if (o.tab == "year" && a.read.isNotEmpty()) {
            val ms = a.months.keys.filter { (a.months[it] ?: 0) > 0 }.sortedWith(compareByDescending<String> { a.months[it] }.thenBy { it })
            if (ms.isNotEmpty()) {
                val y = o.from.take(4); val bars = (1..12).map { i -> val k = y + "-" + "%02d".format(i); r.fmtDay("$k-01", "MMMMM") to (a.months[k] ?: 0) }
                out += Card("rhythm", "Most-read month", title = r.fmtDay(ms[0] + "-01", "MMMM"), sub = plural(a.months.getValue(ms[0]), "chapter", "chapters"),
                    bars = bars, barTop = ms[0].takeLast(2).toInt() - 1,
                    note = if (a.wdays[wdBest] > 0) "Your best weekday: " + wdName(wdBest) + " (" + plural(a.wdays[wdBest], "chapter", "chapters") + ")" else null)
            }
        } else if (a.bestDay != null) {
            out += Card("rhythm", "Best day", title = r.fmtDay(a.bestDay!!.first, "EEEE, MMMM d"), sub = plural(a.bestDay!!.second, "chapter", "chapters") + " read",
                note = if (o.tab == "month" && a.wdays[wdBest] > 0) "Your best weekday: " + wdName(wdBest) + " (" + plural(a.wdays[wdBest], "chapter", "chapters") + ")" else null)
        }
        if (fav != null) out += verseCard(fav, when (o.tab) { "year" -> "Your verse of the year"; "month" -> "Your verse of the month"; else -> "Your verse of the week" })
        val it = listOf(Triple("note", a.notes.size, "notes" to "note"), Triple("hl", a.hls.size, "highlights" to "highlight"), Triple("mark", a.saved.size, "saved verses" to "saved verse"),
            Triple("heart", a.likes.size, "liked verses" to "liked verse"), Triple("brain", a.memAdded.size, "memory verses" to "memory verse"),
            Triple("note", a.wr, "writings posted" to "writing posted"), Triple("img", a.im.toInt(), "verse images" to "verse image")).filter { it.second > 0 }
        if (it.isNotEmpty()) out += Card("notes", "What you wrote and kept", grid = it.map { (ic, n, w) -> Triple(ic, n, if (n == 1) w.second else w.first) },
            note = x.topHl?.takeIf { it.second > 1 }?.let { "Most highlighted book: " + Recap.bookName(it.first) + " (" + nf(it.second) + ")" })
        if (a.secs >= 60 || a.fs >= 60 || a.fo > 0 || ai > 0) {
            val l = ArrayList<Row>()
            if (a.fo > 0 || a.fs >= 60) l += Row("col", "Church Fathers & Summa", listOf(if (a.fo > 0) plural(a.fo, "section read", "sections read") else "", if (a.fs >= 60) Recap.dur(a.fs) else "").filter { s -> s.isNotEmpty() }.joinToString(" \u00b7 "))
            if (a.openedOnly.isNotEmpty() && a.read.isNotEmpty()) l += Row("book", plural(a.openedOnly.size, "more chapter opened", "more chapters opened"), "Stayed 30 seconds or more")
            if (ai > 0) l += Row("ai", plural(ai, "question", "questions") + " for Bibley AI", "On this device")
            out += Card("time", "Time well spent", big = if (a.secs >= 60) Stat(Recap.durShort(a.secs), "in Bibley") else null, rows = l, note = "Time is counted while Bibley is open and in use.")
        }
        if (a.pf.isNotEmpty() || a.plan.isNotEmpty()) {
            out += Card("plans", if (a.pf.isNotEmpty()) (if (a.pf.size == 1) "Plan finished" else "Plans finished") else "Reading plan",
                rows = a.pf.map { t -> Row("check", Recap.PLAN_NAMES[t.substringBefore("@")] ?: t.substringBefore("@")) },
                big = if (a.plan.isNotEmpty()) Stat(nf(a.plan.size), if (a.plan.size == 1) "plan day completed" else "plan days completed") else null)
        }
        val cl = CLOSE[o.tab] ?: CLOSE.getValue("year")
        out += Card("end", "See you next $unit", quote = "\u201c" + cl.second + "\u201d", quoteRef = cl.first + " (KJV)", end = true)
        return out
    }

    private fun verseCard(f: Fav, label: String) = Card("verse", label, quote = if (f.q.isNotEmpty()) "\u201c" + f.q + "\u201d" else null, quoteRef = f.ref, quoteColor = f.color,
        fetchRef = if (f.q.isEmpty()) f.ref else null, note = f.kinds.joinToString(" \u00b7 ") + (if (f.count > 1) " \u00b7 one of " + nf(f.count) + " verses you kept" else ""))

    /** todayRows(): the Recap card on Today (year in Dec / early Jan, last month in the first week, today or yesterday). */
    data class TodayRow(val p: Recap.Period, val title: String, val icon: String, val strong: Boolean, val sub: String)

    fun todayRows(r: Recap, idx: RIndex, ws: Int): List<TodayRow> {
        val today = r.today(); val (y, m, d) = today.split("-").map { it.toInt() }; val rows = ArrayList<TodayRow>()
        val base = Recap.Period("day", today, r.weekOf(today, ws), r.monthOf(today), today.take(4))
        fun one(p: Recap.Period, title: String, ic: String, strong: Boolean) {
            val a = r.aggregate(idx, p.from(r), p.to(r)); if (!a.any) return
            val bits = ArrayList<String>(); if (a.read.isNotEmpty()) bits += plural(a.read.size, "chapter", "chapters"); if (p.tab != "day") bits += plural(a.active, "day", "days")
            if (p.tab == "day") { if (a.secs >= 60) bits += Recap.dur(a.secs); if (a.notes.isNotEmpty()) bits += plural(a.notes.size, "note", "notes"); if (a.hls.isNotEmpty()) bits += plural(a.hls.size, "highlight", "highlights")
                if (bits.isEmpty() && a.openedOnly.isNotEmpty()) bits += plural(a.openedOnly.size, "chapter opened", "chapters opened") }
            rows += TodayRow(p, title, ic, strong, bits.joinToString(" \u00b7 ").ifEmpty { "Tap to see it" })
        }
        if (m == 12 || (m == 1 && d <= 15)) { val yy = (if (m == 1) y - 1 else y).toString(); one(base.copy(tab = "year", year = yy), "Your $yy in Bibley", "star", true) }
        if (d <= 7) { val pm = r.shiftMonth(r.monthOf(today), -1); one(base.copy(tab = "month", month = pm, year = pm.take(4)), "Your " + r.fmtDay("$pm-01", "MMMM") + " recap", "cal", false) }
        val n0 = rows.size; one(base, "Today so far", "sun", false)
        if (rows.size == n0) { val yd = r.addDays(today, -1); one(base.copy(day = yd, week = r.weekOf(yd, ws), month = r.monthOf(yd), year = yd.take(4)), "Yesterday", "sun", false) }
        return rows
    }

    fun todayOn(prefRaw: String?): Boolean = objOf(prefRaw)["today"].let { it !is JsonPrimitive || it.isString || it.content != "false" }

    // ---- BibleyRecapMore (bibley-stats.js) ----

    private val THEMES = listOf("Love" to "\\b(love[sd]?|loving|beloved|charity)\\b", "Faith" to "\\b(faith|believ\\w*|trust\\w*)\\b", "Hope" to "\\bhope\\w*\\b",
        "Prayer" to "\\b(pray\\w*|supplication)\\b", "Grace and mercy" to "\\b(grace|merc\\w*|compassion)\\b", "Peace" to "\\bpeace\\w*\\b",
        "Salvation" to "\\b(sav(e|ed|es|iour|ior)|salvation|redeem\\w*|redemption)\\b", "Praise" to "\\b(prais\\w*|worship\\w*|glor\\w*)\\b",
        "Wisdom" to "\\b(wis(e|dom)|understanding|knowledge)\\b", "Strength" to "\\b(strength\\w*|strong|courage\\w*|fear not)\\b", "Forgiveness" to "\\b(forgiv\\w*|pardon\\w*)\\b",
        "Holy Spirit" to "\\bspirit\\b", "The kingdom" to "\\bkingdom\\b", "Joy" to "\\b(joy\\w*|rejoic\\w*|glad\\w*)\\b")
    private val SGROUPS = listOf("law" to "Law", "history" to "History", "poetry" to "Poetry & Wisdom", "prophets" to "Prophets", "gospels" to "Gospels", "history-nt" to "Acts", "letters" to "Letters", "prophecy" to "Prophecy")
    val HL_HEX = mapOf("yellow" to 0xFFE9CF7A, "green" to 0xFF9FCFAE, "blue" to 0xFF9DBDE6, "pink" to 0xFFE3A9C3, "purple" to 0xFFB9ADDF)
    private val HL_DEF = mapOf("yellow" to "Favorite", "green" to "Promise", "blue" to "Teaching", "pink" to "Prayer", "purple" to "Prophecy")

    data class More(val secs: Double, val perDay: Double?, val notes: Int, val hls: Int, val fasts: Int, val colors: List<Triple<String, String, Int>>,
                    val top: List<RItem>, val themes: List<String>, val genres: List<String>)

    fun more(r: Recap, a: RAgg, fastsRaw: String?, labelsRaw: String?): More? {
        if (!a.any) return null
        val score = LinkedHashMap<String, Pair<RItem, Int>>()
        fun add(x: RItem, w: Int) { if (x.b == null || x.ref.isEmpty()) return; val o = score[x.ref]; score[x.ref] = (if (o != null && (o.first.q.isNotEmpty() || x.q.isEmpty())) o.first else x) to ((o?.second ?: 0) + w) }
        a.hls.forEach { add(it, 2) }; a.notes.forEach { if (it.kind == "verse") add(it, 3) }; a.saved.forEach { add(it, 2) }; a.likes.forEach { add(it, 1) }; a.memAdded.forEach { add(it, 3) }; a.memPr.forEach { add(it, 1) }
        val top = score.values.sortedByDescending { it.second }.take(5).map { it.first }
        val text = (a.hls + a.notes + a.saved + a.likes + a.memAdded).joinToString(" ") { it.q + " " + (it.body ?: "") }.lowercase()
        val themes = THEMES.map { (n, rx) -> n to Regex(rx).findAll(text).count() }.filter { it.second > 0 }.sortedByDescending { it.second }.take(4).map { it.first }
        val g = LinkedHashMap<String, Int>(); a.read.forEach { (b, _, _) -> val n = SGROUPS.firstOrNull { it.first == Books[b].group }?.second ?: "Other"; g[n] = (g[n] ?: 0) + 1 }
        val genres = g.keys.sortedByDescending { g[it] }.take(3)
        val byC = LinkedHashMap<String, Int>(); a.hls.forEach { x -> x.color?.let { byC[it] = (byC[it] ?: 0) + 1 } }
        val labels = objOf(labelsRaw)
        val colors = byC.map { (c, n) -> Triple(c, ((labels[c] as? JsonObject)?.str("name")?.trim()?.ifEmpty { null }) ?: HL_DEF[c] ?: c, n) }
        val fasts = objOf(fastsRaw).values.mapNotNull { it as? JsonObject }.filter { it["id"].truthy() && !it["deleted"].truthy() && it["end"].truthy() }
            .count { f -> val st = f.num("start") ?: return@count false; val d = r.clock.day(st.toLong()); d >= a.from && d <= a.to }
        return More(a.secs, if (a.active > 0) a.secs / a.active else null, a.notes.size, a.hls.size, fasts, colors, top, themes, genres)
    }
}
