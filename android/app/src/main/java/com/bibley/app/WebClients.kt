package com.bibley.app

import android.app.DownloadManager
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

class BibleyWebClient(private val a: MainActivity) : WebViewClient() {
    /** onPageFinished also fires for Chromium's own error page, so remember that the load failed. */
    private var loadFailed = false

    override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean =
        req.isForMainFrame && a.routeOutside(req.url)

    override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
        loadFailed = false
        a.shell.onPageStarted()
        a.onBibley = a.isBibley(url)
        if (a.onBibley) a.injectShimIfNeeded()
    }

    override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
        a.onBibley = a.isBibley(url)
    }

    override fun onPageCommitVisible(view: WebView, url: String?) = a.overlays.hideSplash()

    override fun onPageFinished(view: WebView, url: String?) {
        if (!loadFailed && a.isBibley(url)) {
            a.injectShimIfNeeded()
            a.onBibleyReady()
            a.shell.onPageLoaded()
            a.overlays.hideError()
        }
        a.overlays.hideSplash()
    }

    override fun onReceivedError(view: WebView, req: WebResourceRequest, err: WebResourceError) {
        if (!req.isForMainFrame) return
        loadFailed = true
        a.overlays.showError { a.retryLoad() }
    }

    /** The page's renderer died, usually from memory pressure during big on-device models. Start fresh. */
    override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
        (view.parent as? ViewGroup)?.removeView(view)
        a.recreate()
        return true
    }
}

class BibleyChromeClient(private val a: MainActivity) : WebChromeClient() {
    private var customView: View? = null
    private var customCallback: CustomViewCallback? = null

    val inFullscreen: Boolean get() = customView != null

    override fun onPermissionRequest(request: PermissionRequest) = a.runOnUiThread { a.handleWebPermission(request) }

    override fun onPermissionRequestCanceled(request: PermissionRequest) = a.cancelWebPermission(request)

    override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback) =
        callback.invoke(origin, false, false)

    override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
        val chooser = params.createIntent().apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            if (params.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            if (type.isNullOrBlank() || type == ".*") type = "*/*"
        }
        return a.chooseFiles(chooser, cb)
    }

    /** Element fullscreen (video, presentation mode): cover the window and hide the system bars. */
    override fun onShowCustomView(view: View, callback: CustomViewCallback) {
        if (customView != null) { callback.onCustomViewHidden(); return }
        customView = view
        customCallback = callback
        a.showFullscreen(view)
    }

    override fun onHideCustomView() = exitFullscreen()

    fun exitFullscreen() {
        val v = customView ?: return
        customView = null
        customCallback?.onCustomViewHidden()
        customCallback = null
        a.hideFullscreen(v)
    }
}

/** http(s) downloads the page starts go through DownloadManager into Downloads/Bibley; blob:/data: go through the shim. */
fun MainActivity.enqueueDownload(url: String, userAgent: String, contentDisposition: String?, mime: String?) {
    if (!url.startsWith("http")) return
    runCatching {
        val name = URLUtil.guessFileName(url, contentDisposition, mime)
        val request = DownloadManager.Request(Uri.parse(url))
            .setMimeType(mime)
            .addRequestHeader("User-Agent", userAgent)
            .setTitle(name)
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        CookieManager.getInstance().getCookie(url)?.let { request.addRequestHeader("Cookie", it) }
        if (Build.VERSION.SDK_INT >= 29) request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Bibley/$name")
        else request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, name)
        getSystemService(DownloadManager::class.java).enqueue(request)
        name
    }.onSuccess { toast("Downloading $it") }
        .onFailure { openExternal(Uri.parse(url)) }
}
