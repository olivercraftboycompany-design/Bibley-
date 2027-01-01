package com.bibley.feature.audio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Keeps native read-aloud going with the screen off, with lock-screen and notification controls: the app's
 * MediaService pattern (same "Playback" channel, MediaStyle, foreground only while playing, swipe away when paused),
 * driving the native [Narrator] instead of the page's Media Session handlers.
 */
class NarrationService : Service() {
    private var session: MediaSession? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var foreground = false
    private var noisyOn = false
    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) { if (i?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) NativeAudio.peek()?.pause() }
    }

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        channel(this)
        session = MediaSession(this, "Bibley read-aloud").apply {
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
        val n = NativeAudio.peek()
        if (n == null) { stopSelf(); return }
        scope.launch { n.state.collect { refresh(it) } }
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        i?.getStringExtra("a")?.let { act(it) }
        // A foreground-service start must call startForeground promptly, even if reading already stopped.
        if (!foreground) NativeAudio.peek()?.state?.value?.let { refresh(it, force = true) } ?: run { startFg(basic()); stopFg(); stopSelf() }
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        NativeAudio.peek()?.stop()
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        scope.cancel()
        if (noisyOn) runCatching { unregisterReceiver(noisy) }
        session?.release(); session = null
        super.onDestroy()
    }

    /** The lock screen's buttons, as the web's ttsHandlers(): skip = chapter, fast-forward / rewind = verse. */
    private fun act(a: String) {
        val n = NativeAudio.peek() ?: return
        when (a) {
            "play" -> if (!n.resume()) n.toggle()
            "pause" -> n.pause()
            "stop" -> n.stop()
            "nexttrack" -> n.chapter(1)
            "previoustrack" -> n.chapter(-1)
            "seekforward" -> n.nextVerse()
            "seekbackward" -> n.prevVerse()
        }
    }

    private fun pending(a: String): PendingIntent = PendingIntent.getService(this, a.hashCode(),
        Intent(this, NarrationService::class.java).setAction("com.bibley.feature.audio.$a").putExtra("a", a),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    @Suppress("DEPRECATION")
    private fun refresh(s: PlayerState, force: Boolean = false) {
        val playing = s.status == PlayStatus.PLAYING || s.status == PlayStatus.LOADING
        val paused = s.status == PlayStatus.PAUSED
        if (!s.active || !(playing || paused)) {
            if (force && !foreground) startFg(basic())
            stopFg(); stopSelf(); return
        }
        val ms = session ?: return
        val title = "${s.book} ${s.chapter}"
        val who = when (s.engine) {
            Engine.RECORDED -> "Read by " + s.reader.ifEmpty { "a narrator" }
            Engine.NATURAL -> "Bibley Voice \u00b7 " + s.voiceName.ifEmpty { "Heart" }
            Engine.DEVICE -> "Device voice"
        }
        val artist = "$who \u00b7 ${s.version.uppercase()}"
        val icon = resources.getIdentifier("ic_notify", "drawable", packageName).takeIf { it != 0 } ?: android.R.drawable.ic_media_play
        val logo = resources.getIdentifier("splash_logo", "drawable", packageName).takeIf { it != 0 }
            ?.let { runCatching { BitmapFactory.decodeResource(resources, it) }.getOrNull() }

        val md = MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist).putString(MediaMetadata.METADATA_KEY_ALBUM, "Bibley Audio Bible")
        logo?.let { md.putBitmap(MediaMetadata.METADATA_KEY_ART, it) }
        ms.setMetadata(md.build())
        ms.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_STOP or
                PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_FAST_FORWARD or PlaybackState.ACTION_REWIND)
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (playing) 1f else 0f)
            .build())
        ms.isActive = true

        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else Notification.Builder(this)
        b.setSmallIcon(icon).setColor(0xFFC9A867.toInt()).setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false)
            .setContentTitle(title).setContentText("${s.ref} \u00b7 $who")
        open(this)?.let { b.setContentIntent(it) }
        logo?.let { b.setLargeIcon(it) }
        b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous verse", pending("seekbackward")).build())
        b.addAction(if (playing) Notification.Action.Builder(android.R.drawable.ic_media_pause, "Pause", pending("pause")).build()
            else Notification.Action.Builder(android.R.drawable.ic_media_play, "Play", pending("play")).build())
        b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_next, "Next verse", pending("seekforward")).build())
        b.setStyle(Notification.MediaStyle().setMediaSession(ms.sessionToken).setShowActionsInCompactView(0, 1, 2))
        b.setDeleteIntent(pending("stop"))
        val n = b.build()

        if (playing) {
            startFg(n)
            if (!noisyOn) { runCatching {
                val f = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
                if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, f, Context.RECEIVER_NOT_EXPORTED) else registerReceiver(noisy, f)
            }; noisyOn = true }
        } else {
            if (force && !foreground) startFg(n)
            // Paused: the controls stay, but can be swiped away.
            if (foreground) { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH) else stopForeground(false); foreground = false }
            getSystemService(NotificationManager::class.java).notify(NID, n)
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
            runCatching { getSystemService(NotificationManager::class.java).notify(NID, n) }
        }
    }

    private fun stopFg() {
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        foreground = false
        runCatching { getSystemService(NotificationManager::class.java).cancel(NID) }
        session?.isActive = false
    }

    companion object {
        /** The app's "Playback" channel (BibleyApp.CH_MEDIA); made here too in case this runs first. */
        const val CHANNEL = "media"
        private const val NID = 2002 // the app's MediaService uses 2001

        fun channel(c: Context) {
            if (Build.VERSION.SDK_INT < 26) return
            val nm = c.getSystemService(NotificationManager::class.java)
            if (nm.getNotificationChannel(CHANNEL) != null) return
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Playback", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Audio Bible and read-aloud controls"; setSound(null, null); enableVibration(false)
            })
        }

        fun open(c: Context): PendingIntent? = c.packageManager.getLaunchIntentForPackage(c.packageName)
            ?.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
            ?.let { PendingIntent.getActivity(c, 7, it, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE) }
    }
}
