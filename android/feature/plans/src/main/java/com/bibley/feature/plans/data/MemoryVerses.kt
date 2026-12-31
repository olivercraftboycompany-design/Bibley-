package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import com.bibley.feature.plans.data.MemSched.Companion.n
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.text.SimpleDateFormat
import java.util.Locale

/** A memory verse card as the web stores it (bibley_memverses_v1 cards[id]); [raw] keeps every field. */
data class MemCard(val raw: JsonObject) {
    val id: String get() = raw.str("id") ?: ""
    val ref: String get() = raw.str("ref") ?: ""
    val b: Int get() = raw.int("b") ?: 0
    val c: Int get() = raw.int("c") ?: 1
    val vs: List<Int> get() = (raw["vs"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.numberOrNull()?.toInt() } ?: emptyList()
    val ver: String get() = raw.str("ver") ?: ""
    val text: String get() = raw.str("text") ?: ""
    val state: String get() = raw.str("state") ?: "new"
    val due: Long get() = raw.long("due") ?: 0
    val added: Long get() = raw.long("added") ?: 0
    val ivl: Int get() = raw.int("ivl") ?: 0
    val reps: Int get() = raw.int("reps") ?: 0
    val lapses: Int get() = raw.int("lapses") ?: 0
}

data class MemPrefs(val on: Boolean, val goal: Int, val mode: String, val tr: String)

data class MemStats(
    val total: Int, val due: Int, val newDue: Int, val learning: Int, val learned: Int, val mastered: Int,
    val fresh: Int, val today: Int, val goal: Int, val streak: Int, val next: Long,
)

/** Memory verses (bibley-memory-verse.js): the deck, its stats and queue, and every write the web makes. */
class MemoryVerses(private val kv: KvStore, private val clock: PlansClock = PlansClock()) {
    val sched = MemSched(clock)

    companion object {
        val MODES = listOf("flash" to "Flashcard", "letters" to "First letters", "blanks" to "Fill in", "type" to "Type it")
        val GRADES = listOf(1 to "Again", 2 to "Hard", 3 to "Good", 4 to "Easy")

        fun verseLabel(nums: List<Int>): String {
            val out = ArrayList<String>(); var i = 0
            while (i < nums.size) { var j = i; while (j + 1 < nums.size && nums[j + 1] == nums[j] + 1) j++; out += if (j > i) "${nums[i]}-${nums[j]}" else "${nums[i]}"; i = j + 1 }
            return out.joinToString(", ")
        }

        fun cardId(b: Int, c: Int, vs: List<Int>): String = (Books.all.getOrNull(b)?.key ?: "B$b") + "-" + c + "-" + vs.joinToString(".")
        fun refOf(b: Int, c: Int, vs: List<Int>): String = (Books.all.getOrNull(b)?.name ?: "?") + " " + c + ":" + verseLabel(vs)
        fun plural(n: Int, one: String, many: String = one + "s") = "$n " + if (n == 1) one else many

        fun strip(t: String?): String = (t ?: "").replace(Regex("<[^>]+>"), " ").replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<")
            .replace("&gt;", ">").replace("&quot;", "\"").replace("&#39;", "'").replace(Regex("\u00b6\\s*"), "").replace(Regex("\\s+"), " ").trim()

        fun deck(raw: String?): JsonObject {
            var d = parseJson(raw) as? JsonObject
            if (d == null || d["cards"] !is JsonObject) d = JsonObject(linkedMapOf("v" to jsNum(1), "cards" to JsonObject(emptyMap()), "log" to JsonObject(emptyMap())))
            if (d["log"] !is JsonObject) d = d.edit { this["log"] = JsonObject(emptyMap()) }
            return d
        }

        fun cards(d: JsonObject): JsonObject = d["cards"] as JsonObject
        fun log(d: JsonObject): JsonObject = d["log"] as JsonObject

        fun live(d: JsonObject): List<MemCard> = cards(d).values.mapNotNull { it as? JsonObject }
            .filter { !it["del"].truthy() && it["ref"].truthy() }.map(::MemCard)

        fun prefs(raw: String?): MemPrefs {
            val p = objOf(raw)
            val on = p["on"].let { it == null || (it as? JsonPrimitive)?.let { x -> x.isString || x.content != "false" } ?: true }
            return MemPrefs(on, p.int("goal") ?: 0, p.str("mode") ?: "flash", p.str("tr") ?: "reader")
        }
    }

