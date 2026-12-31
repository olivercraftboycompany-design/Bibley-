package com.bibley.feature.audio

import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import com.bibley.core.data.BibleyData
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.launch

/**
 * The one native player for the whole app: the [Narrator] on the device voice, the reader's Bible data, audio focus
 * (a call or another app pauses it) and the background service with lock-screen controls while it plays.
 */
object NativeAudio {
    @Volatile private var narrator: Narrator? = null
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    fun get(context: Context): Narrator = narrator ?: synchronized(this) {
        narrator ?: build(context.applicationContext).also { narrator = it }
    }

    /** The player if one was made (the service must not create one just to show nothing). */
    fun peek(): Narrator? = narrator

    private fun build(app: Context): Narrator {
        val data = BibleyData.get(app)
        lateinit var n: Narrator
        val speaker = AndroidSpeaker(app) { scope.launch { n.unavailable() } }
        n = Narrator(scope, speaker, AudioPrefs(data.kv),
            loadChapter = { v, b, c -> data.bible.chapter(v, b, c).verses },
            onChapter = { v, b, c -> data.position.save(b, c, v, null, System.currentTimeMillis()) })
        val focus = Focus(app, n)
        scope.launch {
            n.state.distinctUntilChangedBy { it.status }.collect { s ->
                when (s.status) {
                    PlayStatus.PLAYING -> { focus.request(); startService(app) }
                    PlayStatus.STOPPED -> focus.abandon()
                    else -> Unit
                }
            }
        }
        return n
    }

    private fun startService(app: Context) {
        val i = Intent(app, NarrationService::class.java)
        runCatching { if (Build.VERSION.SDK_INT >= 26) app.startForegroundService(i) else app.startService(i) }
    }

    /** Audio focus: another app or a call takes it, Bibley pauses (Play goes on from that verse). */
    private class Focus(app: Context, private val n: Narrator) {
        private val am = app.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        private var held = false
        private val listener = AudioManager.OnAudioFocusChangeListener { change ->
            when (change) {
                AudioManager.AUDIOFOCUS_LOSS, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> n.pause()
                else -> Unit
            }
        }
        private val request = if (Build.VERSION.SDK_INT >= 26) AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setOnAudioFocusChangeListener(listener).build() else null

        fun request() {
            if (Build.VERSION.SDK_INT >= 26) am.requestAudioFocus(request!!)
            else @Suppress("DEPRECATION") am.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
            held = true
        }

        fun abandon() {
            if (!held) return
            if (Build.VERSION.SDK_INT >= 26) am.abandonAudioFocusRequest(request!!)
            else @Suppress("DEPRECATION") am.abandonAudioFocus(listener)
            held = false
        }
    }
}
