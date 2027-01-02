package com.bibley.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.lang.ref.WeakReference

class BibleyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        createChannels()
        appScope.launch(Dispatchers.IO) { Shortcuts.publish(this@BibleyApp) }
    }

    private fun createChannels() {
        if (Build.VERSION.SDK_INT < 26) return
        val silent = { ch: NotificationChannel -> ch.apply { setSound(null, null); setShowBadge(false) } }
        getSystemService(NotificationManager::class.java).createNotificationChannels(listOf(
            NotificationChannel(CH_VOTD, "Daily verse", NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = "Today's verse once a day" },
            NotificationChannel(CH_VOTD_QUIET, "Quiet hours", NotificationManager.IMPORTANCE_LOW)
                .apply { description = "Anything that arrives during quiet hours, without sound"; setSound(null, null) },
            NotificationChannel(CH_FOCUS, "Time with God", NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = "When a Time with God session ends" },
            NotificationChannel(CH_ALERTS, "Reminders", NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = "Calendar reminders, fasting goals and messages from Bibley" },
            NotificationChannel(CH_CALLS, "Calls", NotificationManager.IMPORTANCE_HIGH)
                .apply { description = "A friend calling you in Fellowship" },
            silent(NotificationChannel(CH_MEDIA, "Playback", NotificationManager.IMPORTANCE_LOW))
                .apply { description = "Audio Bible and read-aloud controls" },
            silent(NotificationChannel(CH_MIC, "Microphone in use", NotificationManager.IMPORTANCE_LOW))
                .apply { description = "Shown while a call or dictation uses the microphone" },
            NotificationChannel(CH_FILES, "Downloads", NotificationManager.IMPORTANCE_LOW)
                .apply { description = "Files saved from Bibley" },
        ))
    }

    companion object {
        const val CH_VOTD = "votd"
        const val CH_VOTD_QUIET = "votd_quiet"
        const val CH_FOCUS = "focus"
        const val CH_ALERTS = "alerts"
        const val CH_CALLS = "calls"
        const val CH_MEDIA = "media"
        const val CH_MIC = "mic"
        const val CH_FILES = "files"

        /** Work that must outlive a screen: widget redraws, alarm handling, downloads. */
        val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

        /** The live activity, so notification buttons and services can reach the page. */
        @Volatile var activity: WeakReference<MainActivity>? = null
    }
}
