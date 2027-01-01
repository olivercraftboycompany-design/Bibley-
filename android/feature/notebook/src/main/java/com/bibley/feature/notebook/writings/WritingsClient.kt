package com.bibley.feature.notebook.writings

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.notebook.data.enc
import com.bibley.feature.notebook.data.int
import com.bibley.feature.notebook.data.long
import com.bibley.feature.notebook.data.obj
import com.bibley.feature.notebook.data.p
import com.bibley.feature.notebook.data.str
import com.bibley.feature.notebook.data.truthy
import com.bibley.feature.notebook.data.with
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.IOException
import java.net.URLEncoder

/** One HTTP answer, error bodies included (the Worker explains every refusal in JSON: {ok:false, error}). */
class WReply(val status: Int, val body: String)

/** Writings' HTTP. A 4xx/5xx comes back with its body; only "nothing answered" throws an IOException. Platform impl in WritingsHttpJvm. */
fun interface WritingsHttp {
    suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): WReply
}

/** The web's error kinds (bibley-writings.js mkErr/rawCall). */
enum class WKind { SIGNED_OUT, OFFLINE, CONFLICT, LIMIT, NOT_FOUND, NOT_READY, FORBIDDEN, BAD, SERVER }

class WritingsError(val kind: WKind, val status: Int, message: String, val data: JsonObject? = null) : Exception(message) {
    /** The web's errText(). */
    val text: String get() = when (kind) {
        WKind.OFFLINE -> "You're offline. Writings needs a connection."
        WKind.SIGNED_OUT -> "Your sign-in has ended. Sign in again to use Writings."
        WKind.LIMIT -> if (!message.isNullOrEmpty() && !message!!.startsWith("Server error")) message!! else "That's a lot at once. Try again in a little while."
        else -> message ?: "Something went wrong"
    }
}

data class WUser(val username: String, val displayName: String?) {
    val name: String get() = displayName?.takeIf { it.isNotBlank() } ?: username.ifEmpty { "Someone" }
    val initial: String get() = (name.trim().firstOrNull() ?: '?').uppercase()
    companion object {
        fun of(e: JsonElement?): WUser? = (e as? JsonObject)?.let { WUser(it.str("username") ?: "", it.str("display_name")) }
    }
}

data class WComment(val id: String, val body: String, val author: WUser?, val createdAt: Long, val canDelete: Boolean)

/** One writing as the Worker sends it; [raw] keeps every field (version, flags…) for the next PATCH. */
data class Writing(
    val id: String, val title: String, val body: String, val excerpt: String, val author: WUser?, val updatedBy: WUser?,
    val createdAt: Long, val updatedAt: Long, val version: Long?, val canEdit: Boolean, val isAuthor: Boolean,
    val commentCount: Int, val comments: List<WComment>, val editors: List<WUser>, val raw: JsonObject,
) {
    companion object {
        fun of(o: JsonObject): Writing {
            val coms = (o["comments"] as? JsonArray)?.mapNotNull { e ->
                val c = e as? JsonObject ?: return@mapNotNull null
                WComment(c.str("id") ?: (c["id"] as? JsonPrimitive)?.content ?: "", c.str("body") ?: "", WUser.of(c["author"]), c.long("created_at") ?: 0, c.truthy("can_delete"))
            } ?: emptyList()
            return Writing(
                id = o.str("id") ?: (o["id"] as? JsonPrimitive)?.content ?: "", title = o.str("title") ?: "", body = o.str("body") ?: "",
                excerpt = o.str("excerpt") ?: (o.str("body") ?: "").take(240), author = WUser.of(o["author"]), updatedBy = WUser.of(o["updated_by"]),
                createdAt = o.long("created_at") ?: 0, updatedAt = o.long("updated_at") ?: o.long("created_at") ?: 0, version = o.long("version"),
                canEdit = o.truthy("can_edit"), isAuthor = o.truthy("is_author"),
                commentCount = o.int("comment_count") ?: coms.size, comments = coms,
                editors = (o["editors"] as? JsonArray)?.mapNotNull { WUser.of(it) } ?: emptyList(), raw = o,
            )
        }
    }
}

