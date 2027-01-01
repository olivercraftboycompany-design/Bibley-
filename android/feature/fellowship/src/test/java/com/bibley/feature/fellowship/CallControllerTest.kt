package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A WebRTC stand-in: records what the call asked of each peer connection. */
internal class FakeMedia : CallMedia {
    inner class Peer(val user: String, val initiator: Boolean, val ev: PeerEvents) : RtcPeer {
        var sig = "stable"; var conn = "new"; var remote: Sdp? = null; var local: Sdp? = null
        val ice = mutableListOf<IceCand>(); val sent = mutableListOf<String>(); var rolledBack = false; var closed = false
        var hearing = true; var cam = false; var slots = initiator; var assigned = false; var dcOpen = true
        override val signalingState get() = sig
        override val connectionState get() = conn
        override val hasRemoteDescription get() = remote != null
        override val hasVideoSlots get() = slots
        override suspend fun createOffer() = Sdp("offer", "v=0 offer from me to $user")
        override suspend fun createAnswer() = Sdp("answer", "v=0 answer from me to $user")
        override suspend fun setLocal(sdp: Sdp) { local = sdp; sig = if (sdp.type == "offer") "have-local-offer" else "stable" }
        override suspend fun setRemote(sdp: Sdp) { remote = sdp; sig = if (sdp.type == "offer") "have-remote-offer" else "stable" }
        override suspend fun rollback() { rolledBack = true; sig = "stable"; local = null }
        override suspend fun addIce(c: IceCand) { ice += c }
        override fun assignVideo() { assigned = true; slots = true }
        override fun addVideoSlots() { slots = true }
        override fun sendCamera(on: Boolean) { cam = on }
        override fun refreshMic() {}
        override fun sendData(text: String): Boolean { sent += text; return true }
        override val dataOpen get() = dcOpen
        override fun setRemoteAudio(on: Boolean) { hearing = on }
        override fun level() = 0f
        override fun remoteVideo(slot: String): Any? = null
        override fun close() { closed = true }
    }
    val peers = mutableListOf<Peer>()
    var micOn = true; var micStarted = 0; var clean: Boolean? = null; var camera = false
    override val available get() = true
    override suspend fun startMic(echo: Boolean, agc: Boolean, noise: Boolean, clean: Boolean): String? { micStarted++; return null }
    override fun setMicEnabled(on: Boolean) { micOn = on }
    override fun setClean(on: Boolean) { clean = on }
    override fun newPeer(user: String, initiator: Boolean, ice: List<String>, events: PeerEvents) = Peer(user, initiator, events).also { peers += it }
    override suspend fun startCamera(): String? { camera = true; return null }
    override fun stopCamera() { camera = false }
    override val cameraOn get() = camera
    override fun outputs() = listOf(AudioOut("speaker", "Speaker"), AudioOut("earpiece", "Phone"))
}

