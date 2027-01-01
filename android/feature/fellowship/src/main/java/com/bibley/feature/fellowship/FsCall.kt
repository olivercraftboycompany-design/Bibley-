package com.bibley.feature.fellowship

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlin.random.Random
import com.bibley.core.ui.nav.CallGuard

/*
 * Voice and video calls, ported from bibley-fellowship.js (10.11): the same Worker endpoints (/calls …), the same
 * signalling (offer / answer / ice / sync / bye posted to /calls/<id>/signal and read back from /poll's signals), the same
 * mesh (one RTCPeerConnection per person, voice + two video slots "cam" and "screen" + a "bibley" data channel carrying
 * media / mute / deaf / sync), glare handled by username order, ICE batched 40 at a time every 200 ms.
 * WebRTC itself sits behind [CallMedia] (org.webrtc on Android), so this file has no android.* imports.
 */

data class Sdp(val type: String, val sdp: String)
data class IceCand(val candidate: String, val sdpMid: String?, val sdpMLineIndex: Int, val usernameFragment: String? = null)

/** What a peer connection tells the call (from any thread; the controller moves it to its own). */
interface PeerEvents {
    fun onIce(c: IceCand)
    fun onState()
    fun onDataOpen()
    fun onData(text: String)
    fun onVideo()
}

/** One RTCPeerConnection with its voice sender, video slots and data channel. */
interface RtcPeer {
    val signalingState: String
    val connectionState: String
    val hasRemoteDescription: Boolean
    val hasVideoSlots: Boolean
    suspend fun createOffer(): Sdp
    suspend fun createAnswer(): Sdp
    suspend fun setLocal(sdp: Sdp)
    suspend fun setRemote(sdp: Sdp)
    suspend fun rollback()
    suspend fun addIce(c: IceCand)
    /** Answering side: the offer made the video slots; send on them too (the web's assignVideo). */
    fun assignVideo()
    /** A connection made without video slots gets them (then renegotiate). */
    fun addVideoSlots()
    /** Puts my camera (or nothing) on the "cam" slot. */
    fun sendCamera(on: Boolean)
    /** Swaps the voice track (clean / raw, or a restarted microphone). */
    fun refreshMic()
    fun sendData(text: String): Boolean
    val dataOpen: Boolean
    /** Deafen: their voice silenced on this device. */
    fun setRemoteAudio(on: Boolean)
    fun level(): Float
    /** The remote video track for "cam" / "screen", when one arrived (an opaque handle for [CallMedia.Video]). */
    fun remoteVideo(slot: String): Any?
    fun close()
}

data class AudioOut(val id: String, val label: String)

/** WebRTC and the microphone / camera / speaker, per platform. */
interface CallMedia {
    val available: Boolean get() = false
    /** Starts the microphone; null when it works, else why not ("permission was not given"). */
    suspend fun startMic(echo: Boolean, agc: Boolean, noise: Boolean, clean: Boolean): String? = "calls are not available on this device"
    fun stopMic() {}
    fun setMicEnabled(on: Boolean) {}
    /** Clean my voice: noise suppression on the track friends hear. */
    fun setClean(on: Boolean) {}
    fun micLevel(): Float = 0f
    fun newPeer(user: String, initiator: Boolean, ice: List<String>, events: PeerEvents): RtcPeer? = null
    suspend fun startCamera(): String? = "a camera is not available"
    fun stopCamera() {}
    val cameraOn: Boolean get() = false
    fun localVideo(): Any? = null
    fun outputs(): List<AudioOut> = emptyList()
    fun output(): String = ""
    fun setOutput(id: String) {}
    fun release() {}
    /** Draws a video track (local or remote) at the modifier; mirrored for my own camera. Null: no video on this platform. */
    val video: (@Composable (track: Any, mirror: Boolean, modifier: Modifier) -> Unit)? get() = null
}

object NoCallMedia : CallMedia

data class CallPerson(val username: String, val name: String, val role: String, val muted: Boolean)
data class Synced(val ref: String, val b: Int?, val c: Int?, val v: Int?, val from: String)

