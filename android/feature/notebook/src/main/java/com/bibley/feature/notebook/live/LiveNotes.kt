package com.bibley.feature.notebook.live

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.notebook.data.Collab
import com.bibley.feature.notebook.data.enc
import com.bibley.feature.notebook.data.int
import com.bibley.feature.notebook.data.long
import com.bibley.feature.notebook.data.obj
import com.bibley.feature.notebook.data.p
import com.bibley.feature.notebook.data.str
import com.bibley.feature.notebook.data.truthy
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsHttp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.IOException
import java.net.URLEncoder

/** A Fellowship error (the web's fsErr): [status] 0 = offline, 401 = signed out, 403/404 = not shared with you any more. */
class FsError(message: String, val status: Int) : Exception(message)

data class FsUser(val username: String, val name: String)
data class FsShared(val id: String, val title: String, val body: String, val version: Long, val updated: Long, val preview: String, val collaborators: List<FsUser>)
data class LivePeer(val username: String, val name: String, val caret: Int, val typing: Boolean)
data class LiveReply(val saved: Boolean, val version: Long?, val note: FsShared?, val peers: List<LivePeer>)

/**
 * Fellowship's shared notes (bibley-api.js fellowship: getNotes, getNote, createNote, shareNote, liveNote, shareTargets):
 * the Worker's /api/fs/... with the account token from bibley_account_v1 (new server accounts only, like the web).
 */
class FellowshipNotes(private val http: WritingsHttp, private val kv: KvStore) {

    /** The web's fsOn(): a signed-in account on the new server. */
    suspend fun hasAccount(): Boolean { val o = obj(kv.get(WebKeys.ACCOUNT)); return !o.str("token").isNullOrBlank() && o["user"] is JsonObject && o.str("srv") == "cf" }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    private suspend fun call(method: String, path: String, body: JsonElement? = null): JsonObject {
        val o = obj(kv.get(WebKeys.ACCOUNT))
        val token = o.str("token")?.takeIf { it.isNotBlank() } ?: throw FsError("Choose a username to use Fellowship.", 401)
        if (o.str("srv") != "cf") throw FsError("Your Bibley account is still moving to the new server. Open Settings, Account and Cloud Sync, then come back.", 401)
        val r = try { http.send(method, WritingsClient.NEW_BASE + "/api/fs" + path, body?.enc(), mapOf("Authorization" to "Bearer $token")) }
        catch (e: IOException) { throw FsError("You're offline. Fellowship needs a connection.", 0) }
        val j = runCatching { BibleyJson.parseToJsonElement(r.body) as? JsonObject }.getOrNull()
        if (r.status in 200..299 && j != null && (j["ok"] as? JsonPrimitive)?.content != "false") return j
        throw FsError(j?.str("error") ?: "Server error ${r.status}", r.status)
    }

    private fun user(e: JsonElement?): FsUser? = (e as? JsonObject)?.let { u ->
        val un = u.str("username") ?: return null
        FsUser(un, u.str("display_name")?.takeIf { it.isNotBlank() } ?: u.str("name")?.takeIf { it.isNotBlank() } ?: un)
    }

    private fun shared(o: JsonObject): FsShared = FsShared(
        o.str("id") ?: (o["id"] as? JsonPrimitive)?.content ?: "", o.str("title") ?: "", o.str("body") ?: "", o.long("version") ?: 0,
        o.long("updated") ?: o.long("updated_at") ?: 0, o.str("preview") ?: "", (o["collaborators"] as? JsonArray)?.mapNotNull { user(it) } ?: emptyList(),
    )

    suspend fun notes(): List<FsShared> = ((call("GET", "/notes")["notes"] as? JsonArray) ?: JsonArray(emptyList())).mapNotNull { (it as? JsonObject)?.let(::shared) }
    suspend fun note(id: String): FsShared = call("GET", "/notes/" + enc(id)).let { j -> shared((j["note"] as? JsonObject) ?: j) }
    suspend fun create(title: String, body: String, members: List<String>): FsShared =
        call("POST", "/notes", JsonObject(mapOf("title" to p(title), "body" to p(body), "members" to JsonArray(members.map { p(it) })))).let { j -> shared((j["note"] as? JsonObject) ?: j) }
    suspend fun share(id: String, usernames: List<String>) { call("POST", "/notes/" + enc(id) + "/share", JsonObject(mapOf("usernames" to JsonArray(usernames.map { p(it) })))) }
    suspend fun friends(): List<FsUser> = ((call("GET", "/share-targets")["friends"] as? JsonArray) ?: JsonArray(emptyList())).mapNotNull { user(it) }

    /** One live round trip (the Worker's compare-and-set on versions, with presence). */
    suspend fun live(id: String, req: JsonObject): LiveReply {
        val j = call("POST", "/notes/" + enc(id) + "/live", req)
        val peers = (j["peers"] as? JsonArray)?.mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            val un = o.str("username") ?: return@mapNotNull null
            LivePeer(un, o.str("name") ?: o.str("display_name") ?: un, ((o["caret"] as? JsonArray)?.firstOrNull() as? JsonPrimitive)?.content?.toDoubleOrNull()?.toInt() ?: 0, o.truthy("typing"))
        } ?: emptyList()
        return LiveReply(j.truthy("saved"), j.long("version"), (j["note"] as? JsonObject)?.let(::shared), peers)
    }
}

