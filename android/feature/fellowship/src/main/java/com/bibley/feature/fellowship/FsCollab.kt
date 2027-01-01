package com.bibley.feature.fellowship

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/*
 * Live co-editing of a shared note, ported from bibley-collab.js: a 3-way merge on word tokens and a LiveDoc that keeps the
 * note in step with everyone editing it through the Worker's /api/fs/notes/<id>/live (compare-and-set on versions,
 * presence on the same request). Newer remote text is never overwritten by stale local text; two edits in different
 * places both survive; two different edits of the same words keep both (remote first).
 */

private val TOK = Regex("\\[\\[[^\\[\\]\\n]{1,330}\\]\\]|\\]\\([^\\s)]{1,2048}\\)|</?(?:u|color|size|hl|font)(?::[a-z]+)?>|==|~~|\\s+|[A-Za-z0-9\\u00c0-\\u024f\\u0370-\\u03ff\\u0400-\\u04ff\\u0590-\\u05ff'\\u2019]+|[\\ud800-\\udbff][\\udc00-\\udfff]|[\\s\\S]")
internal fun toks(s: String): List<String> = TOK.findAll(s).map { it.value }.toList()

internal data class Hunk(val s: Int, var e: Int, val ins: MutableList<String>, val w: Char = 'a')

/** Diff of two token lists as hunks against a (a[s..e) replaced by ins), the web's hunks(). */
internal fun hunks(a: List<String>, b: List<String>, w: Char = 'a'): List<Hunk> {
    var p = 0; val n = a.size; val m = b.size
    while (p < n && p < m && a[p] == b[p]) p++
    var q = 0; while (q < n - p && q < m - p && a[n - 1 - q] == b[m - 1 - q]) q++
    val aa = a.subList(p, n - q); val bb = b.subList(p, m - q); val out = ArrayList<Hunk>()
    if (aa.isEmpty() && bb.isEmpty()) return out
    if (aa.isEmpty() || bb.isEmpty() || aa.size.toLong() * bb.size > 4_000_000L) { out += Hunk(p, n - q, bb.toMutableList(), w); return out }
    val nn = aa.size; val mm = bb.size; val ww = mm + 1; val l = IntArray((nn + 1) * ww)
    for (i in nn - 1 downTo 0) for (j in mm - 1 downTo 0) l[i * ww + j] = if (aa[i] == bb[j]) l[(i + 1) * ww + j + 1] + 1 else maxOf(l[(i + 1) * ww + j], l[i * ww + j + 1])
    var i = 0; var j = 0; var cur: Hunk? = null
    fun flush() { cur?.let { out += it }; cur = null }
    while (i < nn || j < mm) {
        if (i < nn && j < mm && aa[i] == bb[j]) { flush(); i++; j++ }
        else if (j < mm && (i >= nn || l[i * ww + j + 1] >= l[(i + 1) * ww + j])) { if (cur == null) cur = Hunk(p + i, p + i, ArrayList(), w); cur!!.ins += bb[j]; j++ }
        else { if (cur == null) cur = Hunk(p + i, p + i, ArrayList(), w); cur!!.e = p + i + 1; i++ }
    }
    flush()
    return out
}

/** 3-way merge of text (base -> ours, base -> theirs), the web's merge3. */
internal fun merge3(base: String, ours: String, theirs: String): String {
    if (ours == theirs) return ours
    if (ours == base) return theirs
    if (theirs == base) return ours
    val o = toks(base)
    val all = (hunks(o, toks(ours), 'a') + hunks(o, toks(theirs), 'b')).sortedWith(compareBy<Hunk>({ it.s }, { it.e }, { if (it.w == 'b') 0 else 1 }))
    val out = StringBuilder(); var pos = 0; var k = 0
    fun apply(list: List<Hunk>, s: Int, e: Int): String {
        val r = StringBuilder(); var p = s
        for (h in list) { for (t in o.subList(p, h.s)) r.append(t); h.ins.forEach { r.append(it) }; p = h.e }
        for (t in o.subList(p, e)) r.append(t)
        return r.toString()
    }
    while (k < all.size) {
        val s = all[k].s; var e = all[k].e; val grp = arrayListOf(all[k++])
        while (k < all.size && (all[k].s < e || (s == e && all[k].s == e && all[k].e == e))) { e = maxOf(e, all[k].e); grp += all[k++] }
        o.subList(pos, s).forEach { out.append(it) }
        val a = grp.filter { it.w == 'a' }; val b = grp.filter { it.w == 'b' }; val orig = o.subList(s, e).joinToString("")
        val ta = if (a.isNotEmpty()) apply(a, s, e) else orig; val tb = if (b.isNotEmpty()) apply(b, s, e) else orig
        if (ta == orig) out.append(tb) else if (tb == orig || ta == tb) out.append(ta)
        else {
            val pa = a.all { it.s == it.e }; val pb = b.all { it.s == it.e }
            if (pa && pb) out.append(apply(b, s, s)).append(apply(a, s, s))
            else out.append(tb).append(if (tb.isEmpty() || ta.isEmpty() || tb.last().isWhitespace() || ta.first().isWhitespace()) "" else " ").append(ta)
        }
        pos = e
    }
    o.subList(pos, o.size).forEach { out.append(it) }
    return out.toString()
}

