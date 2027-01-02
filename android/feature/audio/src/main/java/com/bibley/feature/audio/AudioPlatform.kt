package com.bibley.feature.audio

// Android-only audio in one place (the KMP seam): the device voice (TextToSpeech), recorded narration (Media3),
// Bibley Voice's sound out (AudioTrack), audio focus, online state, and the one player the app shares (NativeAudio).
// Everything else in feature:audio is plain Kotlin behind Speaker / NaturalVoice / RecordedAudio / PcmOut.

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DataSpec
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.CacheWriter
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.bibley.core.data.BibleyData
import com.bibley.feature.audio.kokoro.BibleyVoiceModel
import com.bibley.feature.audio.kokoro.KokoroSpeaker
import com.bibley.feature.audio.kokoro.OrtKokoroRuntime
import com.bibley.feature.audio.kokoro.PcmOut
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.Future

/**
 * Android's TextToSpeech, the same engine and setup as the app's TtsBridge (the web's device voice): the best English
 * voice by the web's score, the reader's rate, one utterance per line. Calls made before the engine is ready wait.
 */
class AndroidSpeaker(context: Context, private val onUnavailable: () -> Unit = {}) : Speaker {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ready = false
    private var failed = false
    private val waiting = ArrayDeque<() -> Unit>()
    override var listener: Speaker.Listener? = null

    private fun ensure() {
        if (tts != null || failed) return
        tts = TextToSpeech(app) { status ->
            main.post {
                if (status == TextToSpeech.SUCCESS) {
                    ready = true
                    tts?.setOnUtteranceProgressListener(progress)
                    pickVoice()
                    while (waiting.isNotEmpty()) waiting.removeFirst().invoke()
                } else {
                    failed = true; waiting.clear(); onUnavailable()
                }
            }
        }
    }

    private fun whenReady(block: () -> Unit) {
        ensure()
        if (failed) { onUnavailable(); return }
        if (ready) block() else waiting.addLast(block)
    }

    /** bestDeviceVoice() over the installed voices (not-yet-downloaded ones left out, as TtsBridge does). */
    private fun pickVoice() {
        val engine = tts ?: return
        val usable = runCatching { engine.voices.orEmpty() }.getOrDefault(emptySet<Voice>())
            .filterNot { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED in it.features.orEmpty() }
            .sortedWith(compareBy<Voice>({ it.locale.toLanguageTag() }, { it.isNetworkConnectionRequired }, { it.name }))
        val best = bestDeviceVoice(usable.map { DeviceVoiceInfo(it.name, it.locale.toLanguageTag(), !it.isNetworkConnectionRequired) })
        val chosen = best?.let { b -> usable.firstOrNull { it.name == b.name } }
        if (chosen != null) runCatching { engine.voice = chosen } else runCatching { engine.language = Locale.US }
        engine.setPitch(1f)
    }

    override fun speak(items: List<Pair<String, String>>, rate: Float) = whenReady {
        val engine = tts ?: return@whenReady
        engine.setSpeechRate(rate.coerceIn(0.1f, 10f))
        val params = Bundle()
        items.forEachIndexed { i, (id, text) ->
            val t = text.take(TextToSpeech.getMaxSpeechInputLength() - 1).ifBlank { " " }
            engine.speak(t, if (i == 0) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD, params, id)
        }
    }

    override fun sample(text: String, rate: Float) = whenReady {
        val engine = tts ?: return@whenReady
        engine.setSpeechRate(rate.coerceIn(0.1f, 10f))
        engine.speak(text, TextToSpeech.QUEUE_FLUSH, Bundle(), "sample")
    }

    override fun stop() {
        val run = { waiting.clear(); tts?.stop(); Unit }
        if (Looper.myLooper() == Looper.getMainLooper()) run() else main.post { run() }
    }

    override fun release() {
        waiting.clear()
        tts?.run { stop(); shutdown() }
        tts = null; ready = false
    }

    private val progress = object : UtteranceProgressListener() {
        override fun onStart(id: String?) { id?.let { listener?.onStart(it) } }
        override fun onDone(id: String?) { id?.let { listener?.onDone(it) } }
        @Deprecated("Deprecated in Java")
        override fun onError(id: String?) { id?.let { listener?.onError(it) } }
        override fun onError(id: String?, errorCode: Int) { id?.let { listener?.onError(it) } }
    }
}

