package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/** The web's localStorage keys the Study Assistant reads and writes (same names, same JSON). */
object AiKeys {
    /** bibley-gemma.js: {mode: "cloud"|"gemma"|"phone", model, engine}. The chat's Cloud / On-device / Phone switch. */
    const val CHAT_MODE = "bibley_gemma_v1"
    /** bibley-local-ai.js: {mode, cloud: groq|gemini|qwen, tier: auto|bcloud|api, bc: bc4|bc3|bcl, ...}. */
    const val ENGINE = "bibley_ai_engine_v1"
    /** "" | "simple" | "deep" (the answer depth chips). */
    const val DEPTH = "bibley_ai_depth_v1"
    /** bibley-cloud.js: {until, code} while Bibley Cloud is capped. */
    const val CLOUD_PAUSE = "bibley_cloud_ai_pause_v1"
    /** Conversations answered on the device: never summarised by the cloud memory. */
    const val PRIVATE_CONVOS = "bibley_gemma_private_convos"
    /** Account record (token, user, srv). */
    const val ACCOUNT = "bibley_account_v1"
}

enum class ChatMode(val web: String, val label: String) {
    CLOUD("cloud", "Cloud"), ON_DEVICE("gemma", "On-device"), PHONE("phone", "Phone");

    companion object {
        fun fromWeb(v: String?, phoneAvailable: Boolean) = when (v) {
            "gemma" -> ON_DEVICE
            "phone" -> if (phoneAvailable) PHONE else CLOUD
            else -> CLOUD
        }
    }
}

/** Which cloud answers: Bibley Cloud (bibley-api Worker, needs an account on the new server) or Bibley API (AI proxy). */
enum class CloudTier { BIBLEY_CLOUD, BIBLEY_API }

data class EngineConfig(val cloud: String, val tier: String, val bc: String) {
    /** Bibley API's model names (bibley-local-ai.js API_NAMES). */
    val apiName: String get() = API_NAMES[cloud] ?: API_NAMES.getValue("groq")
    val bcName: String get() = when (bc) { "bc3" -> "Bibley Cloud 3.0"; "bcl" -> "Bibley Xeon"; else -> "Bibley Cloud 4.0" }

    companion object {
        val API_NAMES = mapOf("groq" to "Bibley Pro", "gemini" to "Bibley Flash", "qwen" to "Bibley Plus")
    }
}

/**
 * Reads and writes the assistant's settings in the web's own keys, editing the JSON objects in place so fields the
 * native side does not know survive.
 */
class AiConfig(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    private fun obj(raw: String?): JsonObject =
        runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
    private fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content

    suspend fun mode(phoneAvailable: Boolean): ChatMode = ChatMode.fromWeb(obj(kv.get(AiKeys.CHAT_MODE)).str("mode"), phoneAvailable)

    /** Same as bibley-gemma.js setMode: only the mode field changes. */
    suspend fun setMode(mode: ChatMode) {
        val o = obj(kv.get(AiKeys.CHAT_MODE)).toMutableMap()
        o["mode"] = JsonPrimitive(mode.web)
        if (o["model"] == null) o["model"] = JsonPrimitive("")
        if (o["engine"] == null) o["engine"] = JsonPrimitive("auto")
        kv.put(AiKeys.CHAT_MODE, BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(o)))
    }

    suspend fun engine(): EngineConfig {
        val o = obj(kv.get(AiKeys.ENGINE))
        val cloud = o.str("cloud").takeIf { it == "gemini" || it == "qwen" } ?: "groq"
        val tier = o.str("tier").takeIf { it == "bcloud" || it == "api" } ?: "auto"
        val bc = o.str("bc").takeIf { it == "bc3" || it == "bcl" } ?: "bc4"
        return EngineConfig(cloud, tier, bc)
    }

    suspend fun depth(): String = kv.get(AiKeys.DEPTH).orEmpty().trim('"')

    /** The account token when it is on Bibley's new server (srv "cf"), as bibley-server.js onNew(). */
    suspend fun cloudToken(): String? {
        val a = obj(kv.get(AiKeys.ACCOUNT))
        if (a["user"] == null || a.str("srv") != "cf") return null
        return a.str("token")?.takeIf { it.isNotBlank() }
    }

    suspend fun cloudPausedUntil(): Long? {
        val p = obj(kv.get(AiKeys.CLOUD_PAUSE))
        val until = (p["until"] as? JsonPrimitive)?.longOrNull ?: return null
        return until.takeIf { it > clock() }
    }

    suspend fun cloudBlockedRemembered(): Boolean =
        cloudToken() != null && cloudPausedUntil() != null && obj(kv.get(AiKeys.CLOUD_PAUSE)).str("code") == "blocked"

    suspend fun pauseCloud(until: Long?, code: String?) {
        val m = linkedMapOf<String, JsonElement>("until" to JsonPrimitive(until ?: (clock() + 3_600_000)))
        if (code != null) m["code"] = JsonPrimitive(code)
        kv.put(AiKeys.CLOUD_PAUSE, BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(m)))
    }

    /** bibley-local-ai.js cloudTier(): an explicit "api" pick, otherwise Bibley Cloud whenever it is usable. */
    suspend fun tier(): CloudTier {
        val usable = cloudToken() != null && cloudPausedUntil() == null
        return if (engine().tier == "api" || !usable) CloudTier.BIBLEY_API else CloudTier.BIBLEY_CLOUD
    }

    /** bibley-gemma.js markPrivate: keeps the last 300 ids. */
    suspend fun markPrivate(convoId: String) {
        val arr = runCatching { BibleyJson.parseToJsonElement(kv.get(AiKeys.PRIVATE_CONVOS) ?: "[]") as? JsonArray }.getOrNull()
            ?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
        if (convoId in arr) return
        val next = (arr + convoId).takeLast(300)
        kv.put(AiKeys.PRIVATE_CONVOS, BibleyJson.encodeToString(JsonElement.serializer(), JsonArray(next.map { JsonPrimitive(it) })))
    }
}