/** The peer as the call sees it (the web's RTC.peers entry). */
internal class PeerSlot(val u: String, val rtc: RtcPeer) {
    val out = ArrayList<IceCand>()
    val q = ArrayList<IceCand>()
    var ready = false
    var iceJob: Job? = null
    var media: Pair<Boolean, Boolean>? = null
    var deaf = false
    var level = 0f
}

class CallController(private val c: FellowshipController, val media: CallMedia) {
    private val scope get() = c.scope
    private val api get() = c.api

    var id by mutableStateOf<String?>(null); private set
    var phase by mutableStateOf<String?>(null); private set
    var kind by mutableStateOf("friend"); private set
    var title by mutableStateOf(""); private set
    var people by mutableStateOf<List<CallPerson>>(emptyList()); private set
    var ringing by mutableStateOf<List<FsUser>>(emptyList()); private set
    var caller by mutableStateOf<FsUser?>(null); private set
    var muted by mutableStateOf(false); private set
    var deafened by mutableStateOf(false); private set
    var clean by mutableStateOf(true); private set
    var speaking by mutableStateOf<String?>(null); private set
    var synced by mutableStateOf<Synced?>(null); private set
    var startedAt by mutableStateOf(0L); private set
    var micState by mutableStateOf("off"); private set
    var micWhy by mutableStateOf(""); private set
    var camOn by mutableStateOf(false); private set
    var addable by mutableStateOf<List<Friend>?>(null); private set
    var addOpen by mutableStateOf(false)
    var syncOpen by mutableStateOf(false)
    var outOpen by mutableStateOf(false)
    var syncRef by mutableStateOf("")
    var flash by mutableStateOf<Flash?>(null); private set
    /** Bumps when a peer's state, media or video changes, so the call room redraws. */
    var tick by mutableStateOf(0); private set
    var outLabel by mutableStateOf("Speaker"); private set

    private var since = 0L
    private var joinedAt = 0L
    private var preDeafMuted = false
    private val peers = LinkedHashMap<String, PeerSlot>()
    private val early = HashMap<String, MutableList<IceCand>>()
    private val seen = HashSet<String>()
    private val levels = HashMap<String, Float>()
    private val chain = Mutex()
    private var micJob: Job? = null
    private var endedId: String? = null
    private var endedAt = 0L
    private var speakJob: Job? = null

    /** A call exists (ringing or running): the poll keeps going even off screen. */
    val busy: Boolean get() = id != null
    val active: Boolean get() = phase == "active"
    val incoming: Boolean get() = phase == "incoming"
    private val me: String get() = c.me?.username.orEmpty()

    private fun redraw() { tick++ }
    private fun say(msg: String?, err: Boolean = false) { flash = msg?.let { Flash(it, err) } }

    fun peerState(u: String): String = peers[u]?.rtc?.connectionState ?: "new"
    fun peerDeaf(u: String): Boolean = if (u == me) deafened else peers[u]?.deaf == true
    fun isMuted(p: CallPerson): Boolean = if (p.username == me) muted else p.muted

    /** A remote or my own camera track to draw (the web's camOf / vidTrack). */
    fun camOf(u: String): Any? = if (u == me) (if (camOn) media.localVideo() else null) else peers[u]?.let { p -> if (p.media?.first == true) p.rtc.remoteVideo("cam") else null }
    /** Someone is sharing a screen: (username, track). */
    fun screen(): Pair<String, Any>? {
        for (p in peers.values) if (p.media?.second == true) p.rtc.remoteVideo("screen")?.let { return p.u to it }
        return null
    }

    /** The poll's cadence while a call rings or runs (the web's pollDelay). */
    internal fun pollDelay(): Long? = when (phase) {
        "incoming" -> 2000
        "active" -> {
            val settling = c.now() - joinedAt < 25_000 || peers.values.any { it.rtc.connectionState != "connected" } || ringing.isNotEmpty()
            if (settling) 1200 else 3000
        }
        else -> null
    }

    // ---- the poll (the web's handlePoll call part) ----

