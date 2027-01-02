package com.bibley.feature.notebook.live

import com.bibley.core.model.store.BibleyJson
import com.bibley.feature.notebook.data.enc
import com.bibley.feature.notebook.data.p
import com.bibley.feature.notebook.data.str
import com.bibley.feature.notebook.writings.WritingsHttp
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlin.random.Random

/** What the notebook's AI tools need: one answer for a system + user prompt (the web's BibleyAI.raw). */
fun interface NotebookAi {
    suspend fun raw(system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): String
}

/**
 * The same endpoints, in the same order, as bibley-ai.js raw(): the Bibley proxy (Groq), then the keyless public models
 * (text.pollinations.ai, LLM7) with personal context stripped (publicMsgs). The first answer that [accept]s wins.
 */
class CloudNotebookAi(private val http: WritingsHttp) : NotebookAi {
    class AiError(message: String) : Exception(message)

    private val personal = Regex("WHAT YOU REMEMBER ABOUT THIS PERSON|What you remember about this ongoing conversation|Recent conversation:|Our conversation so far:|Current memory:|What Bibley remembers", RegexOption.IGNORE_CASE)

    private fun msgs(system: String, user: String) = JsonArray(listOf(
        JsonObject(mapOf("role" to p("system"), "content" to p(system))), JsonObject(mapOf("role" to p("user"), "content" to p(user))),
    ))

    private fun content(body: String): String? = runCatching {
        val j = BibleyJson.parseToJsonElement(body) as JsonObject
        (((j["choices"] as JsonArray)[0] as JsonObject)["message"] as JsonObject).str("content")
    }.getOrNull()

    private val notice = Regex("isn['\\u2019]t allowed to use|allow it for this key|enter\\.pollinations\\.ai|API key (?:used|budget)|insufficient pollen|PAYMENT_REQUIRED|rate limit(?:ed)? (?:exceeded|reached)|queue (?:is )?full|IMPORTANT NOTICE", RegexOption.IGNORE_CASE)

    override suspend fun raw(system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): String {
        val pub = !personal.containsMatchIn(system) && !personal.containsMatchIn(user)
        val m = msgs(system, user)
        val tries = buildList<Pair<String, JsonObject>> {
            add(PROXY to JsonObject(mapOf("messages" to m, "mode" to p("text"), "stream" to p(false), "provider" to p("groq"), "max_tokens" to p(minOf(1200, maxTokens * 2 + 200)))))
            if (pub) {
                add("https://text.pollinations.ai/openai" to JsonObject(mapOf("model" to p("openai-fast"), "messages" to m, "seed" to p(Random.nextInt(1_000_000_000)))))
                for (model in listOf("gpt-oss:20b", "default"))
                    add("https://api.llm7.io/v1/chat/completions" to JsonObject(mapOf("model" to p(model), "messages" to m, "temperature" to p(0.4), "seed" to p(Random.nextInt(1_000_000_000)), "max_tokens" to p(maxOf(maxTokens * 3, 1500)))))
            }
        }
        var net = 0; var last: Exception? = null
        for ((url, body) in tries) {
            try {
                val r = http.send("POST", url, body.enc(), emptyMap())
                if (r.status !in 200..299) { last = AiError("api-${r.status}"); continue }
                val t = content(r.body)?.takeIf { it.isNotBlank() && !notice.containsMatchIn(it) } ?: run { last = AiError("empty-response"); null } ?: continue
                if (accept(t)) return t
                last = AiError("malformed-response")
            } catch (e: java.io.IOException) { net++; last = AiError("offline") }
        }
        if (net == tries.size) throw AiError("offline")
        throw last ?: AiError("malformed-response")
    }

    companion object { const val PROXY = "https://bibley-ai-proxy.vercel.app/" }
}