/**
 * Calls against a fake Worker and fake WebRTC, on virtual time: ringing and answering, offers to everyone already in
 * the call, answers and ICE (batched, early and queued), glare (username order), mute / deafen / clean voice over the
 * data channel and the Worker, the camera, syncing a passage, the poll's cadence, and hanging up with "bye".
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class CallControllerTest {
    private val t0 = 1_767_200_900_000L
    private val media = FakeMedia()
    private var callJson = """{"id":"call1","kind":"friend","title":"Ruth Abara","myState":"ringing","callerUser":{"username":"ruth","name":"Ruth Abara"},"people":[{"username":"ruth","name":"Ruth Abara","role":"Caller"}],"ringing":[]}"""
    private var signals = "[]"
    private val JOINED = """{"id":"call1","kind":"friend","title":"Ruth Abara","myState":"joined","callerUser":{"username":"ruth","name":"Ruth Abara"},"people":[{"username":"ruth","name":"Ruth Abara","role":"Caller"},{"username":"oliver","name":"Oliver","role":"Joined"}],"ringing":[]}"""

    private fun routes() = workerRoutes { m, p, _ ->
        when {
            p.startsWith("/poll") -> """{"ok":true,"s":5,"signals":$signals,"call":$callJson,"unread":0,"requests":0,"stamp":1}""".also { signals = "[]" }
            p == "/calls/call1/accept" -> { callJson = JOINED; """{"ok":true,${JOINED.removePrefix("{")}""" }
            m == "POST" && p == "/calls" -> """{"ok":true,"id":"call2","kind":"friend","title":"Samuel Kim","myState":"joined","people":[{"username":"oliver","name":"Oliver"}],"ringing":[{"username":"sam","name":"Samuel Kim"}]}"""
            else -> null
        }
    }

    private fun TestScope.controller(http: FakeHttp) =
        FellowshipController(backgroundScope, FsApi(http, signedInKv(), base = "https://api.test"), signedInKv(), FakeLive(), clock = { t0 + testScheduler.currentTime }, jitter = { 0 }, media = media)

    private fun signalsOf(http: FakeHttp, kind: String) = http.requests.filter { it.path.startsWith("/calls/") && it.path.endsWith("/signal") }
        .map { BibleyJson.parseToJsonElement(it.body!!).jsonObject }.filter { it["kind"]!!.jsonPrimitive.content == kind }

    @Test fun ringAnswerOfferAndHangUp() = runTest {
        val http = FakeHttp(routes()); val c = controller(http)
        val rang = mutableListOf<Pair<Boolean, Boolean>>()
        c.platform = object : FsPlatform { override fun ring(on: Boolean, sound: Boolean) { rang += on to sound } }
        c.start(); c.resume(); runCurrent(); advanceTimeBy(400); runCurrent()
        assertTrue(c.calls.incoming); assertEquals("Ruth Abara", c.calls.caller!!.name)
        assertEquals(true to true, rang.first())
        assertEquals("a ringing call polls every 2 s", 2000L, c.pollDelay())
        c.calls.accept(); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/calls/call1/accept" })
        assertTrue(c.calls.active); assertEquals(Page.Call, c.ui.page)
        assertEquals(1, media.micStarted)
        val offer = signalsOf(http, "offer").single()
        assertEquals("ruth", offer["to"]!!.jsonPrimitive.content)
        assertEquals("offer", offer["payload"]!!.jsonObject["type"]!!.jsonPrimitive.content)
        val p = media.peers.single(); assertTrue(p.initiator)
        // her answer and her ICE arrive on the poll
        signals = """[{"n":1,"call":"call1","from":"ruth","kind":"answer","payload":{"type":"answer","sdp":"v=0 hers"}},{"n":2,"call":"call1","from":"ruth","kind":"ice","payload":[{"candidate":"candidate:1 1 udp 1 1.2.3.4 5 typ host","sdpMid":"0","sdpMLineIndex":0}]}]"""
        advanceTimeBy(1300); runCurrent()
        assertEquals("v=0 hers", p.remote!!.sdp); assertEquals(1, p.ice.size)
        // my ICE goes out batched
        p.ev.onIce(IceCand("candidate:a", "0", 0)); p.ev.onIce(IceCand("candidate:b", "0", 0)); runCurrent(); advanceTimeBy(250); runCurrent()
        val ice = signalsOf(http, "ice").single()
        assertEquals(2, ice["payload"]!!.jsonArray.size); assertEquals("candidate:a", ice["payload"]!!.jsonArray[0].jsonObject["candidate"]!!.jsonPrimitive.content)
        c.calls.end(); runCurrent(); advanceTimeBy(2000); runCurrent()
        assertEquals("*", signalsOf(http, "bye").single()["to"]!!.jsonPrimitive.content)
        assertTrue(http.requests.any { it.path == "/calls/call1/leave" })
        assertNull(c.calls.id); assertTrue(p.closed); assertNull(c.ui.page)
    }

    @Test fun aCallRingsWhileOnlyWatching() = runTest {
        val http = FakeHttp(routes())
        val kv = signedInKv()
        kv.put(FsKeys.ON, "{\"on\":1}")
        val c = FellowshipController(backgroundScope, FsApi(http, kv, base = "https://api.test"), kv, FakeLive(), clock = { t0 + testScheduler.currentTime }, jitter = { 0 }, media = media)
        c.watch(); runCurrent(); advanceTimeBy(400); runCurrent()
        assertTrue(c.calls.incoming)
        c.resume(); runCurrent(); c.pause(); c.unwatch()
        assertTrue("a ringing call keeps its poll", c.calls.busy)
    }

    @Test fun anOfferIsAnsweredAndGlareFollowsUsernameOrder() = runTest {
        callJson = """{"id":"call1","kind":"friend","title":"Ruth","myState":"joined","people":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth"},{"username":"abe","name":"Abe"}]}"""
        val http = FakeHttp(routes()); val c = controller(http)
        c.start(); c.resume(); runCurrent()
        c.calls.setCall(BibleyJson.parseToJsonElement(callJson).jsonObject, "active"); runCurrent()
        // early ICE from ruth (before her offer) is kept for the connection
        c.calls.handleSignal(sig("ruth", "ice", """[{"candidate":"candidate:early","sdpMid":"0","sdpMLineIndex":0}]"""))
        c.calls.handleSignal(sig("ruth", "offer", """{"type":"offer","sdp":"v=0 ruth"}"""))
        val ruth = media.peers.single { it.user == "ruth" }
        assertFalse(ruth.initiator); assertTrue(ruth.assigned); assertEquals(listOf("candidate:early"), ruth.ice.map { it.candidate })
        assertEquals("answer", signalsOf(http, "answer").single()["payload"]!!.jsonObject["type"]!!.jsonPrimitive.content)
        // glare with abe: "abe" < "oliver", so I keep my offer and ignore his
        c.calls.offerTo("abe"); val abe = media.peers.single { it.user == "abe" }
        c.calls.handleSignal(sig("abe", "offer", """{"type":"offer","sdp":"v=0 abe"}"""))
        assertFalse(abe.rolledBack); assertEquals("have-local-offer", abe.sig)
        // glare with ruth's second offer while I am offering: "oliver" < "ruth", so I roll back and answer
        ruth.sig = "have-local-offer"
        c.calls.handleSignal(sig("ruth", "offer", """{"type":"offer","sdp":"v=0 ruth again"}"""))
        assertTrue(ruth.rolledBack)
        c.calls.handleSignal(sig("ruth", "bye", "{}"))
        assertTrue(ruth.closed)
        c.calls.end(); runCurrent()
    }

    @Test fun muteDeafenCleanCameraAndSync() = runTest {
        callJson = """{"id":"call1","kind":"friend","title":"Ruth","myState":"joined","people":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth"}]}"""
        val http = FakeHttp(routes()); val c = controller(http)
        c.start(); c.resume(); runCurrent()
        c.calls.setCall(BibleyJson.parseToJsonElement(callJson).jsonObject, "active"); runCurrent()
        c.calls.offerTo("ruth"); val p = media.peers.single()
        c.calls.toggleMute(); runCurrent()
        assertTrue(c.calls.muted); assertFalse(media.micOn)
        assertEquals("""{"muted":true}""", http.requests.last { it.path == "/calls/call1/mute" }.body)
        assertTrue(p.sent.any { it == """{"kind":"mute","muted":true}""" })
        c.calls.toggleMute(); runCurrent(); assertFalse(c.calls.muted)
        c.calls.setDeaf(true); assertTrue(c.calls.deafened); assertTrue(c.calls.muted); assertFalse(p.hearing)
        assertTrue(p.sent.any { it == """{"kind":"deaf","deaf":true}""" })
        c.calls.toggleMute() // unmuting while deafened undeafens and unmutes
        assertFalse(c.calls.deafened); assertFalse(c.calls.muted); assertTrue(p.hearing)
        c.calls.toggleClean(); assertEquals(false, media.clean); runCurrent()
        assertFalse(c.social.voiceClean)
        c.calls.toggleCamera(); runCurrent()
        assertTrue(c.calls.camOn); assertTrue(p.cam); assertTrue(p.sent.any { it == """{"kind":"media","cam":true,"screen":false}""" })
        c.calls.syncPassage("rom 8:28"); runCurrent()
        val sync = p.sent.map { BibleyJson.parseToJsonElement(it).jsonObject }.last { it["kind"]!!.jsonPrimitive.content == "sync" }
        assertEquals("Romans 8:28", sync["verse"]!!.jsonObject["ref"]!!.jsonPrimitive.content)
        assertEquals("Romans 8:28", c.calls.synced!!.ref)
        assertTrue("sent over the data channel, so not through the Worker", signalsOf(http, "sync").isEmpty())
        c.calls.syncPassage("Nowhere 99"); assertTrue(c.calls.flash!!.err)
        // a passage from the other side
        p.ev.onData("""{"kind":"sync","id":"x1","verse":{"ref":"John 3:16","b":42,"c":3,"v":16}}"""); runCurrent()
        assertEquals("ruth", c.calls.synced!!.from)
        p.ev.onData("""{"kind":"mute","muted":true}"""); runCurrent()
        assertTrue(c.calls.people.single { it.username == "ruth" }.muted)
        c.calls.end(); runCurrent()
        assertFalse(media.camera)
    }

    @Test fun startACallAddAFriendAndTheWorkerEndingIt() = runTest {
        callJson = "null"
        val http = FakeHttp(routes { m, p, _ -> if (p == "/calls/call2/invite") """{"ok":true,"id":"call2","kind":"group","title":"Call","people":[{"username":"oliver","name":"Oliver"}],"ringing":[{"username":"sam","name":"Samuel Kim"},{"username":"ana","name":"Ana"}]}""" else null })
        val c = controller(http)
        c.start(); c.resume(); runCurrent()
        c.calls.start("sam"); runCurrent()
        assertEquals("""{"type":"friend","id":"sam"}""", http.requests.single { it.method == "POST" && it.path == "/calls" }.body)
        assertTrue(c.calls.active); assertEquals("Samuel Kim", c.calls.otherName()); assertEquals("Ringing\u2026", c.calls.status())
        c.calls.start("ana"); assertEquals("End the current call before starting another.", c.ui.toastText)
        c.calls.addFriend("ana"); runCurrent()
        assertEquals("""{"username":"ana"}""", http.requests.single { it.path == "/calls/call2/invite" }.body)
        assertEquals(2, c.calls.ringing.size)
        assertEquals("settling calls poll fast", 1200L, c.pollDelay())
        // the Worker no longer has the call: it ended
        advanceTimeBy(1500); runCurrent()
        assertNull(c.calls.id); assertEquals("The call has ended", c.ui.toastText)
    }

    private fun sig(from: String, kind: String, payload: String): JsonObject =
        BibleyJson.parseToJsonElement("""{"n":9,"call":"call1","from":"$from","kind":"$kind","payload":$payload}""").jsonObject

    private fun routes(extra: (String, String, String?) -> String?): (String, String, String?) -> String {
        val base = routes()
        return { m, p, b -> extra(m, p, b) ?: base(m, p, b) }
    }
}
