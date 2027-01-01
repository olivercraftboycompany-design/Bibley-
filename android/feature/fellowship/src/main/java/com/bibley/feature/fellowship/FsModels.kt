package com.bibley.feature.fellowship

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/*
 * Fellowship data as the bibley-api Worker sends it (/api/fs/...). Every model keeps the server's JsonObject in `raw`,
 * so what goes back into the web's cache (bibley_fs_cache_v1) is exactly what the web would have saved.
 */

internal fun JsonElement?.obj(): JsonObject? = this as? JsonObject
internal fun JsonElement?.arr(): JsonArray? = this as? JsonArray
internal fun JsonObject.s(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it !is JsonNull && it.isString }?.content
internal fun JsonObject.l(k: String): Long? = (this[k] as? JsonPrimitive)?.let { it.longOrNull ?: it.doubleOrNull?.toLong() }
internal fun JsonObject.b(k: String): Boolean = (this[k] as? JsonPrimitive)?.booleanOrNull ?: false

data class FsUser(val id: String?, val username: String, val name: String, val online: Boolean, val color: String? = null) {
    companion object {
        fun of(o: JsonObject?): FsUser {
            val u = o ?: JsonObject(emptyMap())
            val username = u.s("username").orEmpty()
            return FsUser(u.s("id"), username, u.s("name") ?: u.s("display_name") ?: username, u.b("online"), u.s("color"))
        }
    }
}

/** A direct message conversation in the list (group chats were retired 2026-12-25; old caches may still hold some). */
data class ChatRow(
    val id: String, val kind: String, val title: String, val username: String, val online: Boolean, val unread: Int,
    val lastFrom: String?, val lastText: String?, val lastAt: Long,
) {
    companion object {
        fun of(o: JsonObject): ChatRow? {
            val id = o.s("id") ?: return null
            val last = o["last"].obj()
            return ChatRow(id, o.s("kind") ?: "direct", o.s("title").orEmpty(), o.s("username").orEmpty(), o.b("online"),
                (o.l("unread") ?: 0).toInt(), last?.get("from").obj()?.s("username"), last?.s("text"), last?.l("at") ?: 0)
        }
        fun list(e: JsonElement?): List<ChatRow> = e.arr()?.mapNotNull { it.obj()?.let(::of) }?.filter { it.kind != "group" } ?: emptyList()
    }
}

/** A server (community) on the rail. */
data class ServerRow(val id: String, val name: String, val lastAt: Long, val inviteOnly: Boolean, val joined: Boolean) {
    companion object {
        fun list(e: JsonElement?): List<ServerRow> = e.arr()?.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            val id = o.s("id") ?: return@mapNotNull null
            ServerRow(id, o.s("name") ?: "Server", o["last"].obj()?.l("at") ?: 0, o.s("visibility") == "invite", o["joined"] == null || o.b("joined"))
        }.orEmpty()
    }
}

data class Channel(val id: String, val name: String, val topic: String?)

/** What I may do in a server (the web's srvMe): role, its label, permissions and rank. */
data class SrvMe(val role: String, val label: String?, val perms: List<String>, val rank: Int) {
    fun can(p: String) = p in perms
    val boss: Boolean get() = role == "owner" || role == "admin"

    companion object {
        private val OWNER_PERMS = listOf("roles", "kick", "ban", "del", "chans", "everyone", "invites")
        fun of(o: JsonObject?, isOwner: Boolean): SrvMe = if (o == null)
            SrvMe(if (isOwner) "owner" else "member", null, if (isOwner) OWNER_PERMS else emptyList(), if (isOwner) 1000 else 0)
        else SrvMe(o.s("role") ?: "member", o.s("label"), o["perms"].arr()?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty(), (o.l("rank") ?: 0).toInt())
    }
}

/** GET /communities/<id>: the server with its channels. */
data class Community(
    val id: String, val name: String, val about: String?, val inviteOnly: Boolean, val members: Int, val joined: Boolean,
    val lastAt: Long, val channels: List<Channel>, val isOwner: Boolean = false, val me: SrvMe = SrvMe.of(null, false),
) {
    companion object {
        fun of(e: JsonElement?): Community? {
            val o = e.obj() ?: return null
            val id = o.s("id") ?: return null
            val chans = o["channels"].arr()?.mapNotNull { c -> c.obj()?.let { ch -> ch.s("id")?.let { Channel(it, ch.s("name") ?: "channel", ch.s("topic")) } } }.orEmpty()
            val owner = o.b("isOwner")
            return Community(id, o.s("name") ?: "Server", o.s("about")?.takeIf { it.isNotBlank() }, o.s("visibility") == "invite",
                (o.l("members") ?: 0).toInt(), o.b("joined"), o["last"].obj()?.l("at") ?: 0, chans, owner, SrvMe.of(o["me"].obj(), owner))
        }
    }
}

data class FsVerse(val ref: String, val text: String?, val version: String?, val b: Int?, val c: Int?, val v: Int?)
data class FsReply(val deleted: Boolean, val username: String?, val text: String?, val id: String? = null, val name: String? = null)
data class FsReaction(val emoji: String, val count: Int, val users: List<String>)

