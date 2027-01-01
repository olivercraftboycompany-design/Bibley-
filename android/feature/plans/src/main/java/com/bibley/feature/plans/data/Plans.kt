package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlin.math.floor
import kotlin.math.roundToLong

/** localStorage keys the plans screens read and write. Same names as the web (bibley-features.js K, wisdom, progress). */
object PlanKeys {
    const val PLAN = "bibley_plan_v1"
    const val READ = "bibley_read_v1"
    const val ACTIVITY = "bibley_activity_v1"
    const val MY_PLANS = "bibley_myplans_v1"
    const val STASH = "bibley_plan_stash_v1"
    const val VOTD = "bibley_votd_v1"
    const val TODAY_SEEN = "bibley_today_seen_v1"
    const val LAST_POSITION = "bible_last_pos_v1"
    const val VERSION_A = "bible_version_a_v1"
    const val WISDOM_DAYS = "bibley_wisdom_days_v1"
    const val WISDOM_SAVED = "bibley_wisdom_saved_v1"
    const val PROGRESS = "bibley_progress_v1"
    const val PROGRESS_PREFS = "bibley_progress_prefs_v1"
    const val MEMVERSES = "bibley_memverses_v1"
    const val MEMVERSES_PREFS = "bibley_memverses_prefs_v1"
    const val MEMORIZE_OLD = "bibley_memorize_v1"
    const val FOCUS = "bibley_focus_v1"
}

/** One chapter of a plan day; [part] = only some verses of it (not counted as a whole chapter read). */
data class Ch(val b: Int, val c: Int, val part: Boolean = false)

/** chKey in the web: BOOKS[b][0] + "-" + c, e.g. "Psalms-23". */
fun chKey(b: Int, c: Int): String = "${Books[b].key}-$c"
fun refOf(b: Int, c: Int, v: Int? = null): String = "${Books[b].name} $c" + (if (v != null && v > 0) ":$v" else "")

data class PlanDef(
    val id: String,
    val name: String,
    /** IC key on the web: cross, music, scroll, book, candle, pen. */
    val icon: String,
    val blurb: String,
    val days: List<List<Ch>>,
    val titles: List<String?>? = null,
    val labels: List<String?>? = null,
    val weekdays: List<Int>? = null,
    val start: String? = null,
    val custom: Boolean = false,
    val advent: Boolean = false,
)

/** The built-in plans, built exactly like PLANS in bibley-features.js. */
object PlanCatalog {
    private fun bix(n: String): Int = Books.all.indexOfFirst { it.key == n }
    private fun range(b0: Int, b1: Int): List<Ch> = (b0..b1).flatMap { b -> (1..Books[b].chapters).map { Ch(b, it) } }
    private fun <T> split(list: List<T>, days: Int): List<List<T>> =
        List(days) { d -> list.subList(floor(d.toDouble() * list.size / days).toInt(), floor((d + 1).toDouble() * list.size / days).toInt()) }

