package com.bibley.feature.plans.data

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.double
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.TimeZone

/**
 * The native Plan maker vs. the web's bibley-planmaker.js replayed in Node with the clock at 2026-12-31 09:00 Chicago
 * (android/feature/plans/tools/planmaker-golden.js): passage and day-list parsing, the scheduler, quizCfg, parseAI and export.
 */
class PlanMakerGoldenTest {
    private val g: JsonObject = PlansJson.parseToJsonElement(javaClass.getResourceAsStream("/plans/planmaker-golden.json")!!.bufferedReader().readText()).jsonObject
    private val zone = TimeZone.getTimeZone("America/Chicago")
    private val clock = PlansClock(now = { g["now"]!!.jsonPrimitive.long }, zone = { zone })

    private fun chs(a: JsonElement): List<Ch> = a.jsonArray.map { r -> r.jsonArray.let { Ch(it[0].jsonPrimitive.int, it[1].jsonPrimitive.int, it.size > 2) } }
    private fun strs(a: JsonElement?): List<String> = a!!.jsonArray.map { it.jsonPrimitive.content }
    private fun strOrNull(e: JsonElement?): String? = if (e == null || e is JsonNull) null else e.jsonPrimitive.content
    private fun near(msg: String, want: Double, got: Double) = assertEquals(msg, want, got, 1e-9)

    private fun checkDay(msg: String, w: JsonObject, d: PlanMaker.Day) {
        assertEquals("$msg items", chs(w["items"]!!), d.items)
        assertEquals("$msg label", strOrNull(w["label"]), d.label)
        w["title"]?.let { assertEquals("$msg title", it.jsonPrimitive.content, d.title) }
        near("$msg w", w["w"]!!.jsonPrimitive.double, d.w)
    }

    @Test fun passagesParseLikeTheWeb() {
        for (c in g["parse"]!!.jsonArray) {
            val o = c.jsonObject; val t = o["t"]!!.jsonPrimitive.content; val r = PlanMaker.parsePassages(t)
            assertEquals("errors of '$t'", strs(o["errors"]), r.errors)
            val units = o["units"]!!.jsonArray
            assertEquals("units of '$t'", units.size, r.units.size)
            units.forEachIndexed { i, u ->
                val w = u.jsonObject
                assertEquals("'$t' #$i items", chs(w["items"]!!), r.units[i].items)
                assertEquals("'$t' #$i label", strOrNull(w["label"]), r.units[i].label)
                near("'$t' #$i w", w["w"]!!.jsonPrimitive.double, r.units[i].w)
            }
        }
    }

    @Test fun dayListsParseLikeTheWeb() {
        for (c in g["daylist"]!!.jsonArray) {
            val o = c.jsonObject; val t = o["t"]!!.jsonPrimitive.content; val r = PlanMaker.parseDayList(t)
            assertEquals("errors of '$t'", strs(o["errors"]), r.errors)
            assertEquals("dropped of '$t'", o["dropped"]!!.jsonPrimitive.int, r.dropped)
            val days = o["days"]!!.jsonArray
            assertEquals(days.size, r.days.size)
            days.forEachIndexed { i, d -> checkDay("'$t' day $i", d.jsonObject, r.days[i]) }
        }
    }

    @Test fun schedulerMatchesTheWeb() {
        var n = 0
        for (c in g["build"]!!.jsonArray) {
            val o = c.jsonObject; val cfgJ = o["cfg"]!!.jsonObject; val msg = cfgJ.toString()
            val b = PlanMaker.build(PlanCfg.fromJson(cfgJ, clock), clock)
            assertEquals("$msg errors", strs(o["errors"]), b.errors)
            assertEquals("$msg warn", o["warn"]!!.jsonPrimitive.content, b.warn)
            assertEquals("$msg start", o["start"]!!.jsonPrimitive.content, b.start)
            assertEquals("$msg end", o["end"]!!.jsonPrimitive.content, b.end)
            assertEquals("$msg weekdays", o["weekdays"]!!.jsonArray.map { it.jsonPrimitive.int }, b.weekdays)
            assertEquals("$msg dates", strs(o["dates"]), b.dates)
            assertEquals("$msg minutes", o["minutes"]!!.jsonPrimitive.int, b.minutes)
            near("$msg total", o["total"]!!.jsonPrimitive.double, b.total)
            near("$msg perDay", o["perDay"]!!.jsonPrimitive.double, b.perDay)
            val days = o["days"]!!.jsonArray
            assertEquals("$msg days", days.size, b.days.size)
            days.forEachIndexed { i, d -> checkDay("$msg day $i", d.jsonObject, b.days[i]) }
            n++
        }
        assertTrue(n >= 20)
    }

