package com.bibley.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import java.lang.ref.WeakReference

class BibleyApp : Application() {
    override fun onCreate() {
        super.onCreate()
        channels()
    }

    private fun channels() {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannels(listOf(
            NotificationChannel(CH_VOTD, "Daily verse", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Today's verse once a day" },
            NotificationChannel(CH_VOTD_QUIET, "Daily verse (quiet hours)", NotificationManager.IMPORTANCE_LOW).apply { description = "Arrives silently during quiet hours"; setSound(null, null) },
            NotificationChannel(CH_FOCUS, "Time with God", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "When a Time with God session ends" },
            NotificationChannel(CH_MEDIA, "Playback", NotificationManager.IMPORTANCE_LOW).apply { description = "Audio Bible and read-aloud controls"; setShowBadge(false) },
            NotificationChannel(CH_MIC, "Microphone in use", NotificationManager.IMPORTANCE_LOW).apply { description = "Shown while a call or dictation uses the microphone"; setShowBadge(false) },
            NotificationChannel(CH_FILES, "Downloads", NotificationManager.IMPORTANCE_LOW).apply { description = "Files saved from Bibley" }
        ))
    }

    companion object {
        const val CH_VOTD = "votd"
        const val CH_VOTD_QUIET = "votd_quiet"
        const val CH_FOCUS = "focus"
        const val CH_MEDIA = "media"
        const val CH_MIC = "mic"
        const val CH_FILES = "files"

        /** The live activity, so notification buttons can reach the page. */
        @Volatile var activity: WeakReference<MainActivity>? = null
    }
}
