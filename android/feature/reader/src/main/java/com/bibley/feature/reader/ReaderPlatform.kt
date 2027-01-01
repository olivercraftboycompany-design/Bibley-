package com.bibley.feature.reader

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalContext
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** The reader's Android-only pieces (printing, system bars); tests and a future desktop app supply their own. */
interface ReaderPlatform {
    /** Opens the system print / Save as PDF dialog for [html]; false when it can't. */
    fun print(title: String, html: String): Boolean
    fun setFullscreen(on: Boolean)
}

val LocalReaderPlatform = staticCompositionLocalOf<ReaderPlatform?> { null }

@Composable
fun readerPlatform(): ReaderPlatform {
    LocalReaderPlatform.current?.let { return it }
    val context = LocalContext.current
    return remember(context) { AndroidReaderPlatform(context) }
}

class AndroidReaderPlatform(private val context: Context) : ReaderPlatform {
    private fun activity(): Activity? = generateSequence(context) { (it as? ContextWrapper)?.baseContext }.filterIsInstance<Activity>().firstOrNull()

    override fun print(title: String, html: String): Boolean {
        val activity = activity() ?: return false
        return runCatching {
            val view = WebView(activity)
            printing = view // kept alive while the print dialog draws from it
            view.settings.javaScriptEnabled = false
            view.webViewClient = object : WebViewClient() {
                private var sent = false
                override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest) = true
                override fun onPageFinished(v: WebView, url: String?) {
                    if (sent || activity.isDestroyed) return
                    sent = true
                    runCatching {
                        activity.getSystemService(PrintManager::class.java).print(title, v.createPrintDocumentAdapter(title), PrintAttributes.Builder().build())
                    }
                }
            }
            view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
        }.isSuccess
    }

    override fun setFullscreen(on: Boolean) {
        val window = activity()?.window ?: return
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        if (on) {
            bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            bars.hide(WindowInsetsCompat.Type.systemBars())
        } else bars.show(WindowInsetsCompat.Type.systemBars())
    }

    private companion object { var printing: WebView? = null }
}