    /** [title, label, readings]; a reading of 3 = a part of the chapter. */
    private val ADVENT: List<Triple<String, String, List<Triple<String, Int, Boolean>>>> = listOf(
        a("First Sunday of Advent: Hope", "Isaiah 2:1-5 · Romans 13:11-14", "Isaiah" to 2 to true, "Romans" to 13 to true),
        a("The first promise", "Genesis 3:8-15", "Genesis" to 3 to true),
        a("The promise to Abraham", "Genesis 12:1-3 · 22:15-18", "Genesis" to 12 to true, "Genesis" to 22 to true),
        a("A star out of Jacob", "Numbers 24:15-19", "Numbers" to 24 to true),
        a("A king forever", "2 Samuel 7:1-17", "2 Samuel" to 7 to true),
        a("Immanuel", "Isaiah 7:10-14 · 9:1-7", "Isaiah" to 7 to true, "Isaiah" to 9 to true),
        a("A branch from Jesse", "Isaiah 11:1-10", "Isaiah" to 11 to true),
        a("Second Sunday of Advent: Peace", "Isaiah 40:1-11 · Mark 1:1-8", "Isaiah" to 40 to true, "Mark" to 1 to true),
        a("The desert shall rejoice", "Isaiah 35", "Isaiah" to 35 to false),
        a("The Lord our righteousness", "Jeremiah 23:1-8 · 33:14-16", "Jeremiah" to 23 to true, "Jeremiah" to 33 to true),
        a("Out of Bethlehem", "Micah 5:2-5", "Micah" to 5 to true),
        a("Your king is coming", "Zechariah 9:9-10", "Zechariah" to 9 to true),
        a("My messenger", "Malachi 3:1-4 · 4:1-6", "Malachi" to 3 to true, "Malachi" to 4 to false),
        a("The suffering servant", "Isaiah 52:7-10 · 53", "Isaiah" to 52 to true, "Isaiah" to 53 to false),
        a("Third Sunday of Advent: Joy", "Isaiah 61 · John 1:6-8, 19-28", "Isaiah" to 61 to false, "John" to 1 to true),
        a("Zechariah and Elizabeth", "Luke 1:5-25", "Luke" to 1 to true),
        a("The angel comes to Mary", "Luke 1:26-38", "Luke" to 1 to true),
        a("Mary's song", "Luke 1:39-56", "Luke" to 1 to true),
        a("John is born", "Luke 1:57-80", "Luke" to 1 to true),
        a("The family line of Jesus", "Matthew 1:1-17", "Matthew" to 1 to true),
        a("Joseph's dream", "Matthew 1:18-25", "Matthew" to 1 to true),
        a("Fourth Sunday of Advent: Love", "John 3:16-21 · 1 John 4:7-16", "John" to 3 to true, "1 John" to 4 to true),
        a("The Lord's anointed", "Psalm 2 · Psalm 98", "Psalms" to 2 to false, "Psalms" to 98 to false),
        a("The Word became flesh", "John 1:1-18", "John" to 1 to true),
        a("In the fullness of time", "Philippians 2:5-11 · Galatians 4:4-7", "Philippians" to 2 to true, "Galatians" to 4 to true),
        a("Christmas Eve: born in Bethlehem", "Luke 2:1-20", "Luke" to 2 to true),
        a("Christmas Day: the Light has come", "Isaiah 9:2-7 · Matthew 2:1-12 · Titus 2:11-14", "Isaiah" to 9 to true, "Matthew" to 2 to true, "Titus" to 2 to true),
    )

    private fun a(title: String, label: String, vararg r: Pair<Pair<String, Int>, Boolean>) =
        Triple(title, label, r.map { Triple(it.first.first, it.first.second, it.second) })

    val ADVENT_DAYS: Int get() = ADVENT.size

    val builtIn: List<PlanDef> by lazy {
        listOf(
            PlanDef("advent", "Advent: Road to Christmas", "candle", "27 days to Christmas · the promises, the prophets, the manger",
                ADVENT.map { d -> d.third.map { (n, c, part) -> Ch(bix(n), c, part) } }, ADVENT.map { it.first }, ADVENT.map { it.second }, advent = true),
            PlanDef("gospels30", "Gospels in 30 days", "cross", "Matthew, Mark, Luke & John · ~3 chapters a day", split(range(39, 42), 30)),
            PlanDef("pp31", "Psalms & Proverbs in 31 days", "music", "~5 psalms + 1 proverb a day",
                split(range(18, 18), 31).mapIndexed { i, d -> d + Ch(19, i + 1) }),
            PlanDef("nt90", "New Testament in 90 days", "scroll", "Matthew → Revelation · ~3 chapters a day", split(range(39, 65), 90)),
            PlanDef("year365", "Bible in a year", "book", "Genesis → Revelation · ~3–4 chapters a day", split(range(0, 65), 365)),
        )
    }

    fun builtIn(id: String): PlanDef? = builtIn.firstOrNull { it.id == id }

    /** myPlans(): the user's own plans (Plan maker), kept as the web saved them. */
    fun myPlans(raw: String?): List<JsonObject> = arrOf(raw).mapNotNull { it as? JsonObject }
        .filter { it["id"].truthy() && (it["days"] as? JsonArray)?.isNotEmpty() == true }

