package com.bibley.feature.fellowship

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlin.random.Random

/** Why Fellowship can't open: no account yet, an account still moving servers, or a sign-in that ended. */
enum class Gate { NO_ACCOUNT, MOVING, EXPIRED }

sealed interface Section {
    data object Home : Section
    data object Friends : Section
    data object Notes : Section
    data object Discover : Section
    data object Settings : Section
    data class Server(val id: String) : Section
}

/** The open conversation: a direct chat or a server channel. [key] is the live room ("chat:<id>" / "channel:<id>"). */
data class Room(
    val key: String,
    val id: String,
    val serverId: String?,
    val title: String,
    val subtitle: String,
    val username: String?,
    val online: Boolean,
    val canPost: Boolean,
    val loaded: Boolean,
    val raw: List<JsonObject>,
) {
    val isChat: Boolean get() = key.startsWith("chat:")
    val messages: List<FsMessage> by lazy { raw.mapNotNull(FsMessage::of) }
    val lastN: Long get() = maxN(raw)
}

/**
 * Native Fellowship's state and its live connection, ported from bibley-fellowship.js:
 * - the web's cache (bibley_fs_cache_v1) is drawn at once, then /bootstrap refreshes it;
 * - the open chat / channel keeps a WebSocket to its room; reconnects back off 1 s … 30 s and each (re)connect catches up
 *   over REST; while the socket is down the old 2.5 s message polling of /poll carries the messages (8 s while live);
 * - /poll also carries badges, mentions, the chat-list stamp and an incoming call (calls themselves stay on the web).
 * All state changes run on [scope] (the main thread in the app).
 */
