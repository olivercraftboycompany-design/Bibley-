package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.network.BibleyApi
import com.bibley.core.network.Http
import com.bibley.core.network.HttpException
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.IOException
import java.net.URLEncoder

/**
 * A Fellowship call that failed. [signedOut]: the session ended (401) or there is no account; [offline]: no connection.
 * [data]: the Worker's JSON answer when it sent one (e.g. the newer note on a 409), like the web's err.data.
 */
class FsError(
    message: String, val status: Int = 0, val signedOut: Boolean = false, val offline: Boolean = false, val moving: Boolean = false,
    val data: JsonObject? = null,
) : Exception(message)

/** An answer with its status and body, so the Worker's own error text ("That username is taken.") reaches the person. */
data class FsResponse(val code: Int, val text: String)

/** Optional richer transport: an [Http] that also implements this gives the body of a non-2xx answer (the web's r.json()). */
interface FsRawHttp {
    suspend fun exchange(method: String, url: String, body: String?, headers: Map<String, String>): FsResponse
}

/** Where a message lives: a direct chat, or a server channel (the web's `where`). */
data class Where(val chat: String? = null, val community: String? = null, val channel: String? = null)

/**
 * The Fellowship REST API on the bibley-api Worker (/api/fs/...), the same endpoints and bodies as the web's
 * bibley-api.js `fellowship` object. The session token comes from the web's own account record, so one sign-in
 * covers web and native.
 */
class FsApi(private val http: Http, private val kv: KvStore, val base: String = BibleyApi.BASE) {
    suspend fun account(): FsAccount? = FsAccount.of(kv.get(WebKeys.ACCOUNT))

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    suspend fun call(method: String, path: String, body: JsonElement? = null, anon: Boolean = false): JsonObject {
        val a = if (anon) null else account() ?: throw FsError("Choose a username to use Fellowship.", 401, signedOut = true)
        if (a != null && !a.onNewServer) throw FsError("Your Bibley account is still moving to the new server. Open Settings, Account and Cloud Sync, then come back.", 401, signedOut = true, moving = true)
        val headers = if (a != null) mapOf("Authorization" to "Bearer ${a.token}") else emptyMap()
        val url = "$base/api/fs$path"
        val raw = http as? FsRawHttp
        if (raw != null) {
            val r = try { raw.exchange(method, url, body?.text(), headers) } catch (e: IOException) { throw FsError("You're offline. Fellowship needs a connection.", 0, offline = true) }
            val j = runCatching { BibleyJson.parseToJsonElement(r.text) }.getOrNull().obj()
            if (r.code in 200..299 && j != null && (j["ok"] as? JsonPrimitive)?.content != "false") { learn(j); return j }
            throw FsError(j?.s("error") ?: "Server error ${r.code}", r.code, signedOut = r.code == 401, data = j)
        }
        val text = try {
            http.send(method, url, body?.text(), headers)
        } catch (e: HttpException) {
            throw FsError(if (e.code == 401) "Your Bibley sign-in has ended." else "Server error ${e.code}", e.code, signedOut = e.code == 401)
        } catch (e: IOException) {
            throw FsError("You're offline. Fellowship needs a connection.", 0, offline = true)
        }
        val j = runCatching { BibleyJson.parseToJsonElement(text) }.getOrNull().obj()
        if (j == null || (j["ok"] as? JsonPrimitive)?.content == "false") throw FsError(j?.s("error") ?: "Something went wrong.", data = j)
        learn(j)
        return j
    }

    /** Every answer teaches each person's picture (bibley-avatars.js learn), kept in bibley_avatars_v1 like the web. */
    private suspend fun learn(j: JsonObject) {
        AvatarBook.load(kv)
        if (AvatarBook.learn(j)) AvatarBook.saveIfDirty(kv)
    }

    private fun qs(q: Map<String, Any?>) = q.filter { it.value != null && it.value.toString().isNotEmpty() }
        .entries.joinToString("&") { enc(it.key) + "=" + enc(it.value.toString()) }.let { if (it.isEmpty()) "" else "?$it" }

    suspend fun get(path: String, q: Map<String, Any?> = emptyMap()) = call("GET", path + qs(q))
    suspend fun post(path: String, body: JsonElement = JsonObject(emptyMap())) = call("POST", path, body)
    suspend fun patch(path: String, body: JsonElement = JsonObject(emptyMap())) = call("PATCH", path, body)
    suspend fun put(path: String) = call("PUT", path, null)
    suspend fun delete(path: String) = call("DELETE", path, null)