    internal fun onPoll(signals: List<JsonObject>, call: JsonObject?, started: Long) {
        signals.forEach(::onSignal)
        if (call != null) {
            val cid = call.s("id")
            // a poll sent before I hung up or declined may still say "ringing": don't bring that call back
            if (id == null && call.s("myState") == "ringing") { if (cid != endedId || started > endedAt) setCall(call, "incoming") }
            else if (id != null && id == cid) {
                if (active && call.s("myState") == "joined") {
                    val before = people.joinToString { it.username + if (it.muted) "m" else "" } + "|" + ringing.size
                    fill(call)
                    reconcile()
                    val after = people.joinToString { it.username + if (it.muted) "m" else "" } + "|" + ringing.size
                    if (before != after) redraw()
                } else if (incoming && call.s("myState") != "ringing") setCall(null, null)
            }
        } else if (id != null && started > since + 500) {
            val was = phase
            setCall(null, null)
            c.ui.toast(if (was == "incoming") "Missed call" else "The call has ended")
        }
    }

    private fun fill(call: JsonObject) {
        call.s("id")?.let { id = it }
        kind = call.s("kind") ?: kind
        title = call.s("title") ?: title
        call["people"].arr()?.let { a -> people = a.mapNotNull { x -> x.obj()?.let { p -> p.s("username")?.let { CallPerson(it, p.s("name") ?: it, p.s("role") ?: "", p.b("muted")) } } } }
        call["ringing"].arr()?.let { a -> ringing = a.mapNotNull { it.obj()?.let(FsUser::of) } } ?: run { if (call.containsKey("ringing")) ringing = emptyList() }
        call["callerUser"].obj()?.let { caller = FsUser.of(it) }
    }

    /** The web's setCall: null ends everything; "active" the first time starts the mic, timers and the keep-alive. */
    internal fun setCall(call: JsonObject?, ph: String?) {
        if (call == null || ph == null) {
            val had = id != null
            if (had) { endedId = id; endedAt = c.now() }
            c.platform.ring(false, false)
            rtcStop(); micStop()
            id = null; phase = null; people = emptyList(); ringing = emptyList(); caller = null; synced = null; speaking = null
            addOpen = false; syncOpen = false; outOpen = false; flash = null; camOn = false
            speakJob?.cancel(); speakJob = null
            if (had) c.platform.callOngoing(false, "")
            c.ui.remove { it == Page.Call }
            if (c.ui.sheet == Sheet.CallMore) c.ui.sheet = null
            c.pollAgain(); return
        }
        val same = id == call.s("id")
        val wasActive = same && phase == "active"
        if (!same) { muted = false; deafened = false; synced = null; speaking = null; since = c.now(); startedAt = c.now(); clean = c.social.voiceClean; outLabel = "Speaker" }
        fill(call); phase = ph
        if (ph == "incoming") c.platform.ring(true, c.social.pref("ring"))
        if (ph == "active") c.platform.ring(false, false)
        if (ph == "active" && !wasActive) {
            joinedAt = c.now()
            if (c.social.pref("muteJoin") && !muted) { muted = true; scope.launch { runCatching { api.setMuted(id!!, true) } } }
            c.platform.callOngoing(true, otherName())
            micStart()
            startTimers()
        }
        if (ph == "active") reconcile()
        redraw()
        c.pollAgain(if (ph == "active" && !wasActive) 200 else null)
    }

    /** The other person (a 1-on-1 call) or the call's title, for the pill and the room header. */
    fun otherName(): String {
        val o = if (kind == "group") null else people.firstOrNull { it.username != me }?.name ?: ringing.firstOrNull()?.name ?: caller?.takeIf { it.username != me }?.name
        return o ?: title.ifEmpty { "Call" }
    }
    fun otherUser(): String? = if (kind == "group") null else people.firstOrNull { it.username != me }?.username ?: ringing.firstOrNull()?.username ?: caller?.takeIf { it.username != me }?.username

    // ---- starting, answering, ending ----

    fun start(username: String) {
        if (id != null) { c.ui.toast("End the current call before starting another."); return }
        CallGuard.endAiCall?.invoke() // one call at a time, as on the web
        scope.launch {
            try {
                if (!c.platform.permission("mic")) { c.ui.toast("Bibley needs the microphone for calls."); return@launch }
                val call = api.startCall(username)
                setCall(call, "active"); expand()
            } catch (e: FsError) { if (e.signedOut) c.failed(e) else c.ui.toast(e.message ?: "Something went wrong.") }
        }
    }

