package com.bibley.app

import android.os.Looper
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration
import java.util.concurrent.CopyOnWriteArrayList

/** Starts the real Application and launcher activity, the way a tap on the icon does. */
@RunWith(RobolectricTestRunner::class)
class LaunchTest {
    @Test @Config(sdk = [34]) fun launchesOnAndroid14() = launch()

    @Test @Config(sdk = [35]) fun launchesOnAndroid15() = launch()

    private fun launch() {
        val crashes = CopyOnWriteArrayList<Throwable>()
        val before = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { _, e -> crashes += e }
        try {
            val activity = Robolectric.buildActivity(MainActivity::class.java).setup()
            repeat(60) {
                Thread.sleep(100)
                shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(500))
            }
            crashes.firstOrNull()?.let { throw AssertionError("crashed at launch", it) }
            assertFalse(activity.get().isFinishing)
        } finally {
            Thread.setDefaultUncaughtExceptionHandler(before)
        }
    }
}
