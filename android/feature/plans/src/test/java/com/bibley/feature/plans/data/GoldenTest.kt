package com.bibley.feature.plans.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File
import java.util.TimeZone

/** Kotlin port vs. the web's own code, replayed in Node (see feature/plans/tools). */
class GoldenTest {
    private val zone = TimeZone.getTimeZone("America/Chicago")
    private fun golden(name: String): JsonObject =
        PlansJson.parseToJsonElement(javaClass.getResourceAsStream("/plans/$name")!!.bufferedReader().readText()).jsonObject

    /** Same JSON, numbers compared by value (JS writes 2 where Kotlin may hold 2.0). */
    private fun norm(e: JsonElement): Any? = when (e) {
        is JsonObject -> e.mapValues { norm(it.value) }
        is JsonArray -> e.map(::norm)
        is JsonPrimitive -> if (e.isString) e.content else e.numberOrNull() ?: e.content
    }

    @Test fun schedulerMatchesTheWeb() {
        val g = golden("memsched-golden.json")
        var n = 0
        for (seq in g["sched"]!!.jsonArray) for (step in seq.jsonArray) {
            val s = step.jsonObject; val now = s["now"]!!.jsonPrimitive.long
            val clock = PlansClock(now = { now }, zone = { zone }); val sched = MemSched(clock)
            val card = s["card"]!!.jsonObject
            val opts = sched.options(card, now)
            assertEquals("options #$n", norm(s["opts"]!!), opts.map(::norm))
            assertEquals("labels #$n", s["labels"]!!.jsonArray.map { it.jsonPrimitive.content }, sched.labels(card, now))
            assertEquals("due #$n", s["due"]!!.jsonPrimitive.boolean, sched.isDueToday(card, now))
            assertEquals("kind #$n", s["kind"]!!.jsonPrimitive.content, sched.kind(card))
            n++
        }
        assert(n > 40)
    }

    @Test fun textToolsMatchTheWeb() {
        val t = golden("memsched-golden.json")["txt"]!!.jsonObject
        for (c in t["compare"]!!.jsonArray) {
            val o = c.jsonObject; val r = MemText.compare(o["v"]!!.jsonPrimitive.content, o["t"]!!.jsonPrimitive.content); val w = o["r"]!!.jsonObject
            assertEquals(w["pct"]!!.jsonPrimitive.int, r.pct); assertEquals(w["hit"]!!.jsonPrimitive.int, r.hit)
            assertEquals(w["total"]!!.jsonPrimitive.int, r.total); assertEquals(w["extra"]!!.jsonPrimitive.int, r.extra)
            assertEquals(w["ok"]!!.jsonArray.map { it.jsonPrimitive.boolean }, r.ok)
        }
        for (c in t["first"]!!.jsonArray) assertEquals(c.jsonObject["r"]!!.jsonPrimitive.content, MemText.firstLetters(c.jsonObject["v"]!!.jsonPrimitive.content))
        for (c in t["hidden"]!!.jsonArray) {
            val o = c.jsonObject
            assertEquals(o["r"]!!.jsonArray.map { it.jsonPrimitive.int }.toSet(),
                MemText.hiddenSet(o["v"]!!.jsonPrimitive.content, o["f"]!!.jsonPrimitive.content.toDouble(), o["seed"]!!.jsonPrimitive.content))
        }
        for (c in t["order"]!!.jsonArray) {
            val o = c.jsonObject
            assertEquals(o["r"]!!.jsonArray.map { it.jsonPrimitive.int }, MemText.hideOrder(o["n"]!!.jsonPrimitive.int, o["seed"]!!.jsonPrimitive.content).toList())
        }
        for (c in t["norm"]!!.jsonArray) assertEquals(c.jsonObject["r"]!!.jsonPrimitive.content, MemText.norm(c.jsonObject["w"]!!.jsonPrimitive.content))
    }

    @Test fun builtInPlansMatchTheWeb() {
        val g = golden("plans-golden.json")
        val plans = g["plans"]!!.jsonObject
        assertEquals(plans.keys.toList(), PlanCatalog.builtIn.map { it.id })
        for (def in PlanCatalog.builtIn) {
            val w = plans[def.id]!!.jsonObject
            assertEquals(w["name"]!!.jsonPrimitive.content, def.name)
            assertEquals(w["blurb"]!!.jsonPrimitive.content, def.blurb)
            assertEquals(w["icon"]!!.jsonPrimitive.content, def.icon)
            val days = w["days"]!!.jsonArray.map { d -> d.jsonArray.map { r -> r.jsonArray.let { Ch(it[0].jsonPrimitive.int, it[1].jsonPrimitive.int, it.size > 2) } } }
            assertEquals(def.id, days, def.days)
            (w["titles"] as? JsonArray)?.let { a -> assertEquals(a.map { it.jsonPrimitive.content }, def.titles) }
            (w["labels"] as? JsonArray)?.let { a -> assertEquals(a.map { it.jsonPrimitive.content }, def.labels) }
        }
        for (s in g["summarize"]!!.jsonArray) {
            val o = s.jsonObject
            val chs = o["d"]!!.jsonArray.map { r -> r.jsonArray.let { Ch(it[0].jsonPrimitive.int, it[1].jsonPrimitive.int, it.size > 2) } }
            assertEquals(o["s"]!!.jsonPrimitive.content, PlanCatalog.summarize(chs))
        }
        val clock = PlansClock(zone = { zone })
        for (a in g["advent"]!!.jsonArray) {
            val o = a.jsonObject; val d = o["d"]!!.jsonPrimitive.content
            assertEquals(d, o["start"]!!.jsonPrimitive.content, PlanCatalog.adventStart(clock, d))
            assertEquals(d, o["idx"]!!.jsonPrimitive.int, PlanCatalog.adventDayIdx(clock, d))
        }
        for (v in g["votd"]!!.jsonArray) assertEquals(v.jsonObject["ref"]!!.jsonPrimitive.content, Votd.ref(v.jsonObject["d"]!!.jsonPrimitive.content))
    }

    private val root: File get() = File(System.getProperty("bibley.repoRoot") ?: "../../..")

    @Test fun wisdomListIsTheWebsList() {
        val js = File(root, "bibley-wisdom.js").readText()
        val start = js.indexOf("const DATA = ") + "const DATA = ".length
        val end = js.indexOf("];", start) + 1
        val web = Wisdom.parse(js.substring(start, end))
        val native = Wisdom.parse(File(root, "android/feature/plans/src/main/assets/plans/wisdom.json").readText())
        assertEquals(web.all, native.all)
        // and the pick is the web's: the widget's copy and this one agree on every day of a year
        assertEquals(web.pick("2026-12-31"), native.pick("2026-12-31"))
    }

    @Test fun verseCountsAreTheWebs() {
        val js = File(root, "bibley-progress.js").readText()
        val m = Regex("const VC = \"([^\"]+)\"").find(js)!!
        assertEquals(m.groupValues[1], Progress.VC_TEXT)
        assertEquals(1189, Progress.VC.sumOf { it.size })
        assertEquals(31102, Progress.VC.sumOf { it.sum() })
    }
}
