package com.bibley.feature.notebook.writings

import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.feature.notebook.data.str
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject

/** What a list shows instead of cards (bibley-writings.js stateHtml kinds). */
enum class WState { NONE, OK, SIGNED_OUT, NOT_READY, OFFLINE, ERROR }

/** The reader's copy of one writing: loaded, failed, or gone (deleted by its author). */
sealed interface Loaded {
    data class Ok(val w: Writing) : Loaded
    data class Failed(val e: WritingsError) : Loaded
}

/** The Post sheet's steps (bibley-writings.js postFromNote). */
sealed interface PostStep {
    data object SignIn : PostStep
    data class Invalid(val message: String) : PostStep
    data object Checking : PostStep
    data class Ask(val existing: Writing?, val warn: String?, val error: String? = null, val busy: Boolean = false) : PostStep
    data object AlmostReady : PostStep
    data class Done(val w: Writing, val updated: Boolean) : PostStep
    data class Failed(val message: String) : PostStep
}

/**
 * Writings (list, reader, comments, editors, delete) and posting a note, ported from bibley-writings.js. Holds Compose
 * state only (no Android), so it moves to commonMain unchanged.
 */
@Stable
class WritingsController(
    private val scope: CoroutineScope,
    val client: WritingsClient,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    var user by mutableStateOf<WUser?>(null); private set
    var signedIn by mutableStateOf(false); private set
    var listScope by mutableStateOf("all"); private set
    var query by mutableStateOf(""); private set
    val items = mutableStateListOf<Writing>()
    var next: String? = null; private set
    var done by mutableStateOf(false); private set
    var loading by mutableStateOf(false); private set
    var error by mutableStateOf<WritingsError?>(null); private set
    var state by mutableStateOf(WState.NONE); private set
    val cache = mutableStateMapOf<String, Loaded>()
    /** A short message the screen shows for a moment (the web's toast), drawn in-app. */
    var notice by mutableStateOf<String?>(null)
    var post by mutableStateOf<PostStep?>(null)
    private var seq = 0
    private var noticeJob: Job? = null
    private var queryJob: Job? = null

    fun say(msg: String) {
        notice = msg
        noticeJob?.cancel()
        noticeJob = scope.launch { delay(2800); if (notice == msg) notice = null }
    }

    fun start() = scope.launch { refreshAccount(); reset() }

    private suspend fun refreshAccount() { val a = client.account(); user = a?.user; signedIn = a != null }

    fun setScope(s: String) { if (s == listScope) return; listScope = s; reset() }

    /** Typing searches after a short pause (320 ms, like the web); [now] searches at once (Enter). */
    fun setQuery(q: String, now: Boolean = false) {
        queryJob?.cancel()
        queryJob = scope.launch {
            if (!now) delay(320)
            val v = q.trim()
            if (v != query) { query = v; reset() }
        }
    }

    fun reset() {
        seq++; items.clear(); next = null; done = false; error = null; state = WState.NONE; loading = false
        loadMore()
    }

    fun retry() { client.ready = null; reset() }

    fun loadMore() {
        if (loading || done || (error != null && items.isEmpty() && state != WState.NONE)) return
        val my = seq
        loading = true
        scope.launch {
            refreshAccount()
            if (!signedIn) { state = WState.SIGNED_OUT; loading = false; return@launch }
            try {
                val page = client.list(listScope, query, next)
                if (my != seq) return@launch
                val seen = items.map { it.id }.toHashSet()
                page.items.forEach { if (it.id.isNotEmpty() && seen.add(it.id)) items += it }
                done = page.items.isEmpty() || page.nextBefore == null || page.nextBefore == next
                next = page.nextBefore
                state = WState.OK; error = null
            } catch (e: WritingsError) {
                if (my != seq) return@launch
                error = e
                state = if (items.isNotEmpty()) WState.OK else kindState(e)
                if (items.isNotEmpty()) done = false
            } finally { if (my == seq) loading = false }
        }
    }

    private fun kindState(e: WritingsError) = when (e.kind) {
        WKind.NOT_READY -> WState.NOT_READY; WKind.SIGNED_OUT -> WState.SIGNED_OUT; WKind.OFFLINE -> WState.OFFLINE; else -> WState.ERROR
    }

    /** Clears a failed "load more" so its Try again can load the page again. */
    fun clearError() { error = null; loadMore() }

    // ---- reader -----------------------------------------------------------------------------------------------

    fun fetch(id: String, quiet: Boolean = false) = scope.launch {
        try { val w = client.get(id); cache[id] = Loaded.Ok(w); syncListItem(w) }
        catch (e: WritingsError) {
            if (!quiet) cache[id] = Loaded.Failed(e)
            if (e.kind == WKind.NOT_FOUND) { client.mapDropWriting(id); items.removeAll { it.id == id } }
        }
    }

    private fun syncListItem(w: Writing) {
        val i = items.indexOfFirst { it.id == w.id }
        if (i >= 0) items[i] = items[i].copy(title = w.title, excerpt = w.body.take(240), updatedAt = w.updatedAt, commentCount = w.comments.size, canEdit = w.canEdit)
    }

    fun isMe(u: WUser?): Boolean = u != null && user != null && u.username == user!!.username

    suspend fun comment(w: Writing, body: String): Boolean {
        val text = body.trim()
        if (text.isEmpty()) return false
        return try {
            val c = client.addComment(w.id, text)
            val nc = WComment(c?.str("id") ?: c?.get("id")?.toString()?.trim('"') ?: "c${clock()}", c?.str("body") ?: text,
                c?.get("author")?.let { WUser.of(it) } ?: user, (c?.get("created_at") as? kotlinx.serialization.json.JsonPrimitive)?.content?.toLongOrNull() ?: clock(), true)
            val nw = w.copy(comments = w.comments + nc, commentCount = w.comments.size + 1)
            cache[w.id] = Loaded.Ok(nw); syncListItem(nw)
            say("Comment posted"); true
        } catch (e: WritingsError) {
            say(if (e.kind == WKind.NOT_READY) "Writings is almost ready. Check back soon." else "Couldn't post: " + e.text); false
        }
    }

    fun deleteComment(w: Writing, cid: String) = scope.launch {
        try {
            client.deleteComment(w.id, cid)
            val nw = w.copy(comments = w.comments.filter { it.id != cid })
            cache[w.id] = Loaded.Ok(nw); syncListItem(nw); say("Comment deleted")
        } catch (e: WritingsError) { say("Couldn't delete: " + e.text) }
    }

    /** Deletes the writing for everyone. True when it is gone (the reader then closes). */
    suspend fun delete(w: Writing): Boolean = try {
        client.delete(w.id)
        cache.remove(w.id); items.removeAll { it.id == w.id }; client.mapDropWriting(w.id)
        say("Writing deleted"); true
    } catch (e: WritingsError) { say("Couldn't delete: " + e.text); false }

    /** Adds a friend as an editor. Returns an error to show under the field, or null when added. */
    suspend fun addEditor(w: Writing, input: String): String? {
        val u = input.trim().removePrefix("@")
        if (!Regex("^[A-Za-z0-9_-]{3,24}$").matches(u)) return "Usernames are 3-24 letters, numbers, _ or -"
        if (isMe(WUser(u, null)) || w.author?.username == u) return "That's you. You can always edit your own writing."
        if (w.editors.any { it.username.equals(u, ignoreCase = true) }) return "@$u can already edit this."
        return try {
            val found = try { client.lookupUser(u) } catch (e: WritingsError) { if (e.kind == WKind.NOT_FOUND) return "No Bibley user called @$u."; throw e }
            val name = found.username.ifEmpty { u }
            val eds = client.addEditor(w.id, name) ?: (w.editors + WUser(name, found.displayName))
            cache[w.id] = Loaded.Ok(w.copy(editors = eds)); say(found.name + " can now edit this"); null
        } catch (e: WritingsError) { if (e.kind == WKind.NOT_FOUND) "No Bibley user called @$u." else e.text }
    }

    fun removeEditor(w: Writing, username: String) = scope.launch {
        try {
            val eds = client.removeEditor(w.id, username) ?: w.editors.filter { it.username != username }
            cache[w.id] = Loaded.Ok(w.copy(editors = eds)); say("@$username removed")
        } catch (e: WritingsError) { say("Couldn't remove: " + e.text) }
    }

    /** Text for Copy (the web's copyText in the reader menu). */
    fun copyText(w: Writing): String = (if (w.title.isNotEmpty()) w.title + "\n\n" else "") + WritingsClient.plain(w.body) + "\n\n\u2014 " + (w.author?.name ?: "Someone") + " on Bibley"

    // ---- posting a note ---------------------------------------------------------------------------------------

    data class NoteToPost(val id: String, val title: String, val body: String)
    private var posting: NoteToPost? = null
    fun pendingNote(): NoteToPost? = posting

    /** The web's postFromNote(n): sign-in check, validation, then "Post" or "Update your post" for a note posted before. */
    fun postFromNote(n: NoteToPost) {
        posting = n
        scope.launch {
            refreshAccount()
            if (!signedIn) { post = PostStep.SignIn; return@launch }
            val title = WritingsClient.noteTitle(n.title, n.body)
            val body = n.body.trimEnd()
            WritingsClient.validate(title, body)?.let { post = PostStep.Invalid(it); return@launch }
            val prev = client.postedFor(n.id)
            if (prev == null) {
                if (client.ready == false) { runCatching { client.probe() }; if (client.ready == false) { post = PostStep.AlmostReady; return@launch } }
                post = PostStep.Ask(null, null); return@launch
            }
            post = PostStep.Checking
            try {
                val w = client.get(prev.id)
                val warn = w.updatedBy?.takeIf { !isMe(it) }?.let { "${it.name} (@${it.username}) edited this post ${WritingsClient.ago(w.updatedAt, clock())}. Updating replaces their changes with your note." }
                post = PostStep.Ask(w, warn)
            } catch (e: WritingsError) {
                when (e.kind) {
                    WKind.NOT_READY -> post = PostStep.AlmostReady
                    WKind.NOT_FOUND, WKind.FORBIDDEN -> { client.mapDropWriting(prev.id); post = PostStep.Ask(null, "Your earlier post isn't there anymore, so this will post it again.") }
                    WKind.SIGNED_OUT -> post = PostStep.SignIn
                    else -> post = PostStep.Failed(e.text)
                }
            }
        }
    }

    /** "Post as a new writing instead". */
    fun postAsNew() { post = PostStep.Ask(null, null) }

    /** The Post / Update post button. */
    fun confirmPost() {
        val n = posting ?: return
        val ask = post as? PostStep.Ask ?: return
        val existing = ask.existing
        post = ask.copy(busy = true, error = null)
        scope.launch {
            val title = WritingsClient.noteTitle(n.title, n.body)
            val body = n.body.trimEnd()
            try {
                var w = if (existing != null) client.save(existing.id, title, body, existing.version) else client.create(title, body)
                if (w == null || w.id.isEmpty()) w = (existing ?: Writing.of(JsonObject(emptyMap()))).copy(title = title, body = body)
                client.mapPut(n.id, w, clock())
                cache[w.id] = Loaded.Ok(w); items.removeAll { it.id == w.id }; if (state != WState.OK) state = WState.NONE
                post = PostStep.Done(w, existing != null)
            } catch (e: WritingsError) {
                val upd = existing != null
                post = when {
                    e.kind == WKind.NOT_READY -> PostStep.AlmostReady
                    e.kind == WKind.CONFLICT && upd && e.data != null -> {
                        val cur = ((e.data["writing"] ?: e.data["item"]) as? JsonObject ?: e.data.takeIf { it["id"] != null })?.let { Writing.of(it) }
                        if (cur?.version != null) PostStep.Ask(cur, ask.warn, (cur.updatedBy?.takeIf { !isMe(it) }?.let { it.name + " just edited this post. " } ?: "This post just changed. ") +
                            "Tap Update post again to replace it with your note, or open it in Writings first.")
                        else ask.copy(busy = false, error = e.text)
                    }
                    e.kind == WKind.NOT_FOUND && upd -> { client.mapDropWriting(existing!!.id); PostStep.Ask(null, "Your earlier post isn't there anymore, so this will post it again.") }
                    e.kind == WKind.FORBIDDEN && upd -> PostStep.Ask(null, "You can't edit that post anymore, so this will post a new one.")
                    else -> ask.copy(busy = false, error = e.text)
                }
            }
        }
    }

    fun closePost() { post = null }
}