    fun accept() {
        val cid = id ?: return
        c.platform.ring(false, false)
        CallGuard.endAiCall?.invoke()
        scope.launch {
            try {
                c.platform.permission("mic")
                val call = api.acceptCall(cid)
                setCall(call, "active")
                micStart()?.join()
                for (p in people) if (p.username != me) scope.launch {
                    try { offerTo(p.username) } catch (e: Exception) { say("Could not reach @${p.username}: " + ((e as? FsError)?.message ?: e.message ?: "unknown error"), true) }
                }
                expand()
            } catch (e: FsError) { setCall(null, null); if (e.signedOut) c.failed(e) else c.ui.toast(e.message ?: "Something went wrong.") }
        }
    }

    fun decline() = end()

    /** Tells the others first ("bye" closes their connection to us at once), then leaves (or declines) on the Worker. */
    fun end() {
        val cid = id ?: return
        val was = phase
        setCall(null, null)
        scope.launch {
            if (was == "active") withTimeoutOrNull(1500) { runCatching { api.signal(cid, "*", "bye", JsonObject(emptyMap())) } }
            runCatching { if (was == "incoming") api.declineCall(cid) else api.endCall(cid) }
        }
    }

    fun expand() { if (id != null && c.ui.page != Page.Call) c.ui.push(Page.Call) }
    fun minimize() { c.ui.remove { it == Page.Call } }

    // ---- microphone, mute, deafen, clean voice ----

    private fun micStart(): Job? {
        micJob?.let { if (it.isActive || micState == "on") return it }
        micState = "asking"
        val j = scope.launch {
            val ok = c.platform.permission("mic")
            if (id == null) { micState = "off"; return@launch }
            val why = if (!ok) "permission was not given" else media.startMic(c.social.pref("echo"), c.social.pref("agc"), c.social.pref("noise"), clean)
            if (id == null) { media.stopMic(); micState = "off"; return@launch }
            if (why == null) { micState = "on"; micWhy = ""; media.setMicEnabled(!muted); peers.values.forEach { it.rtc.refreshMic() }; c.platform.callOngoing(true, otherName()) }
            else { micState = "denied"; micWhy = why }
            redraw()
        }
        micJob = j
        return j
    }

    private fun micStop() { micJob?.cancel(); micJob = null; media.stopMic(); micState = "off"; micWhy = "" }

    fun retryMic() { micJob = null; micState = "off"; micStart() }

    fun micStatus(): String = when (micState) {
        "asking" -> "Asking for the microphone\u2026"
        "denied" -> "The microphone is not available: $micWhy."
        "on" -> if (muted) "Muted" else "Microphone on"
        else -> ""
    }

    fun setMuted(m: Boolean, quiet: Boolean = false) {
        val cid = id ?: return
        muted = m
        media.setMicEnabled(!m)
        peers.values.forEach { dcSend(it, buildJsonObject { put("kind", "mute"); put("muted", m) }) }
        scope.launch { runCatching { api.setMuted(cid, m) } }
        if (!quiet) redraw()
    }

    /** Mute button: while deafened it undeafens and unmutes (the web's setDeaf(false, false)). */
    fun toggleMute() { if (deafened) setDeaf(false, false) else setMuted(!muted) }

    fun setDeaf(on: Boolean, micAfter: Boolean? = null) {
        if (id == null) return
        if (on && !deafened) preDeafMuted = muted
        val mic = if (on) true else micAfter ?: preDeafMuted
        deafened = on
        peers.values.forEach { it.rtc.setRemoteAudio(!on); dcSend(it, buildJsonObject { put("kind", "deaf"); put("deaf", on) }) }
        if (mic != muted) setMuted(mic, true)
        redraw()
    }

    fun toggleClean() {
        clean = !clean
        c.social.switchVoiceClean(clean)
        media.setClean(clean)
        peers.values.forEach { it.rtc.refreshMic() }
        redraw()
    }

    // ---- camera (phones don't share their screen, like the web's canScreen on mobile; they do see a shared screen) ----

    fun toggleCamera() {
        if (id == null) return
        scope.launch {
            if (camOn) { media.stopCamera(); camOn = false; sendVideo(); redraw(); return@launch }
            if (!c.platform.permission("camera")) { say("Camera is not available: permission was not given.", true); return@launch }
            val why = media.startCamera()
            if (why != null) { say("Camera is not available: $why.", true); return@launch }
            if (id == null) { media.stopCamera(); return@launch }
            camOn = true; sendVideo(); redraw()
        }
    }