class FellowshipController(
    internal val scope: CoroutineScope,
    internal val api: FsApi,
    internal val kv: KvStore,
    private val live: LiveRooms,
    private val clock: () -> Long = System::currentTimeMillis,
    private val jitter: () -> Long = { Random.nextLong(400) },
    private val mentionsFlow: MutableStateFlow<Mentions?> = MutableStateFlow(null),
    media: CallMedia = NoCallMedia,
) {
    internal val cache = FsCache(kv)
    internal val now: () -> Long get() = clock

    /** Pages, sheets, confirms, toasts and the inline status lines (the web's S.view, xsheet, BibleyDialog, toast, flash). */
    val ui = FsUi(scope, clock)
    /** Friends, shared notes, Discover, server admin and account setup (round 2). */
    val social = FsSocial(this)
    /** Voice and video calls over the web's signalling, with WebRTC behind [CallMedia]. */
    val calls = CallController(this, media)
    /** The reply or edit being written in the open room (the web's S.compose). */
    var compose by mutableStateOf<Compose?>(null)
    /** Clipboard, share sheet and the like (set by the platform seam). */
    var platform: FsPlatform = FsPlatform.None
    private val seenStore = FsSeen(kv)

    var account by mutableStateOf<FsAccount?>(null); private set
    var gate by mutableStateOf<Gate?>(null); private set
    var started by mutableStateOf(false); private set
    var me by mutableStateOf<FsUser?>(null); private set
    var status by mutableStateOf<String?>(null); private set
    var chats by mutableStateOf<List<ChatRow>?>(null); private set
    var servers by mutableStateOf<List<ServerRow>>(emptyList()); private set
    var friendsOnline by mutableStateOf<List<FsUser>>(emptyList()); private set
    var requests by mutableStateOf(0); private set
    var unread by mutableStateOf(0); private set
    var mentions by mutableStateOf(Mentions()); private set
    var seen by mutableStateOf<Map<String, Long>>(emptyMap()); private set
    var section by mutableStateOf<Section>(Section.Home); private set
    var community by mutableStateOf<Community?>(null); private set
    var room by mutableStateOf<Room?>(null); private set
    var offline by mutableStateOf(false); private set
    var loadFailed by mutableStateOf(false); private set
    var isLive by mutableStateOf(false); private set
    var incomingCall by mutableStateOf<String?>(null); private set
    var draft by mutableStateOf("")
    var sendError by mutableStateOf<String?>(null); private set
    var sending by mutableStateOf(false); private set

    /** For the tab badge while this controller knows the Worker's @mention counts. */
    val mentionCounts: StateFlow<Mentions?> = mentionsFlow

    private var active = false
    /** Another native screen is up: poll, slowly, only so that a call can ring. */
    private var watching = false
    private val lastChannel = HashMap<String, String>()
    private val readN = HashMap<String, Long>()

    // ---- start / pause ----

    /** Loads the account and the cached data. Safe to call again (reloads when the account changed). */
    suspend fun start() {
        val a = api.account()
        if (a?.id != account?.id || !started) {
            account = a
            leaveRoom(null)
            room = null; community = null; section = Section.Home
            cache.load(a?.id)
            fromCache()
            seen = seenStore.all()
        } else if (a != account) { // signed in again as the same person: use the new token everywhere
            if (a?.liveToken != account?.liveToken) wsClose() // the next wsSync opens the socket with it
            account = a
        }
        gate = when { a == null -> Gate.NO_ACCOUNT; !a.onNewServer -> Gate.MOVING; else -> gate.takeIf { it == Gate.EXPIRED } }
        started = true
    }

    /** The Fellowship tab is on screen: refresh, poll and keep the open room live. */
    fun resume() {
        if (active) return
        active = true
        social.setNoteVisible(true)
        scope.launch {
            start()
            if (gate != null && gate != Gate.EXPIRED) return@launch
            if (kv.get(FsKeys.ON) == null) kv.put(FsKeys.ON, onFlag())
            boot()
            room?.let { reloadRoom(it) }
            pollSoon(300)
            wsSync()
        }
    }

    /**
     * Off screen (another tab, a web screen, the app in the background): the socket and the poll stop; the web's own poll
     * carries badges. A call keeps its poll (signals, people joining) going, like the web's wanted() while S.call is set.
     */
    fun pause() {
        if (!active) return
        active = false
        social.setNoteVisible(false)
        if (!calls.busy && !watching) { pollJob?.cancel(); pollJob = null }
        wsClose()
        scope.launch { flushSave() }
    }

    /**
     * Fellowship is off screen but a native screen is up, where the page's own ring card cannot be seen.
     * Like the web's wanted(): only for someone with an account who has used Fellowship.
     */
    fun watch() {
        if (watching) return
        watching = true
        scope.launch {
            start()
            social.loadPrefs()
            if (kv.get(FsKeys.ON) != null) pollSoon(if (active) null else 300)
        }
    }

    fun unwatch() {
        watching = false
        if (!active && !calls.busy) { pollJob?.cancel(); pollJob = null }
    }

    /** The open room has the screen (true) or a page / the call room covers it. */
    val isActive: Boolean get() = active

    internal fun fromCache() {
        val m = cache["me"].obj()
        me = m?.get("user").obj()?.let(FsUser::of) ?: account?.let { FsUser(it.id, it.username, it.name, true) }
        status = m?.get("profile").obj()?.s("status")?.takeIf { it.isNotBlank() }
        chats = cache["chats"]?.let(ChatRow::list)
        servers = ServerRow.list(cache["coms"])
        val fr = cache["friends"].obj()
        friendsOnline = fr?.get("friends").arr()?.mapNotNull { it.obj()?.let(FsUser::of) }?.filter { it.online }.orEmpty()
        requests = fr?.get("requests").arr()?.count { it.obj()?.s("dir") == "in" } ?: 0
        unread = chats?.sumOf { it.unread } ?: 0
    }

    internal suspend fun boot() {
        try {
            val j = api.bootstrap()
            offline = false; loadFailed = false; gate = null
            cache.set("me", JsonObject(mapOf("user" to (j["user"] ?: JsonNull), "profile" to (j["profile"] ?: JsonNull))))
            j["chats"]?.let { cache.set("chats", it) }
            j["friends"]?.let { cache.set("friends", it) }
            j["communities"]?.let { cache.set("coms", it) }
            j["notes"]?.let { cache.set("notes", it) }
            shareReading(j["profile"].obj())
            Mentions.of(j["mentions"])?.let(::applyMentions)
            fromCache()
            saveSoon()
        } catch (e: FsError) {
            failed(e)
        }
    }

    private suspend fun shareReading(p: JsonObject?) {
        val v = (p?.get("shareReading") as? JsonPrimitive)?.content ?: return
        if (v == "true" || v == "false") kv.put(FsKeys.SHARE_READING, if (v == "true") "1" else "0")
    }

    internal fun failed(e: FsError) {
        when {
            e.signedOut -> { gate = if (e.moving) Gate.MOVING else Gate.EXPIRED; wsClose() }
            e.offline -> offline = true
            else -> loadFailed = chats == null
        }
    }

    /** After setting up an account here: load it and start as if Fellowship had just opened. */
    internal suspend fun restart() {
        start()
        if (gate != null) return
        if (kv.get(FsKeys.ON) == null) kv.put(FsKeys.ON, onFlag())
        boot(); pollSoon(300); wsSync()
    }

    fun retry() { loadFailed = false; offline = false; scope.launch { boot(); room?.let { reloadRoom(it) } } }

    // ---- navigation ----

    fun selectHome() { section = Section.Home; community = null }

    /** Friends, Shared Notes, Discover or Settings in the list column (the web's setSec). */
    fun selectSection(s: Section) {
        if (s is Section.Server) { selectServer(s.id); return }
        section = s; community = null
        when (s) {
            Section.Friends -> social.loadFriends()
            Section.Notes -> social.loadNotes()
            Section.Discover -> social.loadDiscover()
            else -> Unit
        }
    }

    fun selectServer(id: String) {
        section = Section.Server(id)
        community = Community.of(cache["com:$id"])
        scope.launch {
            try {
                val k = api.community(id)
                cache.set("com:$id", k); saveSoon()
                if (section == Section.Server(id)) community = Community.of(k)
                val at = Community.of(k)?.lastAt ?: servers.firstOrNull { it.id == id }?.lastAt ?: 0
                seenStore.mark(id, at); seen = seenStore.all()
            } catch (e: FsError) { failed(e) }
        }
    }

    fun openChat(id: String) {
        if (!ID_RE.matches(id)) return
        val row = chats?.firstOrNull { it.id == id }
        val cached = cache["chat:$id"].obj()
        leaveRoom("chat:$id")
        room = chatRoom(id, cached, row)
        sendError = null
        reloadRoom(room!!)
        wsSync(); pollSoon()
    }

    fun openChannel(serverId: String, channelId: String? = null) {
        val k = community?.takeIf { it.id == serverId } ?: Community.of(cache["com:$serverId"])
        val chId = channelId ?: lastChannel[serverId] ?: k?.channels?.firstOrNull()?.id ?: return
        if (!ID_RE.matches(chId)) return
        lastChannel[serverId] = chId
        val ch = k?.channels?.firstOrNull { it.id == chId }
        val cached = cache["ch:$chId"].obj()
        leaveRoom("channel:$chId")
        room = Room("channel:$chId", chId, serverId, ch?.name ?: cached?.s("name") ?: "channel", ch?.topic?.takeIf { it.isNotBlank() } ?: k?.name.orEmpty(), null, false,
            k?.joined ?: true, cached != null, cached?.get("messages").arr()?.mapNotNull { it.obj() }.orEmpty())
        sendError = null
        reloadRoom(room!!)
        wsSync(); pollSoon()
        scope.launch { val at = k?.lastAt ?: 0; if (at > 0) { seenStore.mark(serverId, at); seen = seenStore.all() } }
    }

    fun closeRoom() { leaveRoom(null); room = null; sendError = null; wsSync(); pollSoon() }

    /** What was being written belongs to the room it was written in: another room's composer starts empty, as on the web. */
    private fun leaveRoom(next: String?) {
        if (room?.key == next) return
        draft = ""; compose = null
        acJob?.cancel(); acItems = emptyList()
    }

    private fun chatRoom(id: String, c: JsonObject?, row: ChatRow?) = Room(
        "chat:$id", id, null, c?.s("title") ?: row?.title ?: "", "@" + (c?.s("username") ?: row?.username ?: ""),
        c?.s("username") ?: row?.username, c?.b("online") ?: row?.online ?: false, true, c != null,
        c?.get("messages").arr()?.mapNotNull { it.obj() }.orEmpty(),
    )

    private fun reloadRoom(r: Room) {
        scope.launch {
            try {
                val j = if (r.isChat) api.chat(r.id) else api.channel(r.serverId!!, r.id)
                val msgs = j["messages"].arr()?.mapNotNull { it.obj() }.orEmpty()
                cache.set(if (r.isChat) "chat:${r.id}" else "ch:${r.id}", j); saveSoon()
                val cur = room ?: return@launch
                if (cur.key != r.key) return@launch
                room = if (r.isChat) chatRoom(r.id, j, chats?.firstOrNull { it.id == r.id }).copy(raw = mergeMessages(msgs, cur.raw.filter { (it.l("n") ?: 0) > maxN(msgs) }))
                else cur.copy(title = j.s("name") ?: cur.title, subtitle = j.s("topic")?.takeIf { it.isNotBlank() } ?: cur.subtitle, loaded = true,
                    raw = mergeMessages(msgs, cur.raw.filter { (it.l("n") ?: 0) > maxN(msgs) }))
                offline = false
                markOpenRead()
            } catch (e: FsError) { failed(e); room?.takeIf { it.key == r.key && !it.loaded }?.let { room = it.copy(loaded = true) } }
        }
    }

    /** The open chat / channel is read up to its newest message: unread and @mentions there go, on every device. */
    private fun markOpenRead() {
        val r = room ?: return
        val n = r.lastN; if (n <= 0 || !active) return
        val pinged = mentions.inRoom(r.key) > 0
        val rowUnread = if (r.isChat) chats?.firstOrNull { it.id == r.id }?.unread ?: 0 else 0
        if ((readN[r.key] ?: 0) >= n && !pinged && rowUnread == 0) return
        readN[r.key] = maxOf(readN[r.key] ?: 0, n)
        if (pinged) applyMentions(mentions.cleared(r.key, r.serverId))
        if (rowUnread > 0) {
            val list = cache["chats"].arr()?.map { e -> val o = e.obj(); if (o != null && o.s("id") == r.id) JsonObject(o + ("unread" to JsonPrimitive(0))) else e }
            list?.let { cache.set("chats", JsonArray(it)); fromCache(); saveSoon() }
        }
        scope.launch {
            runCatching { if (r.isChat) api.markChatRead(r.id, n) else api.markChannelRead(r.serverId!!, r.id, n) }
        }
    }

    private fun applyMentions(m: Mentions) { mentions = m; mentionsFlow.value = m }

    // ---- sending ----

    fun send() {
        val text = draft.trim().take(2000)
        val r = room ?: return
        if (!r.canPost || sending) return
        val cp = compose?.takeIf { it.key == r.key }
        if (cp?.edit != null) { saveEdit(r, cp, text); return }
        if (text.isEmpty()) return
        val rp = cp?.reply
        draft = ""; sending = true
        if (rp != null) compose = null
        scope.launch {
            try {
                val m = if (r.isChat) api.sendMessage(r.id, text, rp?.id, cp?.ping ?: true) else api.postToChannel(r.serverId!!, r.id, text, rp?.id, cp?.ping ?: true)
                sendError = null
                if (m != null) appendMessages(listOf(m), r.key)
                if (r.isChat) refreshChats() else refreshComs()
            } catch (e: FsError) {
                if (room?.key == r.key) {
                    if (draft.isEmpty()) draft = text
                    if (rp != null && compose == null) compose = cp // the reply comes back if sending fails
                    sendError = e.message
                } else ui.toast("Not sent to ${r.title}: ${e.message}") // never into another conversation's composer
                if (e.signedOut) failed(e)
            } finally { sending = false }
        }
    }

    internal suspend fun refreshChats() = runCatching { val c = api.chats(); if (cache.set("chats", c)) { fromCache(); saveSoon() } }
    internal suspend fun refreshComs() = runCatching { val c = api.communities(); if (cache.set("coms", c)) { fromCache(); saveSoon() } }
    internal suspend fun refreshFriends() = runCatching {
        val f = api.get("/friends")
        cache.set("friends", JsonObject(mapOf("friends" to (f["friends"] ?: JsonArray(emptyList())), "requests" to (f["requests"] ?: JsonArray(emptyList())), "blocked" to (f["blocked"] ?: JsonArray(emptyList())))))
        fromCache(); saveSoon()
    }


    // ---- message actions (the web's openMsgSheet, toggleReaction, deleteMsg, startReply / startEdit / saveEdit, openReport) ----

    /** The web's whereNow(): the open chat, or the open server channel. */
    internal fun whereNow(): Where? {
        val r = room ?: return null
        return if (r.isChat) Where(chat = r.id) else Where(community = r.serverId, channel = r.id)
    }

    internal fun findMsg(id: String): FsMessage? = room?.messages?.firstOrNull { it.id == id }

    /** Replaces one message in the open room and its cache (an edit, a reaction change), like the web's patchMsg. */
    internal fun patchMsg(m: JsonObject) {
        val key = room?.key ?: return
        applyChange(JsonObject(mapOf("t" to JsonPrimitive("edit"), "room" to JsonPrimitive(key), "message" to m)))
    }

    fun startReply(id: String) {
        val m = findMsg(id) ?: return
        val r = room ?: return
        if (m.deleted) return
        val text = (m.text.ifEmpty { m.verse?.ref ?: if (m.hasAtt) "Shared note" else "" }).take(120)
        compose = Compose(r.key, ComposeReply(m.id, m.sender.name, m.sender.username, text), null, ping = m.sender.username != me?.username)
    }

    fun startEdit(id: String) {
        val m = findMsg(id) ?: return
        val r = room ?: return
        if (m.deleted || m.hasAtt) return
        compose = Compose(r.key, null, ComposeEdit(m.id, draft), ping = true)
        draft = m.text
    }

    fun cancelCompose() {
        val cp = compose; compose = null
        if (cp?.edit != null) draft = cp.edit.draft
    }

    fun togglePing() { compose = compose?.let { it.copy(ping = !it.ping) } }

    private fun saveEdit(r: Room, cp: Compose, text: String) {
        val e = cp.edit ?: return
        val w = whereNow() ?: return
        val m = findMsg(e.id)
        if (m != null && text == m.text) { cancelCompose(); return }
        if (text.isEmpty() && m?.verse == null) { deleteMessage(e.id, confirm = true); return }
        sending = true
        scope.launch {
            try {
                val upd = api.editMessage(w, e.id, text)
                if (compose === cp) { compose = null; draft = e.draft }
                sendError = null
                if (upd != null && room?.key == r.key) patchMsg(upd)
            } catch (x: FsError) {
                if (room?.key == r.key) sendError = x.message else ui.toast("Edit not saved in ${r.title}: ${x.message}")
                if (x.signedOut) failed(x)
            } finally { sending = false }
        }
    }

    /** Adds or takes back my reaction at once, then settles on what the Worker says (undone if it fails). */
    fun toggleReaction(id: String, emoji: String) {
        val m = findMsg(id) ?: return
        val w = whereNow() ?: return
        if (m.deleted) return
        val meU = me?.username.orEmpty()
        val had = m.reactions.firstOrNull { it.emoji == emoji }?.users?.contains(meU) == true
        val next = m.reactions.map { it.copy(users = it.users.toList()) }.toMutableList()
        val t = next.indexOfFirst { it.emoji == emoji }
        if (had) { val x = next[t]; next[t] = x.copy(count = x.count - 1, users = x.users - meU) }
        else if (t >= 0) { val x = next[t]; next[t] = x.copy(count = x.count + 1, users = x.users + meU) }
        else next += FsReaction(emoji, 1, listOf(meU))
        val oldRx = m.raw["reactions"] ?: JsonArray(emptyList())
        patchMsg(JsonObject(m.raw + ("reactions" to reactionsJson(next.filter { it.count > 0 }))))
        scope.launch {
            try {
                val j = api.react(w, id, emoji, !had)
                findMsg(id)?.let { now -> patchMsg(JsonObject(now.raw + ("reactions" to (j["reactions"] ?: JsonArray(emptyList()))))) }
            } catch (x: FsError) {
                findMsg(id)?.let { now -> patchMsg(JsonObject(now.raw + ("reactions" to oldRx))) }
                ui.toast(x.message ?: "Something went wrong.")
                if (x.signedOut) failed(x)
            }
        }
    }

    /** Whether I can delete someone else's message here (the web's canModDelete: the del permission, and a higher rank). */
    fun canModDelete(m: FsMessage): Boolean {
        val r = room ?: return false
        if (r.isChat) return false
        val k = community?.takeIf { it.id == r.serverId } ?: Community.of(cache["com:${r.serverId}"]) ?: return false
        if (!k.me.can("del")) return false
        val ms = Members.of(cache["mem:${r.serverId}"])
        val t = ms?.members?.firstOrNull { it.username == m.sender.username }
        return t == null || k.me.rank > t.rank
    }

    /** Deletes a message (mine, or as a moderator) after the web's confirm. */
    fun deleteMessage(id: String, confirm: Boolean = true) {
        val m = findMsg(id) ?: return
        val w = whereNow() ?: return
        if (m.deleted) return
        val key = room?.key ?: return
        val mine = m.sender.username == me?.username
        val go = {
            scope.launch {
                try {
                    api.deleteMessage(w, id)
                    applyChange(JsonObject(mapOf("t" to JsonPrimitive("delete"), "room" to JsonPrimitive(key), "id" to JsonPrimitive(id), "n" to JsonPrimitive(m.n))))
                    ui.toast("Message deleted")
                } catch (x: FsError) { ui.toast(x.message ?: "Something went wrong."); if (x.signedOut) failed(x) }
            }
            Unit
        }
        if (!confirm) { go(); return }
        ui.confirm(
            "Delete message?",
            if (mine) "Delete this message? Everyone here will see \u201cMessage deleted\u201d in its place."
            else "Delete @${m.sender.username}\u2019s message? Everyone here will see \u201cMessage deleted\u201d, and the deletion is logged for Bibley\u2019s moderators.",
            "Delete", danger = true,
        ) { if (compose?.edit?.id == id) cancelCompose(); go() }
    }

    /** "Mention @name": puts @name in the composer (the web's insertMention, at the end on a phone keyboard). */
    fun insertMention(username: String) {
        val d = draft
        draft = d + (if (d.isNotEmpty() && !d.last().isWhitespace()) " " else "") + "@" + username + " "
    }

    /** The reactions and who gave them (GET …/reactions), for the "who reacted" sheet. */
    suspend fun whoReacted(id: String): List<Pair<String, List<FsUser>>> {
        val w = whereNow() ?: return emptyList()
        val j = api.reactions(w, id)
        return j["reactions"].arr()?.mapNotNull { x ->
            x.obj()?.let { r -> r.s("e")?.let { e -> e to r["users"].arr()?.mapNotNull { u -> u.obj()?.let(FsUser::of) }.orEmpty() } }
        }.orEmpty()
    }

    /** POST /reports: a message or a person (optionally in a server). Returns whether it was already reported. */
    suspend fun report(reason: String, note: String, messageId: String?, username: String?, community: String?): Boolean {
        val body = JsonObject(buildMap {
            put("reason", JsonPrimitive(reason)); put("note", JsonPrimitive(note.trim()))
            if (messageId != null) put("message", JsonPrimitive(messageId)) else {
                put("username", JsonPrimitive(username.orEmpty()))
                if (community != null) put("community", JsonPrimitive(community))
            }
        })
        return api.report(body).b("already")
    }

    // ---- @ autocomplete (the web's acCandidates / acUpdate / acPick) ----

    /** The people the composer can @mention here; a server's list comes from its members (cached like mem:<id>). */
    var acItems by mutableStateOf<List<AcItem>>(emptyList()); private set
    private var acJob: Job? = null

    fun updateDraft(v: String) {
        draft = v.take(2000)
        acJob?.cancel()
        val mm = Regex("(^|\\s)@([A-Za-z0-9_-]{0,24})$").find(draft)
        if (mm == null) { acItems = emptyList(); return }
        val q = mm.groupValues[2].lowercase()
        acJob = scope.launch {
            val list = acCandidates()
            acItems = list.filter { x -> q.isEmpty() || x.username.lowercase().startsWith(q) || x.name.lowercase().split(Regex("\\s+")).any { it.startsWith(q) } }.take(8)
        }
    }

    fun pickMention(x: AcItem) {
        val mm = Regex("(^|\\s)@([A-Za-z0-9_-]{0,24})$").find(draft) ?: return
        draft = draft.substring(0, mm.range.first + mm.groupValues[1].length) + "@" + x.username + " "
        acItems = emptyList()
    }

    fun closeAc() { acItems = emptyList() }

    private suspend fun acCandidates(): List<AcItem> {
        val r = room ?: return emptyList()
        if (r.isChat) return r.username?.let { listOf(AcItem(it, r.title)) }.orEmpty()
        val kid = r.serverId ?: return emptyList()
        val ms = Members.of(cache["mem:$kid"]) ?: runCatching { api.members(kid).also { cache.set("mem:$kid", it) } }.getOrNull()?.let(Members::of)
        val meU = me?.username
        val out = ms?.members.orEmpty().filter { it.username != meU }.map { AcItem(it.username, it.name, it.color, it.role) }.toMutableList()
        val perms = ms?.me?.perms?.takeIf { it.isNotEmpty() } ?: (community?.takeIf { it.id == kid }?.me?.perms ?: emptyList())
        if ("everyone" in perms) { out += AcItem("everyone", "Notify everyone in this server", special = true); out += AcItem("here", "Notify everyone online now", special = true) }
        return out
    }

    /** The web's markSeen/readLine helpers need the clock; the UI's "ago" too. */
    internal fun clockNow(): Long = clock()

    /** Opens the direct chat with [username] (the web's fmsg): known chat, else POST /chats/direct. */
    fun messageFriend(username: String) {
        val known = chats?.firstOrNull { it.kind == "direct" && it.username == username }
        ui.closeAll()
        if (known != null) { section = Section.Home; community = null; openChat(known.id); return }
        scope.launch {
            try {
                val c = api.openDirectChat(username)
                val id = c.s("id") ?: return@launch
                section = Section.Home; community = null
                refreshChats()
                openChat(id)
            } catch (x: FsError) { ui.toast(x.message ?: "Something went wrong."); if (x.signedOut) failed(x) }
        }
    }

    /** Opens [serverId] with [channelId] from outside the rail (Discover preview, an accepted invite). */
    fun openServer(serverId: String, channelId: String? = null) {
        ui.closeAll()
        selectServer(serverId)
        if (channelId != null) openChannel(serverId, channelId)
    }

    /** After leaving or deleting a server: back to Direct Messages. */
    internal fun dropServer(id: String) {
        if (section == Section.Server(id)) { section = Section.Home; community = null }
        if (room?.serverId == id) closeRoom()
    }

    internal fun showCommunity(k: Community?) { community = k }

    // ---- messages arriving (socket or poll) ----

    internal fun appendMessages(msgs: List<JsonObject>, key: String) {
        val r = room
        if (r != null && r.key == key) {
            val merged = mergeMessages(r.raw, msgs)
            if (merged != r.raw) room = r.copy(raw = merged)
            cacheMessages(key, msgs)
            markOpenRead()
        } else cacheMessages(key, msgs)
    }

    internal fun cacheKey(room: String) = if (room.startsWith("chat:")) room else "ch:" + room.removePrefix("channel:")

    private fun cacheMessages(key: String, msgs: List<JsonObject>, replace: Boolean = false) {
        val dk = cacheKey(key)
        val d = cache[dk].obj() ?: return
        val have = d["messages"].arr()?.mapNotNull { it.obj() } ?: return
        val merged = mergeMessages(have, msgs, replace)
        if (merged != have && cache.set(dk, JsonObject(d + ("messages" to JsonArray(merged))))) saveSoon()
    }

    /** An edit, delete or reaction change pushed over the socket ({t, room, message} / {t, room, id, n, reactions}). */
    internal fun applyChange(j: JsonObject) {
        val key = j.s("room") ?: return
        val r = room?.takeIf { it.key == key }
        val dk = cacheKey(key)
        val list = r?.raw ?: cache[dk].obj()?.get("messages").arr()?.mapNotNull { it.obj() } ?: return
        val t = j.s("t")
        val msg: JsonObject = if (t == "edit") j["message"].obj() ?: return else {
            val id = j.s("id") ?: return
            val old = list.firstOrNull { it.s("id") == id } ?: return
            if (t == "delete") JsonObject(mapOf("id" to JsonPrimitive(id), "n" to (old["n"] ?: JsonNull), "at" to (old["at"] ?: JsonNull),
                "sender" to (old["sender"] ?: JsonNull), "deleted" to JsonPrimitive(true), "text" to JsonPrimitive(""), "verse" to JsonNull))
            else JsonObject(old + ("reactions" to (j["reactions"] ?: JsonArray(emptyList()))))
        }
        val id = msg.s("id")
        if (list.none { it.s("id") == id }) return
        if (r != null) room = r.copy(raw = r.raw.map { if (it.s("id") == id) msg else it })
        cacheMessages(key, listOf(msg), replace = true)
        if (t == "delete") compose?.let { cp -> if (cp.reply?.id == id || cp.edit?.id == id) cancelCompose() }
    }

    // ---- poll (the web's pollNow / handlePoll) ----

    private var pollJob: Job? = null // only the wait before the next poll; a request in flight is never cancelled
    private var polling = false
    private var askedMs: Long? = null // a sooner poll asked for while one was in flight
    private var fails = 0
    private var sig: String = ""
    private var stamp: Long? = null
    private var kstamp: Long? = null
    private var reqs: Int? = null
    private var lastUnread: Int? = null
    private var edits: Long? = null

    internal fun pollDelay(): Long = when {
        fails > 0 -> minOf(60_000L, 2000L * (1L shl fails))
        calls.pollDelay() != null -> calls.pollDelay()!!
        incomingCall != null -> 2000
        !active -> 10_000 // watching for a call: the web's rate with Fellowship closed (a ring lasts 45 s)
        room != null -> if (isLive && wsRoom == room?.key) 8000 else 2500
        else -> 8000
    }

    /** For the call controller: poll again now-ish (a call started, joined or ended). */
    internal fun pollAgain(ms: Long? = null) = pollSoon(ms)

    internal fun pollSoon(ms: Long? = null) {
        pollJob?.cancel(); pollJob = null
        if (polling) { if (ms != null) askedMs = minOf(askedMs ?: ms, ms); return } // pollNow schedules it when done
        if ((!active && !calls.busy && !watching) || gate != null || account == null) return
        val wait = ms ?: pollDelay()
        pollJob = scope.launch { delay(wait); scope.launch { pollNow() } }
    }

    private suspend fun pollNow() {
        if (polling || (!active && !calls.busy && !watching)) return
        polling = true
        val started = clock()
        val r = room?.takeIf { active }
        val q = linkedMapOf<String, Any?>("s" to sig)
        if (r != null) { q[if (r.isChat) "chat" else "channel"] = r.id; q["m"] = r.lastN; edits?.let { q["e"] = it } }
        // finally: leaving a screen can cancel a poll in flight, which must not block every later one.
        try {
            val p = api.poll(q)
            fails = 0
            if (offline) offline = false
            handlePoll(p, r?.key, started)
        } catch (e: FsError) {
            if (e.signedOut) failed(e) else fails = minOf(fails + 1, 5)
        } finally {
            polling = false
            val next = askedMs; askedMs = null
            pollSoon(next) // does nothing once signed out (gate is set) or off screen with no call
        }
    }

    private suspend fun handlePoll(p: JsonObject, key: String?, started: Long = clock()) {
        p.s("s")?.let { sig = it } ?: p.l("s")?.let { sig = it.toString() }
        val call = p["call"].obj()
        incomingCall = call?.takeIf { it.s("myState") == "ringing" }?.let { it["callerUser"].obj()?.s("name") ?: it.s("title") ?: "Someone" }
        calls.onPoll(p["signals"].arr()?.mapNotNull { it.obj() }.orEmpty(), call, started)
        // Only watching: the chat lists and badges wait for the tab (the page's poll keeps the badge).
        if (!active && !calls.busy) return
        val u = (p.l("unread") ?: 0).toInt(); val rq = (p.l("requests") ?: 0).toInt()
        val st = p.l("stamp") ?: 0; val ks = p.l("kstamp")
        val chatsChanged = stamp != null && (stamp != st || lastUnread != u)
        val reqChanged = reqs != null && reqs != rq
        val comsChanged = kstamp != null && ks != null && kstamp != ks
        stamp = st; reqs = rq; lastUnread = u; if (ks != null) kstamp = ks
        unread = u; requests = rq
        if (chatsChanged) refreshChats()
        if (reqChanged) refreshFriends()
        if (comsChanged) refreshComs()
        val msgs = p["messages"].arr()?.mapNotNull { it.obj() }.orEmpty()
        if (key != null && msgs.isNotEmpty() && room?.key == key) appendMessages(msgs, key)
        p["changed"].arr()?.mapNotNull { it.obj() }?.takeIf { key != null && room?.key == key }?.forEach { m ->
            applyChange(JsonObject(mapOf("t" to JsonPrimitive("edit"), "room" to JsonPrimitive(key!!), "message" to m)))
        }
        p.l("now")?.let { edits = it - 3000 }
        Mentions.of(p["mentions"])?.let(::applyMentions)
    }

    // ---- live socket (the web's wsSync / wsOpen / wsRetry) ----

    private var conn: LiveConnection? = null
    private var wsRoom = ""
    private var gen = 0
    private var tries = 0
    private var wasLive = false
    private var rx = 0L
    private var retryJob: Job? = null
    private var keepJob: Job? = null

    /** Rooms the socket is (or was asked to be) in; for tests. */
    internal val liveRoom: String get() = wsRoom

    internal fun wsSync() {
        val token = account?.liveToken
        val want = if (active && gate == null && token != null) room?.key?.takeIf { ROOM_RE.matches(it) }.orEmpty() else ""
        if (want.isEmpty()) { wsClose(); return }
        if (want == wsRoom && (conn != null || retryJob?.isActive == true)) return
        wsClose()
        wsRoom = want; tries = 0
        wsOpen(token!!)
    }

    private fun wsOpen(token: String) {
        val roomKey = wsRoom; if (roomKey.isEmpty()) return
        val g = ++gen
        val c = runCatching {
            live.open(roomKey, token, object : LiveListener {
                override fun onText(text: String) { scope.launch { if (g == gen) onLiveText(text) } }
                override fun onClosed() { scope.launch { if (g == gen) onLiveClosed() } }
            })
        }.getOrNull()
        if (c == null) { wsRetry(); return }
        conn = c; rx = clock()
        keepJob?.cancel()
        keepJob = scope.launch {
            while (true) {
                delay(25_000)
                if (g != gen) return@launch
                if (clock() - rx > 65_000) { val dead = conn; gen++; conn = null; isLive = false; runCatching { dead?.close() }; wsRetry(); return@launch }
                conn?.send("ping")
            }
        }
    }

    private fun onLiveText(text: String) {
        rx = clock()
        if (text == "pong") return
        val j = runCatching { BibleyJson.parseToJsonElement(text) }.getOrNull().obj() ?: return
        when (j.s("t")) {
            "hello" -> {
                val again = tries > 0 || wasLive
                isLive = true; tries = 0; wasLive = true
                pollSoon(if (again) 0 else 300) // catch up on anything posted while the socket was opening or down
            }
            "msg" -> {
                val m = j["message"].obj() ?: return
                val rk = j.s("room") ?: return
                if (rk != wsRoom) return
                appendMessages(listOf(m), rk)
                val sn = m["sender"].obj()?.s("username")
                if (sn != null && sn != me?.username && rk.startsWith("chat:")) scope.launch { refreshChats() }
            }
            "edit", "delete", "react" -> if (j.s("room") == wsRoom) applyChange(j)
        }
    }

    private fun onLiveClosed() {
        conn = null; isLive = false; keepJob?.cancel(); keepJob = null
        wsRetry()
    }

    private fun wsRetry() {
        retryJob?.cancel(); retryJob = null
        val token = account?.liveToken
        if (wsRoom.isEmpty() || token == null || !active) return
        val d = liveRetryDelay(tries, jitter())
        tries = minOf(tries + 1, 6)
        val target = wsRoom
        retryJob = scope.launch { delay(d); retryJob = null; if (wsRoom == target && conn == null) wsOpen(token) }
        pollSoon() // live is off now, so the message poll is back to 2.5 s
    }

    private fun wsClose() {
        gen++
        retryJob?.cancel(); retryJob = null; keepJob?.cancel(); keepJob = null
        val c = conn; conn = null; isLive = false; wsRoom = ""
        runCatching { c?.close() }
    }

    // ---- saving the web's cache ----

    private var saveJob: Job? = null
    internal fun saveSoon() {
        saveJob?.cancel()
        saveJob = scope.launch { delay(500); cache.save(clock()) }
    }

    private suspend fun flushSave() { if (saveJob?.isActive == true) { saveJob?.cancel(); cache.save(clock()) } }

    /** For tests: what the cache would save now. */
    internal fun cacheJson(): JsonElement? = cache.toJson(clock())
}
