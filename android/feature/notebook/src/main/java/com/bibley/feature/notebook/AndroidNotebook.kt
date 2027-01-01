package com.bibley.feature.notebook

// The one Android-only file of this module (the KMP seam): Context, Intents, the clipboard service and the system back
// button. Everything else in the module uses Compose / Kotlin APIs that exist on every Compose Multiplatform target.

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.feature.notebook.ui.NotebookPlatform
import com.bibley.feature.notebook.writings.JvmWritingsHttp

private class AndroidNotebookPlatform(private val context: Context) : NotebookPlatform {
    override fun copy(text: String) {
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager)?.setPrimaryClip(ClipData.newPlainText("Bibley", text))
    }

    override fun share(title: String, text: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, title).putExtra(Intent.EXTRA_TEXT, text)
        context.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}

@Composable
internal fun rememberNotebookDeps(): NotebookDeps {
    val ctx = LocalContext.current
    return remember(ctx) {
        val data = BibleyData.get(ctx)
        ReaderJump.position = data.position
        NotebookDeps(data.kv, JvmWritingsHttp("BibleyAndroid"), AndroidNotebookPlatform(ctx.applicationContext))
    }
}

/** System back closes the notebook's own layers first (sheet, drawer, editor, reader). */
@Composable
internal fun NotebookBackHandlerImpl(enabled: Boolean, onBack: () -> Unit) = BackHandler(enabled, onBack)