    fun custom(o: JsonObject): PlanDef {
        val days = (o["days"] as JsonArray).map { day ->
            (day as? JsonArray ?: JsonArray(emptyList())).mapNotNull { it as? JsonArray }.mapNotNull { r ->
                val b = (r.getOrNull(0) as? JsonPrimitive)?.numberOrNull()?.toInt() ?: return@mapNotNull null
                val c = (r.getOrNull(1) as? JsonPrimitive)?.numberOrNull()?.toInt() ?: return@mapNotNull null
                if (b !in Books.all.indices) null else Ch(b, c, r.getOrNull(2).truthy())
            }
        }
        fun strs(k: String) = (o[k] as? JsonArray)?.map { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
        val wd = (o["weekdays"] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull }
        return PlanDef(o.str("id") ?: idText(o["id"]), o.str("name")?.ifEmpty { null } ?: "My plan", "pen", o.str("blurb") ?: "", days,
            strs("titles"), strs("labels"), wd, o.str("start")?.ifEmpty { null }, custom = true)
    }

    private fun idText(e: JsonElement?): String = (e as? JsonPrimitive)?.content ?: ""

    fun def(id: String?, myRaw: String?): PlanDef? {
        if (id == null) return null
        builtIn(id)?.let { return it }
        return myPlans(myRaw).firstOrNull { (it.str("id") ?: idText(it["id"])) == id }?.let(::custom)
    }

    /** The first Sunday of Advent for the season [day] falls in (adventStart). */
    fun adventStart(clock: PlansClock, day: String): String {
        var y = day.take(4).toInt(); if (day.drop(5) <= "01-06") y -= 1
        val w = clock.weekday(Days.fmt(y, 12, 25))
        return clock.addDays(Days.fmt(y, 12, 25), -(if (w == 0) 7 else w) - 21)
    }

    fun adventDayIdx(clock: PlansClock, day: String): Int {
        val st = adventStart(clock, day)
        val n = ((clock.startOf(day) - clock.startOf(st)) / 86_400_000.0).roundToLong().toInt()
        return if (n in 0 until ADVENT.size) n else -1
    }

    /** summarize(): "Genesis 1–3 · Exodus 1". */
    fun summarize(chs: List<Ch>): String {
        val parts = ArrayList<String>(); var i = 0
        while (i < chs.size) {
            val b = chs[i].b; var j = i
            while (j + 1 < chs.size && chs[j + 1].b == b && chs[j + 1].c == chs[j].c + 1) j++
            parts += Books[b].name + " " + chs[i].c + (if (j > i) "–" + chs[j].c else ""); i = j + 1
        }
        return parts.joinToString(" · ")
    }
}

/** What the plans screens need, read from one set of raw values (the web's localStorage JSON). */
data class PlansSnapshot(
    val plan: String? = null,
    val read: String? = null,
    val activity: String? = null,
    val myPlans: String? = null,
    val stash: String? = null,
)

data class PlanState(
    val raw: JsonObject,
    val def: PlanDef,
    val started: String?,
    val done: JsonObject,
    val idx: Int,
    val today: List<Ch>,
    val finished: Boolean,
    val doneCount: Int,
    val total: Int,
    val pct: Int,
) {
    /** finished && p.done[idx]: the last day is done too. */
    val complete: Boolean get() = finished && done[idx.toString()].truthy()
}

data class Streak(val n: Int, val today: Boolean)

/** Plan state, streaks and rest days: bibley-features.js planState/streak/restTest, line for line. */
object PlanLogic {
    fun activePlan(s: PlansSnapshot): Pair<JsonObject, PlanDef>? {
        val p = parseJson(s.plan) as? JsonObject ?: return null
        val id = (p["id"] as? JsonPrimitive)?.content ?: return null
        val def = PlanCatalog.def(id, s.myPlans) ?: return null
        return p to def
    }

