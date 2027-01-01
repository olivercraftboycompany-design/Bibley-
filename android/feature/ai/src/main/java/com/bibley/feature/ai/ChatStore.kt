package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/** A conversation record of the web's IndexedDB store `bible_reader_db/conversations`: {id, title, summary, createdAt, updatedAt}. */
data class Conversation(val id: String, val title: String, val summary: String, val updatedAt: Long)

/** A record of `bible_reader_db/messages`: {id, convoId, role: "user"|"ai", text (HTML for "ai"), sources, ts}. */
data class StoredMessage(val id: Long?, val role: String, val text: String, val sources: List<Source>, val ts: Long)

data class Source(val ref: String, val text: String)

/**
 * The Study Assistant's conversation history. On the phone it is the web's own IndexedDB (ChatDB in bibley-app.js),
 * so the web chat and the native chat show the same conversations; see [WebChatStore].
 */
interface ChatStore {
    suspend fun list(): List<Conversation>
    suspend fun create(title: String): Conversation
    suspend fun rename(id: String, title: String)
    suspend fun delete(id: String)
    suspend fun messages(convoId: String): List<StoredMessage>
    suspend fun add(convoId: String, role: String, text: String, sources: List<Source>)
    /** Called when the native screen closes: the web chat shows [activeId] next time it opens. */
    suspend fun syncWeb(activeId: String?) {}

    companion object {
        const val DEFAULT_TITLE = "Study Chat"
        const val NEW_TITLE = "New conversation"
    }
}

/** For tests, previews and when the web page is not there yet. Same rules as ChatDB. */
class MemoryChatStore(private val clock: () -> Long = System::currentTimeMillis) : ChatStore {
    private val convos = linkedMapOf<String, Conversation>()
    private val msgs = mutableListOf<Pair<String, StoredMessage>>()
    private var seq = 0L

    override suspend fun list() = convos.values.sortedByDescending { it.updatedAt }
    override suspend fun create(title: String): Conversation {
        val now = clock() + (seq++)
        val c = Conversation("c_${now}_${seq}", title.ifBlank { ChatStore.NEW_TITLE }, "", now)
        convos[c.id] = c
        return c
    }
    override suspend fun rename(id: String, title: String) { convos[id]?.let { convos[id] = it.copy(title = title, updatedAt = clock() + (seq++)) } }
    override suspend fun delete(id: String) { convos.remove(id); msgs.removeAll { it.first == id } }
    override suspend fun messages(convoId: String) = msgs.filter { it.first == convoId }.map { it.second }.sortedBy { it.ts }
    override suspend fun add(convoId: String, role: String, text: String, sources: List<Source>) {
        val ts = clock() + (seq++)
        msgs += convoId to StoredMessage(seq, role, text, sources, ts)
        convos[convoId]?.let { convos[convoId] = it.copy(updatedAt = ts) }
    }
}

/**
 * The web's ChatDB, used through the live page (`window.BibleyCore.chatDB`), so records keep the exact shape the web
 * writes and the web chat sees changes at once. [run] evaluates a Promise-of-string expression in the page.
 */
class WebChatStore(private val run: suspend (String) -> String?) : ChatStore {
    private fun q(s: String) = BibleyJson.encodeToString(JsonElement.serializer(), JsonPrimitive(s))

    private suspend fun call(body: String): JsonElement {
        val res = run("(async function(){var C=window.BibleyCore;if(!C||!C.chatDB)throw new Error('no-chatdb');var D=C.chatDB;$body})()")
            ?: throw IllegalStateException("Bibley's page is not ready")
        return BibleyJson.parseToJsonElement(res.ifBlank { "null" })
    }

    override suspend fun list(): List<Conversation> =
        (call("return JSON.stringify(await D.listConversations());") as? JsonArray).orEmpty().mapNotNull { decodeConvo(it) }

    override suspend fun create(title: String): Conversation =
        decodeConvo(call("return JSON.stringify(await D.createConversation(${q(title)}));")) ?: throw IllegalStateException("create failed")

    override suspend fun rename(id: String, title: String) { call("await D.renameConversation(${q(id)},${q(title)});return 'true';") }

    override suspend fun delete(id: String) { call("await D.deleteConversation(${q(id)});return 'true';") }

    override suspend fun messages(convoId: String): List<StoredMessage> =
        (call("return JSON.stringify(await D.getMessages(${q(convoId)}));") as? JsonArray).orEmpty().mapNotNull { decodeMessage(it) }

    override suspend fun add(convoId: String, role: String, text: String, sources: List<Source>) {
        val src = if (sources.isEmpty()) "null" else encodeSources(sources)
        call("await D.addMessage(${q(convoId)},${q(role)},${q(text)},$src);return 'true';")
    }

    /** Refreshes the web chat's own list and makes [activeId] its open conversation without showing the panel. */
    override suspend fun syncWeb(activeId: String?) {
        val open = if (activeId == null) "" else
            "var p=document.getElementById('aiPanel');var was=p&&p.classList.contains('open');" +
            "if(C.openConvo){await C.openConvo(${q(activeId)});if(!was&&C.closeAi)C.closeAi();}"
        runCatching { run("(async function(){var C=window.BibleyCore;if(!C)return 'no';if(C.refreshConvos)await C.refreshConvos();$open return 'ok';})()") }
    }

    companion object {
        fun decodeConvo(e: JsonElement?): Conversation? {
            val o = e as? JsonObject ?: return null
            val id = (o["id"] as? JsonPrimitive)?.content ?: return null
            return Conversation(id, (o["title"] as? JsonPrimitive)?.content ?: ChatStore.NEW_TITLE,
                (o["summary"] as? JsonPrimitive)?.takeIf { it.isString }?.content.orEmpty(), (o["updatedAt"] as? JsonPrimitive)?.longOrNull ?: 0L)
        }

        fun decodeMessage(e: JsonElement?): StoredMessage? {
            val o = e as? JsonObject ?: return null
            val role = (o["role"] as? JsonPrimitive)?.content ?: return null
            val text = (o["text"] as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content.orEmpty()
            val sources = (o["sources"] as? JsonArray).orEmpty().mapNotNull { s ->
                val so = s as? JsonObject ?: return@mapNotNull null
                Source((so["ref"] as? JsonPrimitive)?.content.orEmpty(), (so["text"] as? JsonPrimitive)?.content.orEmpty())
            }
            return StoredMessage((o["id"] as? JsonPrimitive)?.longOrNull, role, text, sources, (o["ts"] as? JsonPrimitive)?.longOrNull ?: 0L)
        }

        fun encodeSources(sources: List<Source>): String = BibleyJson.encodeToString(JsonElement.serializer(),
            JsonArray(sources.map { JsonObject(mapOf("ref" to JsonPrimitive(it.ref), "text" to JsonPrimitive(it.text))) }))
    }
}