    private fun mediaState() = buildJsonObject { put("kind", "media"); put("cam", camOn); put("screen", false) }

    private fun sendVideo() {
        peers.values.forEach { p ->
            if (p.rtc.hasVideoSlots) p.rtc.sendCamera(camOn)
            else if (camOn) { p.rtc.addVideoSlots(); p.rtc.sendCamera(true); renegotiate(p) }
            dcSend(p, mediaState())
        }
    }

    private fun renegotiate(p: PeerSlot) {
        scope.launch {
            val cid = id ?: return@launch
            if (peers[p.u] !== p) return@launch
            if (p.rtc.signalingState != "stable") { delay(600); renegotiate(p); return@launch }
            runCatching { val o = p.rtc.createOffer(); p.rtc.setLocal(o); api.signal(cid, p.u, "offer", sdpJson(o)) }
        }
    }

    // ---- speaker, add friend, sync scripture, call notebook ----

    fun outputs(): List<AudioOut> = media.outputs()
    fun setOutput(o: AudioOut) { media.setOutput(o.id); outLabel = o.label.take(24); outOpen = false; redraw() }

    fun openAdd() {
        addOpen = !addOpen
        if (!addOpen) return
        scope.launch {
            c.refreshFriends()
            val fr = FriendsData.of(c.cache["friends"])?.friends.orEmpty()
            addable = fr.filter { f -> people.none { it.username == f.username } && ringing.none { it.username == f.username } }
        }
    }

    fun addFriend(u: String) {
        val cid = id ?: return
        scope.launch {
            try {
                val call = api.addToCall(cid, u)
                fill(call); addable = addable?.filter { it.username != u }
                say("Ringing @$u."); redraw()
            } catch (e: FsError) { say(e.message, true) }
        }
    }

    fun syncPassage(ref: String) {
        val cid = id ?: return
        val p = parseRef(ref)
        if (p == null) { say("Type a passage such as John 3:16.", true); return }
        val sid = randomId()
        seen += sid
        val verse = buildJsonObject { put("ref", p.ref); p.b?.let { put("b", it) }; p.c?.let { put("c", it) }; if (p.v != null) put("v", p.v) else put("v", JsonNull) }
        val msg = JsonObject(mapOf("kind" to JsonPrimitive("sync"), "id" to JsonPrimitive(sid), "verse" to verse))
        var viaDc = 0
        peers.values.forEach { if (it.rtc.dataOpen && it.rtc.sendData(msg.text())) viaDc++ }
        scope.launch {
            if (viaDc < peers.size || peers.isEmpty()) runCatching { api.signal(cid, "*", "sync", JsonObject(mapOf("id" to JsonPrimitive(sid), "verse" to verse))) }
        }
        synced = Synced(p.ref, p.b, p.c, p.v, me); syncOpen = false; say(null)
    }

    /**
     * The call's shared Notebook page (POST /calls/<id>/notebook, made once per call for everyone on it) opens in the
     * native Study Notebook as a shared note with live editing, like the web's callnotepill → BibleyStudyNB.openShared.
     */
    fun callNotebook(monthDay: String) {
        val cid = id ?: return
        val t = "Call notes \u00b7 " + title.ifEmpty { "Call" } + " \u00b7 " + monthDay
        scope.launch {
            try {
                val nid = api.callNotebook(cid, t).s("id") ?: throw FsError("Couldn't open the call notebook.")
                c.platform.open(FellowshipRoutes.NOTEBOOK, mapOf(FellowshipRoutes.ARG_SHARED to nid))
            } catch (e: FsError) {
                if (e.signedOut) c.failed(e) else say(e.message ?: "Couldn't open the call notebook.", true)
            }
        }
    }

    // ---- peers and signalling (the web's peer / offerTo / onSignal / handleSignal / flushIce / closePeer) ----

