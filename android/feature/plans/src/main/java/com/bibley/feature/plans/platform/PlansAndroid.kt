package com.bibley.feature.plans.platform

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.data.BibleyData
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.ui.PlansEnv
import com.bibley.feature.plans.ui.PlatformActions

/**
 * The Android seam of feature:plans: the only file with android.* imports. Everything else (data, scheduler,
 * screens) is plain Kotlin + Compose, ready for the Kotlin Multiplatform move; a desktop target supplies its own
 * version of this file (data graph, wisdom list from resources, clipboard and share).
 */
object PlansAndroid {
    fun env(context: Context): PlansEnv {
        val data = BibleyData.get(context)
        val catalog by lazy { VersionCatalog.load() }
        val wisdom = Wisdom.parse(context.assets.open("plans/wisdom.json").bufferedReader().use { it.readText() })
        return PlansEnv(
            kv = data.kv,
            verses = VerseSource { v, b, c -> data.bible.chapter(v, b, c).verses.associate { it.number to it.text } },
            wisdom = wisdom,
            versionName = { catalog.shortName(it) },
            knownVersion = { catalog[it] != null },
            actions = AndroidActions(context.applicationContext),
        )
    }
}

class AndroidActions(private val context: Context) : PlatformActions {
    override fun copy(text: String): Boolean = runCatching {
        context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Bibley", text)); true
    }.getOrDefault(false)

    override fun share(title: String, text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).putExtra(Intent.EXTRA_TITLE, title)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

@Volatile private var cachedEnv: PlansEnv? = null

/** The screens' default environment on Android (one per process). */
@Composable
fun rememberAndroidPlansEnv(): PlansEnv {
    val ctx = LocalContext.current
    return remember { cachedEnv ?: PlansAndroid.env(ctx).also { cachedEnv = it } }
}
