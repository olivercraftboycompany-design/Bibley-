package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

data class AiResponse(val code: Int, val body: String)

/** POST with JSON. When [onLine] is set and the reply is 2xx, the body is read line by line (SSE) instead of returned. */
interface AiHttp {
    /** GET; code 0 when this client can't. */
    suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): AiResponse = AiResponse(0, "")
    suspend fun post(url: String, headers: Map<String, String>, body: String, timeoutMs: Int, onLine: (suspend (String) -> Unit)? = null): AiResponse
}

class JvmAiHttp(private val userAgent: String = "Bibley") : AiHttp {
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): AiResponse = withContext(Dispatchers.IO) {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = timeoutMs; readTimeout = timeoutMs
            setRequestProperty("User-Agent", userAgent); headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            val code = c.responseCode
            AiResponse(code, (if (code in 200..299) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty())
        } finally { c.disconnect() }
    }

    override suspend fun post(url: String, headers: Map<String, String>, body: String, timeoutMs: Int, onLine: (suspend (String) -> Unit)?): AiResponse =
        withContext(Dispatchers.IO) {
            val c = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"; connectTimeout = timeoutMs; readTimeout = timeoutMs; doOutput = true
                setRequestProperty("User-Agent", userAgent); setRequestProperty("Content-Type", "application/json")
                headers.forEach { (k, v) -> setRequestProperty(k, v) }
            }
            try {
                c.outputStream.use { it.write(body.toByteArray()) }
                val code = c.responseCode
                val stream = if (code in 200..299) c.inputStream else (c.errorStream ?: return@withContext AiResponse(code, ""))
                if (onLine != null && code in 200..299) {
                    stream.bufferedReader().use { r ->
                        while (true) {
                            if (!currentCoroutineContext().isActive) break
                            val line = r.readLine() ?: break
                            onLine(line)
                        }
                    }
                    AiResponse(code, "")
                } else AiResponse(code, stream.bufferedReader().use { it.readText() })
            } finally { c.disconnect() }
        }
}

class CloudError(message: String, val code: String? = null, val fallbackLocal: Boolean = false, val resetAt: Long? = null,
                 val limit: Int? = null, val offline: Boolean = false) : IOException(message)

/** A Bibley Cloud reply: /api/ai/chat {ok, text, suggest, used, limit, unlimited, remaining, reset_at, model}. */
data class CloudReply(val text: String, val suggest: List<String>, val model: String, val remaining: Int?, val limit: Int?, val unlimited: Boolean,
                      /** Set when the server answered with help options instead of a model. */
                      val safety: String? = null) {
    /** bibley-cloud.js note(r). */
    val note: String get() {
        val n = model.takeIf { it.isNotBlank() && it != "Bibley Cloud" } ?: "Bibley Cloud"
        return if (unlimited) "$n \u00b7 unlimited" else "$n \u00b7 $remaining of $limit left today"
    }
}

/**
 * The two cloud paths the web uses, with the same endpoints: Bibley Cloud (the bibley-api Worker, per-account daily
 * replies) and Bibley API (the AI proxy, streamed). Both expect the web app's origin.
 */
class CloudAi(private val http: AiHttp) {
    private fun headers(token: String? = null) = buildMap {
        put("Origin", ORIGIN); put("Accept", "application/json, text/event-stream")
        if (token != null) put("Authorization", "Bearer $token")
    }