    /** Everything Fellowship shows first, in one round trip; an older Worker without /bootstrap gets it from the old endpoints. */
    suspend fun bootstrap(): JsonObject = try {
        get("/bootstrap")
    } catch (e: FsError) {
        if (e.status != 404 && e.status != 405) throw e
        val me = get("/me"); val chats = get("/chats"); val fr = get("/friends"); val coms = get("/communities"); val notes = get("/notes")
        JsonObject(mapOf(
            "ok" to JsonPrimitive(true), "legacy" to JsonPrimitive(true), "user" to (me["user"] ?: JsonNull), "profile" to (me["profile"] ?: JsonNull),
            "chats" to (chats["chats"] ?: JsonArray(emptyList())),
            "friends" to JsonObject(mapOf("friends" to (fr["friends"] ?: JsonArray(emptyList())), "requests" to (fr["requests"] ?: JsonArray(emptyList())), "blocked" to (fr["blocked"] ?: JsonArray(emptyList())))),
            "communities" to JsonArray(coms["communities"].arr()?.filter { it.obj()?.b("joined") == true }.orEmpty()),
            "notes" to (notes["notes"] ?: JsonArray(emptyList())),
        ))
    }

    // ---- account (the web's fsCreateAccount / session / profile) ----

    /** POST /account with no token: makes the Fellowship account and its session ({token, user}). */
    suspend fun createAccount(username: String, name: String): JsonObject =
        call("POST", "/account", buildJsonObject { put("username", username.removePrefix("@").trim()); put("display_name", name.trim()) }, anon = true)
    suspend fun me() = get("/me")
    suspend fun saveProfile(patch: JsonObject): JsonObject? = patch("/me", patch)["profile"].obj()
    suspend fun importFriends(force: Boolean = false) = post("/friends/import", buildJsonObject { put("force", force) })

    // ---- chats and servers ----

    suspend fun chats(): JsonElement = get("/chats")["chats"] ?: JsonArray(emptyList())
    suspend fun communities(): JsonElement = JsonArray(get("/communities")["communities"].arr()?.filter { it.obj()?.b("joined") == true }.orEmpty())
    suspend fun chat(id: String, after: Long? = null) = get("/chats/${enc(id)}", mapOf("after" to after))
    suspend fun community(id: String) = get("/communities/${enc(id)}")
    suspend fun channel(community: String, channel: String, after: Long? = null) = get("/communities/${enc(community)}/channels/${enc(channel)}", mapOf("after" to after))
    suspend fun openDirectChat(username: String): JsonObject = post("/chats/direct", buildJsonObject { put("username", username) })

    /** The web's fsMsgBody: text, verse, and a reply (with whether it pings the person replied to). */
    private fun msgBody(text: String, replyTo: String? = null, replyPing: Boolean = true) = JsonObject(buildMap {
        put("text", JsonPrimitive(text)); put("verse", JsonNull)
        if (replyTo != null) { put("replyTo", JsonPrimitive(replyTo)); put("replyPing", JsonPrimitive(replyPing)) }
    })
    suspend fun sendMessage(chat: String, text: String, replyTo: String? = null, replyPing: Boolean = true): JsonObject? =
        post("/chats/${enc(chat)}/messages", msgBody(text, replyTo, replyPing))["message"].obj()
    suspend fun postToChannel(community: String, channel: String, text: String, replyTo: String? = null, replyPing: Boolean = true): JsonObject? =
        post("/communities/${enc(community)}/channels/${enc(channel)}/messages", msgBody(text, replyTo, replyPing))["message"].obj()

    suspend fun markChatRead(chat: String, n: Long) { if (n > 0) post("/chats/${enc(chat)}/read", JsonObject(mapOf("n" to JsonPrimitive(n)))) }
    suspend fun markChannelRead(community: String, channel: String, n: Long) {
        if (n > 0) post("/communities/${enc(community)}/channels/${enc(channel)}/read", JsonObject(mapOf("n" to JsonPrimitive(n))))
    }

    // ---- message actions (Fellowship v2, 2026-12-28): where = chat or community + channel; DELETE routes carry no body ----

