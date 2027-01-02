package com.bibley.feature.plans.data

import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The Reading progress screen's data (bibley-progress.js): per-chapter state from the reader's marks
 * (bibley_read_v1), the user's own marks in bibley_progress_v1 (c: 1 = whole chapter or a base64 verse bitmap,
 * x: group chapters unmarked, g: reading-group days) and chapters opened but not marked (bibley_daylog_v1).
 * Writes give the web's JSON; fields this code does not know are kept.
 */
object ProgressMarks {
    const val DAYLOG = "bibley_daylog_v1"
    private const val NB = 66
    const val OT_N = 39
    private val VC get() = Progress.VC
    val GROUPS = mapOf("law" to "Law", "history" to "History", "history-nt" to "History", "poetry" to "Poetry & Wisdom", "prophets" to "Prophets",
        "gospels" to "Gospels", "letters" to "Letters", "prophecy" to "Prophecy")
    const val MARK_T = "Mark what I've read"
    const val MARK_S = "Add books, chapters or verses you read elsewhere"

    val keys: Map<String, Pair<Int, Int>> by lazy { LinkedHashMap<String, Pair<Int, Int>>().apply { for (b in 0 until NB) for (c in 1..VC[b].size) put(chKey(b, c), b to c) } }
    fun bookVerses(b: Int): Int = VC[b].sum()

    class Snap(val d: JsonObject, val c: MutableMap<String, JsonElement>, val x: MutableMap<String, JsonElement>, val g: JsonObject, val read: JsonObject, val gs: Set<String>)

    fun snap(progressRaw: String?, readRaw: String?): Snap {
        val d = objOf(progressRaw)
        val g = d["g"] as? JsonObject ?: JsonObject(emptyMap())
        val gs = HashSet<String>()
        g.values.forEach { a -> (a as? JsonArray)?.forEach { k -> (k as? JsonPrimitive)?.takeIf { it.isString }?.content?.let { if (it in keys) gs += it } } }
        return Snap(d, LinkedHashMap(d["c"] as? JsonObject ?: JsonObject(emptyMap())), LinkedHashMap(d["x"] as? JsonObject ?: JsonObject(emptyMap())), g, objOf(readRaw), gs)
    }

    data class ChState(val n: Int, val of: Int, val full: Boolean, val part: Boolean, val bits: IntArray?, val src: String)

    fun chState(s: Snap, b: Int, c: Int): ChState {
        val k = chKey(b, c); val of = VC[b][c - 1]; val m = s.c[k] as? JsonPrimitive
        if (m != null && !m.isString && m.numberOrNull() == 1.0) return ChState(of, of, true, false, null, "you")
        if (s.read[k].truthy()) return ChState(of, of, true, false, null, "reader")
        if (k in s.gs && !s.x[k].truthy()) return ChState(of, of, true, false, null, "group")
        if (m != null && m.isString) { val bits = dec(m.content, of); val n = bits.sum(); return ChState(n, of, n >= of, n in 1 until of, bits, "you") }
        return ChState(0, of, false, false, null, "")
    }

    data class BookStat(val b: Int, val v: Int, val of: Int, val ch: Int, val part: Int, val chs: Int, val pct: Double)

    fun books(s: Snap): List<BookStat> = (0 until NB).map { b ->
        var bv = 0; var bc = 0; var bp = 0
        for (c in 1..VC[b].size) { val x = chState(s, b, c); bv += x.n; if (x.full) bc++ else if (x.part) bp++ }
        BookStat(b, bv, bookVerses(b), bc, bp, VC[b].size, Progress.pct(bv, bookVerses(b)))
    }

    fun enc(bits: IntArray): String {
        val n = bits.size; val by = ByteArray((n + 7) / 8)
        for (i in 0 until n) if (bits[i] != 0) by[i shr 3] = (by[i shr 3].toInt() or (1 shl (i and 7))).toByte()
        return btoa(by)
    }

    fun dec(str: String, n: Int): IntArray {
        val bits = IntArray(n); val s = Progress.atob(str) ?: return bits
        for (i in 0 until n) { val x = if ((i shr 3) < s.size) s[i shr 3].toInt() and 0xff else 0; if (x and (1 shl (i and 7)) != 0) bits[i] = 1 }
        return bits
    }

