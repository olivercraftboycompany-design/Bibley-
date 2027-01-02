package com.bibley.feature.fellowship

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.suspendCancellableCoroutine
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.Camera2Enumerator
import org.webrtc.CameraVideoCapturer
import org.webrtc.DataChannel
import org.webrtc.DefaultVideoDecoderFactory
import org.webrtc.DefaultVideoEncoderFactory
import org.webrtc.EglBase
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.MediaStreamTrack
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.RendererCommon
import org.webrtc.RtpReceiver
import org.webrtc.RtpTransceiver
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import org.webrtc.SurfaceTextureHelper
import org.webrtc.SurfaceViewRenderer
import org.webrtc.VideoSource
import org.webrtc.VideoTrack
import org.webrtc.audio.JavaAudioDeviceModule
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.sqrt

/*
 * The Android side of calls (Kotlin Multiplatform seam): WebRTC from io.getstream:stream-webrtc-android (org.webrtc),
 * the microphone through JavaAudioDeviceModule (hardware echo cancellation and noise suppression where the phone has
 * them), the front camera through Camera2, and the speaker / earpiece / Bluetooth through AudioManager.
 * "Clean my voice": the web runs its voiceclean WASM model on the microphone; here it switches WebRTC's own noise
 * suppression on the voice track friends hear (the same switch, bibley_voiceclean_v1, and the same place in the call).
 */
class WebRtcMedia(context: Context) : CallMedia {
    private val app = context.applicationContext
    private val audio = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var egl: EglBase? = null
    private var factory: PeerConnectionFactory? = null
    private var adm: JavaAudioDeviceModule? = null
    @Volatile private var micRms = 0f

    private var micSource: AudioSource? = null
    internal var micTrack: AudioTrack? = null; private set
    private var micOn = true
    private var opts = booleanArrayOf(true, true, true, true) // echo, agc, noise, clean
    private var trackN = 0

    private var capturer: CameraVideoCapturer? = null
    private var camHelper: SurfaceTextureHelper? = null
    private var camSource: VideoSource? = null
    internal var camTrack: VideoTrack? = null; private set
    private val peers = HashSet<WebRtcPeer>()
    private var output = "speaker"

    override val available: Boolean get() = true