/** Text of a live note. */
data class LiveText(val title: String, val body: String)
data class LiveBase(val version: Long, val title: String, val body: String)

/**
 * The web's LiveDoc (bibley-collab.js live()), as a coroutine loop: it sends local edits against the last synced version,
 * merges what others wrote (Collab.merge3), reports peers and a status line, and backs off when offline.
 */
class LiveDoc(
    private val api: FellowshipNotes,
    val id: String,
    private val scope: CoroutineScope,
    private val get: () -> LiveText,
    private val caret: () -> Pair<Int, Int>,
    private val set: (LiveText, (Int) -> Int) -> Unit,
    private val onBase: (LiveBase?) -> Unit,
    private val onPeers: (List<LivePeer>) -> Unit,
    private val onStatus: (String, String) -> Unit,
    private val onGone: () -> Unit,
    private val clock: () -> Long = System::currentTimeMillis,
    private val visible: () -> Boolean = { true },
) {
    var base: LiveBase? = null; private set
    var stopped = false; private set
    private var job: Job? = null
    private var typingAt = 0L
    private var again = false
    private var fails = 0
    private var status = ""
    private var wake: Job? = null

    private fun st(t: String, k: String = "") { if (status != t) { status = t; onStatus(t, k) } }

    /** [first] is the last version this device synced; without it the device's text is the base, so the Worker's text wins. */
    fun start(first: LiveBase?): LiveDoc {
        val c = get()
        base = first ?: LiveBase(0, c.title, c.body)
        schedule(0)
        return this
    }

    private fun schedule(ms: Long) {
        if (stopped) return
        job?.cancel()
        job = scope.launch { if (ms > 0) delay(ms); tick() }
    }

    /** Call on every keystroke (the web's input()). */
    fun input() { typingAt = clock(); if (!stopped) schedule(350) }
    fun now() = schedule(0)

    private suspend fun tick() {
        if (stopped) return
        val now = get(); val b = base
        val changed = b != null && (now.body != b.body || now.title != b.title)
        val c = caret()
        val req = buildMap<String, JsonElement> {
            put("v", p(b?.version ?: 0)); put("caret", JsonArray(listOf(p(c.first), p(c.second)))); put("typing", p(clock() - typingAt < 2500))
            if (changed) { put("base", p(b!!.version)); put("body", p(now.body)); put("title", p(now.title)) }
        }
        if (changed) st("Saving for everyone\u2026", "saving")
        val r = try { api.live(id, JsonObject(req)).also { fails = 0 } } catch (e: FsError) {
            fails++
            if (e.status == 404 || e.status == 403) { st("This note is no longer shared with you.", "gone"); stopped = true; onGone(); return }
            st(if (e.status == 429) "Slowing down\u2026" else "Offline \u00b7 your edits are kept and sent when you're back", "err")
            schedule(minOf(20_000L, (1500 * Math.pow(2.0, fails.toDouble())).toLong())); return
        }
        if (stopped) return
        if (r.saved && changed) { base = LiveBase(r.version ?: b!!.version, now.title, now.body); onBase(base) }
        val theirs = r.note
        if (theirs != null) {
            val cur = get(); val bs = base ?: LiveBase(theirs.version, theirs.title, theirs.body)
            val body = Collab.merge3(bs.body, cur.body, theirs.body)
            val title = if (cur.title != bs.title && cur.title != theirs.title) cur.title else theirs.title
            base = LiveBase(theirs.version, theirs.title, theirs.body); onBase(base)
            if (body != cur.body || title != cur.title) set(LiveText(title, body)) { pos -> Collab.mapPos(cur.body, body, pos) }
            if (body != theirs.body || title != theirs.title) again = true
        }
        onPeers(r.peers)
        val c2 = get(); val b2 = base
        val dirty = b2 == null || c2.body != b2.body || c2.title != b2.title
        st(if (dirty) "Editing\u2026" else "Saved for everyone", if (dirty) "editing" else "ok")
        if (again || (dirty && clock() - typingAt > 300)) { again = false; schedule(if (dirty) 120 else 60); return }
        schedule(if (dirty) 350 else if (visible()) 1200 else 5000)
    }

    /** Leaves the note (the web's stop()): sends the last edit, if any, with leave=true. */
    fun stop(finalScope: CoroutineScope) {
        if (stopped) return
        stopped = true; job?.cancel()
        val n = get(); val b = base
        val req = if (b != null && (n.body != b.body || n.title != b.title))
            JsonObject(mapOf("v" to p(b.version), "base" to p(b.version), "body" to p(n.body), "title" to p(n.title), "leave" to p(true)))
        else JsonObject(mapOf("v" to p(b?.version ?: 0), "leave" to p(true)))
        finalScope.launch { runCatching { api.live(id, req) } }
    }
}