data class WPage(val items: List<Writing>, val nextBefore: String?)

/** Account record the web keeps in bibley_account_v1: {token, user:{username, display_name}, srv}. */
data class WAccount(val token: String, val user: WUser, val srv: String?)

/**
 * The Writings API (bibley-api.js + bibley-writings.js rawCall/api/probe), pure Kotlin. The base follows the web's
 * BibleyServer.base(account): the Cloudflare Worker for accounts on the new server (srv "cf"), else the old host.
 */
class WritingsClient(private val http: WritingsHttp, private val kv: KvStore) {
    /** null = unknown, true = the server has Writings, false = it answered 404/405/501 ("almost ready"). */
    @Volatile var ready: Boolean? = null

    suspend fun account(): WAccount? {
        val o = obj(kv.get(WebKeys.ACCOUNT))
        val token = o.str("token")?.takeIf { it.isNotBlank() } ?: return null
        val user = WUser.of(o["user"]) ?: return null
        return WAccount(token, user, o.str("srv"))
    }

    private fun base(a: WAccount) = if (a.srv == "cf") NEW_BASE else OLD_BASE

    private suspend fun raw(method: String, path: String, body: JsonElement? = null): JsonObject {
        val a = account() ?: throw WritingsError(WKind.SIGNED_OUT, 401, "Sign in to use Writings")
        val r = try {
            http.send(method, base(a) + path, body?.enc(), mapOf("Authorization" to "Bearer " + a.token))
        } catch (e: IOException) {
            throw WritingsError(WKind.OFFLINE, 0, "You're offline. Writings needs a connection.")
        }
        val j = runCatching { BibleyJson.parseToJsonElement(r.body) as? JsonObject }.getOrNull()
        val okFlag = (j?.get("ok") as? JsonPrimitive)?.content
        if (r.status in 200..299 && j != null && okFlag != "false") return j
        val msg = j?.str("error") ?: "Server error ${r.status}"
        val kind = when (r.status) {
            401 -> WKind.SIGNED_OUT; 409 -> WKind.CONFLICT; 429 -> WKind.LIMIT
            404, 405, 501 -> WKind.NOT_FOUND; 403 -> WKind.FORBIDDEN; 400 -> WKind.BAD; else -> WKind.SERVER
        }
        throw WritingsError(kind, r.status, if (kind == WKind.LIMIT && j?.str("error") == null) "Too many posts for now. Try again in a little while." else msg, j)
    }

    suspend fun probe(): Boolean? {
        try { raw("GET", "/api/writings?scope=mine&limit=1"); ready = true }
        catch (e: WritingsError) { if (e.kind == WKind.NOT_FOUND) ready = false else throw e }
        return ready
    }

    /** The web's api(go, list): a 404 on a list call (or on any call once the server is known not ready) means "almost ready". */
    private suspend fun api(method: String, path: String, body: JsonElement? = null, list: Boolean = false): JsonObject {
        try { val j = raw(method, path, body); ready = true; return j }
        catch (e: WritingsError) {
            if (e.kind == WKind.NOT_FOUND) {
                val notReady = when {
                    list -> { ready = false; true }
                    ready == false -> true
                    ready == null -> runCatching { probe() == false }.getOrDefault(false)
                    else -> false
                }
                if (notReady) throw WritingsError(WKind.NOT_READY, e.status, e.message ?: "", e.data)
            }
            throw e
        }
    }

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")
    private fun pickW(j: JsonObject): Writing? = ((j["writing"] ?: j["item"]) as? JsonObject ?: j.takeIf { it["id"] != null })?.let { Writing.of(it) }