/** One message (chat or channel). A deleted one comes back as a tombstone (deleted = true, no text). */
data class FsMessage(
    val id: String, val n: Long, val at: Long, val sender: FsUser, val text: String, val verse: FsVerse?, val deleted: Boolean,
    val edited: Long?, val replyTo: FsReply?, val reactions: List<FsReaction>, val noteTitle: String?, val mentions: List<String>,
    val mentionsAll: Boolean, val raw: JsonObject,
) {
    fun mentionsMe(me: String) = !deleted && me.isNotEmpty() && (mentionsAll || mentions.any { it.equals(me, ignoreCase = true) })

    companion object {
        fun of(o: JsonObject): FsMessage? {
            val n = o.l("n") ?: return null
            val v = o["verse"].obj()
            val verse = v?.s("ref")?.let { FsVerse(it, v.s("text"), v.s("version"), v.l("b")?.toInt(), v.l("c")?.toInt(), v.l("v")?.toInt()) }
            val r = o["replyTo"].obj()
            val reply = r?.let { FsReply(it.b("deleted"), it["sender"].obj()?.s("username"), it.s("text"), it.s("id"), it["sender"].obj()?.s("name")) }
            val rx = o["reactions"].arr()?.mapNotNull { x -> x.obj()?.let { e -> e.s("e")?.let { FsReaction(it, (e.l("n") ?: 0).toInt(), e["users"].arr()?.mapNotNull { u -> (u as? JsonPrimitive)?.content }.orEmpty()) } } }.orEmpty()
            val att = o["att"].obj()
            val m = o["mentions"].obj()
            return FsMessage(o.s("id").orEmpty(), n, o.l("at") ?: 0, FsUser.of(o["sender"].obj()), o.s("text").orEmpty(), verse, o.b("deleted"),
                o.l("edited"), reply, rx, att?.takeIf { it.s("kind") == "note" }?.let { it.s("title") ?: "Shared note" },
                m?.get("users").arr()?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty(), m != null && (m.b("everyone") || m.b("here")), o)
        }
        fun list(e: JsonElement?): List<FsMessage> = e.arr()?.mapNotNull { it.obj()?.let(::of) }.orEmpty()
    }
}

/** The red @ counts from the Worker: per room ("chat:<id>", "channel:<id>") and per server. */
data class Mentions(val total: Int = 0, val rooms: Map<String, Int> = emptyMap(), val servers: Map<String, Int> = emptyMap()) {
    fun inRoom(room: String) = rooms[room] ?: 0
    val channels: Int get() = rooms.entries.sumOf { if (it.key.startsWith("channel:")) it.value else 0 }

    fun cleared(room: String, serverId: String?): Mentions {
        val n = inRoom(room); if (n == 0) return this
        val sv = servers.toMutableMap()
        if (serverId != null) sv[serverId]?.let { val left = it - n; if (left > 0) sv[serverId] = left else sv.remove(serverId) }
        return Mentions((total - n).coerceAtLeast(0), rooms - room, sv)
    }

    companion object {
        fun of(e: JsonElement?): Mentions? {
            val o = e.obj() ?: return null
            fun map(k: String) = o[k].obj()?.mapNotNull { (key, v) -> (v as? JsonPrimitive)?.longOrNull?.let { key to it.toInt() } }?.toMap().orEmpty()
            return Mentions((o.l("total") ?: 0).toInt(), map("rooms"), map("servers"))
        }
    }
}

/** Room names the Worker accepts for a live socket (same check as the web's wsRoomFor). */
internal val ROOM_RE = Regex("^(chat|channel):[A-Za-z0-9-]{1,64}$")
internal val ID_RE = Regex("^[A-Za-z0-9-]{1,64}$")

/**
 * Merges new messages into a thread the way the web's appendMessages does: by message number, no duplicates,
 * oldest first. A message that comes again (an edit pushed over the socket, or the poll's "changed" list) replaces
 * the old copy. Capped like the web's cache (100).
 */
internal fun mergeMessages(have: List<JsonObject>, add: List<JsonObject>, replace: Boolean = false, cap: Int = 100): List<JsonObject> {
    val byN = LinkedHashMap<Long, JsonObject>()
    for (m in have) m.l("n")?.let { byN[it] = m }
    for (m in add) {
        val n = m.l("n") ?: continue
        if (n <= 0) continue
        if (replace || n !in byN) byN[n] = m
    }
    return byN.entries.sortedBy { it.key }.map { it.value }.takeLast(cap)
}

internal fun maxN(msgs: List<JsonObject>): Long = msgs.maxOfOrNull { it.l("n") ?: 0 } ?: 0

/** "now", "5m", "3h", "2d", else "Dec 3" (the web's ago()). */
internal fun ago(at: Long, now: Long, monthDay: (Long) -> String): String {
    if (at <= 0) return ""
    val s = (now - at) / 1000
    return when {
        s < 60 -> "now"
        s < 3600 -> "${s / 60}m"
        s < 86400 -> "${s / 3600}h"
        s < 7 * 86400 -> "${s / 86400}d"
        else -> monthDay(at)
    }
}

/** The web's avatar hue: h = (h * 31 + char) % 360 starting at 7. */
internal fun hue(key: String?): Int {
    var h = 7
    for (ch in key.orEmpty()) h = (h * 31 + ch.code) % 360
    return h
}

internal fun initials(name: String?): String {
    val w = name.orEmpty().trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return ((w.getOrNull(0)?.take(1) ?: "?") + (if (w.size > 1) w[1].take(1) else "")).uppercase()
}