    suspend fun deck(): JsonObject = deck(kv.get(PlanKeys.MEMVERSES))
    suspend fun prefs(): MemPrefs = prefs(kv.get(PlanKeys.MEMVERSES_PREFS))

    private suspend fun save(d: JsonObject) = kv.put(PlanKeys.MEMVERSES, d.edit { this["v"] = jsNum(1) }.encode())

    suspend fun setPrefs(patch: Map<String, JsonElement>) {
        kv.put(PlanKeys.MEMVERSES_PREFS, objOf(kv.get(PlanKeys.MEMVERSES_PREFS)).edit { putAll(patch) }.encode())
    }

    fun get(d: JsonObject, id: String): MemCard? = (cards(d)[id] as? JsonObject)?.takeIf { !it["del"].truthy() }?.let(::MemCard)

    fun stats(d: JsonObject, prefs: MemPrefs, now: Long = clock.now()): MemStats {
        var due = 0; var newDue = 0; var learning = 0; var learned = 0; var mastered = 0; var fresh = 0; var next = 0L
        val cs = live(d)
        cs.forEach { c ->
            val k = sched.kind(c.raw)
            when (k) { "new" -> fresh++; "learning" -> learning++; "learned" -> learned++; else -> mastered++ }
            if (sched.isDueToday(c.raw, now)) { due++; if (k == "new") newDue++ }
            else if (next == 0L || c.due < next) next = c.due
        }
        val lg = log(d)
        val today = lg.n(sched.dayKey(now))?.toInt() ?: 0
        var day = now; if (!lg[sched.dayKey(day)].truthy()) day = sched.addDays(now, -1)
        var streak = 0
        while ((lg.n(sched.dayKey(day)) ?: 0.0) > 0) { streak++; day = sched.addDays(day, -1) }
        return MemStats(cs.size, due, newDue, learning, learned, mastered, fresh, today, prefs.goal, streak, next)
    }

    /** queue(now): learning first, then reviews by due time, then new cards in the order they were added. */
    fun queue(d: JsonObject, now: Long = clock.now()): List<String> {
        fun rank(c: MemCard) = if (c.state == "new") 2 else if (c.state == "review") 1 else 0
        return live(d).filter { sched.isDueToday(it.raw, now) }.sortedWith { a, b ->
            val r = rank(a) - rank(b)
            if (r != 0) r else if (rank(a) == 2) a.added.compareTo(b.added) else a.due.compareTo(b.due)
        }.map { it.id }
    }

    /** add(t): a new card due now. Returns the card and whether it was there already. */
    suspend fun add(b: Int, c: Int, verses: List<Int>, text: String, version: String, from: String? = null): Pair<MemCard, Boolean>? {
        var vs = verses.filter { it > 0 }.sorted().distinct(); if (vs.isEmpty() || b !in Books.all.indices) return null
        val id = cardId(b, c, vs); val d = deck(); val now = clock.now()
        get(d, id)?.let { return it to true }
        val card = sched.fresh(now, id).edit {
            put("ref", JsonPrimitive(refOf(b, c, vs))); put("b", jsNum(b)); put("c", jsNum(c)); put("vs", JsonArray(vs.map(::jsNum)))
            put("ver", JsonPrimitive(version)); put("text", JsonPrimitive(strip(text).take(4000))); put("added", jsNum(now)); put("del", jsNum(0))
            if (from != null) put("from", JsonPrimitive(from))
        }
        save(d.edit { this["cards"] = cards(d).edit { this[id] = card } })
        return MemCard(card) to false
    }

