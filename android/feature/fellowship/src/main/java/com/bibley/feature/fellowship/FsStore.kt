package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** The web's Fellowship localStorage keys (bibley-fellowship.js). Same names, same JSON. */
object FsKeys {
    /** {on:1} once Fellowship was used: the web keeps polling for calls and badges on every screen. */
    const val ON = "bibley_fellowship_v1"
    /** {v:1, acct, at, d:{me, chats, friends, coms, notes, pub, "chat:<id>", "com:<id>", "ch:<id>"…}, order:[…]} */
    const val CACHE = "bibley_fs_cache_v1"
    /** {<server id>: last post time seen}: the white pip on a server with new posts. */
    const val SEEN = "bibley_fs_seen_v1"
    const val SHARE_READING = "bibley_share_reading_v1"
}

private fun parse(raw: String?): JsonElement? = runCatching { BibleyJson.parseToJsonElement(raw ?: "") }.getOrNull()
internal fun JsonElement.text(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)

/** The Fellowship account on this device: the web's bibley_account_v1, only when it is on the new server ("cf"). */
data class FsAccount(val id: String?, val username: String, val name: String, val token: String, val onNewServer: Boolean) {
    /** Same rule as the web's liveSocket: only a real 64-hex session token goes into the socket's subprotocol. */
    val liveToken: String? get() = token.takeIf { onNewServer && TOKEN_RE.matches(it) }

    companion object {
        private val TOKEN_RE = Regex("^[a-fA-F0-9]{64}$")
        fun of(raw: String?): FsAccount? {
            val a = parse(raw).obj() ?: return null
            val token = a.s("token")?.takeIf { it.isNotBlank() } ?: return null
            val u = a["user"].obj() ?: return null
            val username = u.s("username").orEmpty()
            return FsAccount(u.s("id"), username, u.s("display_name") ?: u.s("name") ?: username, token, a.s("srv") == "cf")
        }
    }
}

/**
 * The web's per-account Fellowship cache (bibley_fs_cache_v1), read and written in its own format so the web and native
 * screens open each other's last data at once. Keys this class doesn't know (and top-level fields) are kept.
 * Saving follows the web's dsSave: list keys always, the 24 most recent conversation keys, 60 messages each.
 */
class FsCache(private val kv: KvStore) {
    private var acct: String? = null
    private var extra: Map<String, JsonElement> = emptyMap()
    private val d = LinkedHashMap<String, JsonElement>()
    private val order = ArrayList<String>()

    val account: String? get() = acct

    /** Loads the cache for [account] (nothing when the saved one belongs to someone else). */
    suspend fun load(account: String?) {
        acct = account; d.clear(); order.clear(); extra = emptyMap()
        if (account == null) return
        val j = parse(kv.get(FsKeys.CACHE)).obj() ?: return
        if (j.l("v") != 1L || j.s("acct") != account) return
        j["d"].obj()?.forEach { (k, v) -> d[k] = v }
        j["order"].arr()?.forEach { (it as? JsonPrimitive)?.content?.let(order::add) }
        extra = j.filterKeys { it !in setOf("v", "acct", "at", "d", "order") }
    }

    operator fun get(k: String): JsonElement? = d[k]

    /** Sets one key; false when nothing changed (like the web's dset). */
    fun set(k: String, v: JsonElement): Boolean {
        if (d[k] == v) return false
        d[k] = v
        if (k !in LIST_KEYS) { order.remove(k); order.add(k) }
        return true
    }

    fun toJson(now: Long): JsonObject? {
        val id = acct ?: return null
        val out = LinkedHashMap<String, JsonElement>()
        LIST_KEYS.forEach { k -> d[k]?.let { out[k] = it } }
        // keys a newer web wrote that this version doesn't know: kept as they were
        d.forEach { (k, v) -> if (k !in LIST_KEYS && k !in order && !CONVO_RE.containsMatchIn(k)) out[k] = v }
        val keep = order.filter { d[it] != null }.takeLast(24)
        keep.forEach { k ->
            val v = d[k]!!
            val msgs = v.obj()?.get("messages").arr()
            out[k] = if (msgs != null && msgs.size > 60) JsonObject(v.obj()!! + ("messages" to JsonArray(msgs.takeLast(60)))) else v
        }
        return JsonObject(extra + mapOf(
            "v" to JsonPrimitive(1), "acct" to JsonPrimitive(id), "at" to JsonPrimitive(now),
            "d" to JsonObject(out), "order" to JsonArray(keep.map(::JsonPrimitive)),
        ))
    }

    suspend fun save(now: Long) { toJson(now)?.let { kv.put(FsKeys.CACHE, it.text()) } }

    companion object {
        val LIST_KEYS = listOf("me", "chats", "friends", "coms", "notes", "pub")
        private val CONVO_RE = Regex("^(chat|com|ch|mem|note):")
    }
}

/** bibley_fs_seen_v1: when each server's newest post was last seen, for the rail's unread pip (the web's srvUnread). */
class FsSeen(private val kv: KvStore) {
    suspend fun all(): Map<String, Long> = parse(kv.get(FsKeys.SEEN)).obj()?.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.toDoubleOrNull()?.let { k to it.toLong() } }?.toMap().orEmpty()

    /** Records [at] for [id] unless it already holds a newer time. Other entries are kept as the web wrote them. */
    suspend fun mark(id: String, at: Long) {
        val o = parse(kv.get(FsKeys.SEEN)).obj() ?: JsonObject(emptyMap())
        val cur = (o[id] as? JsonPrimitive)?.content?.toDoubleOrNull()?.toLong()
        if (cur != null && cur >= at) return
        kv.put(FsKeys.SEEN, JsonObject(o + (id to JsonPrimitive(at))).text())
    }
}

/** A server shows the pip when it has a post newer than the last one seen; a server never seen is marked seen now. */
internal fun serverUnread(s: ServerRow, seen: Map<String, Long>): Boolean? = seen[s.id]?.let { s.lastAt > it }

/** Fellowship's tab badge, as the web's dock counts it: unread direct messages + incoming friend requests + channel @mentions. */
internal fun tabBadge(cacheRaw: String?, accountRaw: String?, mentions: Mentions?): Int {
    val acct = FsAccount.of(accountRaw)?.takeIf { it.onNewServer } ?: return 0
    val j = parse(cacheRaw).obj()
    val d = j?.takeIf { it.s("acct") == acct.id && it.l("v") == 1L }?.get("d").obj()
    val chats = ChatRow.list(d?.get("chats")).sumOf { it.unread }
    val reqs = d?.get("friends").obj()?.get("requests").arr()?.count { it.obj()?.s("dir") == "in" } ?: 0
    return chats + reqs + (mentions?.channels ?: 0)
}

internal fun onFlag(): String = buildJsonObject { put("on", 1) }.text()

internal fun accountKey() = WebKeys.ACCOUNT
