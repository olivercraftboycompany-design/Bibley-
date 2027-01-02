package com.bibley.app

import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintManager
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONTokener

/**
 * Printing and Save as PDF. WebView ignores window.print(), and Android draws the print preview a moment after
 * the dialog opens, by which time the page has already taken its print layout down again. So the page's print
 * layout is copied the instant printing starts (the shim's __bibleyPrint.snapshot) and printed from an
 * off-screen WebView that nothing else touches.
 */
object Printer {
    /** Keeps the off-screen WebView alive until the print job finishes. */
    private var printing: WebView? = null

    fun printPage(a: MainActivity, title: String) {
        a.web.evaluateJavascript("window.__bibleyPrint?window.__bibleyPrint.snapshot():''") { raw ->
            val html = runCatching { JSONTokener(raw).nextValue() as? String }.getOrNull().orEmpty()
            if (html.isBlank()) printLive(a, title) else printHtml(a, title, html)
        }
    }

    private fun printLive(a: MainActivity, title: String) {
        start(a, title, a.web.createPrintDocumentAdapter(title))
    }

    private fun printHtml(a: MainActivity, title: String, html: String) {
        printing?.destroy()
        val view = WebView(a)
        printing = view
        view.settings.javaScriptEnabled = false
        view.webViewClient = object : WebViewClient() {
            private var sent = false
            override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest) = true
            override fun onPageFinished(v: WebView, url: String?) {
                if (sent) return
                sent = true
                // Give web fonts and images a moment to settle before the first preview page is drawn.
                v.postDelayed({
                    if (a.isDestroyed) return@postDelayed
                    start(a, title, v.createPrintDocumentAdapter(title)) {
                        if (printing === v) printing = null
                        v.destroy()
                    }
                }, 400)
            }
        }
        view.loadDataWithBaseURL(BuildConfig.SITE_URL, html, "text/html", "utf-8", null)
    }

    private fun start(a: MainActivity, title: String, adapter: PrintDocumentAdapter, onFinish: () -> Unit = {}) {
        val pm = a.getSystemService(PrintManager::class.java)
        runCatching { pm.print(title, Finishing(adapter, onFinish), PrintAttributes.Builder().build()) }
            .onFailure { onFinish(); a.toast("Printing isn't available on this phone") }
    }

    private class Finishing(private val inner: PrintDocumentAdapter, private val onDone: () -> Unit) : PrintDocumentAdapter() {
        override fun onStart() = inner.onStart()
        override fun onLayout(old: PrintAttributes?, new: PrintAttributes, cancel: CancellationSignal?, cb: LayoutResultCallback, extras: Bundle?) =
            inner.onLayout(old, new, cancel, cb, extras)
        override fun onWrite(pages: Array<out PageRange>, dest: ParcelFileDescriptor, cancel: CancellationSignal?, cb: WriteResultCallback) =
            inner.onWrite(pages, dest, cancel, cb)
        override fun onFinish() {
            inner.onFinish()
            onDone()
        }
    }
}