    suspend fun remove(id: String) {
        val d = deck(); if (cards(d)[id] == null) return
        save(d.edit { this["cards"] = cards(d).edit { this[id] = JsonObject(linkedMapOf("id" to JsonPrimitive(id), "del" to jsNum(clock.now()))) } })
    }

    suspend fun reset(id: String) {
        val d = deck(); val c = cards(d)[id] as? JsonObject ?: return; if (c["del"].truthy()) return
        val f = sched.fresh(clock.now(), id)
        val nc = c.edit { listOf("state", "step", "ivl", "ease", "reps", "lapses", "due", "last").forEach { k -> this[k] = f[k]!! } }
        save(d.edit { this["cards"] = cards(d).edit { this[id] = nc } })
    }

    private fun logged(lg: JsonObject, now: Long, delta: Int): JsonObject {
        val k = sched.dayKey(now)
        var next = lg.edit { this[k] = jsNum(maxOf(0, ((lg.n(k) ?: 0.0).toInt()) + delta)) }
        if (delta > 0) {
            val ks = next.keys.sorted()
            if (ks.size > 400) next = next.edit { ks.take(ks.size - 400).forEach { remove(it) } }
        }
        return next
    }

    /** applyGrade: the graded card (with `grade`), one review logged for today. Returns the card before, for Undo. */
    suspend fun grade(id: String, g: Int, now: Long = clock.now()): Pair<JsonObject, MemCard>? {
        val d = deck(); val c = cards(d)[id] as? JsonObject ?: return null; if (c["del"].truthy()) return null
        val nc = sched.grade(c, g, now).edit { this["grade"] = jsNum(g) }
        save(d.edit { this["cards"] = cards(d).edit { this[id] = nc }; this["log"] = logged(log(d), now, 1) })
        return c to MemCard(nc)
    }

    suspend fun undoGrade(prev: JsonObject, now: Long = clock.now()) {
        val d = deck(); val id = prev.str("id") ?: return; val k = sched.dayKey(now)
        val lg = if (log(d)[k].truthy()) log(d).edit { this[k] = jsNum(maxOf(0, (log(d).n(k) ?: 0.0).toInt() - 1)) } else log(d)
        save(d.edit { this["cards"] = cards(d).edit { this[id] = prev }; this["log"] = lg })
    }

    /** importOld(): verses saved by the older Memorize tool (bibley_memorize_v1) become cards, once. */
    suspend fun importOld(): Int {
        val d = deck(); if (d["imported"].truthy()) return 0
        val old = objOf(kv.get(PlanKeys.MEMORIZE_OLD)); val vs = old["verses"] as? JsonObject ?: JsonObject(emptyMap())
        val now = clock.now(); var n = 0
        var cs = cards(d)
        for ((k, rv) in vs) {
            val r = rv as? JsonObject ?: continue
            var b = r.int("bookIdx"); var c = r.int("chapter"); var nums: List<Int>? = null
            Regex("^(.+)-(\\d+)-(\\d+(?:\\.\\d+)*)$").find(k)?.let { m ->
                val bi = Books.all.indexOfFirst { it.key == m.groupValues[1] }
                if (bi >= 0) { b = bi; c = m.groupValues[2].toInt(); nums = m.groupValues[3].split(".").map(String::toInt) }
            }
            if (nums == null && b != null && c != null && c > 0 && (r.int("verseNum") ?: 0) > 0) nums = listOf(r.int("verseNum")!!)
            val bb = b; val cc = c; val nn = nums
            if (nn == null || bb == null || cc == null || bb !in Books.all.indices) continue
            val id = cardId(bb, cc, nn); if (cs[id] != null) continue
            val cd = sched.fresh(now, id).edit {
                put("ref", JsonPrimitive(refOf(bb, cc, nn))); put("b", jsNum(bb)); put("c", jsNum(cc)); put("vs", JsonArray(nn.map(::jsNum)))
                put("ver", JsonPrimitive(r.str("version") ?: "")); put("text", JsonPrimitive(strip(r.str("text")).take(4000)))
                put("added", jsNum(r.long("added")?.takeIf { it != 0L } ?: now)); put("from", JsonPrimitive("v4"))
            }
            cs = cs.edit { this[id] = cd }; n++
        }
        save(d.edit { this["cards"] = cs; this["imported"] = jsNum(now) })
        return n
    }