/**
 * Recorded narration with Media3: streams the chapter mp3 through a 150 MB cache (so a chapter heard before, or the
 * next one fetched ahead, plays at once and offline), speed changes in place with the pitch kept, the web's
 * 12-second "too slow to load" and 4-second offline checks.
 */
class ExoRecordedAudio(context: Context, private val online: () -> Boolean) : RecordedAudio {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    override var listener: RecordedAudio.Listener? = null
    private var player: ExoPlayer? = null
    private var alive = false
    private var started = false
    private var lastFrac = 0.0
    private var pendingFrac: Double? = null
    private var requestedAtSec: Double? = null
    private val prefetcher = Executors.newSingleThreadExecutor()
    private var prefetching: Future<*>? = null
    private var prefetchWriter: CacheWriter? = null

    private val factory: CacheDataSource.Factory by lazy {
        CacheDataSource.Factory().setCache(cache(app))
            .setUpstreamDataSourceFactory(DefaultHttpDataSource.Factory().setAllowCrossProtocolRedirects(true).setUserAgent("Bibley"))
            .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
    }

    private val tick = object : Runnable {
        override fun run() {
            val p = player ?: return
            if (!alive) return
            val d = p.duration
            if (d > 0 && d != C.TIME_UNSET) { lastFrac = p.currentPosition.toDouble() / d; listener?.onTime(lastFrac) }
            main.postDelayed(this, 250)
        }
    }
    private val dog = Runnable { if (alive && !started) fail("recording too slow to load") }
    private val offlineCheck = Runnable { val p = player; if (alive && p != null && p.playbackState == Player.STATE_BUFFERING && !online()) fail("offline") }

    private val events = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            if (!alive || !isPlaying) return
            main.removeCallbacks(offlineCheck)
            if (!started) { started = true; main.removeCallbacks(dog); listener?.onStart() }
            main.removeCallbacks(tick); main.post(tick)
        }
        override fun onPlaybackStateChanged(state: Int) {
            val p = player ?: return
            if (!alive) return
            when (state) {
                Player.STATE_READY -> applyInitialSeek(p)
                Player.STATE_BUFFERING -> { main.removeCallbacks(offlineCheck); main.postDelayed(offlineCheck, 4000) }
                Player.STATE_ENDED -> { alive = false; main.removeCallbacks(tick); main.removeCallbacks(dog); listener?.onEnd() }
                else -> Unit
            }
        }
        override fun onTimelineChanged(timeline: Timeline, reason: Int) {
            player?.takeIf { it.playbackState == Player.STATE_READY }?.let(::applyInitialSeek)
        }
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) {
            if (alive && !playWhenReady && reason != Player.PLAY_WHEN_READY_CHANGE_REASON_USER_REQUEST) {
                listener?.onSystemPause(pause())
            }
        }
        override fun onPlayerError(error: PlaybackException) { fail(error.errorCodeName) }
    }

    private fun applyInitialSeek(p: ExoPlayer) {
        val f = pendingFrac ?: return
        if (!alive) return
        val d = p.duration
        if (d <= 0) return
        pendingFrac = null
        val pos = maxOf(0L, (f * d).toLong() - 1500)
        requestedAtSec = pos / 1000.0
        p.seekTo(pos)
        p.playWhenReady = true
    }

    private fun fail(why: String) {
        if (!alive) return
        alive = false
        main.removeCallbacks(tick); main.removeCallbacks(dog); main.removeCallbacks(offlineCheck)
        runCatching { player?.stop() }
        listener?.onFail(why, if (started) lastFrac else 0.0)
    }

    private fun ensurePlayer(): ExoPlayer = player ?: ExoPlayer.Builder(app)
        .setWakeMode(C.WAKE_MODE_NETWORK)
        .setMediaSourceFactory(DefaultMediaSourceFactory(factory))
        .setAudioAttributes(androidx.media3.common.AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(), false)
        .build().also { it.addListener(events); player = it }

    override fun play(url: String, atSec: Double?, frac: Double, rate: Float) {
        stop()
        val p = ensurePlayer()
        alive = true; started = false; lastFrac = frac
        requestedAtSec = atSec
        pendingFrac = if (atSec == null && frac > 0) frac else null
        p.playWhenReady = pendingFrac == null
        p.setMediaItem(MediaItem.fromUri(url))
        p.playbackParameters = PlaybackParameters(rate)
        if (atSec != null) p.seekTo((atSec * 1000).toLong())
        p.prepare()
        main.postDelayed(dog, 12_000)
    }

    override fun pause(): Double? {
        val p = player ?: return null
        if (!alive) return null
        // Before sound starts, zero is often the initial load position, not the requested verse.
        val at = if (started) p.currentPosition / 1000.0 else requestedAtSec
        alive = false
        main.removeCallbacks(tick); main.removeCallbacks(dog); main.removeCallbacks(offlineCheck)
        p.pause()
        return at
    }

    override fun stop() {
        alive = false
        main.removeCallbacks(tick); main.removeCallbacks(dog); main.removeCallbacks(offlineCheck)
        player?.let { runCatching { it.stop(); it.clearMediaItems() } }
    }

    override fun setRate(rate: Float) { player?.playbackParameters = PlaybackParameters(rate) }

    override fun prefetch(url: String) {
        prefetchWriter?.cancel(); prefetching?.cancel(true)
        val w = CacheWriter(factory.createDataSource(), DataSpec(Uri.parse(url)), null, null)
        prefetchWriter = w
        prefetching = prefetcher.submit { runCatching { w.cache() } }
    }

    override fun release() { stop(); prefetchWriter?.cancel(); player?.release(); player = null }

    companion object {
        @Volatile private var simple: SimpleCache? = null
        fun cache(c: Context): SimpleCache = simple ?: synchronized(this) {
            simple ?: SimpleCache(File(c.cacheDir, "bibley-narration"), LeastRecentlyUsedCacheEvictor(150L * 1024 * 1024), StandaloneDatabaseProvider(c)).also { simple = it }
        }
    }
}