    private fun peer(u: String, initiator: Boolean): PeerSlot? {
        peers[u]?.let { p -> if (p.rtc.connectionState == "failed" || p.rtc.connectionState == "closed") closePeer(u) else return p }
        lateinit var slot: PeerSlot
        val rtc = media.newPeer(u, initiator, FsApi.ICE, object : PeerEvents {
            override fun onIce(c: IceCand) { scope.launch { if (peers[u] === slot) { slot.out += c; flushIce(slot) } } }
            override fun onState() {
                scope.launch {
                    if (peers[u] !== slot) return@launch
                    if (slot.rtc.connectionState == "failed" && id != null) say("Could not connect audio with @$u. A strict network or firewall may be blocking the call.", true)
                    redraw()
                }
            }
            override fun onDataOpen() { scope.launch { if (peers[u] === slot) { dcSend(slot, mediaState()); if (deafened) dcSend(slot, buildJsonObject { put("kind", "deaf"); put("deaf", true) }) } } }
            override fun onData(text: String) { scope.launch { if (peers[u] === slot) onDc(slot, text) } }
            override fun onVideo() { scope.launch { redraw() } }
        }) ?: return null
        slot = PeerSlot(u, rtc)
        peers[u] = slot
        if (deafened) rtc.setRemoteAudio(false)
        if (camOn && rtc.hasVideoSlots) rtc.sendCamera(true)
        early.remove(u)?.let { slot.q.addAll(it) }
        return slot
    }

    private fun onDc(p: PeerSlot, text: String) {
        val m = runCatching { com.bibley.core.model.store.BibleyJson.parseToJsonElement(text) }.getOrNull().obj() ?: return
        when (m.s("kind")) {
            "sync" -> applySync(m, p.u)
            "media" -> { p.media = m.b("cam") to m.b("screen"); redraw() }
            "mute" -> { people = people.map { if (it.username == p.u) it.copy(muted = m.b("muted")) else it }; redraw() }
            "deaf" -> { p.deaf = m.b("deaf"); redraw() }
        }
    }

    private fun dcSend(p: PeerSlot, m: JsonObject) { if (p.rtc.dataOpen) p.rtc.sendData(m.text()) }

    private fun flushIce(p: PeerSlot) {
        if (!p.ready || p.out.isEmpty() || id == null) return
        p.iceJob?.cancel()
        p.iceJob = scope.launch {
            delay(200)
            val cid = id ?: return@launch
            val batch = p.out.take(40); repeat(batch.size) { p.out.removeAt(0) }
            if (batch.isNotEmpty()) runCatching { api.signal(cid, p.u, "ice", JsonArray(batch.map(::iceJson))) }
            if (p.out.isNotEmpty()) flushIce(p)
        }
    }

    private fun closePeer(u: String) {
        val p = peers.remove(u) ?: return
        p.iceJob?.cancel()
        runCatching { p.rtc.close() }
        levels.remove(u)
        redraw()
    }

    private fun rtcStop() {
        peers.keys.toList().forEach(::closePeer)
        early.clear(); seen.clear(); levels.clear()
        if (camOn) media.stopCamera()
    }

    private fun reconcile() {
        if (!active) return
        val here = people.map { it.username }.toSet()
        peers.keys.toList().forEach { if (it !in here) closePeer(it) }
    }

    internal suspend fun offerTo(u: String) {
        val cid = id ?: return
        micStart()?.join()
        val p = peer(u, true) ?: throw FsError("calls are not available on this device")
        val o = p.rtc.createOffer()
        p.rtc.setLocal(o)
        api.signal(cid, u, "offer", sdpJson(o))
        p.ready = true; flushIce(p)
    }

    private fun onSignal(sg: JsonObject) {
        scope.launch { chain.withLock { runCatching { handleSignal(sg) } } }
    }

