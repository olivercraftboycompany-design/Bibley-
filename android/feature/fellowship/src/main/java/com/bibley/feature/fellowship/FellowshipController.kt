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
    private val scope: CoroutineScope,
    private val api: FsApi,
    private val kv: KvStore,
    private val live: LiveRooms,
    private val clock: () -> Long = System::currentTimeMillis,
    private val jitter: () -> Long = { Random.nextLong(400) },
    private val mentionsFlow: MutableStateFlow<Mentions?> = MutableStateFlow(null),
) {
    private val cache = FsCache(kv)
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
    private val lastChannel = HashMap<String, String>()
    private val readN = HashMap<String, Long>()

    // ---- start / pause ----

    /** Loads the account and the cached data. Safe to call again (reloads when the account changed). */
    suspend fun start() {
        val a = api.account()
        if (a?.id != account?.id || !started) {
            account = a
            room = null; community = null; section = Section.Home
            cache.load(a?.id)
            fromCache()
            seen = seenStore.all()
        }
        gate = when { a == null -> Gate.NO_ACCOUNT; !a.onNewServer -> Gate.MOVING; else -> gate.takeIf { it == Gate.EXPIRED } }
        started = true
    }

    /** The Fellowship tab is on screen: refresh, poll and keep the open room live. */
    fun resume() {
        if (active) return
        active = true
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

    /** Off screen (another tab, a web screen, the app in the background): the socket and the poll stop; the web's own poll carries badges. */
    fun pause() {
        if (!active) return
        active = false
        pollJob?.cancel(); pollJob = null
        wsClose()
        scope.launch { flushSave() }
    }

    private fun fromCache() {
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

    private suspend fun boot() {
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

    private fun failed(e: FsError) {
        when {
            e.signedOut -> { gate = if (e.moving) Gate.MOVING else Gate.EXPIRED; wsClose() }
            e.offline -> offline = true
            else -> loadFailed = chats == null
        }
    }

    fun retry() { loadFailed = false; offline = false; scope.launch { boot(); room?.let { reloadRoom(it) } } }

    // ---- navigation ----

    fun selectHome() { section = Section.Home; community = null }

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
        room = Room("channel:$chId", chId, serverId, ch?.name ?: cached?.s("name") ?: "channel", ch?.topic?.takeIf { it.isNotBlank() } ?: k?.name.orEmpty(), null, false,
            k?.joined ?: true, cached != null, cached?.get("messages").arr()?.mapNotNull { it.obj() }.orEmpty())
        sendError = null
        reloadRoom(room!!)
        wsSync(); pollSoon()
        scope.launch { val at = k?.lastAt ?: 0; if (at > 0) { seenStore.mark(serverId, at); seen = seenStore.all() } }
    }

    fun closeRoom() { room = null; sendError = null; wsSync(); pollSoon() }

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
        if (text.isEmpty() || !r.canPost || sending) return
        draft = ""; sending = true
        scope.launch {
            try {
                val m = if (r.isChat) api.sendMessage(r.id, text) else api.postToChannel(r.serverId!!, r.id, text)
                sendError = null
                if (m != null) appendMessages(listOf(m), r.key)
                if (r.isChat) refreshChats() else refreshComs()
            } catch (e: FsError) {
                if (draft.isEmpty()) draft = text
                sendError = e.message
                if (e.signedOut) failed(e)
            } finally { sending = false }
        }
    }

    private suspend fun refreshChats() = runCatching { val c = api.chats(); if (cache.set("chats", c)) { fromCache(); saveSoon() } }
    private suspend fun refreshComs() = runCatching { val c = api.communities(); if (cache.set("coms", c)) { fromCache(); saveSoon() } }
    private suspend fun refreshFriends() = runCatching {
        val f = api.get("/friends")
        cache.set("friends", JsonObject(mapOf("friends" to (f["friends"] ?: JsonArray(emptyList())), "requests" to (f["requests"] ?: JsonArray(emptyList())), "blocked" to (f["blocked"] ?: JsonArray(emptyList())))))
        fromCache(); saveSoon()
    }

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

    private fun cacheKey(room: String) = if (room.startsWith("chat:")) room else "ch:" + room.removePrefix("channel:")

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
    }

    // ---- poll (the web's pollNow / handlePoll) ----

    private var pollJob: Job? = null
    private var polling = false
    private var fails = 0
    private var sig: String = ""
    private var stamp: Long? = null
    private var kstamp: Long? = null
    private var reqs: Int? = null
    private var lastUnread: Int? = null
    private var edits: Long? = null

    internal fun pollDelay(): Long = when {
        fails > 0 -> minOf(60_000L, 2000L * (1L shl fails))
        incomingCall != null -> 2000
        room != null -> if (isLive && wsRoom == room?.key) 8000 else 2500
        else -> 8000
    }

    internal fun pollSoon(ms: Long? = null) {
        pollJob?.cancel(); pollJob = null
        if (!active || gate != null || account == null) return
        val wait = ms ?: pollDelay()
        pollJob = scope.launch { delay(wait); pollNow() }
    }

    private suspend fun pollNow() {
        if (polling || !active) return
        polling = true
        val r = room
        val q = linkedMapOf<String, Any?>("s" to sig)
        if (r != null) { q[if (r.isChat) "chat" else "channel"] = r.id; q["m"] = r.lastN; edits?.let { q["e"] = it } }
        try {
            val p = api.poll(q)
            fails = 0
            if (offline) offline = false
            handlePoll(p, r?.key)
        } catch (e: FsError) {
            if (e.signedOut) { polling = false; failed(e); return }
            fails = minOf(fails + 1, 5)
        }
        polling = false
        pollSoon()
    }

    private suspend fun handlePoll(p: JsonObject, key: String?) {
        p.s("s")?.let { sig = it } ?: p.l("s")?.let { sig = it.toString() }
        val call = p["call"].obj()
        incomingCall = call?.takeIf { it.s("myState") == "ringing" }?.let { it["callerUser"].obj()?.s("name") ?: it.s("title") ?: "Someone" }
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
    private fun saveSoon() {
        saveJob?.cancel()
        saveJob = scope.launch { delay(500); cache.save(clock()) }
    }

    private suspend fun flushSave() { if (saveJob?.isActive == true) { saveJob?.cancel(); cache.save(clock()) } }

    /** For tests: what the cache would save now. */
    internal fun cacheJson(): JsonElement? = cache.toJson(clock())
}