    suspend fun list(scope: String, q: String, before: String?, limit: Int = PAGE): WPage {
        val qs = "scope=" + enc(scope) + (if (q.isNotEmpty()) "&q=" + enc(q) else "") + (if (before != null) "&before=" + enc(before) else "") + "&limit=" + limit
        val j = api("GET", "/api/writings?$qs", list = true)
        val items = ((j["items"] ?: j["writings"] ?: j["results"]) as? JsonArray)?.mapNotNull { (it as? JsonObject)?.let(Writing::of) } ?: emptyList()
        val nb = j["next_before"]?.let { (it as? JsonPrimitive)?.takeIf { p -> p.content != "null" }?.content }
        return WPage(items, nb)
    }

    suspend fun get(id: String): Writing = pickW(api("GET", "/api/writings/" + enc(id))) ?: throw WritingsError(WKind.SERVER, 0, "The server sent an empty writing")

    suspend fun create(title: String, body: String): Writing? =
        pickW(api("POST", "/api/writings", JsonObject(mapOf("title" to p(title), "body" to p(body))), list = true))

    suspend fun save(id: String, title: String, body: String, version: Long?): Writing? = pickW(api("PATCH", "/api/writings/" + enc(id),
        JsonObject(buildMap { put("title", p(title)); put("body", p(body)); version?.let { put("version", p(it)) } })))

    suspend fun delete(id: String) { api("DELETE", "/api/writings/" + enc(id)) }

    suspend fun addComment(id: String, body: String): JsonObject? {
        val j = api("POST", "/api/writings/" + enc(id) + "/comments", JsonObject(mapOf("body" to p(body))))
        return (j["comment"] as? JsonObject) ?: j.takeIf { it["id"] != null }
    }

    suspend fun deleteComment(id: String, commentId: String) { api("DELETE", "/api/writings/" + enc(id) + "/comments/" + enc(commentId)) }

    suspend fun lookupUser(username: String): WUser {
        val j = api("GET", "/api/users/lookup?username=" + enc(username))
        return WUser.of(j["user"] ?: j) ?: WUser(username, null)
    }

    suspend fun addEditor(id: String, username: String): List<WUser>? =
        (api("POST", "/api/writings/" + enc(id) + "/editors", JsonObject(mapOf("username" to p(username))))["editors"] as? JsonArray)?.mapNotNull { WUser.of(it) }

    suspend fun removeEditor(id: String, username: String): List<WUser>? =
        (api("DELETE", "/api/writings/" + enc(id) + "/editors/" + enc(username))["editors"] as? JsonArray)?.mapNotNull { WUser.of(it) }

    // ---- bibley_writings_posts_v1: which note was posted as which writing, per user -----------------------------

    /** {noteId: {id, user, at, v, first}} for the signed-in user only (the web's postedFor). */
    suspend fun postedFor(noteId: String): PostRecord? {
        val u = account()?.user?.username ?: return null
        val r = obj(kv.get(POSTS_KEY))[noteId] as? JsonObject ?: return null
        val wid = r.str("id") ?: return null
        return if (r.str("user") == u) PostRecord(wid, r.long("v")) else null
    }

    /** Note ids the signed-in user posted as writing [wid]. */
    suspend fun notesFor(wid: String): List<String> {
        val u = account()?.user?.username ?: return emptyList()
        return obj(kv.get(POSTS_KEY)).entries.filter { (_, v) -> (v as? JsonObject)?.let { it.str("id") == wid && it.str("user") == u } == true }.map { it.key }
    }

    suspend fun mapPut(noteId: String, w: Writing, now: Long) {
        val m = obj(kv.get(POSTS_KEY))
        val was = m[noteId] as? JsonObject
        val first = if (was?.str("id") == w.id) was.long("first") ?: was.long("at") ?: now else now
        val rec = JsonObject(mapOf("id" to p(w.id), "user" to p(account()?.user?.username ?: ""), "at" to p(now), "v" to p(w.version ?: 1), "first" to p(first)))
        kv.put(POSTS_KEY, m.with(noteId to rec).enc())
    }

