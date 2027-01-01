package com.bibley.feature.grow.data

import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.math.abs
import kotlin.math.roundToLong

data class Fast(
    val id: String,
    val kind: String,
    val goal: Int,
    val focus: String,
    val notes: String,
    val start: Long,
    val end: Long,
) {
    val lasted: Long get() = end - start
}

object Fasts {
    val KINDS = listOf("meal" to "Skip a meal", "sunset" to "Sunrise to sunset", "daniel" to "Daniel fast", "water" to "Water only",
        "juice" to "Liquids only", "media" to "Media / screens", "other" to "Other")
    val GOALS = listOf(6, 12, 16, 24, 36, 48, 72)
    val VERSES = listOf(
        "Matt 6:16-18" to "When you fast, do not be somber like the hypocrites...",
        "Isa 58:6" to "Is not this the fast that I have chosen: to loose the bands of wickedness...",
        "Joel 2:12" to "Turn ye even to me with all your heart, and with fasting...",
        "Matt 4:4" to "Man shall not live by bread alone...",
        "Ezra 8:23" to "So we fasted and besought our God for this: and he was intreated of us.",
    )

    fun verseFor(day: String) = VERSES[abs(Dates.diff("2026-01-01", day)) % VERSES.size]

    fun kindName(k: String) = KINDS.firstOrNull { it.first == k }?.second ?: "Fast"

    fun hms(ms: Long): String {
        val s = maxOf(0L, ms) / 1000
        return "${s / 3600}:${Dates.pad((s % 3600 / 60).toInt())}:${Dates.pad((s % 60).toInt())}"
    }

    fun hours(ms: Long): String {
        val h = ms / 3_600_000.0
        if (h >= 10) return "${h.roundToLong()} h"
        val t = (h * 10).roundToLong()
        return (if (t % 10 == 0L) "${t / 10}" else "${t / 10.0}") + " h"
    }

    fun fast(o: JsonObject) = Fast(o.text("id"), o.text("kind"), o.num("goal").toInt(), o.text("focus"), o.text("notes"),
        o.num("start").toLong(), o.num("end").toLong())
}

class FastingRepository(kv: KvStore, private val clock: GrowClock) {
    private val store = WebRecords(kv, GrowKeys.FASTS, clock)

    private fun all(raw: String?) = store.list(raw).map(Fasts::fast).sortedByDescending { it.start }
    fun active(raw: String?): Fast? = all(raw).firstOrNull { it.start > 0 && it.end == 0L }
    fun history(raw: String?): List<Fast> = all(raw).filter { it.end > 0 }

    suspend fun start(kind: String, goal: Int, focus: String) {
        store.put(null, mapOf("start" to JsonPrimitive(clock.now()), "end" to JsonNull, "goal" to JsonPrimitive(goal),
            "kind" to JsonPrimitive(kind), "focus" to JsonPrimitive(focus.trim()), "notes" to JsonPrimitive("")))
    }

    suspend fun saveNotes(id: String, notes: String) = store.update(id) {
        if (it.text("notes") == notes) null else mapOf("notes" to JsonPrimitive(notes))
    }

    suspend fun end(id: String, notes: String) = store.update(id) {
        mapOf("notes" to JsonPrimitive(notes), "end" to JsonPrimitive(clock.now()))
    }

    suspend fun delete(id: String) = store.delete(id)
}