    fun state(s: PlansSnapshot): PlanState? {
        val (p, def) = activePlan(s) ?: return null
        val days = def.days; if (days.isEmpty()) return null
        val done = p["done"] as? JsonObject ?: JsonObject(emptyMap())
        var idx = days.indices.firstOrNull { !done[it.toString()].truthy() } ?: -1
        val finished = idx < 0; if (finished) idx = days.size - 1
        val doneCount = done.keys.count { k -> (k.toDoubleOrNull() ?: if (k.isBlank()) 0.0 else Double.NaN) < days.size }
        return PlanState(p, def, p.str("started"), done, idx, days[idx], finished, doneCount, days.size,
            Math.round(doneCount.toDouble() / days.size * 100).toInt())
    }

    /** restTest(): days the active custom plan has off (weekdays it skips), from its start on. */
    fun restTest(s: PlansSnapshot, clock: PlansClock): (String) -> Boolean {
        val (p, def) = activePlan(s) ?: return { false }
        val wd = def.weekdays
        if (wd == null || wd.isEmpty() || wd.size >= 7) return { false }
        val from = p.str("started") ?: "0000"
        return { d -> if (d < from) false else clock.weekday(d) !in wd }
    }

    fun activity(s: PlansSnapshot): Set<String> =
        arrOf(s.activity).mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }.toSet()

    fun streak(s: PlansSnapshot, clock: PlansClock): Streak {
        val set = activity(s); val today = clock.day(); val rest = restTest(s, clock)
        var d = if (today in set || rest(today)) today else clock.addDays(today, -1)
        var n = 0; var guard = 0
        while ((d in set || rest(d)) && guard++ < 1200) { if (d in set) n++; d = clock.addDays(d, -1) }
        return Streak(n, today in set)
    }

    fun readMap(s: PlansSnapshot): JsonObject = objOf(s.read)
    fun stash(s: PlansSnapshot): JsonObject = objOf(s.stash)

    /**
     * "Keep playing follows today's plan" (bibley-drama.js nextTarget): after a chapter that is one of today's plan
     * readings, the next reading of the day; null means the next chapter.
     */
    fun nextReading(s: PlansSnapshot, b: Int, c: Int): Pair<Int, Int>? {
        val st = state(s) ?: return null
        var i = -1; st.today.forEachIndexed { j, x -> if (x.b == b && x.c == c) i = j }
        return if (i >= 0 && i < st.today.size - 1) st.today[i + 1].let { it.b to it.c } else null
    }

    /** Every day of [def] is marked done in the progress kept for it (the current plan, or one set aside). */
    fun isCompleted(s: PlansSnapshot, def: PlanDef): Boolean {
        val current = state(s)
        if (current != null && current.def.id == def.id) return current.complete
        val done = (stash(s)[def.id] as? JsonObject)?.get("done") as? JsonObject ?: return false
        return def.days.isNotEmpty() && def.days.indices.all { done[it.toString()].truthy() }
    }

    /** "paused at day N" for a plan the user switched away from, or 0. */
    fun pausedDays(s: PlansSnapshot, id: String): Int = ((stash(s)[id] as? JsonObject)?.get("done") as? JsonObject)?.size ?: 0
}

/** Plan writes, same JSON as the web's startPlan / completeDay / adventCatchUp / markActive. */
class PlansRepository(private val kv: KvStore, private val clock: PlansClock = PlansClock()) {
    suspend fun snapshot() = PlansSnapshot(kv.get(PlanKeys.PLAN), kv.get(PlanKeys.READ), kv.get(PlanKeys.ACTIVITY), kv.get(PlanKeys.MY_PLANS), kv.get(PlanKeys.STASH))

    /** bibley-drama.js nextTarget uses today's last matching chapter, then falls back to canonical order. */
    suspend fun nextReading(book: Int, chapter: Int): Pair<Int, Int>? {
        val today = PlanLogic.state(PlansSnapshot(plan = kv.get(PlanKeys.PLAN), myPlans = kv.get(PlanKeys.MY_PLANS)))?.today ?: return null
        val i = today.indexOfLast { it.b == book && it.c == chapter }
        if (i < 0) return null
        return today.getOrNull(i + 1)?.takeIf { it.c in 1..Books[it.b].chapters }?.let { it.b to it.c }
    }

    suspend fun markActive(day: String = clock.day()) {
        val a = arrOf(kv.get(PlanKeys.ACTIVITY)).mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
        if (day in a) return
        val next = (a + day).sorted().takeLast(800)
        kv.put(PlanKeys.ACTIVITY, JsonArray(next.map(::JsonPrimitive)).encode())
    }

