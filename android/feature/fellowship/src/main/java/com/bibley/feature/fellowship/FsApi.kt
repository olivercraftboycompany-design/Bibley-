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
import java.io.IOException
import java.net.URLEncoder

/** A Fellowship call that failed. [signedOut]: the session ended (401) or there is no account; [offline]: no connection. */
class FsError(message: String, val status: Int = 0, val signedOut: Boolean = false, val offline: Boolean = false, val moving: Boolean = false) : Exception(message)

/**
 * The Fellowship REST API on the bibley-api Worker (/api/fs/...), the same endpoints and bodies as the web's
 * bibley-api.js `fellowship` object. The session token comes from the web's own account record, so one sign-in
 * covers web and native.
 */
class FsApi(private val http: Http, private val kv: KvStore, val base: String = BibleyApi.BASE) {
    suspend fun account(): FsAccount? = FsAccount.of(kv.get(WebKeys.ACCOUNT))

    private fun enc(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    suspend fun call(method: String, path: String, body: JsonElement? = null): JsonObject {
        val a = account() ?: throw FsError("Choose a username to use Fellowship.", 401, signedOut = true)
        if (!a.onNewServer) throw FsError("Your Bibley account is still moving to the new server. Open Settings, Account and Cloud Sync, then come back.", 401, signedOut = true, moving = true)
        val text = try {
            http.send(method, "$base/api/fs$path", body?.text(), mapOf("Authorization" to "Bearer ${a.token}"))
        } catch (e: HttpException) {
            throw FsError(if (e.code == 401) "Your Bibley sign-in has ended." else "Server error ${e.code}", e.code, signedOut = e.code == 401)
        } catch (e: IOException) {
            throw FsError("You're offline. Fellowship needs a connection.", 0, offline = true)
        }
        val j = runCatching { BibleyJson.parseToJsonElement(text) }.getOrNull().obj()
        if (j == null || (j["ok"] as? JsonPrimitive)?.content == "false") throw FsError(j?.s("error") ?: "Something went wrong.")
        return j
    }

    private fun qs(q: Map<String, Any?>) = q.filter { it.value != null && it.value.toString().isNotEmpty() }
        .entries.joinToString("&") { enc(it.key) + "=" + enc(it.value.toString()) }.let { if (it.isEmpty()) "" else "?$it" }

    suspend fun get(path: String, q: Map<String, Any?> = emptyMap()) = call("GET", path + qs(q))
    suspend fun post(path: String, body: JsonElement = JsonObject(emptyMap())) = call("POST", path, body)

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

    suspend fun chats(): JsonElement = get("/chats")["chats"] ?: JsonArray(emptyList())
    suspend fun communities(): JsonElement = JsonArray(get("/communities")["communities"].arr()?.filter { it.obj()?.b("joined") == true }.orEmpty())
    suspend fun chat(id: String, after: Long? = null) = get("/chats/${enc(id)}", mapOf("after" to after))
    suspend fun community(id: String) = get("/communities/${enc(id)}")
    suspend fun channel(community: String, channel: String, after: Long? = null) = get("/communities/${enc(community)}/channels/${enc(channel)}", mapOf("after" to after))

    private fun msgBody(text: String) = JsonObject(mapOf("text" to JsonPrimitive(text), "verse" to JsonNull))
    suspend fun sendMessage(chat: String, text: String): JsonObject? = post("/chats/${enc(chat)}/messages", msgBody(text))["message"].obj()
    suspend fun postToChannel(community: String, channel: String, text: String): JsonObject? =
        post("/communities/${enc(community)}/channels/${enc(channel)}/messages", msgBody(text))["message"].obj()

    suspend fun markChatRead(chat: String, n: Long) { if (n > 0) post("/chats/${enc(chat)}/read", JsonObject(mapOf("n" to JsonPrimitive(n)))) }
    suspend fun markChannelRead(community: String, channel: String, n: Long) {
        if (n > 0) post("/communities/${enc(community)}/channels/${enc(channel)}/read", JsonObject(mapOf("n" to JsonPrimitive(n))))
    }

    /** GET /poll: calls, badges, the chat-list stamp and, for the open room, messages after m and edits since e. */
    suspend fun poll(q: Map<String, Any?>) = get("/poll", q)
}
