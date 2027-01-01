package com.bibley.core.model.memory

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import kotlin.math.abs
import kotlin.math.floor

/**
 * The local calendar the scheduler counts days in (the web uses the device's own time zone).
 * Each platform declares how it reads that calendar (on the JVM: `cal(t): java.util.Calendar`).
 */
expect interface SchedClock {
    /** dayStr(new Date(t)): yyyy-mm-dd in that zone. */
    fun day(t: Long): String
}

/** Local midnight at the start of [t]'s day. */
internal expect fun SchedClock.startOfDayMillis(t: Long): Long

/** [t] moved by [n] calendar days (keeps the wall clock across daylight saving changes). */
internal expect fun SchedClock.plusDaysMillis(t: Long, n: Int): Long

/**
 * The memory-verse scheduler (SM-2 with learning steps, window.BibleyMemSched): SCHED in bibley-memory-verse.js, ported line for line so a
 * card graded on the phone and on the web lands on the same day. Golden tests replay the web's own code (Node).
 * Cards stay JSON objects; only the scheduler's fields change, so anything else on a card survives.
 * Shared by memory verses (feature:plans) and the Hebrew/Greek alphabet quiz (feature:reference), as on the web.
 */
class MemSched(private val clock: SchedClock) {
    companion object {
        const val MIN = 60_000L
        const val DAY = 86_400_000L
        val LEARN = intArrayOf(1, 10)
        const val RELEARN = 10
        const val EASE0 = 2.5
        const val EASE_MIN = 1.3
        const val MAX_IVL = 3650
        const val MASTERED = 21

        /** Math.round for the values the scheduler sees. */
        fun jsRound(x: Double): Long = floor(x + 0.5).toLong()

        /** String(n) for a JS number. */
        fun jsText(d: Double?): String = when {
            d == null -> "undefined"
            d.isNaN() -> "NaN"
            d == floor(d) && abs(d) < 1e21 -> d.toLong().toString()
            else -> d.toString()
        }

        fun hash(s: String): Long {
            var h = 2166136261L.toInt()
            for (ch in s) { h = h xor ch.code; h *= 16777619 }
            return h.toLong() and 0xffffffffL
        }

        fun fuzz(ivl: Long, seed: String): Long {
            if (ivl < 3) return ivl
            val span = maxOf(if (ivl >= 7) 1L else 0L, jsRound(ivl * 0.05))
            if (span == 0L) return ivl
            return ivl + (hash(seed) % (2 * span + 1)) - span
        }

        fun clampIvl(n: Double): Long = maxOf(1L, minOf(MAX_IVL.toLong(), jsRound(n)))

        fun JsonObject.n(k: String): Double? = (this[k] as? JsonPrimitive)?.numberOrNull()
        fun Map<String, JsonElement>.n(k: String): Double? = (this[k] as? JsonPrimitive)?.numberOrNull()
        fun Map<String, JsonElement>.s(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content

        /** `x || d` for a numeric field. */
        private fun Map<String, JsonElement>.or(k: String, d: Double): Double = n(k)?.takeIf { it != 0.0 && !it.isNaN() } ?: d
    }

    fun dayStart(t: Long): Long = clock.startOfDayMillis(t)

    fun addDays(t: Long, n: Long): Long = clock.plusDaysMillis(dayStart(t), n.toInt())
    fun endOfDay(t: Long): Long = addDays(t, 1) - 1
    fun daysBetween(a: Long, b: Long): Long = jsRound((dayStart(b) - dayStart(a)).toDouble() / DAY)
    fun dayKey(t: Long): String = clock.day(t)

    fun fresh(now: Long, id: String): JsonObject = JsonObject(linkedMapOf(
        "id" to JsonPrimitive(id), "state" to JsonPrimitive("new"), "step" to jsNum(0), "ivl" to jsNum(0), "ease" to jsNum(EASE0),
        "reps" to jsNum(0), "lapses" to jsNum(0), "due" to jsNum(now), "last" to jsNum(0),
    ))

    private class C(src: Map<String, JsonElement>) {
        val m = LinkedHashMap(src)
        operator fun set(k: String, v: Double) { m[k] = jsNum(v) }
        operator fun set(k: String, v: Long) { m[k] = jsNum(v) }
        fun state(s: String) { m["state"] = JsonPrimitive(s) }
        fun obj() = JsonObject(m)
    }

    private fun graduate(c: C, now: Long, ivl: Long) { c.state("review"); c["step"] = 0L; c["ivl"] = ivl; c["due"] = addDays(now, ivl) }

    /** options(card, now): the card after Again, Hard, Good, Easy. */
    fun options(card: JsonObject, now: Long): List<JsonObject> {
        val c0 = LinkedHashMap<String, JsonElement>(card)
        if (!c0["state"].truthy()) c0["state"] = JsonPrimitive("new")
        if (!((c0.n("ease") ?: Double.NaN) > 0)) c0["ease"] = jsNum(EASE0)
        val ease0 = c0.n("ease")!!
        val out = List(4) { C(c0).also { c -> c["reps"] = c0.or("reps", 0.0) + 1; c["last"] = now } }
        val st = c0.s("state") ?: (c0["state"] as? JsonPrimitive)?.content ?: "new"
        val step = c0.or("step", 0.0).toInt()
        if (st == "new" || st == "learn") {
            val (a, h, g, e) = out
            a.state("learn"); a["step"] = 0L; a["due"] = now + LEARN[0] * MIN
            h.state("learn"); h["step"] = step.toLong()
            h["due"] = now + jsRound(if (step == 0) jsRound((LEARN[0] + LEARN[1]) / 2.0).toDouble() else LEARN[minOf(step, LEARN.size - 1)] * 1.5) * MIN
            if (step + 1 < LEARN.size) { g.state("learn"); g["step"] = (step + 1).toLong(); g["due"] = now + LEARN[step + 1] * MIN }
            else graduate(g, now, 1)
            e["ease"] = ease0 + 0.15; graduate(e, now, 4)
        } else if (st == "relearn") {
            val ivl0 = clampIvl(c0.or("ivl", 1.0))
            out[0]["due"] = now + RELEARN * MIN; out[0]["step"] = 0L
            out[1]["due"] = now + jsRound(RELEARN * 1.5) * MIN
            graduate(out[2], now, ivl0)
            graduate(out[3], now, clampIvl((ivl0 + 1).toDouble()))
        } else {
            val ivl = maxOf(1.0, c0.or("ivl", 1.0))
            val last = c0.n("last")?.takeIf { it != 0.0 && !it.isNaN() }
            val el = if (last != null) maxOf(0.0, daysBetween(last.toLong(), now).toDouble()) else ivl
            val late = maxOf(0.0, el - ivl); val early = el < ivl
            val ag = out[0]; ag["lapses"] = c0.or("lapses", 0.0) + 1; ag["ease"] = maxOf(EASE_MIN, ease0 - 0.2); ag.state("relearn"); ag["step"] = 0L
            ag["ivl"] = clampIvl(ivl * 0.2); ag["due"] = now + RELEARN * MIN
            val hd = out[1]; hd["ease"] = maxOf(EASE_MIN, ease0 - 0.15)
            val gd = out[2]; val ez = out[3]; ez["ease"] = ease0 + 0.15
            var nh: Double; var ng: Double; var ne: Double
            if (early) {
                val f = maxOf(el, 1.0) / ivl
                nh = ivl; ng = maxOf(ivl, ivl + (ivl * ease0 - ivl) * f); ne = maxOf(ng + 1, ivl + (ivl * ease0 * 1.3 - ivl) * f)
            } else {
                nh = maxOf(ivl + 1, ivl * 1.2 + late / 4)
                ng = maxOf(ivl + 1, (ivl + late / 2) * ease0)
                ne = maxOf(ng + 1, (ivl + late) * ease0 * 1.3)
            }
            val id = jsText(null).let { (card["id"] as? JsonPrimitive)?.content ?: it }
            val reps = jsText(c0.n("reps"))
            val h2 = clampIvl(fuzz(clampIvl(nh), id + "h" + reps).toDouble())
            var g2 = clampIvl(fuzz(clampIvl(ng), id + "g" + reps).toDouble()); if (g2 <= h2 && g2 < MAX_IVL) g2 = h2 + 1
            var e2 = clampIvl(fuzz(clampIvl(ne), id + "e" + reps).toDouble()); if (e2 <= g2 && e2 < MAX_IVL) e2 = g2 + 1
            graduate(hd, now, minOf(h2, MAX_IVL.toLong())); graduate(gd, now, minOf(g2, MAX_IVL.toLong())); graduate(ez, now, minOf(e2, MAX_IVL.toLong()))
        }
        return out.map { it.obj() }
    }

    fun grade(card: JsonObject, g: Int, now: Long): JsonObject = options(card, now)[g.coerceIn(1, 4) - 1]

    fun label(card: JsonObject, now: Long): String {
        val ms = (card.n("due") ?: 0.0) - now
        if ((card["state"] as? JsonPrimitive)?.content == "review") {
            val d = card.n("ivl") ?: 0.0
            if (d < 30) return jsText(d) + "d"
            if (d < 365) return jsText(jsRound(d / 30 * 10) / 10.0) + "mo"
            return jsText(jsRound(d / 365 * 10) / 10.0) + "y"
        }
        if (ms < 3_600_000) return maxOf(1L, jsRound(ms / MIN)).toString() + "m"
        if (ms < DAY) return jsRound(ms / 3_600_000).toString() + "h"
        return jsRound(ms / DAY).toString() + "d"
    }

    fun labels(card: JsonObject, now: Long): List<String> = options(card, now).map { label(it, now) }

    fun isDueToday(card: JsonObject, now: Long): Boolean {
        if (card["del"].truthy()) return false
        val due = card.n("due") ?: return false
        return due <= endOfDay(now)
    }

    /** new, learning, learned (review under 21 days) or mastered. */
    fun kind(card: JsonObject): String {
        val st = (card["state"] as? JsonPrimitive)?.content
        return if (st == "review") (if ((card.n("ivl") ?: 0.0) >= MASTERED) "mastered" else "learned") else if (st == "new") "new" else "learning"
    }
}

private fun JsonElement?.truthy(): Boolean = when (this) {
    null, JsonNull -> false
    is JsonPrimitive -> if (isString) content.isNotEmpty() else booleanOrNull ?: (doubleOrNull?.let { it != 0.0 && !it.isNaN() } ?: true)
    else -> true
}

private fun jsNum(d: Double): JsonPrimitive =
    if (d == floor(d) && !d.isInfinite() && abs(d) < 9.0e15) JsonPrimitive(d.toLong()) else JsonPrimitive(d)
private fun jsNum(n: Long): JsonPrimitive = JsonPrimitive(n)
private fun jsNum(n: Int): JsonPrimitive = JsonPrimitive(n)
private fun JsonPrimitive.numberOrNull(): Double? = if (isString) null else (longOrNull?.toDouble() ?: doubleOrNull)