    internal suspend fun handleSignal(sg: JsonObject) {
        val cid = id ?: return
        if (sg.s("call") != cid || !active) return
        val u = sg.s("from") ?: return
        when (sg.s("kind")) {
            "offer" -> {
                micStart()?.join()
                val old = peers[u]
                if (old != null && old.rtc.signalingState == "have-local-offer") { if (me < u) old.rtc.rollback() else return }
                val p = peer(u, false) ?: return
                p.rtc.setRemote(sdpOf(sg["payload"].obj()) ?: return)
                p.rtc.assignVideo()
                if (camOn) p.rtc.sendCamera(true)
                addQueued(p)
                val ans = p.rtc.createAnswer()
                p.rtc.setLocal(ans)
                api.signal(cid, u, "answer", sdpJson(ans))
                p.ready = true; flushIce(p)
            }
            "answer" -> {
                val p = peers[u] ?: return
                if (p.rtc.signalingState == "have-local-offer") { p.rtc.setRemote(sdpOf(sg["payload"].obj()) ?: return); addQueued(p) }
            }
            "ice" -> {
                val list = sg["payload"].arr()?.mapNotNull { iceOf(it.obj()) }.orEmpty()
                val p = peers[u]
                if (p == null) { early.getOrPut(u) { ArrayList() }.addAll(list); return }
                if (!p.rtc.hasRemoteDescription) { p.q.addAll(list); return }
                for (x in list) runCatching { p.rtc.addIce(x) }
            }
            "sync" -> applySync(sg["payload"].obj(), u)
            "bye" -> closePeer(u)
        }
    }

    private suspend fun addQueued(p: PeerSlot) { val q = p.q.toList(); p.q.clear(); for (x in q) runCatching { p.rtc.addIce(x) } }

    private fun applySync(m: JsonObject?, from: String) {
        if (m == null) return
        val v = m["verse"].obj() ?: return
        if (id == null) return
        m.s("id")?.let { if (!seen.add(it)) return }
        synced = Synced(v.s("ref") ?: return, v.l("b")?.toInt(), v.l("c")?.toInt(), v.l("v")?.toInt(), from)
        say("@$from shared ${synced!!.ref} with the call.")
        redraw()
    }

    // ---- who is speaking (the web's 150 ms level check) ----

    private fun startTimers() {
        speakJob?.cancel()
        speakJob = scope.launch {
            while (active) {
                delay(150)
                val lv = HashMap<String, Float>()
                lv[me] = if (muted) 0f else media.micLevel()
                peers.values.forEach { lv[it.u] = it.rtc.level() }
                lv.forEach { (u, x) -> levels[u] = (levels[u] ?: 0f) * 0.5f + x * 0.5f }
                var best: String? = null; var top = 0.012f
                levels.forEach { (u, x) -> if (x > top && (u != me || !muted)) { top = x; best = u } }
                if (best != speaking) speaking = best
            }
        }
    }

    /** The pill's status line (the web's pillStatus). */
    fun status(): String {
        val sp = speaking?.let { s -> people.firstOrNull { it.username == s && it.username != me } }
        if (sp != null) return sp.name + " is speaking"
        val d = if (deafened) "Deafened \u00b7 " else ""
        if (people.size < 2) return d + if (ringing.isNotEmpty() || kind != "group") "Ringing\u2026" else "Waiting for others\u2026"
        if (peers.isNotEmpty() && peers.values.none { it.rtc.connectionState == "connected" }) return d + "Connecting\u2026"
        return d.ifEmpty { if (muted) "Muted \u00b7 " else "" } + if (kind == "group") "Voice connected \u00b7 ${people.size} people" else "Voice connected"
    }

    companion object {
        internal fun sdpJson(s: Sdp) = buildJsonObject { put("type", s.type); put("sdp", s.sdp) }
        internal fun sdpOf(o: JsonObject?): Sdp? = o?.let { j -> j.s("type")?.let { t -> Sdp(t, j.s("sdp").orEmpty()) } }
        internal fun iceJson(c: IceCand): JsonElement = JsonObject(buildMap {
            put("candidate", JsonPrimitive(c.candidate)); put("sdpMid", c.sdpMid?.let(::JsonPrimitive) ?: JsonNull); put("sdpMLineIndex", JsonPrimitive(c.sdpMLineIndex))
            c.usernameFragment?.let { put("usernameFragment", JsonPrimitive(it)) }
        })
        internal fun iceOf(o: JsonObject?): IceCand? = o?.let { j -> j.s("candidate")?.let { IceCand(it, j.s("sdpMid"), (j.l("sdpMLineIndex") ?: 0).toInt(), j.s("usernameFragment")) } }
        internal fun randomId(): String { val a = "abcdefghijklmnopqrstuvwxyz0123456789"; return (1..10).map { a[Random.nextInt(a.length)] }.joinToString("") }
        internal fun jsq(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("<", "\\u003c") + "\""
    }
}
