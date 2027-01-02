package com.bibley.feature.account

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import java.io.IOException
import java.net.URLEncoder

/** A refusal or failure, worded for the person (the server's own `error` text when it gave one, as the web shows it). */
class AccountError(
    message: String,
    val status: Int = 0,
    val code: String? = null,
    val offline: Boolean = false,
) : Exception(message) {
    val signedOut: Boolean get() = status == 401
}

/**
 * The bibley-api Worker's account endpoints and the Supabase social (Friends) endpoints, exactly as the web's
 * bibley-api.js / bibley-sync.js / bibley-server.js / bibley-friends.js call them.
 */
class AccountClient(
    private val http: AccountHttp,
    val base: String = BASE,
    val socialBase: String = SOCIAL_BASE,
    private val keyOf: (username: String, password: String) -> String = { u, p -> AccountKey.derive(u, p) },
) {
    private fun encode(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")

    private suspend fun call(base: String, method: String, path: String, body: JsonObject?, token: String?, offlineText: String): JsonObject {
        val headers = if (token != null) mapOf("Authorization" to "Bearer $token") else emptyMap()
        val reply = try {
            http.send(method, base + path, body?.let { BibleyJson.encodeToString(JsonElement.serializer(), it) }, headers)
        } catch (e: IOException) {
            throw AccountError(offlineText, 0, offline = true)
        }
        val j = runCatching { BibleyJson.parseToJsonElement(reply.body) as? JsonObject }.getOrNull()
        val okFlag = (j?.get("ok") as? JsonPrimitive)?.booleanOrNull
        if (reply.status !in 200..299 || j == null || okFlag == false) {
            val msg = (j?.get("error") as? JsonPrimitive)?.takeIf { it.isString }?.content ?: "Server error ${reply.status}"
            val code = (j?.get("code") as? JsonPrimitive)?.takeIf { it.isString }?.content
            throw AccountError(msg, reply.status, code)
        }
        return j
    }

    private suspend fun api(method: String, path: String, body: JsonObject? = null, token: String? = null) =
        call(base, method, path, body, token, OFFLINE_SYNC)

    /**
     * bibley-server.js withKey: send the derived key (kv 2); when the server answers `upgrade_needed` (an account whose
     * password is still the old kind) send the same request once more with the password added.
     */
    private suspend fun withKey(username: String, password: String, keyField: String, pwField: String, extra: Map<String, JsonElement>,
                                send: suspend (JsonObject) -> JsonObject): JsonObject {
        val f = LinkedHashMap(extra)
        f[keyField] = JsonPrimitive(keyOf(username, password))
        f["kv"] = JsonPrimitive(2)
        return try { send(JsonObject(f)) } catch (e: AccountError) {
            if (e.code != "upgrade_needed") throw e
            f[pwField] = JsonPrimitive(password)
            send(JsonObject(f))
        }
    }

    suspend fun login(username: String, password: String): JsonObject {
        val u = username.trim()
        return withKey(u, password, "key", "password", mapOf("username" to JsonPrimitive(u))) { api("POST", "/api/auth/login", it) }
    }

    suspend fun register(username: String, password: String, displayName: String): JsonObject {
        val u = username.trim()
        return withKey(u, password, "key", "password", mapOf("username" to JsonPrimitive(u), "display_name" to JsonPrimitive(displayName))) {
            api("POST", "/api/auth/register", it)
        }
    }

    suspend fun me(token: String) = api("GET", "/api/auth/me", token = token)
    suspend fun logout(token: String) = api("POST", "/api/auth/logout", token = token)
    suspend fun backup(token: String) = api("GET", "/api/backup", token = token)

    suspend fun syncPull(token: String) = api("GET", "/api/sync", token = token)
    suspend fun syncPush(token: String, items: JsonObject) = api("POST", "/api/sync", JsonObject(mapOf("items" to items)), token)
    suspend fun restoreWritings(token: String, writings: List<JsonElement>) =
        api("POST", "/api/migrate/writings", JsonObject(mapOf("restore" to JsonPrimitive(true), "writings" to JsonArray(writings))), token)

    suspend fun changePassword(token: String, username: String, current: String, new: String): JsonObject {
        val newKey = keyOf(username, new)
        return withKey(username, current, "current_key", "current_password", mapOf("new_key" to JsonPrimitive(newKey))) {
            api("POST", "/api/auth/password", it, token)
        }
    }

    suspend fun deleteAccount(token: String, username: String, password: String): JsonObject =
        withKey(username, password, "key", "password", emptyMap()) { api("DELETE", "/api/auth/account", it, token) }

    // Friends (Supabase edge function, same token as the Worker: bibley-server.js socialAuth with SCOPED_SOCIAL off).
    private suspend fun social(method: String, path: String, token: String, body: JsonObject? = null): JsonObject = try {
        call(socialBase, method, path, body, token, OFFLINE_FRIENDS)
    } catch (e: AccountError) {
        if (e.status == 401) throw AccountError(FRIENDS_ENDED, 401, e.code) else throw e
    }

    suspend fun socialMe(token: String) = social("GET", "/api/social/me", token)
    suspend fun friends(token: String) = social("GET", "/api/social/friends", token)
    suspend fun sendFriendRequest(token: String, username: String) =
        social("POST", "/api/social/friends/requests", token, JsonObject(mapOf("username" to JsonPrimitive(username.trim().removePrefix("@")))))
    suspend fun acceptFriendRequest(token: String, id: String) = social("POST", "/api/social/friends/requests/$id/accept", token)
    suspend fun declineFriendRequest(token: String, id: String) = social("POST", "/api/social/friends/requests/$id/decline", token)
    suspend fun cancelFriendRequest(token: String, id: String) = social("DELETE", "/api/social/friends/requests/$id", token)
    suspend fun removeFriend(token: String, username: String) = social("DELETE", "/api/social/friends/${encode(username)}", token)

    companion object {
        const val BASE = "https://bibley-api.bibley.workers.dev"
        const val SOCIAL_BASE = "https://uofemjzghwmyaewsonbl.supabase.co/functions/v1/bibley"
        const val OFFLINE_SYNC = "You're offline. Bibley will sync when you're back online."
        const val OFFLINE_FRIENDS = "You're offline. Friends needs a connection."
        const val FRIENDS_ENDED = "Your sign-in has ended. Sign in again to use Friends."
    }
}