    private suspend fun stashCurrent() {
        val cur = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject ?: return
        val id = (cur["id"] as? JsonPrimitive)?.content ?: return
        val done = cur["done"] as? JsonObject ?: return
        if (done.isEmpty()) return
        val s = objOf(kv.get(PlanKeys.STASH)).edit {
            this[id] = JsonObject(linkedMapOf<String, JsonElement>().apply {
                cur["started"]?.let { put("started", it) }; put("done", done); put("at", JsonPrimitive(clock.day()))
            })
        }
        kv.put(PlanKeys.STASH, s.encode())
    }

    /** startPlan(id, {resume}). Returns the web's toast text. */
    suspend fun start(id: String, resume: Boolean = false): String? {
        val def = PlanCatalog.def(id, kv.get(PlanKeys.MY_PLANS)) ?: return null
        val cur = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject
        if (cur != null && (cur["id"] as? JsonPrimitive)?.content != id) stashCurrent()
        val stash = objOf(kv.get(PlanKeys.STASH)); val saved = stash[id] as? JsonObject
        if (saved != null) kv.put(PlanKeys.STASH, stash.edit { remove(id) }.encode())
        val today = clock.day()
        return if (resume && saved != null) {
            val started = saved.str("started")?.ifEmpty { null } ?: today
            kv.put(PlanKeys.PLAN, JsonObject(linkedMapOf("id" to JsonPrimitive(id), "started" to JsonPrimitive(started),
                "done" to (saved["done"] as? JsonObject ?: JsonObject(emptyMap())))).encode())
            "Resumed ${def.name}"
        } else {
            val st = if (def.start != null && def.start > today) def.start else today
            kv.put(PlanKeys.PLAN, JsonObject(linkedMapOf("id" to JsonPrimitive(id), "started" to JsonPrimitive(st), "done" to JsonObject(emptyMap()))).encode())
            "${def.name} started"
        }
    }

    /** Advent started earlier this season: the day to offer catching up to (Day N), or 0 for none. */
    suspend fun adventCatchUpDay(): Int {
        val p = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject ?: return 0
        if ((p["id"] as? JsonPrimitive)?.content != "advent") return 0
        val i = PlanCatalog.adventDayIdx(clock, clock.day())
        return if (i <= 0) 0 else i
    }

    fun adventStartDay(): String = PlanCatalog.adventStart(clock, clock.day())

    /** "Start at today's reading": the days before are marked "skip", as the web does. */
    suspend fun adventSkipTo(i: Int) {
        val p = parseJson(kv.get(PlanKeys.PLAN)) as? JsonObject ?: return
        val done = p["done"] as? JsonObject ?: JsonObject(emptyMap())
        val nd = done.edit { for (k in 0 until i) if (!this[k.toString()].truthy()) this[k.toString()] = JsonPrimitive("skip") }
        kv.put(PlanKeys.PLAN, p.edit { this["done"] = nd }.encode())
    }

    /** completeDay(): today's plan day done, its whole chapters marked read, today active. Returns the toast. */
    suspend fun completeDay(): String? {
        val snap = snapshot()
        val st = PlanLogic.state(snap) ?: return null
        if (st.complete) return null
        val today = clock.day()
        val done = st.done.edit { this[st.idx.toString()] = JsonPrimitive(today) }
        kv.put(PlanKeys.PLAN, st.raw.edit { this["done"] = done }.encode())
        val rm = objOf(snap.read)
        val nrm = rm.edit { st.today.forEach { ch -> if (!ch.part && !this[chKey(ch.b, ch.c)].truthy()) this[chKey(ch.b, ch.c)] = JsonPrimitive(today) } }
        kv.put(PlanKeys.READ, nrm.encode())
        markActive(today)
        val after = snapshot()
        val n = PlanLogic.streak(after, clock).n
        val fin = PlanLogic.state(after)?.finished == true
        return if (fin) "Plan complete: ${st.def.name}" else "Day ${st.idx + 1} done ✓ · $n-day streak"
    }
}
