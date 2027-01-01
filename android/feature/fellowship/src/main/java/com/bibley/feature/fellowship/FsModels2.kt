package com.bibley.feature.fellowship

import com.bibley.core.model.Books
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * Round 2 data: friends, search results, shared notes, public servers, invites, members, roles, bans and calls, parsed
 * from the Worker's JSON exactly as bibley-fellowship.js reads it.
 */

internal fun JsonElement?.strings(): List<String> = arr()?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p !is JsonNull }?.content }.orEmpty()

/** "Currently on": the verse a friend or member is reading (book index 0-based, like the web's BOOKS). */
data class Reading(val b: Int, val chapter: Int, val verse: Int?, val version: String?, val at: Long) {
    val ref: String? get() = Books.all.getOrNull(b)?.let { it.name + " " + chapter + (verse?.let { v -> ":$v" } ?: "") }

    companion object {
        fun of(o: JsonObject?): Reading? {
            val r = o ?: return null
            val b = r.l("b")?.toInt() ?: return null
            val ch = r.l("chapter")?.toInt() ?: return null
            if (b < 0 || ch <= 0) return null
            return Reading(b, ch, r.l("verse")?.toInt()?.takeIf { it > 0 }, r.s("version"), r.l("at") ?: 0)
        }
    }
}

data class Friend(val username: String, val name: String, val online: Boolean, val status: String?, val reading: Reading?) {
    companion object {
        fun of(o: JsonObject?): Friend? {
            val u = o ?: return null
            val username = u.s("username") ?: return null
            return Friend(username, u.s("name") ?: u.s("display_name") ?: username, u.b("online"), u.s("status")?.takeIf { it.isNotBlank() }, Reading.of(u["reading"].obj()))
        }
    }
}

data class FriendReq(val id: String, val incoming: Boolean, val username: String, val name: String)

/** GET /friends: friends, requests both ways, blocked. */
data class FriendsData(val friends: List<Friend>, val requests: List<FriendReq>, val blocked: List<Friend>) {
    val incoming: List<FriendReq> get() = requests.filter { it.incoming }
    val outgoing: List<FriendReq> get() = requests.filter { !it.incoming }

    companion object {
        fun of(e: JsonElement?): FriendsData? {
            val o = e.obj() ?: return null
            val reqs = o["requests"].arr()?.mapNotNull { x ->
                val r = x.obj() ?: return@mapNotNull null
                val u = r["user"].obj()
                val username = u?.s("username") ?: r.s("username") ?: return@mapNotNull null
                FriendReq(r.s("id") ?: return@mapNotNull null, r.s("dir") == "in", username, u?.s("name") ?: r.s("name") ?: username)
            }.orEmpty()
            return FriendsData(o["friends"].arr()?.mapNotNull { Friend.of(it.obj()) }.orEmpty(), reqs, o["blocked"].arr()?.mapNotNull { Friend.of(it.obj()) }.orEmpty())
        }
    }
}

/** /users/search: relation is none, friend, outgoing, incoming (with requestId) or blocked. */
data class FoundUser(val username: String, val name: String, val relation: String, val requestId: String?) {
    companion object {
        fun list(a: JsonArray): List<FoundUser> = a.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            val u = o.s("username") ?: return@mapNotNull null
            FoundUser(u, o.s("name") ?: u, o.s("relation") ?: "none", o.s("requestId"))
        }
    }
}

data class Collab(val username: String, val name: String)

data class NoteRow(val id: String, val title: String, val direct: Boolean, val collaborators: List<Collab>, val preview: String?, val updated: Long) {
    companion object {
        fun list(e: JsonElement?): List<NoteRow> = e.arr()?.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            NoteRow(o.s("id") ?: return@mapNotNull null, o.s("title") ?: "Shared note", o.s("kind") == "direct", collabs(o["collaborators"]), o.s("preview"), o.l("updated") ?: 0)
        }.orEmpty()
        internal fun collabs(e: JsonElement?) = e.arr()?.mapNotNull { c -> c.obj()?.let { u -> u.s("username")?.let { Collab(it, u.s("name") ?: it) } } }.orEmpty()
    }
}