    suspend fun mapDropWriting(wid: String) {
        val m = obj(kv.get(POSTS_KEY))
        val keep = m.filterValues { (it as? JsonObject)?.str("id") != wid }
        if (keep.size != m.size) kv.put(POSTS_KEY, JsonObject(keep).enc())
    }

    data class PostRecord(val id: String, val version: Long?)

    companion object {
        const val NEW_BASE = "https://bibley-api.bibley.workers.dev"
        const val OLD_BASE = "https://bibley.sites.tab.bot"
        const val POSTS_KEY = "bibley_writings_posts_v1"
        const val PAGE = 20
        const val MAX_BODY = 100 * 1024
        const val MAX_TITLE = 200
        const val MAX_COMMENT = 4000

        /** The web's validate(title, body) before posting. */
        fun validate(title: String, body: String): String? = when {
            title.isBlank() -> "Give this note a title first."
            title.trim().length > MAX_TITLE -> "Titles can be up to $MAX_TITLE characters"
            body.isBlank() -> "Write something first"
            body.toByteArray(Charsets.UTF_8).size > MAX_BODY -> "This is too long to post (100 KB max). Try splitting it into parts."
            else -> null
        }

        /** The web's plain() for writings (cards, copy): Markdown marks removed. */
        fun plain(md: String): String = md
            .replace(Regex("</?(?:u|color|size|hl|font)(?::[a-z]+)?>"), "").replace(Regex("(?m)^\\s*```.*$"), "")
            .replace(Regex("\\*\\*([^*\\n]+?)\\*\\*"), "$1").replace(Regex("(^|[^*\\w])\\*([^*\\n]+?)\\*(?!\\w)"), "$1$2").replace(Regex("(^|[^\\w])_([^_\\n]+?)_(?!\\w)"), "$1$2")
            .replace(Regex("(?m)^#{1,3}\\s+"), "").replace(Regex("(?m)^\\s*>\\s?\\[!(\\w+)\\]\\s*"), "").replace(Regex("(?m)^\\s*>\\s?"), "")
            .replace(Regex("(?m)^\\s*(-{3,}|\\*{3,}|_{3,})\\s*$"), "").replace(Regex("(?m)^\\s*[-*]\\s\\[[ xX]\\]\\s?"), "").replace(Regex("(?m)^\\s*[-*\\u2022]\\s+"), "").replace(Regex("(?m)^\\s*\\d+[.)]\\s+"), "")

        /** A note's title for posting (the web's noteTitle): its title, else its first line. */
        fun noteTitle(title: String, body: String): String {
            val t = title.trim()
            if (t.isNotEmpty()) return t.take(MAX_TITLE)
            return plain(body).split("\n").map { it.trim() }.firstOrNull { it.isNotEmpty() }?.take(80) ?: ""
        }

        /** The web's fmtDate for writings: "just now", "5m ago", "3h ago", "2d ago", then "Mar 4" / "Mar 4, 2024". */
        fun ago(t: Long, now: Long): String {
            if (t <= 0) return ""
            val s = (now - t) / 1000
            if (s < 60) return "just now"
            if (s < 3600) return "${s / 60}m ago"
            if (s < 86400) return "${s / 3600}h ago"
            if (s < 7 * 86400) return "${s / 86400}d ago"
            val d = java.util.Calendar.getInstance().apply { timeInMillis = t }
            val n = java.util.Calendar.getInstance().apply { timeInMillis = now }
            val month = java.text.SimpleDateFormat("MMM", java.util.Locale.getDefault()).format(java.util.Date(t))
            return "$month ${d.get(java.util.Calendar.DAY_OF_MONTH)}" + if (d.get(java.util.Calendar.YEAR) == n.get(java.util.Calendar.YEAR)) "" else ", ${d.get(java.util.Calendar.YEAR)}"
        }
    }
}