    /** bibley-cloud.js ask() with a model: {model, context, messages (last 9), chips: true}. */
    suspend fun askCloud(token: String, model: String, context: String, messages: List<Turn>): CloudReply {
        val body = JsonObject(mapOf("model" to JsonPrimitive(model), "context" to JsonPrimitive(context),
            "messages" to Prompts.toJson(messages.takeLast(9)), "chips" to JsonPrimitive(true)))
        val r = try { http.post("$API_BASE/api/ai/chat", headers(token), BibleyJson.encodeToString(JsonElement.serializer(), body), 60_000) }
        catch (e: IOException) { throw CloudError("offline", offline = true) }
        val j = runCatching { BibleyJson.parseToJsonElement(r.body) as? JsonObject }.getOrNull()
        fun s(k: String) = (j?.get(k) as? JsonPrimitive)?.takeIf { it.isString }?.content
        fun i(k: String) = (j?.get(k) as? JsonPrimitive)?.intOrNull
        val okFlag = (j?.get("ok") as? JsonPrimitive)?.booleanOrNull
        if (r.code !in 200..299 || j == null || okFlag == false) {
            throw CloudError(s("error") ?: "Server error ${r.code}", s("code"), s("fallback") == "local",
                (j?.get("retry_at") as? JsonPrimitive)?.longOrNull ?: (j?.get("reset_at") as? JsonPrimitive)?.longOrNull, i("limit"))
        }
        val suggest = (j["suggest"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.content }.take(3)
        return CloudReply(s("text").orEmpty(), suggest, s("model").orEmpty(), i("remaining"), i("limit"),
            (j["unlimited"] as? JsonPrimitive)?.booleanOrNull == true, s("safety"))
    }

    /**
     * Whether the admin turned Cloud AI off for this account ("No cloud AI from any model"). Every cloud path asks this
     * first: remembered from Bibley Cloud's refusal, else read from /api/ai/quota.
     */
    suspend fun blocked(config: AiConfig): Boolean {
        val token = config.cloudToken() ?: return false
        if (config.cloudBlockedRemembered()) return true
        val r = try { http.get("$API_BASE/api/ai/quota", headers(token), 8_000) } catch (e: IOException) { return false }
        val j = runCatching { BibleyJson.parseToJsonElement(r.body) as? JsonObject }.getOrNull() ?: return false
        if ((j["blocked"] as? JsonPrimitive)?.booleanOrNull != true) return false
        config.pauseCloud(System.currentTimeMillis() + 600_000, "blocked")
        return true
    }

    /**
     * bibley-ai.js streamNow(): the AI proxy (provider = the picked Bibley API model), then the public backups with only
     * the system text and the question. [onText] gets the whole answer so far after every piece. Returns the full text.
     */
    suspend fun streamApi(provider: String, system: String, messages: List<Turn>, maxTokens: Int = 900, onText: (String) -> Unit): String {
        val full = listOf(Turn("system", system)) + messages
        val pub = listOf(Turn("system", system), messages.last { it.role == "user" })
        var lastErr: Exception? = null
        for (s in STREAMERS) {
            val sb = StringBuilder()
            val body = when (s) {
                "proxy" -> JsonObject(mapOf("messages" to Prompts.toJson(full), "mode" to JsonPrimitive("chat"), "provider" to JsonPrimitive(provider),
                    "max_tokens" to JsonPrimitive(minOf(1200, maxTokens + 300))))
                "llm7" -> JsonObject(mapOf("model" to JsonPrimitive("gpt-oss:20b"), "messages" to Prompts.toJson(pub), "stream" to JsonPrimitive(true),
                    "temperature" to JsonPrimitive(0.4), "max_tokens" to JsonPrimitive(maxTokens)))
                else -> JsonObject(mapOf("model" to JsonPrimitive("openai-fast"), "messages" to Prompts.toJson(pub), "stream" to JsonPrimitive(true)))
            }
            val url = when (s) { "proxy" -> PROXY; "llm7" -> "https://api.llm7.io/v1/chat/completions"; else -> "https://text.pollinations.ai/openai" }
            try {
                var failed: String? = null
                val r = http.post(url, headers(), BibleyJson.encodeToString(JsonElement.serializer(), body), 45_000) { line ->
                    val delta = sseDelta(line)
                    if (delta == SSE_ERROR) failed = "api-stream-error"
                    else if (!delta.isNullOrEmpty()) { sb.append(delta); onText(sb.toString()) }
                }
                if (r.code !in 200..299) throw CloudError("api-${r.code}", "api-${r.code}")
                if (failed != null && sb.length < 60) throw CloudError(failed!!)
                if (sb.isNotBlank()) return sb.toString()
                throw CloudError("empty-response")
            } catch (e: CloudError) { lastErr = e; if (sb.length > 60) return sb.toString() }
            catch (e: IOException) { lastErr = CloudError("offline", offline = true); if (sb.length > 60) return sb.toString() }
        }
        throw lastErr ?: CloudError("malformed-response")
    }

    companion object {
        const val API_BASE = "https://bibley-api.bibley.workers.dev"
        const val PROXY = "https://bibley-ai-proxy.vercel.app/"
        const val ORIGIN = "https://olivercraftboycompany-design.github.io"
        private val STREAMERS = listOf("proxy", "llm7", "pollinations")
        const val SSE_ERROR = "\u0000error"

        /** One SSE line → the content piece it carries (reasoning pieces are skipped), [SSE_ERROR], or null. */
        fun sseDelta(line: String): String? {
            val ln = line.trim()
            if (!ln.startsWith("data:")) return null
            val d = ln.removePrefix("data:").trim()
            if (d == "[DONE]") return null
            val j = runCatching { BibleyJson.parseToJsonElement(d) as? JsonObject }.getOrNull() ?: return null
            if (j["error"] != null) return SSE_ERROR
            val c = (j["choices"] as? JsonArray)?.firstOrNull() as? JsonObject ?: return null
            val delta = c["delta"] as? JsonObject ?: return null
            return (delta["content"] as? JsonPrimitive)?.takeIf { it.isString }?.content
        }

        /** bibley-cloud.js capNote(e) (the device answer is Bibley 3.0 on the web). */
        fun capNote(e: CloudError, resetText: String): String = when (e.code) {
            "ip_cap" -> "A lot of Bibley Cloud questions came from your network today. Bibley Cloud is back at $resetText."
            "blocked" -> "Bibley Cloud is turned off for your account."
            "user_neurons" -> "You've used today's Bibley Cloud allowance. Bibley Cloud is back at $resetText."
            "budget" -> "Bibley Cloud has used today's free budget. Bibley Cloud is back at $resetText."
            else -> "You've used today's ${e.limit ?: 100} Bibley Cloud replies. Bibley Cloud is back at $resetText."
        }
    }
}
