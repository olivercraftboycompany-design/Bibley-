package com.bibley.core.network

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Client for the bibley-api Cloudflare Worker (same API the web's bibley-api.js calls).
 * The session token is read from the web's own account record (bibley_account_v1), so signing in on any screen
 * (web or native) signs in everywhere.
 */
class BibleyApi(
    private val http: Http,
    private val kv: KvStore,
    val base: String = BASE,
) {
    suspend fun token(): String? {
        val o = runCatching { BibleyJson.parseToJsonElement(kv.get(WebKeys.ACCOUNT) ?: "") as? JsonObject }.getOrNull()
        return (o?.get("token") as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }
    }

    suspend fun call(method: String, path: String, body: JsonElement? = null): JsonElement {
        val headers = token()?.let { mapOf("Authorization" to "Bearer $it") } ?: emptyMap()
        val text = http.send(method, base + path, body?.let { BibleyJson.encodeToString(JsonElement.serializer(), it) }, headers)
        return BibleyJson.parseToJsonElement(text.ifBlank { "null" })
    }

    suspend fun get(path: String) = call("GET", path)
    suspend fun post(path: String, body: JsonElement) = call("POST", path, body)

    companion object {
        const val BASE = "https://bibley-api.bibley.workers.dev"
    }
}