    private fun ensure(): PeerConnectionFactory {
        factory?.let { return it }
        PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(app).createInitializationOptions())
        val e = EglBase.create(); egl = e
        val m = JavaAudioDeviceModule.builder(app)
            .setUseHardwareAcousticEchoCanceler(true)
            .setUseHardwareNoiseSuppressor(true)
            .setSamplesReadyCallback { s -> micRms = rms16(s.data) }
            .createAudioDeviceModule()
        adm = m
        val f = PeerConnectionFactory.builder()
            .setAudioDeviceModule(m)
            .setVideoEncoderFactory(DefaultVideoEncoderFactory(e.eglBaseContext, true, true))
            .setVideoDecoderFactory(DefaultVideoDecoderFactory(e.eglBaseContext))
            .createPeerConnectionFactory()
        factory = f
        return f
    }

    private fun rms16(b: ByteArray): Float {
        if (b.size < 2) return 0f
        val sb = ByteBuffer.wrap(b).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        var x = 0.0; val n = sb.remaining()
        for (i in 0 until n) { val v = sb.get(i) / 32768.0; x += v * v }
        return sqrt(x / n).toFloat()
    }

    private fun micConstraints(): MediaConstraints = MediaConstraints().apply {
        val (echo, agc, noise, clean) = opts.toList()
        mandatory.add(MediaConstraints.KeyValuePair("googEchoCancellation", echo.toString()))
        mandatory.add(MediaConstraints.KeyValuePair("googAutoGainControl", agc.toString()))
        mandatory.add(MediaConstraints.KeyValuePair("googNoiseSuppression", (clean || noise).toString()))
        mandatory.add(MediaConstraints.KeyValuePair("googHighpassFilter", clean.toString()))
    }

    private fun makeMicTrack() {
        val f = ensure()
        val old = micTrack; val oldSrc = micSource
        micSource = f.createAudioSource(micConstraints())
        micTrack = f.createAudioTrack("bibley-mic-" + (++trackN), micSource).also { it.setEnabled(micOn) }
        peers.forEach { it.refreshMic() }
        runCatching { old?.dispose() }; runCatching { oldSrc?.dispose() }
    }

    override suspend fun startMic(echo: Boolean, agc: Boolean, noise: Boolean, clean: Boolean): String? = try {
        opts = booleanArrayOf(echo, agc, noise, clean)
        audio.mode = AudioManager.MODE_IN_COMMUNICATION
        applyOutput()
        if (micTrack == null) makeMicTrack()
        null
    } catch (e: Throwable) { e.message ?: "unknown error" }

    override fun stopMic() {
        runCatching { micTrack?.dispose() }; runCatching { micSource?.dispose() }
        micTrack = null; micSource = null; micRms = 0f
        if (peers.isEmpty()) release()
    }

    override fun setMicEnabled(on: Boolean) { micOn = on; micTrack?.setEnabled(on) }
    override fun setClean(on: Boolean) { if (opts[3] != on) { opts[3] = on; if (micTrack != null) makeMicTrack() } }
    override fun micLevel(): Float = if (micOn) micRms else 0f

    override fun newPeer(user: String, initiator: Boolean, ice: List<String>, events: PeerEvents): RtcPeer? {
        val f = ensure()
        val p = WebRtcPeer(this, f, initiator, ice, events) { peers.remove(it) }
        if (!p.ok) return null
        peers += p
        return p
    }

    override suspend fun startCamera(): String? = try {
        val f = ensure()
        val en = Camera2Enumerator(app)
        val name = en.deviceNames.firstOrNull { en.isFrontFacing(it) } ?: en.deviceNames.firstOrNull() ?: throw IllegalStateException("none was found on this device")
        val cap = en.createCapturer(name, null) ?: throw IllegalStateException("none was found on this device")
        val helper = SurfaceTextureHelper.create("bibley-cam", egl!!.eglBaseContext)
        val src = f.createVideoSource(false)
        cap.initialize(helper, app, src.capturerObserver)
        cap.startCapture(640, 480, 24)
        capturer = cap; camHelper = helper; camSource = src
        camTrack = f.createVideoTrack("bibley-cam", src)
        null
    } catch (e: Throwable) { stopCamera(); e.message ?: "unknown error" }

    override fun stopCamera() {
        peers.forEach { it.sendCamera(false) }
        runCatching { capturer?.stopCapture() }; runCatching { capturer?.dispose() }
        runCatching { camTrack?.dispose() }; runCatching { camSource?.dispose() }; runCatching { camHelper?.dispose() }
        capturer = null; camTrack = null; camSource = null; camHelper = null
    }

    override val cameraOn: Boolean get() = camTrack != null
    override fun localVideo(): Any? = camTrack

    // ---- where the call plays (the web's "Play Call Audio On") ----

    override fun outputs(): List<AudioOut> {
        val out = arrayListOf(AudioOut("speaker", "Speaker"), AudioOut("earpiece", "Phone"))
        if (Build.VERSION.SDK_INT >= 31) audio.availableCommunicationDevices.forEach { d ->
            when (d.type) {
                AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET -> out += AudioOut("bt:${d.id}", d.productName?.toString()?.takeIf { it.isNotBlank() } ?: "Bluetooth")
                AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_USB_HEADSET -> out += AudioOut("wired:${d.id}", "Headset")
            }
        }
        return out
    }

    override fun output(): String = output
    override fun setOutput(id: String) { output = id; applyOutput() }

    @Suppress("DEPRECATION")
    private fun applyOutput() {
        if (Build.VERSION.SDK_INT >= 31) {
            val devs = audio.availableCommunicationDevices
            val want = when {
                output == "speaker" -> devs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                output == "earpiece" -> devs.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
                else -> devs.firstOrNull { output.endsWith(":" + it.id) }
            }
            if (want != null) audio.setCommunicationDevice(want)
        } else audio.isSpeakerphoneOn = output == "speaker"
    }

    override fun release() {
        if (peers.isNotEmpty()) return
        stopCamera()
        runCatching { micTrack?.dispose() }; runCatching { micSource?.dispose() }
        micTrack = null; micSource = null
        if (Build.VERSION.SDK_INT >= 31) runCatching { audio.clearCommunicationDevice() }
        audio.mode = AudioManager.MODE_NORMAL
    }

    internal val eglContext: EglBase.Context? get() = egl?.eglBaseContext

    override val video: (@Composable (track: Any, mirror: Boolean, modifier: Modifier) -> Unit) = { track, mirror, modifier -> VideoView(track as VideoTrack, mirror, modifier) }

    @Composable
    private fun VideoView(track: VideoTrack, mirror: Boolean, modifier: Modifier) {
        val ctx = eglContext ?: return
        val view = remember(track) { arrayOfNulls<SurfaceViewRenderer>(1) }
        AndroidView(modifier = modifier, factory = { c ->
            SurfaceViewRenderer(c).apply {
                init(ctx, null); setScalingType(RendererCommon.ScalingType.SCALE_ASPECT_FILL); setEnableHardwareScaler(true); setMirror(mirror)
                runCatching { track.addSink(this) }
                view[0] = this
            }
        }, update = { it.setMirror(mirror) })
        DisposableEffect(track) { onDispose { view[0]?.let { v -> runCatching { track.removeSink(v) }; runCatching { v.release() } } } }
    }
}