/** Where a caret at char [pos] in text a lands in text b (the web's mapPos). */
internal fun mapPos(a: String, b: String, pos: Int): Int {
    if (a == b) return minOf(pos, b.length)
    val ta = toks(a); val hs = hunks(ta, toks(b))
    var ca = 0; var cb = 0; var ti = 0
    for (h in hs) {
        while (ti < h.s) { val l = ta[ti].length; if (pos < ca + l) return cb + (pos - ca); ca += l; cb += l; ti++ }
        val dl = ta.subList(h.s, h.e).sumOf { it.length }; val il = h.ins.sumOf { it.length }
        if (pos < ca + dl) return cb + minOf(il, pos - ca)
        if (pos == ca && dl == 0) return cb
        ca += dl; cb += il; ti = h.e
    }
    return minOf(b.length, cb + (pos - ca))
}

data class NoteText(val title: String, val body: String)
data class NotePeer(val username: String, val name: String, val typing: Boolean, val caret: Int)

/** The LiveDoc's view of the editor. */
interface LiveDocHost {
    fun get(): NoteText
    fun caret(): Pair<Int, Int>
    fun set(v: NoteText, map: (Int) -> Int)
    fun onPeers(peers: List<NotePeer>) {}
    fun onStatus(text: String) {}
    fun onRemote(n: JsonObject) {}
    fun onGone() {}
}

/** The web's BibleyCollab.live: one shared note kept in step (timings and texts as the web's). */
class LiveDoc(private val scope: CoroutineScope, private val api: FsApi, val id: String, private val host: LiveDocHost, private val clock: () -> Long = System::currentTimeMillis) {
    private data class Base(val version: Long, val title: String, val body: String)
    private var base: Base? = null
    private var job: Job? = null
    private var inflight = false
    private var again = false
    private var typingAt = 0L
    private var fails = 0
    private var status = ""
    var stopped = false; private set
    var visible = true

    private fun st(t: String) { if (status != t) { status = t; host.onStatus(t) } }
    // job is only the wait: cancelling it must never cancel a request in flight (inflight would stay true for good)
    private fun later(ms: Long) { job?.cancel(); if (!stopped) job = scope.launch { delay(ms); scope.launch { tick() } } }

    fun start(version: Long, title: String, body: String): LiveDoc { base = Base(version, title, body); scope.launch { tick() }; return this }
    fun input() { typingAt = clock(); if (stopped) return; later(350) }
    fun now() { job?.cancel(); scope.launch { tick() } }

    fun stop() {
        if (stopped) return
        stopped = true; job?.cancel()
        val n = host.get(); val b = base
        scope.launch {
            runCatching {
                if (b != null && (n.body != b.body || n.title != b.title)) api.liveNote(id, buildJsonObject { put("v", b.version); put("base", b.version); put("body", n.body); put("title", n.title); put("leave", true) })
                else api.liveNote(id, buildJsonObject { put("v", b?.version ?: 0); put("leave", true) })
            }
        }
    }

    internal suspend fun tick() {
        if (stopped) return
        if (inflight) { again = true; return }
        val now = host.get(); val b = base
        val changed = b != null && (now.body != b.body || now.title != b.title)
        val (c0, c1) = host.caret()
        val req = buildJsonObject {
            put("v", b?.version ?: 0); put("caret", JsonArray(listOf(JsonPrimitive(c0), JsonPrimitive(c1)))); put("typing", clock() - typingAt < 2500)
            if (changed) { put("base", b!!.version); put("body", now.body); put("title", now.title) }
        }
        inflight = true; if (changed) st("Saving for everyone\u2026")
        val r = try { api.liveNote(id, req).also { fails = 0 } } catch (e: FsError) {
            inflight = false; fails++
            if (stopped) return
            if (e.status == 404 || e.status == 403) { st("This note is no longer shared with you."); stopped = true; host.onGone(); return }
            st(if (e.status == 429) "Slowing down\u2026" else "Offline \u00b7 your edits are kept and sent when you're back")
            later(minOf(20_000L, (1500.0 * Math.pow(2.0, fails.toDouble())).toLong())); return
        }
        inflight = false
        if (stopped) return
        if (r.b("saved") && changed) base = Base(r.l("version") ?: b!!.version, now.title, now.body)
        r["note"].obj()?.let { theirs ->
            val cur = host.get(); val tv = theirs.l("version") ?: 0; val tt = theirs.s("title").orEmpty(); val tb = theirs.s("body").orEmpty()
            val bs = base ?: Base(tv, tt, tb)
            val body = merge3(bs.body, cur.body, tb)
            val title = if (cur.title != bs.title && cur.title != tt) cur.title else tt
            base = Base(tv, tt, tb)
            if (body != cur.body || title != cur.title) host.set(NoteText(title, body)) { p -> mapPos(cur.body, body, p) }
            if (body != tb || title != tt) again = true
            host.onRemote(theirs)
        }
        host.onPeers(r["peers"].arr()?.mapNotNull { x ->
            x.obj()?.let { p -> p.s("username")?.let { NotePeer(it, p.s("name") ?: it, p.b("typing"), p["caret"].arr()?.firstOrNull()?.let { c -> (c as? JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() } ?: 0) } }
        }.orEmpty())
        val cNow = host.get(); val b2 = base
        val dirty = b2 == null || cNow.body != b2.body || cNow.title != b2.title
        st(if (dirty) "Editing\u2026" else "Saved for everyone")
        if (again || (dirty && clock() - typingAt > 300)) { again = false; later(if (dirty) 120 else 60); return }
        later(if (dirty) 350 else if (visible) 1200 else 5000)
    }
}