    /** whenText: "now", "in 5 min", "later today", "tomorrow", "in 3 days", "Mar 4". */
    fun whenText(t: Long, now: Long = clock.now()): String {
        if (t == 0L) return ""
        val dd = sched.daysBetween(now, t)
        if (t <= now) return "now"
        if (dd <= 0) { val m = MemSched.jsRound((t - now) / 60000.0); return if (m < 60) "in ${maxOf(1L, m)} min" else "later today" }
        if (dd == 1L) return "tomorrow"
        if (dd < 7) return "in $dd days"
        val sameYear = clock.cal(t).get(java.util.Calendar.YEAR) == clock.cal(now).get(java.util.Calendar.YEAR)
        return SimpleDateFormat(if (sameYear) "MMM d" else "MMM d, yyyy", Locale.getDefault()).apply { timeZone = clock.zone() }.format(t)
    }

    fun blankFrac(c: MemCard): Double = when (c.state) { "new" -> 0.25; "learn", "relearn" -> 0.5; else -> if (c.ivl >= 7) 1.0 else 0.75 }

    /** getText: the verse in the reader's (or the card's) translation, then KJV, then the copy saved on the card. */
    suspend fun text(card: MemCard, source: VerseSource, readerVersion: String): Triple<String, String, String> {
        val p = prefs()
        val ver = if (p.tr == "added" && card.ver.isNotEmpty()) card.ver else readerVersion.ifEmpty { card.ver.ifEmpty { "kjv" } }
        suspend fun from(v: String): String? = runCatching {
            val m = source.chapter(v, card.b, card.c)
            val sel = card.vs.sorted().filter { m.containsKey(it) }
            if (sel.isEmpty()) null else buildString {
                sel.forEachIndexed { i, n -> if (i > 0) append(if (n != sel[i - 1] + 1) " ... " else " "); append(strip(m[n])) }
            }.trim().ifEmpty { null }
        }.getOrNull()
        from(ver)?.let { return Triple(it, ver, "") }
        if (ver != "kjv") from("kjv")?.let { return Triple(it, "kjv", "kjv") }
        return Triple(card.text, card.ver.ifEmpty { ver }, "saved")
    }
}

/** One review session (startReview/doGrade/undo in the web): which card is next, what is done, Undo history. */
class ReviewSession(ids: List<String>, val practice: Boolean) {
    data class Hist(val id: String, val prev: JsonObject, val doneBefore: Int)
    var ids: MutableList<String> = ids.toMutableList(); private set
    var done = 0; private set
    var again = 0; private set
    val hist = ArrayList<Hist>()

    /** nextId: the first card that is new or due by now, else the one due soonest. */
    fun nextId(d: JsonObject, mv: MemoryVerses, now: Long): String? {
        ids = ids.filter { mv.get(d, it) != null }.toMutableList()
        if (ids.isEmpty()) return null
        var pick = 0
        for (i in ids.indices) { val c = mv.get(d, ids[i]) ?: continue; if (c.state == "new" || c.due <= now) { pick = i; break }; pick = -1 }
        if (pick < 0) { var best = 0; var bd = Long.MAX_VALUE; ids.forEachIndexed { j, id -> val c = mv.get(d, id); if (c != null && c.due < bd) { bd = c.due; best = j } }; pick = best }
        return ids[pick]
    }

    fun graded(id: String, prev: JsonObject, card: MemCard, g: Int, now: Long) {
        hist += Hist(id, prev, done)
        ids.remove(id)
        if (card.state != "review" && card.due - now <= 20 * MemSched.MIN) ids += id else done++
        if (g == 1) again++
    }

    fun undo(): Hist? {
        val u = hist.removeLastOrNull() ?: return null
        ids.remove(u.id); ids.add(0, u.id); done = u.doneBefore
        return u
    }
}