/** One org.webrtc PeerConnection, set up like the web's peer(): voice first, then (offering side) two video slots and the data channel. */
internal class WebRtcPeer(
    private val media: WebRtcMedia, private val f: PeerConnectionFactory, initiator: Boolean, ice: List<String>, private val ev: PeerEvents,
    private val onClose: (WebRtcPeer) -> Unit,
) : RtcPeer {
    private val stream = "bibley-" + CallController.randomId()
    private val pc: PeerConnection?
    // No RtpTransceiver / RtpSender is kept: pc.transceivers disposes every wrapper it handed out before (stream-webrtc
    // 1.3.10, addTransceiver's included), so each use looks its transceiver up again. Video slot 0 is "cam", 1 "screen".
    private var slots = false
    private var camMid: String? = null
    private var screenMid: String? = null
    private var dc: DataChannel? = null
    private var remoteAudio: AudioTrack? = null
    private var remoteAudioOn = true
    private val vt = java.util.concurrent.ConcurrentHashMap<String, VideoTrack>() // remote video by m-line id (mid)
    @Volatile private var lvl = 0f
    @Volatile private var closed = false
    val ok: Boolean get() = pc != null

    init {
        val cfg = PeerConnection.RTCConfiguration(ice.map { PeerConnection.IceServer.builder(it).createIceServer() }).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
        }
        pc = f.createPeerConnection(cfg, object : PeerConnection.Observer {
            override fun onSignalingChange(s: PeerConnection.SignalingState) {}
            override fun onIceConnectionChange(s: PeerConnection.IceConnectionState) {}
            override fun onConnectionChange(s: PeerConnection.PeerConnectionState) { ev.onState() }
            override fun onIceConnectionReceivingChange(b: Boolean) {}
            override fun onIceGatheringChange(s: PeerConnection.IceGatheringState) {}
            override fun onIceCandidate(c: IceCandidate) { ev.onIce(IceCand(c.sdp, c.sdpMid, c.sdpMLineIndex)) }
            override fun onIceCandidatesRemoved(c: Array<out IceCandidate>) {}
            override fun onAddStream(s: MediaStream) {}
            override fun onRemoveStream(s: MediaStream) {}
            override fun onDataChannel(d: DataChannel) { wireDc(d) }
            override fun onRenegotiationNeeded() {}
            override fun onAddTrack(r: RtpReceiver, s: Array<out MediaStream>) {}
            override fun onTrack(t: RtpTransceiver) {
                val tr = t.receiver.track() ?: return
                if (tr is AudioTrack) { remoteAudio = tr; tr.setEnabled(remoteAudioOn) }
                else if (tr is VideoTrack) {
                    // Only the mid here (signalling thread): which mid is cam or screen is noted in noteMids().
                    vt[t.mid ?: return] = tr
                    ev.onVideo()
                }
            }
        })
        if (pc != null) {
            val mic = media.micTrack
            if (mic != null) pc.addTrack(mic, listOf(stream))
            else pc.addTransceiver(MediaStreamTrack.MediaType.MEDIA_TYPE_AUDIO, RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.SEND_RECV, listOf(stream)))
            if (initiator) { addVideoSlots(); wireDc(pc.createDataChannel("bibley", DataChannel.Init())) }
            startLevels()
        }
    }

    private fun videoSlots(): List<RtpTransceiver> = pc?.transceivers.orEmpty().filter { it.mediaType == MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO && !it.isStopped }

    /** Mids exist once a description is set; remember which is which for remoteVideo(). */
    private fun noteMids() {
        if (closed) return
        val vs = videoSlots()
        camMid = vs.getOrNull(0)?.mid; screenMid = vs.getOrNull(1)?.mid
        if (vt.isNotEmpty()) ev.onVideo()
    }

    private fun wireDc(d: DataChannel) {
        dc = d
        d.registerObserver(object : DataChannel.Observer {
            override fun onBufferedAmountChange(p0: Long) {}
            override fun onStateChange() { if (d.state() == DataChannel.State.OPEN) ev.onDataOpen() }
            override fun onMessage(b: DataChannel.Buffer) {
                val bytes = ByteArray(b.data.remaining()); b.data.get(bytes)
                ev.onData(String(bytes, Charsets.UTF_8))
            }
        })
    }

    /** Remote voice level from the stats (inbound-rtp audioLevel), every 300 ms while the connection lives. */
    private fun startLevels() {
        Thread {
            while (!closed) {
                runCatching {
                    pc?.getStats { r ->
                        var x = 0.0
                        r.statsMap.values.forEach { s -> if (s.type == "inbound-rtp" && s.members["kind"] == "audio") (s.members["audioLevel"] as? Number)?.let { x = maxOf(x, it.toDouble()) } }
                        lvl = x.toFloat()
                    }
                }
                Thread.sleep(300)
            }
        }.apply { isDaemon = true; name = "bibley-call-levels" }.start()
    }

    override val signalingState: String get() = when (runCatching { pc?.signalingState() }.getOrNull()) {
        PeerConnection.SignalingState.STABLE -> "stable"
        PeerConnection.SignalingState.HAVE_LOCAL_OFFER -> "have-local-offer"
        PeerConnection.SignalingState.HAVE_REMOTE_OFFER -> "have-remote-offer"
        PeerConnection.SignalingState.HAVE_LOCAL_PRANSWER -> "have-local-pranswer"
        PeerConnection.SignalingState.HAVE_REMOTE_PRANSWER -> "have-remote-pranswer"
        else -> "closed"
    }

    override val connectionState: String get() = if (closed) "closed" else when (runCatching { pc?.connectionState() }.getOrNull()) {
        PeerConnection.PeerConnectionState.NEW -> "new"
        PeerConnection.PeerConnectionState.CONNECTING -> "connecting"
        PeerConnection.PeerConnectionState.CONNECTED -> "connected"
        PeerConnection.PeerConnectionState.DISCONNECTED -> "disconnected"
        PeerConnection.PeerConnectionState.FAILED -> "failed"
        else -> "closed"
    }

    @Volatile private var remoteSet = false
    override val hasRemoteDescription: Boolean get() = remoteSet
    override val hasVideoSlots: Boolean get() = slots

    private fun type(t: String) = when (t) { "offer" -> SessionDescription.Type.OFFER; "answer" -> SessionDescription.Type.ANSWER; "pranswer" -> SessionDescription.Type.PRANSWER; else -> SessionDescription.Type.ROLLBACK }

    private suspend fun create(offer: Boolean): Sdp = suspendCancellableCoroutine { k ->
        val o = object : SdpObserver {
            override fun onCreateSuccess(d: SessionDescription) { k.resume(Sdp(d.type.canonicalForm(), d.description)) }
            override fun onSetSuccess() {}
            override fun onCreateFailure(e: String?) { k.resumeWithException(IllegalStateException(e ?: "create failed")) }
            override fun onSetFailure(e: String?) {}
        }
        if (offer) pc!!.createOffer(o, MediaConstraints()) else pc!!.createAnswer(o, MediaConstraints())
    }

    private suspend fun set(local: Boolean, d: SessionDescription) = suspendCancellableCoroutine { k ->
        val o = object : SdpObserver {
            override fun onCreateSuccess(d: SessionDescription) {}
            override fun onSetSuccess() { k.resume(Unit) }
            override fun onCreateFailure(e: String?) {}
            override fun onSetFailure(e: String?) { k.resumeWithException(IllegalStateException(e ?: "set failed")) }
        }
        if (local) pc!!.setLocalDescription(o, d) else pc!!.setRemoteDescription(o, d)
    }

    override suspend fun createOffer() = create(true)
    override suspend fun createAnswer() = create(false)
    override suspend fun setLocal(sdp: Sdp) { set(true, SessionDescription(type(sdp.type), sdp.sdp)); noteMids() }
    override suspend fun setRemote(sdp: Sdp) { set(false, SessionDescription(type(sdp.type), sdp.sdp)); remoteSet = true; noteMids() }
    override suspend fun rollback() { set(true, SessionDescription(SessionDescription.Type.ROLLBACK, "")); noteMids() }
    override suspend fun addIce(c: IceCand) { pc?.addIceCandidate(IceCandidate(c.sdpMid ?: "0", c.sdpMLineIndex, c.candidate)) }

    override fun assignVideo() {
        val vs = videoSlots(); if (vs.isEmpty()) return
        slots = true
        vs.take(2).forEach { t ->
            if (t.direction == RtpTransceiver.RtpTransceiverDirection.RECV_ONLY || t.direction == RtpTransceiver.RtpTransceiverDirection.INACTIVE) t.setDirection(RtpTransceiver.RtpTransceiverDirection.SEND_RECV)
            runCatching { t.sender.setStreams(listOf(stream)) }
        }
        sendCamera(media.camTrack != null)
    }

    override fun addVideoSlots() {
        val p = pc ?: return
        if (slots) return
        val init = { RtpTransceiver.RtpTransceiverInit(RtpTransceiver.RtpTransceiverDirection.SEND_RECV, listOf(stream)) }
        p.addTransceiver(MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO, init())
        p.addTransceiver(MediaStreamTrack.MediaType.MEDIA_TYPE_VIDEO, init())
        slots = true
        if (media.camTrack != null) sendCamera(true)
    }

    override fun sendCamera(on: Boolean) {
        if (!slots || closed) return
        runCatching { videoSlots().firstOrNull()?.sender?.setTrack(if (on) media.camTrack else null, false) }
    }
    override fun refreshMic() {
        val t = media.micTrack ?: return
        if (closed) return
        runCatching { pc?.transceivers?.firstOrNull { it.mediaType == MediaStreamTrack.MediaType.MEDIA_TYPE_AUDIO }?.sender?.setTrack(t, false) }
    }

    override val dataOpen: Boolean get() = dc?.state() == DataChannel.State.OPEN
    override fun sendData(text: String): Boolean = runCatching { dc?.send(DataChannel.Buffer(ByteBuffer.wrap(text.toByteArray(Charsets.UTF_8)), false)) == true }.getOrDefault(false)

    override fun setRemoteAudio(on: Boolean) { remoteAudioOn = on; remoteAudio?.setEnabled(on) }
    override fun level(): Float = lvl
    override fun remoteVideo(slot: String): Any? = (if (slot == "screen") screenMid else camMid)?.let { vt[it] }?.takeIf { runCatching { it.state() != MediaStreamTrack.State.ENDED }.getOrDefault(false) }

    override fun close() {
        if (closed) return
        closed = true
        runCatching { dc?.unregisterObserver(); dc?.close() }
        runCatching { pc?.close() }
        runCatching { pc?.dispose() }
        onClose(this)
    }
}
