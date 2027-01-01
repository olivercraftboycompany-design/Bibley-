package com.bibley.feature.audio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

/**
 * Keeps native read-aloud and hymns going with the screen off, with lock-screen and notification controls: the app's
 * MediaService pattern (same "Playback" channel, MediaStyle, foreground only while playing, swipe away when paused),
 * driving one native media session instead of the page's Media Session handlers.
 */
class NarrationService : Service() {
    private var session: MediaSession? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var foreground = false
    private var updates: Job? = null
    private val wakeLock by lazy {
        (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Bibley:NativePlayback")
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        channel(this)
        session = MediaSession(this, "Bibley playback").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { act("play") }
                override fun onPause() { act("pause") }
                override fun onStop() { act("stop") }
                override fun onSkipToNext() { act("nexttrack") }
                override fun onSkipToPrevious() { act("previoustrack") }
                override fun onFastForward() { act("seekforward") }
                override fun onRewind() { act("seekbackward") }
            })
            open(this@NarrationService)?.let { setSessionActivity(it) }
        }
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        i?.getStringExtra("a")?.let { act(it, i.getBooleanExtra("hymn", false)) }
        // A foreground-service start must be acknowledged even if playback already stopped.
        val n = NativeAudio.peek()
        val h = NativeAudio.peekHymns()
        refresh(n?.state?.value, h?.state?.value, force = i?.hasExtra("a") != true)
        if (updates == null && n != null && h != null) {
            updates = scope.launch {
                combine(n.state, h.state, ::Pair).collect { refresh(n.state.value, h.state.value) }
            }
        }
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        NativeAudio.peekHymns()?.stop()
        NativeAudio.peek()?.stop()
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        scope.cancel()
        if (wakeLock.isHeld) wakeLock.release()
        NativeAudio.serviceForeground(false)
        // The audio must not outlive its foreground controls.
        NativeAudio.peekHymns()?.pause()
        NativeAudio.peek()?.pause()
        session?.release(); session = null
        super.onDestroy()
    }

    /** The lock screen's buttons, as the web's ttsHandlers(): skip = chapter, fast-forward / rewind = verse. */
    private fun act(a: String, forHymn: Boolean? = null) {
        val h = NativeAudio.peekHymns()
        val hymn = h?.state?.value?.engaged == true
        if (forHymn != null && forHymn != hymn) return // Ignore a control from the previous owner.
        if (h != null && hymn) {
            when (a) {
                "play" -> h.play()
                "pause" -> h.pause()
                "stop" -> h.stop()
                "nexttrack" -> h.next()
                "previoustrack" -> h.prev()
            }
            return
        }
        val n = NativeAudio.peek() ?: return
        when (a) {
            "play" -> if (!n.resume() && n.state.value.status == PlayStatus.STOPPED) n.toggle()
            "pause" -> n.pause()
            "stop" -> n.stop()
            "nexttrack" -> n.chapter(1)
            "previoustrack" -> n.chapter(-1)
            "seekforward" -> n.nextVerse()
            "seekbackward" -> n.prevVerse()
        }
    }

    private fun pending(a: String, hymn: Boolean): PendingIntent = PendingIntent.getService(this, a.hashCode(),
        Intent(this, NarrationService::class.java).setAction("com.bibley.feature.audio.$hymn.$a").putExtra("a", a).putExtra("hymn", hymn),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    @Suppress("DEPRECATION")
    private fun refresh(s: PlayerState?, h: HymnState?, force: Boolean = false) {
        val track = h?.takeIf { it.engaged }?.track
        val hymn = track != null
        val playing = if (hymn) h?.playing == true else s?.status?.wantsAudio == true
        val paused = if (hymn) !playing else s?.status == PlayStatus.PAUSED
        if (!(playing || paused)) {
            if (force && !foreground) startFg(basic())
            stopFg(); stopSelf(); return
        }
        val ms = session ?: return
        val title = track?.title ?: "${s?.book} ${s?.chapter}"
        val who = when (s?.engine) {
            Engine.RECORDED -> "Read by " + s.reader.ifEmpty { "a narrator" }
            Engine.NATURAL -> "Bibley Voice \u00b7 " + s.voiceName.ifEmpty { "Heart" }
            else -> "Device voice"
        }
        val artist = track?.let { "${it.sub} \u00b7 ${it.composer}" } ?: "$who \u00b7 ${s?.version.orEmpty().uppercase()}"
        val album = if (hymn) "Bibley \u00b7 Recap music" else "Bibley Audio Bible"
        val icon = resources.getIdentifier("ic_notify", "drawable", packageName).takeIf { it != 0 } ?: android.R.drawable.ic_media_play
        val logo = resources.getIdentifier("splash_logo", "drawable", packageName).takeIf { it != 0 }
            ?.let { runCatching { BitmapFactory.decodeResource(resources, it) }.getOrNull() }

        val md = MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist).putString(MediaMetadata.METADATA_KEY_ALBUM, album)
        logo?.let { md.putBitmap(MediaMetadata.METADATA_KEY_ART, it) }
        ms.setMetadata(md.build())
        ms.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_STOP or
                PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                (if (hymn) 0L else PlaybackState.ACTION_FAST_FORWARD or PlaybackState.ACTION_REWIND))
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (playing) 1f else 0f)
            .build())
        ms.isActive = true

        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        b.setSmallIcon(icon).setColor(0xFFC9A867.toInt()).setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false)
            .setContentTitle(title).setContentText(if (hymn) artist else "${s?.ref} \u00b7 $who")
        open(this)?.let { b.setContentIntent(it) }
        logo?.let { b.setLargeIcon(it) }
        b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_previous, if (hymn) "Previous hymn" else "Previous verse",
            pending(if (hymn) "previoustrack" else "seekbackward", hymn)).build())
        b.addAction(if (playing) Notification.Action.Builder(android.R.drawable.ic_media_pause, "Pause", pending("pause", hymn)).build()
            else Notification.Action.Builder(android.R.drawable.ic_media_play, "Play", pending("play", hymn)).build())
        b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_next, if (hymn) "Next hymn" else "Next verse",
            pending(if (hymn) "nexttrack" else "seekforward", hymn)).build())
        b.setStyle(Notification.MediaStyle().setMediaSession(ms.sessionToken).setShowActionsInCompactView(0, 1, 2))
        b.setDeleteIntent(pending("stop", hymn))
        val notification = b.build()

        if (playing) {
            startFg(notification)
            if (foreground && !wakeLock.isHeld) wakeLock.acquire()
            NativeAudio.serviceForeground(foreground)
        } else {
            if (force && !foreground) startFg(notification)
            // Paused: the controls stay, but can be swiped away; no CPU lock or foreground service.
            if (wakeLock.isHeld) wakeLock.release()
            if (foreground) { stopForeground(STOP_FOREGROUND_DETACH); foreground = false }
            NativeAudio.serviceForeground(false)
            getSystemService(NotificationManager::class.java)?.notify(NID, notification)
        }
    }

    private fun basic(): Notification {
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Bibley").build()
    }

    private fun startFg(n: Notification) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(NID, n)
            foreground = true
        } catch (e: RuntimeException) {
            runCatching { getSystemService(NotificationManager::class.java)?.notify(NID, n) }
        }
    }

    private fun stopFg() {
        if (wakeLock.isHeld) wakeLock.release()
        NativeAudio.serviceForeground(false)
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        foreground = false
        runCatching { getSystemService(NotificationManager::class.java)?.cancel(NID) }
        session?.isActive = false
    }

    companion object {
        /** The app's "Playback" channel (BibleyApp.CH_MEDIA); made here too in case this runs first. */
        const val CHANNEL = "media"
        private const val NID = 2002 // the app's MediaService uses 2001

        fun channel(c: Context) {
            if (Build.VERSION.SDK_INT < 26) return
            val nm = c.getSystemService(NotificationManager::class.java) ?: return
            if (nm.getNotificationChannel(CHANNEL) != null) return
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Audio Bible, read-aloud and hymn controls"; setSound(null, null); enableVibration(false)
            })
        }

        fun open(c: Context): PendingIntent? = c.packageManager.getLaunchIntentForPackage(c.packageName)
            ?.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            ?.let { PendingIntent.getActivity(c, 7, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    }
}