    @Test fun quizAnswersGiveTheWebsPlan() {
        for (c in g["quiz"]!!.jsonArray) {
            val o = c.jsonObject; val a = o["a"]!!.jsonObject
            val ans = PlanMaker.QuizAnswers(a["goal"]!!.jsonPrimitive.content, a["topic"]!!.jsonPrimitive.content, a["exp"]!!.jsonPrimitive.content,
                a["mins"]!!.jsonPrimitive.int, a["dpw"]!!.jsonPrimitive.int, a["len"]!!.jsonPrimitive.int)
            val got = PlanMaker.quizCfg(ans, clock).toJson()
            val want = o["cfg"]!!.jsonObject
            // the web returns only the fields it sets; the native cfg also carries the builder's defaults for the rest
            for ((k, v) in want) assertEquals("$a $k", norm(v), norm(got[k] ?: JsonNull))
        }
    }

    @Test fun aiRepliesParseLikeTheWeb() {
        for (c in g["ai"]!!.jsonArray) {
            val o = c.jsonObject; val r = PlanMaker.parseAI(o["t"]!!.jsonPrimitive.content)
            assertEquals(o["none"]!!.jsonPrimitive.boolean, r.none)
            assertEquals(o["name"]!!.jsonPrimitive.content, r.name)
            assertEquals(strs(o["errors"]), r.errors)
            val days = o["days"]!!.jsonArray
            assertEquals(days.size, r.days.size)
            days.forEachIndexed { i, d -> checkDay("ai day $i", d.jsonObject, r.days[i]) }
        }
    }

    @Test fun savedRecordAndExportMatchTheWeb() {
        for (c in g["exports"]!!.jsonArray) {
            val o = c.jsonObject; val cfgJ = o["cfg"]!!.jsonObject
            val cfg = PlanCfg.fromJson(cfgJ, clock)
            val rec = PlanMaker.toRecord(cfg, PlanMaker.build(cfg, clock), null, clock)
            val w = o["rec"]!!.jsonObject
            for (k in listOf("name", "days", "labels", "titles", "weekdays", "start", "blurb", "v")) assertEquals("$cfgJ $k", norm(w[k] ?: JsonNull), norm(rec[k] ?: JsonNull))
            for ((k, v) in w["cfg"]!!.jsonObject) assertEquals("$cfgJ cfg.$k", norm(v), norm(rec["cfg"]!!.jsonObject[k] ?: JsonNull))
            assertEquals(o["text"]!!.jsonPrimitive.content, PlanMaker.exportText(rec))
            // and the export imports again as the same days ("Day by day")
            val back = PlanMaker.parseDayList(PlanMaker.toDayList(rec))
            assertEquals(rec["days"]!!.jsonArray.size, back.days.size)
            back.days.forEachIndexed { i, d -> assertEquals(chs(rec["days"]!!.jsonArray[i]), d.items) }
        }
    }

    /** Same JSON, numbers compared by value (JS writes 2 where Kotlin may hold 2.0). */
    private fun norm(e: JsonElement): Any? = when (e) {
        is JsonNull -> null
        is JsonObject -> e.mapValues { norm(it.value) }
        is JsonArray -> e.map(::norm)
        is JsonPrimitive -> if (e.isString) e.content else e.numberOrNull() ?: e.content
    }
}
