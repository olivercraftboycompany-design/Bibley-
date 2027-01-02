package com.bibley.feature.plans.platform

import android.app.WallpaperManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.FileProvider
import com.bibley.core.bible.VersionCatalog
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.AiAssist
import com.bibley.core.ui.nav.AiAssistError
import com.bibley.core.ui.nav.Playback
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.PlanMaker
import com.bibley.feature.plans.data.PlansSnapshot
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.ui.PlansEnv
import com.bibley.feature.plans.ui.PlatformActions
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import java.io.ByteArrayOutputStream
import java.io.File

/**
 * The Android seam of feature:plans: the only file with android.* imports. Everything else (data, scheduler,
 * screens) is plain Kotlin + Compose, ready for the Kotlin Multiplatform move; a desktop target supplies its own
 * version of this file (data graph, wisdom list from resources, clipboard, share, image files, AI).
 */
object PlansAndroid {
    fun env(context: Context): PlansEnv {
        val data = BibleyData.get(context)
        val catalog by lazy { VersionCatalog.load() }
        val wisdom = Wisdom.parse(context.assets.open("plans/wisdom.json").bufferedReader().use { it.readText() })
        val app = context.applicationContext
        val assistant by lazy { AiAssist.provider?.invoke(app) }
        return PlansEnv(
            kv = data.kv,
            verses = VerseSource { v, b, c -> data.bible.chapter(v, b, c).verses.associate { it.number to it.text } },
            wisdom = wisdom,
            versionName = { catalog.shortName(it) },
            knownVersion = { catalog[it] != null },
            actions = AndroidActions(app),
            ai = if (AiAssist.provider == null) null else { s, u, m, accept ->
                val a = assistant ?: throw PlanMaker.AiError("no-ai")
                try { a.ask(s, u, m, accept) } catch (e: AiAssistError) { throw PlanMaker.AiError(e.code) }
            },
        )
    }

    /**
     * Keeps Playback.nextReading ("Keep playing" follows today's plan) in step with the plan in storage. Collected
     * by the shell for the app's life (Feature.tabBadges); it never shows a badge.
     */
    fun playbackHook(context: Context): Flow<Map<String, Int>> {
        val kv = BibleyData.get(context).kv
        return combine(kv.observe(PlanKeys.PLAN), kv.observe(PlanKeys.MY_PLANS)) { plan, mine -> PlansSnapshot(plan = plan, myPlans = mine) }
            .map { snap -> Playback.nextReading = { b, c -> PlanLogic.nextReading(snap, b, c) }; emptyMap() }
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

    private fun png(img: ImageBitmap): ByteArray = ByteArrayOutputStream().also { img.asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()

    override fun shareImage(img: ImageBitmap, fileName: String, title: String, text: String): Boolean = runCatching {
        val dir = File(context.cacheDir, "share/" + System.currentTimeMillis()).apply { mkdirs() }
        val f = File(dir, fileName).apply { writeBytes(png(img)) }
        val uri = FileProvider.getUriForFile(context, context.packageName + ".files", f)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
            .putExtra(Intent.EXTRA_TITLE, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION))
        true
    }.getOrDefault(false)

    override fun saveImage(img: ImageBitmap, fileName: String): Boolean = runCatching {
        val bytes = png(img)
        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName); put(MediaStore.Downloads.MIME_TYPE, "image/png")
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Bibley")
            }
            val uri = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: error("no uri")
            context.contentResolver.openOutputStream(uri)?.use { it.write(bytes) } ?: error("no stream")
        } else {
            File(File(context.getExternalFilesDir(null), "Download").apply { mkdirs() }, fileName).writeBytes(bytes)
        }
        true
    }.getOrDefault(false)

    override val wallpaper: ((ImageBitmap, String) -> Boolean) = { img, which ->
        runCatching {
            val wm = WallpaperManager.getInstance(context)
            if (!wm.isWallpaperSupported || !wm.isSetWallpaperAllowed) return@runCatching false
            val flags = when (which) { "home" -> WallpaperManager.FLAG_SYSTEM; "lock" -> WallpaperManager.FLAG_LOCK; else -> WallpaperManager.FLAG_SYSTEM or WallpaperManager.FLAG_LOCK }
            wm.setBitmap(img.asAndroidBitmap(), null, true, flags); true
        }.getOrDefault(false)
    }

    override fun screen(): Triple<Int, Int, Float> {
        val m = context.resources.displayMetrics
        return Triple((m.widthPixels / m.density).toInt(), (m.heightPixels / m.density).toInt(), m.density)
    }
}

@Volatile private var cachedEnv: PlansEnv? = null

/** The screens' default environment on Android (one per process). */
@Composable
fun rememberAndroidPlansEnv(): PlansEnv {
    val ctx = LocalContext.current
    return remember { cachedEnv ?: PlansAndroid.env(ctx).also { cachedEnv = it } }
}