/** GET /notes/<id>. */
data class SharedNote(
    val id: String, val title: String, val body: String, val version: Long, val direct: Boolean, val collaborators: List<Collab>,
    val isOwner: Boolean, val chatId: String?, val updated: Long, val updatedBy: String?,
) {
    companion object {
        fun of(e: JsonElement?): SharedNote? {
            val o = e.obj() ?: return null
            val n = o["note"].obj()?.takeIf { o.s("id") == null } ?: o
            return SharedNote(n.s("id") ?: return null, n.s("title").orEmpty(), n.s("body").orEmpty(), n.l("version") ?: 0, n.s("kind") == "direct",
                NoteRow.collabs(n["collaborators"]), n.b("isOwner"), n.s("chatId"), n.l("updated") ?: 0, n["updatedByUser"].obj()?.let { it.s("name") ?: it.s("username") })
        }
    }
}

data class PublicServer(val id: String, val name: String, val about: String?, val members: Int, val channels: Int, val joined: Boolean) {
    companion object {
        fun list(a: JsonArray?): List<PublicServer> = a?.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            PublicServer(o.s("id") ?: return@mapNotNull null, o.s("name") ?: "Server", o.s("about")?.takeIf { it.isNotBlank() }, (o.l("members") ?: 0).toInt(), (o.l("channelCount") ?: 0).toInt(), o.b("joined"))
        }.orEmpty()
    }
}

data class InviteLink(val code: String, val maxUses: Int, val expires: Long?)
data class InviteRow(val code: String, val by: String, val uses: Int, val maxUses: Int, val expires: Long?) {
    companion object {
        fun list(a: JsonArray): List<InviteRow> = a.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            InviteRow(o.s("code") ?: return@mapNotNull null, o["by"].obj()?.s("username").orEmpty(), (o.l("uses") ?: 0).toInt(), (o.l("maxUses") ?: 0).toInt(), o.l("expires")?.takeIf { it > 0 })
        }
    }
}

data class RoleTag(val id: String, val name: String, val color: String?)

data class Member(
    val username: String, val name: String, val online: Boolean, val role: String, val roleKey: String, val rank: Int, val color: String?,
    val top: RoleTag?, val roles: List<RoleTag>, val reading: Reading?,
) {
    companion object {
        fun of(o: JsonObject): Member? {
            val u = o.s("username") ?: return null
            val top = o["top"].obj()?.let { t -> t.s("id")?.let { RoleTag(it, t.s("name") ?: "", t.s("color")) } }
            return Member(u, o.s("name") ?: u, o.b("online"), o.s("role") ?: "Member", o.s("roleKey") ?: "member", (o.l("rank") ?: 0).toInt(), o.s("color"), top,
                o["roles"].arr()?.mapNotNull { r -> r.obj()?.let { t -> t.s("id")?.let { RoleTag(it, t.s("name") ?: "", t.s("color")) } } }.orEmpty(), Reading.of(o["reading"].obj()))
        }
    }
}

data class MemberGroup(val key: String, val label: String, val color: String?, val rank: Int, val list: List<Member>)

/** GET /communities/<id>/members: the members and what I may do. */
data class Members(val members: List<Member>, val me: SrvMe) {
    /** The web's memberGroups: owner / admins / mods / each top custom role / members, by rank, online first then by name. */
    fun groups(): List<MemberGroup> {
        val order = ArrayList<String>(); val by = HashMap<String, MutableList<Member>>(); val meta = HashMap<String, Triple<String, String?, Int>>()
        for (m in members) {
            val key = if (m.roleKey == "owner" || m.roleKey == "admin" || m.roleKey == "mod") m.roleKey else if (m.top != null) "r:" + m.top.id else "member"
            if (key !in by) {
                by[key] = ArrayList(); order += key
                val label = when { key == "member" -> "Members"; key.startsWith("r:") -> m.top!!.name; else -> m.role + if (key == "owner") "" else "s" }
                meta[key] = Triple(label, if (key == "member") null else m.color, if (key == "member") 0 else m.rank)
            }
            by[key]!!.add(m)
        }
        return order.map { k -> val (l, c, r) = meta[k]!!; MemberGroup(k, l, c, r, by[k]!!.sortedWith(compareBy<Member>({ !it.online }, { it.name.lowercase() }))) }
            .sortedWith(compareBy<MemberGroup>({ it.key == "member" }, { -it.rank }))
    }