    private fun msgPath(w: Where, id: String) =
        (if (w.chat != null) "/chats/${enc(w.chat)}" else "/communities/${enc(w.community.orEmpty())}/channels/${enc(w.channel.orEmpty())}") + "/message/${enc(id)}"
    suspend fun editMessage(w: Where, id: String, text: String): JsonObject? = patch(msgPath(w, id), buildJsonObject { put("text", text) })["message"].obj()
    suspend fun deleteMessage(w: Where, id: String) = delete(msgPath(w, id))
    suspend fun react(w: Where, id: String, emoji: String, on: Boolean): JsonObject =
        if (!on) delete(msgPath(w, id) + "/reactions/" + enc(emoji)) else put(msgPath(w, id) + "/reactions/" + enc(emoji))
    suspend fun reactions(w: Where, id: String) = get(msgPath(w, id) + "/reactions")
    suspend fun report(body: JsonObject) = post("/reports", body)
    suspend fun mentions() = get("/mentions")

    // ---- friends ----

    suspend fun friends() = get("/friends")
    suspend fun searchUsers(q: String): JsonArray = get("/users/search", mapOf("q" to q.trim()))["users"].arr() ?: JsonArray(emptyList())
    suspend fun sendFriendRequest(username: String) = post("/friends/requests", buildJsonObject { put("username", username.removePrefix("@")) })
    suspend fun acceptFriendRequest(id: String) = post("/friends/requests/${enc(id)}/accept")
    suspend fun declineFriendRequest(id: String) = post("/friends/requests/${enc(id)}/decline")
    suspend fun cancelFriendRequest(id: String) = delete("/friends/requests/${enc(id)}")
    suspend fun removeFriend(username: String) = delete("/friends/${enc(username)}")
    suspend fun blockUser(username: String) = post("/friends/${enc(username)}/block")
    suspend fun unblockUser(username: String) = post("/friends/${enc(username)}/unblock")

    // ---- servers: discover, join, invites, settings, members, roles, bans ----

    suspend fun publicCommunities(q: String?): JsonArray = try {
        get("/communities/public", mapOf("q" to q))["communities"].arr() ?: JsonArray(emptyList())
    } catch (e: FsError) {
        if (e.status != 404 && e.status != 405) throw e
        JsonArray(get("/communities", mapOf("q" to q))["communities"].arr()?.filter { it.obj()?.b("joined") != true }.orEmpty())
    }
    suspend fun createCommunity(name: String, about: String, visibility: String) =
        post("/communities", buildJsonObject { put("name", name); put("about", about); put("visibility", visibility) })
    suspend fun updateCommunity(id: String, patch: JsonObject) = patch("/communities/${enc(id)}", patch)
    suspend fun deleteCommunity(id: String) = delete("/communities/${enc(id)}")
    suspend fun addChannel(id: String, name: String, topic: String) = post("/communities/${enc(id)}/channels", buildJsonObject { put("name", name); put("topic", topic) })
    suspend fun joinCommunity(id: String) = post("/communities/${enc(id)}/join")
    suspend fun leaveCommunity(id: String) = post("/communities/${enc(id)}/leave")
    suspend fun createInvite(id: String, fresh: Boolean = false, expiresHours: Int = 0, maxUses: Int = 0) = post("/communities/${enc(id)}/invites",
        if (!fresh) JsonObject(emptyMap()) else buildJsonObject { put("fresh", true); put("expiresHours", expiresHours); put("maxUses", maxUses) })
    suspend fun invites(id: String): JsonArray = get("/communities/${enc(id)}/invites")["invites"].arr() ?: JsonArray(emptyList())
    suspend fun invite(code: String) = get("/invites/${enc(inviteCode(code))}")
    suspend fun joinByInvite(code: String) = post("/invites/${enc(inviteCode(code))}/join")
    suspend fun revokeInvite(code: String) = delete("/invites/${enc(inviteCode(code))}")
    suspend fun members(id: String) = get("/communities/${enc(id)}/members")
    suspend fun roles(id: String) = get("/communities/${enc(id)}/roles")
    suspend fun createRole(id: String, body: JsonObject) = post("/communities/${enc(id)}/roles", body)
    suspend fun updateRole(id: String, roleId: String, body: JsonObject) = patch("/communities/${enc(id)}/roles/${enc(roleId)}", body)
    suspend fun deleteRole(id: String, roleId: String) = delete("/communities/${enc(id)}/roles/${enc(roleId)}")
    suspend fun setMemberPerms(id: String, perms: List<String>) = patch("/communities/${enc(id)}/roles/member", JsonObject(mapOf("perms" to JsonArray(perms.map(::JsonPrimitive)))))
    suspend fun setMemberRole(id: String, username: String, role: String) = patch("/communities/${enc(id)}/members/${enc(username)}", buildJsonObject { put("role", role) })
    suspend fun giveRole(id: String, username: String, roleId: String, on: Boolean) =
        call(if (on) "PUT" else "DELETE", "/communities/${enc(id)}/members/${enc(username)}/roles/${enc(roleId)}")
    suspend fun kickMember(id: String, username: String) = post("/communities/${enc(id)}/members/${enc(username)}/kick")
    suspend fun banMember(id: String, username: String, reason: String) = post("/communities/${enc(id)}/members/${enc(username)}/ban", buildJsonObject { put("reason", reason) })
    suspend fun bans(id: String): JsonArray = get("/communities/${enc(id)}/bans")["bans"].arr() ?: JsonArray(emptyList())
    suspend fun unban(id: String, username: String) = delete("/communities/${enc(id)}/bans/${enc(username)}")