/** Bibley Voice's and the hymns' sound: one float AudioTrack, fed a buffer at a time; pause holds it mid-sentence. */
class AudioTrackPcmOut(private val content: Int = AudioAttributes.CONTENT_TYPE_SPEECH) : PcmOut {
    private var track: AudioTrack? = null
    private var rate = 0
    private var written = 0L
    @Volatile private var paused = false
    @Volatile private var gen = 0
    private val lock = Any()

    private fun ensure(sampleRate: Int): AudioTrack = synchronized(lock) {
        track?.takeIf { rate == sampleRate }?.let { return it }
        track?.let { runCatching { it.release() } }
        val min = AudioTrack.getMinBufferSize(sampleRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
        val t = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(content).build())
            .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(sampleRate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
            .setBufferSizeInBytes(maxOf(min, sampleRate * 4 / 2) * 2)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        track = t; rate = sampleRate; written = 0
        t
    }

    override suspend fun play(samples: FloatArray, sampleRate: Int) = withContext(Dispatchers.IO) {
        val my = gen
        try {
            val t = synchronized(lock) {
                ensureActive()
                if (gen != my) return@withContext
                ensure(sampleRate).also { if (!paused) it.play() }
            }
            var off = 0
            while (off < samples.size) {
                ensureActive(); if (gen != my) return@withContext
                val n = t.write(samples, off, minOf(4096, samples.size - off), AudioTrack.WRITE_NON_BLOCKING)
                if (n < 0) return@withContext
                if (n == 0) { delay(10); continue }
                off += n; synchronized(lock) { written += n }
            }
            while (gen == my) {
                ensureActive()
                val head = t.playbackHeadPosition.toLong() and 0xFFFFFFFFL
                if (head >= synchronized(lock) { written }) break
                delay(15)
            }
        } catch (_: IllegalStateException) { }
    }

    override fun pause() { synchronized(lock) { paused = true; runCatching { track?.pause() } } }
    override fun resume() { synchronized(lock) { paused = false; runCatching { track?.play() } } }

    override fun stop() {
        synchronized(lock) {
            gen++
            paused = false
            track?.let { runCatching { it.pause(); it.flush(); it.release() } }
            track = null; written = 0
        }
    }

    override fun release() = stop()
}

/** Whether the phone is online (the web's navigator.onLine), for recorded narration. */
internal fun isOnline(c: Context): Boolean = runCatching {
    val cm = c.getSystemService(ConnectivityManager::class.java) ?: return true
    val caps = cm.getNetworkCapabilities(cm.activeNetwork) ?: return false
    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}.getOrDefault(true)

/**
 * The one native player for the whole app: the [Narrator] with the recorded narration, Bibley Voice and the device
 * voice, Recap's [HymnPlayer], audio focus (a call or another app pauses it) and the background service with
 * lock-screen controls while it plays.
 */
object NativeAudio {
    @Volatile private var narrator: Narrator? = null
    @Volatile private var voice: KokoroSpeaker? = null
    @Volatile private var hymnPlayer: HymnPlayer? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val foreground = MutableStateFlow(false)