    companion object {
        fun of(e: JsonElement?): Members? {
            val o = e.obj() ?: return null
            return Members(o["members"].arr()?.mapNotNull { it.obj()?.let(Member::of) }.orEmpty(), SrvMe.of(o["me"].obj() ?: JsonObject(emptyMap()), false))
        }
    }
}

data class BuiltinRole(val key: String, val label: String, val color: String?, val perms: List<String>)
data class CustomRole(val id: String, val name: String, val color: String?, val perms: List<String>, val rank: Int, val members: Int)

data class Roles(val me: SrvMe, val builtin: List<BuiltinRole>, val roles: List<CustomRole>, val memberPerms: List<String>) {
    companion object {
        fun of(e: JsonElement?): Roles? {
            val o = e.obj() ?: return null
            return Roles(SrvMe.of(o["me"].obj() ?: JsonObject(emptyMap()), false),
                o["builtin"].arr()?.mapNotNull { x -> x.obj()?.let { b -> b.s("key")?.let { BuiltinRole(it, b.s("label") ?: it, b.s("color"), b["perms"].strings()) } } }.orEmpty(),
                o["roles"].arr()?.mapNotNull { x -> x.obj()?.let { r -> r.s("id")?.let { CustomRole(it, r.s("name") ?: "", r.s("color"), r["perms"].strings(), (r.l("rank") ?: 0).toInt(), (r.l("members") ?: 0).toInt()) } } }.orEmpty(),
                o["memberPerms"].strings())
        }
    }
}

data class Ban(val username: String, val name: String, val by: String?, val at: Long, val reason: String?) {
    companion object {
        fun list(a: JsonArray): List<Ban> = a.mapNotNull { x ->
            val o = x.obj() ?: return@mapNotNull null
            val u = o["user"].obj() ?: return@mapNotNull null
            Ban(u.s("username") ?: return@mapNotNull null, u.s("name") ?: u.s("username")!!, o.s("by"), o.l("at") ?: 0, o.s("reason")?.takeIf { it.isNotBlank() })
        }
    }
}

/** The role permissions as the web names them (PERMS). */
internal val PERMS = listOf(
    Triple("roles", "Manage roles", "Make roles and give them to people below you"), Triple("kick", "Kick members", "Remove people; they can come back with an invite"),
    Triple("ban", "Ban members", "Remove people and stop them coming back"), Triple("del", "Delete messages", "Remove other people's messages"),
    Triple("chans", "Manage channels", "Create and delete channels"), Triple("everyone", "Mention everyone", "Use @everyone and @here"), Triple("invites", "Create invites", "Make invite links"),
)
internal fun permLabel(k: String) = PERMS.firstOrNull { it.first == k }?.second ?: k
internal val ROLE_COLORS = listOf("gold", "sage", "clay", "slate", "plum", "teal", "rose", "stone")

/** The web's report reasons. */
internal val REASONS = listOf(
    "spam" to "Spam", "harassment" to "Harassment or bullying", "hate" to "Hateful content", "sexual" to "Sexual content", "violence" to "Violence or threats",
    "selfharm" to "Self-harm", "impersonation" to "Pretending to be someone", "other" to "Something else",
)

