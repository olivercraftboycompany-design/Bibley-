package com.bibley.feature.account

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

data class FriendUser(val username: String, val displayName: String?, val avatar: String?) {
    /** bibley-friends.js nameOf. */
    val name: String get() = displayName?.takeIf { it.isNotBlank() } ?: username.ifBlank { "Someone" }
    val initial: String get() = (name.trim().firstOrNull() ?: '?').uppercaseChar().toString()
}

data class FriendRequest(val id: String, val user: FriendUser, val createdAt: Long)

/** GET /api/social/friends: {incoming:[{id,user,created_at}], outgoing:[…], friends:[user]}. */
data class FriendsList(val incoming: List<FriendRequest>, val outgoing: List<FriendRequest>, val friends: List<FriendUser>) {
    companion object {
        private fun user(o: JsonObject?) = FriendUser(o?.str("username").orEmpty(), o?.str("display_name"), o?.str("avatar"))
        private fun time(o: JsonObject, k: String): Long = (o[k] as? JsonPrimitive)?.let { it.longOrNull ?: it.doubleOrNull?.toLong() ?: it.content.toLongOrNull() } ?: 0
        private fun reqs(a: JsonArray?) = a.orEmpty().mapNotNull { e ->
            val o = e as? JsonObject ?: return@mapNotNull null
            FriendRequest(o.idText("id") ?: return@mapNotNull null, user(o["user"] as? JsonObject), time(o, "created_at"))
        }

        fun parse(j: JsonObject) = FriendsList(
            reqs(j["incoming"] as? JsonArray), reqs(j["outgoing"] as? JsonArray),
            (j["friends"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonObject)?.let(::user) },
        )
    }
}

/**
 * The Friends tab of bibley-friends.js (add by username, requests, your friends) on the same Supabase endpoints and
 * the same sign-in token. Feed, Groups and Encourage are still the web's (FriendsScreen opens them there).
 */
class FriendsController(
    private val scope: CoroutineScope,
    private val store: AccountStore,
    private val client: AccountClient,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    var account by mutableStateOf<Account?>(null); private set
    var friendsOn by mutableStateOf(true); private set
    var loaded by mutableStateOf(false); private set
    var list by mutableStateOf<FriendsList?>(null); private set
    var error by mutableStateOf<AccountError?>(null); private set
    var counts by mutableStateOf<Map<String, Int>>(emptyMap()); private set
    var busy by mutableStateOf<Set<String>>(emptySet()); private set
    var sending by mutableStateOf(false); private set
    var notice by mutableStateOf<String?>(null)

    fun start() {
        scope.launch { store.observeFriendsOn().collect { friendsOn = it } }
        scope.launch {
            store.observeAccount().collect { a ->
                val changed = a?.token != account?.token
                account = a; loaded = true
                if (changed) { list = null; error = null; counts = emptyMap(); if (a != null) refresh() }
            }
        }
    }

    fun refresh() {
        val a = account ?: return
        scope.launch { loadFriends(a) }
        scope.launch {
            val j = runCatching { client.socialMe(a.token) }.getOrNull() ?: return@launch
            val c = j["counts"] as? JsonObject ?: return@launch
            counts = c.mapNotNull { (k, v) -> (v as? JsonPrimitive)?.content?.toIntOrNull()?.let { k to it } }.toMap()
        }
    }

    private suspend fun loadFriends(a: Account) {
        try { list = FriendsList.parse(client.friends(a.token)); error = null } catch (e: AccountError) { error = e }
    }

    private fun act(key: String, work: suspend (Account) -> Unit) {
        val a = account ?: return
        if (key in busy) return
        busy = busy + key
        scope.launch {
            try { work(a) } catch (e: AccountError) { notice = e.message } finally { busy = busy - key }
        }
    }

    private fun bump(k: String, d: Int) { counts = counts + (k to maxOf(0, (counts[k] ?: 0) + d)) }

    /** Sends a friend request; [onSent] clears the field. */
    fun add(username: String, onSent: () -> Unit) {
        val a = account ?: return
        val u = username.trim().removePrefix("@")
        if (u.isEmpty() || sending) return
        sending = true
        scope.launch {
            try {
                val j = client.sendFriendRequest(a.token, u)
                val who = (j["user"] as? JsonObject)?.str("username") ?: u
                notice = if (j.str("status") == "accepted") "You and @$who are now friends" else "Friend request sent to @$who"
                onSent()
                loadFriends(a)
            } catch (e: AccountError) { notice = e.message } finally { sending = false }
        }
    }

    fun accept(r: FriendRequest) = act("a:" + r.id) { a ->
        val j = client.acceptFriendRequest(a.token, r.id)
        val u = (j["user"] as? JsonObject)?.let { FriendUser(it.str("username").orEmpty(), it.str("display_name"), it.str("avatar")) } ?: r.user
        notice = "You and ${u.name} are now friends"
        bump("requests", -1); loadFriends(a)
    }

    fun decline(r: FriendRequest) = act("d:" + r.id) { a -> client.declineFriendRequest(a.token, r.id); bump("requests", -1); loadFriends(a) }
    fun cancel(r: FriendRequest) = act("c:" + r.id) { a -> client.cancelFriendRequest(a.token, r.id); loadFriends(a) }
    fun remove(username: String) = act("r:$username") { a -> client.removeFriend(a.token, username); notice = "Removed @$username"; loadFriends(a) }

    fun ago(t: Long) = agoFriends(t, clock())

    companion object {
        /** bibley-friends.js ago(). */
        fun agoFriends(t: Long, now: Long): String {
            if (t <= 0) return ""
            val s = (now - t) / 1000.0
            return when {
                s < 60 -> "just now"
                s < 3600 -> "${(s / 60).toInt()}m ago"
                s < 86400 -> "${(s / 3600).toInt()}h ago"
                s < 7 * 86400 -> "${(s / 86400).toInt()}d ago"
                else -> {
                    val y = Calendar.getInstance().apply { time = Date(t) }.get(Calendar.YEAR)
                    val ny = Calendar.getInstance().apply { time = Date(now) }.get(Calendar.YEAR)
                    SimpleDateFormat(if (y == ny) "MMM d" else "MMM d, yyyy", Locale.getDefault()).format(Date(t))
                }
            }
        }
    }
}