    private fun btoa(b: ByteArray): String {
        val a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; val sb = StringBuilder()
        var i = 0
        while (i < b.size) {
            val b0 = b[i].toInt() and 0xff; val b1 = if (i + 1 < b.size) b[i + 1].toInt() and 0xff else -1; val b2 = if (i + 2 < b.size) b[i + 2].toInt() and 0xff else -1
            sb.append(a[b0 shr 2]); sb.append(a[((b0 and 3) shl 4) or (if (b1 < 0) 0 else b1 shr 4)])
            sb.append(if (b1 < 0) '=' else a[((b1 and 15) shl 2) or (if (b2 < 0) 0 else b2 shr 6)]); sb.append(if (b2 < 0) '=' else a[b2 and 63])
            i += 3
        }
        return sb.toString()
    }

    private fun applyChapter(s: Snap, b: Int, c: Int, on: Boolean): String {
        val k = chKey(b, c)
        if (on) { s.c[k] = JsonPrimitive(1); s.x.remove(k) } else { s.c.remove(k); if (k in s.gs) s.x[k] = JsonPrimitive(1) else s.x.remove(k) }
        return k
    }

    class Repo(private val kv: KvStore, private val now: () -> Long = System::currentTimeMillis) {
        suspend fun snap(): Snap = snap(kv.get(PlanKeys.PROGRESS), kv.get(PlanKeys.READ))

        private suspend fun put(s: Snap) {
            val d = s.d.edit { this["v"] = JsonPrimitive(1); this["c"] = JsonObject(s.c); this["x"] = JsonObject(s.x); this["g"] = s.g; this["t"] = JsonPrimitive(now()) }
            kv.put(PlanKeys.PROGRESS, d.encode())
        }

        private suspend fun clearReader(ks: List<String>) {
            val rm = objOf(kv.get(PlanKeys.READ)); if (ks.none { rm[it].truthy() }) return
            kv.put(PlanKeys.READ, rm.edit { ks.forEach { if (this[it].truthy()) remove(it) } }.encode())
        }

        suspend fun setChapter(b: Int, c: Int, on: Boolean) {
            if (VC.getOrNull(b)?.getOrNull(c - 1) == null) return
            val s = snap(); val k = applyChapter(s, b, c, on); if (!on) clearReader(listOf(k)); put(s)
        }

        suspend fun setBook(b: Int, on: Boolean) {
            val s = snap(); val ks = (1..VC[b].size).map { applyChapter(s, b, it, on) }; if (!on) clearReader(ks); put(s)
        }

        suspend fun setVerses(b: Int, c: Int, bits: IntArray) {
            val of = VC[b][c - 1]; val arr = IntArray(of) { if (bits.getOrElse(it) { 0 } != 0) 1 else 0 }; val n = arr.sum()
            if (n >= of) return setChapter(b, c, true)
            if (n == 0) return setChapter(b, c, false)
            val s = snap(); val k = chKey(b, c)
            s.c[k] = JsonPrimitive(enc(arr)); if (k in s.gs) s.x[k] = JsonPrimitive(1); clearReader(listOf(k)); put(s)
        }

        suspend fun toggleVerse(b: Int, c: Int, v: Int): Boolean {
            val x = chState(snap(), b, c); if (v < 1 || v > x.of) return false
            val bits = if (x.full) IntArray(x.of) { 1 } else (x.bits?.copyOf() ?: IntArray(x.of))
            bits[v - 1] = if (bits[v - 1] != 0) 0 else 1; setVerses(b, c, bits); return bits[v - 1] != 0
        }

        suspend fun markRead(list: List<Pair<Int, Int>>) { val s = snap(); list.forEach { (b, c) -> applyChapter(s, b, c, true) }; put(s) }

        suspend fun openedNotRead(): List<Pair<Int, Int>> = ProgressMarks.openedNotRead(snap(), kv.get(DAYLOG))
    }

    fun openedNotRead(s: Snap, logRaw: String?): List<Pair<Int, Int>> {
        val days = objOf(logRaw)["d"] as? JsonObject ?: JsonObject(emptyMap()); val set = LinkedHashSet<String>()
        days.values.forEach { dd -> (dd as? JsonObject)?.values?.forEach { r -> ((r as? JsonObject)?.get("o") as? JsonArray)?.forEach { k ->
            (k as? JsonPrimitive)?.takeIf { it.isString }?.content?.let { if (it in keys) set += it } } } }
        return set.map { keys.getValue(it) }.filter { (b, c) -> !chState(s, b, c).full }.sortedWith(compareBy({ it.first }, { it.second }))
    }

    fun chName(b: Int, c: Int) = Books[b].name + " " + c
}
