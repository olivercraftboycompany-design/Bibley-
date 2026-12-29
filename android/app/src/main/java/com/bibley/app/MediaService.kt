package com.bibley.app

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import org.json.JSONObject

/**
 * Keeps Bibley alive in the background while audio plays (Audio Bible, read-aloud, hymns)
 * or while a call/dictation holds the microphone, and shows lock-screen / notification controls
 * that drive the page's own Media Session handlers.
 */
class MediaService : Service() {
    private var session: MediaSession? = null
    private var art: Bitmap? = null
    private var foreground = false

    override fun onBind(i: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        art = try { BitmapFactory.decodeResource(resources, R.drawable.splash_logo) } catch (e: Exception) { null }
        session = MediaSession(this, "Bibley").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { fire("play") }
                override fun onPause() { fire("pause") }
                override fun onStop() { fire("stop") }
                override fun onSkipToNext() { fire("nexttrack") }
                override fun onSkipToPrevious() { fire("previoustrack") }
                override fun onFastForward() { fire("seekforward") }
                override fun onRewind() { fire("seekbackward") }
                override fun onSeekTo(pos: Long) { fire("seekto", pos / 1000.0) }
            })
            setSessionActivity(Widgets.open(this@MediaService, null))
        }
        instance = this
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        i?.getStringExtra("a")?.let { fire(it) }
        refresh(forceFg = !foreground && i?.getBooleanExtra("fg", false) == true)
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        instance = null
        session?.release(); session = null
        super.onDestroy()
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // App swiped away: the page is gone, so the controls are too.
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    private fun act(a: String): PendingIntent = PendingIntent.getService(this, a.hashCode(),
        Intent(this, MediaService::class.java).setAction("com.bibley.app.MEDIA.$a").putExtra("a", a),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    @Suppress("DEPRECATION")
    fun refresh(forceFg: Boolean = false) {
        val m = media; val playing = m?.optString("state") == "playing"; val paused = m?.optString("state") == "paused"
        val hasMedia = playing || paused
        if (!hasMedia && !capture) {
            if (forceFg) startFgSafe(basic(), 0)
            stopFg(); stopSelf(); return
        }
        val s = session ?: return
        val actions = m?.optJSONArray("actions")
        fun has(a: String): Boolean { if (actions == null) return false; for (k in 0 until actions.length()) if (actions.optString(k) == a) return true; return false }

        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, if (hasMedia) BibleyApp.CH_MEDIA else BibleyApp.CH_MIC) else Notification.Builder(this)
        b.setSmallIcon(R.drawable.ic_notify).setColor(0xFFC9A867.toInt()).setContentIntent(Widgets.open(this, null))
            .setVisibility(Notification.VISIBILITY_PUBLIC).setShowWhen(false)

        if (hasMedia) {
            val title = m!!.optString("title").ifBlank { "Bibley" }
            val artist = m.optString("artist")
            val md = MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist).putString(MediaMetadata.METADATA_KEY_ALBUM, m.optString("album").ifBlank { "Bibley" })
            val dur = (m.optDouble("duration", 0.0) * 1000).toLong()
            if (dur > 0) md.putLong(MediaMetadata.METADATA_KEY_DURATION, dur)
            art?.let { md.putBitmap(MediaMetadata.METADATA_KEY_ART, it) }
            s.setMetadata(md.build())
            var pa = PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_STOP
            if (has("nexttrack")) pa = pa or PlaybackState.ACTION_SKIP_TO_NEXT
            if (has("previoustrack")) pa = pa or PlaybackState.ACTION_SKIP_TO_PREVIOUS
            if (has("seekto")) pa = pa or PlaybackState.ACTION_SEEK_TO
            if (has("seekforward")) pa = pa or PlaybackState.ACTION_FAST_FORWARD
            if (has("seekbackward")) pa = pa or PlaybackState.ACTION_REWIND
            s.setPlaybackState(PlaybackState.Builder().setActions(pa)
                .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, (m.optDouble("position", 0.0) * 1000).toLong(), if (playing) m.optDouble("rate", 1.0).toFloat() else 0f)
                .build())
            s.isActive = true

            val compact = mutableListOf<Int>(); var idx = 0
            if (has("previoustrack")) { b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_previous, "Previous", act("previoustrack")).build()); compact.add(idx++) }
            b.addAction(if (playing) Notification.Action.Builder(android.R.drawable.ic_media_pause, "Pause", act("pause")).build()
                        else Notification.Action.Builder(android.R.drawable.ic_media_play, "Play", act("play")).build()); compact.add(idx++)
            if (has("nexttrack")) { b.addAction(Notification.Action.Builder(android.R.drawable.ic_media_next, "Next", act("nexttrack")).build()); compact.add(idx++) }
            b.setContentTitle(title).setContentText(artist.ifBlank { "Bibley" })
            art?.let { b.setLargeIcon(it) }
            b.setStyle(Notification.MediaStyle().setMediaSession(s.sessionToken).setShowActionsInCompactView(*compact.take(3).toIntArray()))
            b.setDeleteIntent(act("stop"))
        } else {
            b.setContentTitle("Bibley is using the microphone").setContentText("For your call or dictation").setOngoing(true)
        }
        val n = b.build()
        if (playing || capture || forceFg) {
            var type = 0
            if (Build.VERSION.SDK_INT >= 29) {
                if (hasMedia) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                if (capture && Build.VERSION.SDK_INT >= 30) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            }
            startFgSafe(n, type)
        }
        if (!(playing || capture)) {
            // paused: notification stays, but can be swiped away
            if (foreground) { if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_DETACH) else stopForeground(false); foreground = false }
            getSystemService(android.app.NotificationManager::class.java).notify(NID, n)
        }
    }

    private fun basic(): Notification {
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, BibleyApp.CH_MEDIA) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setSmallIcon(R.drawable.ic_notify).setContentTitle("Bibley").build()
    }

    private fun startFgSafe(n: Notification, t: Int) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NID, n, if (t == 0) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else t)
            else startForeground(NID, n)
            foreground = true
        } catch (e: Exception) {
            // Not allowed right now (e.g. app in background): still show the controls.
            try { getSystemService(android.app.NotificationManager::class.java).notify(NID, n) } catch (x: Exception) {}
        }
    }

    private fun stopFg() {
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        foreground = false
        getSystemService(android.app.NotificationManager::class.java).cancel(NID)
        session?.isActive = false
    }

    companion object {
        private const val NID = 2001
        @Volatile private var instance: MediaService? = null
        @Volatile var media: JSONObject? = null
        @Volatile var capture = false

        val isPlaying: Boolean get() = media?.optString("state") == "playing" || capture

        fun fire(a: String, arg: Double? = null) {
            val act = BibleyApp.activity?.get() ?: return
            val safe = a.replace(Regex("[^a-z]"), "")
            act.runOnUiThread { act.js("window.__bibleyMS&&window.__bibleyMS.fire('$safe'" + (if (arg != null) ",$arg" else "") + ")") }
        }

        private fun kick(c: Context) {
            val inst = instance
            if (inst != null) { inst.refresh(); return }
            val need = media?.optString("state") == "playing" || capture
            if (!need) return
            val i = Intent(c, MediaService::class.java).putExtra("fg", true)
            try { if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i) else c.startService(i) } catch (e: Exception) {}
        }

        fun onState(c: Context, j: JSONObject) { media = j; kick(c.applicationContext) }
        fun onCapture(c: Context, on: Boolean) { capture = on; kick(c.applicationContext) }
    }
}