    // ---- shared notes ----

    suspend fun notes(): JsonElement = get("/notes")["notes"] ?: JsonArray(emptyList())
    suspend fun note(id: String) = get("/notes/${enc(id)}")
    suspend fun saveNote(id: String, title: String, body: String, version: Long) =
        patch("/notes/${enc(id)}", buildJsonObject { put("title", title); put("body", body); put("version", version) })
    suspend fun createNote(title: String, members: List<String>, chatId: String?) = post("/notes", JsonObject(mapOf(
        "title" to JsonPrimitive(title), "members" to JsonArray(members.map(::JsonPrimitive)), "chatId" to (chatId?.let(::JsonPrimitive) ?: JsonNull))))
    suspend fun noteForChat(chatId: String) = post("/notes/for-chat", buildJsonObject { put("chatId", chatId) })
    suspend fun noteForFriend(username: String) = noteForChat(openDirectChat(username).s("id").orEmpty())
    suspend fun addNoteCollaborator(id: String, username: String) = post("/notes/${enc(id)}/members", buildJsonObject { put("username", username) })
    suspend fun removeNoteCollaborator(id: String, username: String) = delete("/notes/${enc(id)}/members/${enc(username)}")
    suspend fun deleteNote(id: String) = delete("/notes/${enc(id)}")
    suspend fun liveNote(id: String, body: JsonObject) = post("/notes/${enc(id)}/live", body)

    // ---- calls (the Worker's /calls; WebRTC signalling rides POST /calls/<id>/signal and comes back on /poll's signals) ----

    suspend fun startCall(username: String): JsonObject = post("/calls", buildJsonObject { put("type", "friend"); put("id", username) })
    suspend fun acceptCall(id: String): JsonObject = post("/calls/${enc(id)}/accept")
    suspend fun declineCall(id: String) = post("/calls/${enc(id)}/decline")
    suspend fun endCall(id: String) = post("/calls/${enc(id)}/leave")
    suspend fun addToCall(id: String, username: String): JsonObject = post("/calls/${enc(id)}/invite", buildJsonObject { put("username", username) })
    suspend fun setMuted(id: String, muted: Boolean) = post("/calls/${enc(id)}/mute", buildJsonObject { put("muted", muted) })
    suspend fun signal(id: String, to: String, kind: String, payload: JsonElement) =
        post("/calls/${enc(id)}/signal", JsonObject(mapOf("to" to JsonPrimitive(to), "kind" to JsonPrimitive(kind), "payload" to payload)))
    suspend fun activeCall(): JsonObject? = get("/calls/current")["call"].obj()
    suspend fun callNotebook(id: String, title: String) = post("/calls/${enc(id)}/notebook", buildJsonObject { put("title", title) })

    /** GET /poll: calls and signals, badges, the chat-list stamp and, for the open room, messages after m and edits since e. */
    suspend fun poll(q: Map<String, Any?>) = get("/poll", q)

    companion object {
        /** The web's STUN servers (FS_ICE). */
        val ICE = listOf("stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478")
        private val CODE_RE = Regex("(?:[?&#]invite=|/invite/)?([a-z0-9]{6,16})/?$", RegexOption.IGNORE_CASE)
        /** The web's fsCode: the code from an invite link or a bare code. */
        fun inviteCode(c: String): String = CODE_RE.find(c.trim())?.groupValues?.get(1)?.lowercase() ?: c.trim()
    }
}
