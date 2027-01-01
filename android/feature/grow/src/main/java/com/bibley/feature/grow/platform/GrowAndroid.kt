package com.bibley.feature.grow.platform

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.bibley.core.data.BibleyData
import com.bibley.feature.grow.GrowFeature
import com.bibley.feature.grow.data.GrowClock
import com.bibley.feature.grow.data.KjvSource
import com.bibley.feature.grow.data.Prophecies
import com.bibley.feature.grow.data.ProphecyFinder
import com.bibley.feature.grow.ui.GrowEnv
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Volatile private var cachedLibrary: Prophecies.Library? = null

/** The Android seam of feature:grow: the only file with android.* imports besides the feature object. */
@Composable
fun rememberAndroidGrowEnv(): GrowEnv {
    val context = LocalContext.current
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    return remember(context) {
        val app = context.applicationContext
        val data = BibleyData.get(app)
        fun allowed() = (Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(app, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
            NotificationManagerCompat.from(app).areNotificationsEnabled()
        GrowEnv(
            kv = data.kv,
            clock = GrowClock(),
            kjv = KjvSource { b, c ->
                runCatching { data.bible.chapter("kjv", b, c).verses.associate { it.number to it.text } }.getOrDefault(emptyMap())
            },
            library = {
                cachedLibrary ?: withContext(Dispatchers.IO) {
                    Prophecies.library(app.assets.open("grow/bibley-prophecies.json").bufferedReader().use { it.readText() })
                }.also { cachedLibrary = it }
            },
            plan = { planRaw, mine -> GrowFeature.host.plan(planRaw, mine) },
            finder = ProphecyFinder(
                crisis = { GrowFeature.host.crisis(context, it) },
                ask = { system, user, max, accept -> GrowFeature.host.ask(context, system, user, max, accept) },
            ),
            copy = { text ->
                runCatching {
                    app.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Bibley", text))
                }.isSuccess
            },
            askNotifications = {
                if (!allowed() && Build.VERSION.SDK_INT >= 33) runCatching { ask.launch(Manifest.permission.POST_NOTIFICATIONS) }
            },
            notificationsAllowed = ::allowed,
        )
    }
}
