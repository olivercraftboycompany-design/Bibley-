package com.bibley.feature.reference

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.feature.reference.data.RefBundled
import java.io.File

/**
 * The only Android-specific code in feature:reference (Kotlin Multiplatform seam).
 * Everything else in this module uses plain Kotlin/JVM and Compose APIs that also exist in Compose Multiplatform;
 * a desktop target supplies its own [RefPlatform] (app data folder, bundled resources, Skia image decoding, clipboard share).
 */
interface RefPlatform {
    /** The process-wide [RefGraph] (data files, caches, stores). */
    fun graph(): RefGraph
    /** Decodes a downloaded JPEG/PNG (Church Fathers portraits); null if it can't be read. */
    fun decodeImage(bytes: ByteArray): ImageBitmap?
    /** Shares plain text (Daily dose of wisdom). */
    fun shareText(title: String, text: String)
}

/** Lets a host (or a future desktop app) provide its own platform; Android falls back to [AndroidRefPlatform]. */
val LocalRefPlatform = staticCompositionLocalOf<RefPlatform?> { null }

@Composable
fun refPlatform(): RefPlatform {
    LocalRefPlatform.current?.let { return it }
    val ctx = LocalContext.current.applicationContext
    return remember(ctx) { AndroidRefPlatform(ctx) }
}

class AndroidRefPlatform(private val app: Context) : RefPlatform {
    override fun graph(): RefGraph = instance ?: synchronized(Companion) {
        instance ?: run {
            val data = BibleyData.get(app)
            RefGraph(data.http, FileCache(File(app.cacheDir, "bibley-reference")), RefBundled { name ->
                runCatching { app.assets.open(name).use { it.readBytes() } }.getOrNull()
            }, data.kv).also { instance = it }
        }
    }

    override fun decodeImage(bytes: ByteArray): ImageBitmap? =
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()

    override fun shareText(title: String, text: String) {
        app.startActivity(
            Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text).putExtra(Intent.EXTRA_TITLE, title), null)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    companion object {
        @Volatile private var instance: RefGraph? = null
    }
}