    fun get(context: Context): Narrator = narrator ?: synchronized(this) {
        narrator ?: build(context.applicationContext).also { narrator = it }
    }

    /** Bibley Voice on this device (the Voice sheet's download and state). */
    fun voice(context: Context): KokoroSpeaker { get(context); return voice!! }

    fun hymns(context: Context): HymnPlayer { get(context); return hymnPlayer!! }

    /** The service must not create a player just to show nothing. */
    fun peek(): Narrator? = narrator
    fun peekHymns(): HymnPlayer? = hymnPlayer
    fun serviceForeground(active: Boolean) { foreground.value = active }

    /** Bibley Voice runs where ONNX Runtime ships: 64-bit ARM phones. */
    val naturalSupported: Boolean get() = Build.SUPPORTED_64_BIT_ABIS.contains("arm64-v8a")

    private fun build(app: Context): Narrator {
        val data = BibleyData.get(app)
        val prefs = AudioPrefs(data.kv)
        lateinit var n: Narrator
        lateinit var h: HymnPlayer
        val focus = Focus(app) { if (h.state.value.playing) h.pause() else n.pause() }
        suspend fun prepare(): Boolean {
            // Android 15+ can reject focus when the app isn't visible until the media service is foreground.
            val serviceReady = foreground.value || withTimeoutOrNull(3_000) { foreground.first { it } } == true
            return serviceReady && focus.request()
        }
        val speaker = AndroidSpeaker(app) { scope.launch { n.unavailable() } }
        val model = BibleyVoiceModel(File(app.filesDir, "bibley-voice"), runtime = { OrtKokoroRuntime(it) })
        val kokoro = KokoroSpeaker(model, AudioTrackPcmOut(), scope).also { voice = it }
        n = Narrator(scope, speaker, prefs,
            loadChapter = { v, b, c -> data.bible.chapter(v, b, c).verses },
            onChapter = { v, b, c -> data.position.save(b, c, v, null, System.currentTimeMillis()) },
            natural = if (naturalSupported) kokoro else null,
            recorded = ExoRecordedAudio(app) { isOnline(app) },
            online = { isOnline(app) },
            preparePlayback = {
                h.stop()
                startService(app)
                prepare()
            })
        h = HymnPlayer(scope, AudioTrackPcmOut(AudioAttributes.CONTENT_TYPE_MUSIC)).also { music ->
            music.onStart = n::pause
            music.preparePlayback = {
                startService(app)
                prepare()
            }
            hymnPlayer = music
        }
        scope.launch {
            combine(n.state, h.state) { reading, hymn -> reading.status.wantsAudio || hymn.playing }
                .distinctUntilChanged().collect { active ->
                    if (!active && !n.state.value.status.wantsAudio && !h.state.value.playing) focus.abandon()
                }
        }
        // Listen before loading starts, even before the service has received its first start intent.
        val noisy = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                    if (h.state.value.playing) h.pause() else n.pause()
                }
            }
        }
        val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("DEPRECATION") app.registerReceiver(noisy, filter)
        // bibley-voice.js: warm up a downloaded Bibley Voice that has been used before.
        scope.launch {
            delay(2500)
            val p = prefs.voiceNow()
            if (naturalSupported && p.natural && model.isCached() && prefs.usedNow()) kokoro.download()
        }
        return n
    }

    private fun startService(app: Context) {
        if (foreground.value) return
        val i = Intent(app, NarrationService::class.java)
        runCatching { if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(i) else app.startService(i) }
    }

    /** Audio focus is held across chapter loads, never automatically restarted after a loss. */
    private class Focus(app: Context, private val onLoss: () -> Unit) {
        private val am = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        private var held = false
        private val listener = AudioManager.OnAudioFocusChangeListener { change ->
            if (held && change < 0) { abandon(); onLoss() }
        }
        private val request = if (Build.VERSION.SDK_INT >= 26) AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(listener, Handler(Looper.getMainLooper())).build() else null

        fun request(): Boolean {
            if (held) return true
            val result = if (Build.VERSION.SDK_INT >= 26) am.requestAudioFocus(request!!)
            else @Suppress("DEPRECATION") am.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
            held = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
            return held
        }

        fun abandon() {
            if (!held) return
            held = false
            if (Build.VERSION.SDK_INT >= 26) am.abandonAudioFocusRequest(request!!)
            else @Suppress("DEPRECATION") am.abandonAudioFocus(listener)
        }
    }
}