/** The quick reactions and the emoji picker, exactly the web's QUICK and EMOJI. */
internal val QUICK = listOf("\uD83D\uDE4F", "\u2764\uFE0F", "\uD83D\uDE4C", "\uD83D\uDE02", "\uD83D\uDC4D", "\uD83D\uDE2E")
internal val EMOJI: List<Pair<String, List<String>>> = listOf(
    "Faith" to "\uD83D\uDE4F \u271D\uFE0F \uD83D\uDD4A\uFE0F \u26EA \uD83D\uDCD6 \uD83D\uDD6F\uFE0F \uD83D\uDC7C \u2728 \uD83C\uDF05 \uD83C\uDF3F \uD83C\uDF5E \uD83C\uDF47 \uD83D\uDC11 \uD83E\uDD81 \uD83D\uDC51 \uD83D\uDD25 \uD83D\uDCA7 \u2B50 \uD83C\uDF08 \u2600\uFE0F",
    "Smileys" to "\uD83D\uDE00 \uD83D\uDE03 \uD83D\uDE04 \uD83D\uDE01 \uD83D\uDE0A \uD83D\uDE42 \uD83D\uDE09 \uD83D\uDE0D \uD83E\uDD70 \uD83D\uDE18 \uD83D\uDE02 \uD83E\uDD23 \uD83D\uDE05 \uD83D\uDE07 \uD83E\uDD17 \uD83E\uDD14 \uD83D\uDE2E \uD83D\uDE2F \uD83D\uDE22 \uD83D\uDE2D \uD83D\uDE24 \uD83D\uDE34 \uD83E\uDD72 \uD83D\uDE43 \uD83D\uDE0C \uD83D\uDE0E \uD83E\uDD29 \uD83E\uDD73",
    "Hands" to "\uD83D\uDC4D \uD83D\uDC4E \uD83D\uDC4F \uD83D\uDE4C \uD83D\uDC50 \uD83E\uDD1D \uD83D\uDCAA \uD83D\uDC4B \u270B \uD83D\uDC4C \u270C\uFE0F \uD83E\uDD1E \uD83E\uDEF6 \uD83D\uDE47 \uD83E\uDDCE \uD83D\uDE4B",
    "Hearts" to "\u2764\uFE0F \uD83E\uDDE1 \uD83D\uDC9B \uD83D\uDC9A \uD83D\uDC99 \uD83D\uDC9C \uD83E\uDD0D \uD83E\uDD0E \uD83D\uDDA4 \uD83D\uDC96 \uD83D\uDC97 \uD83D\uDC95 \uD83D\uDC9E \uD83D\uDCAF \u2705 \u2757 \u2753",
    "Nature" to "\uD83C\uDF38 \uD83C\uDF3B \uD83C\uDF39 \uD83C\uDF33 \uD83C\uDF43 \uD83C\uDF19 \u26F0\uFE0F \uD83C\uDF0A \uD83D\uDC1F \uD83D\uDC26 \uD83E\uDD8B \uD83C\uDF3E",
).map { (t, s) -> t to s.split(" ") }

/** Has an attachment (a shared note card): the web never offers Edit on those. */
internal val FsMessage.hasAtt: Boolean get() = raw["att"].let { it != null && it !is JsonNull }

/** The web's mentionsMe: named, @everyone/@here, or a reply to me that pings. */
internal fun FsMessage.pings(me: String): Boolean {
    if (deleted || me.isEmpty()) return false
    if (mentionsMe(me)) return true
    val r = raw["replyTo"].obj() ?: return false
    return !r.b("deleted") && (raw["replyPing"] as? JsonPrimitive)?.content != "false" && r["sender"].obj()?.s("username") == me
}

/** The web's parseRef: "John 3:16", "psalms 23", "rom 8". */
internal fun parseRef(s: String): FsVerse? {
    val m = Regex("^(.+?)\\s+(\\d+)(?::(\\d+))?").find(s.trim()) ?: return null
    val name = m.groupValues[1].lowercase().replace(Regex("\\s+"), " ")
    var i = Books.all.indexOfFirst { it.name.lowercase() == name || (it.name == "Psalm" && name == "psalms") }
    if (i < 0) i = Books.all.indexOfFirst { it.name.lowercase().startsWith(name) }
    if (i < 0) return null
    val ch = minOf(m.groupValues[2].toInt(), Books.all[i].chapters)
    val v = m.groupValues[3].takeIf { it.isNotEmpty() }?.toInt()
    return FsVerse(Books.all[i].name + " " + ch + (v?.let { ":$it" } ?: ""), null, null, i, ch, v)
}

/** The web's mmss: "03:07", "1:02:05". */
internal fun mmss(ms: Long): String {
    val s = maxOf(0L, ms / 1000); val h = s / 3600; val m = s % 3600 / 60; val x = s % 60
    return (if (h > 0) "$h:" + m.toString().padStart(2, '0') else m.toString().padStart(2, '0')) + ":" + x.toString().padStart(2, '0')
}

/** The link the web makes for an invite (appUrl()?invite=code); the app's web build lives at this address. */
internal const val SITE_URL = "https://olivercraftboycompany-design.github.io/Bibley-/"
internal fun inviteUrl(code: String) = SITE_URL + "?invite=" + java.net.URLEncoder.encode(code, "UTF-8")
