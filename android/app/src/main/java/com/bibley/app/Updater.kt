package com.bibley.app

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.activity.ComponentActivity
import androidx.core.content.FileProvider
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

data class AppRelease(
    val versionCode: Int?,
    val versionName: String,
    val downloadUrl: String,
    val sizeBytes: Long,
    val notes: String,
    val sha256: String? = null,
    val forceUpdate: Boolean = false,
) {
    /** Remembers a "Later" tap for this release only. */
    val releaseKey: String get() = versionCode?.let { "code:$it" } ?: "name:$versionName"
}

/**
 * In-app updates from GitHub Releases (tags android-vN, or vX.Y.Z), with version.json on GitHub Pages as a
 * fallback when the API is rate-limited. Checks at most every 6 hours, verifies the APK is a newer Bibley
 * before handing it to Android's installer, and resumes after the user allows installs from Bibley.
 */
object Updater {
    private const val KEY_LAST_CHECK = "updLastCheck"
    private const val KEY_DISMISSED = "updDismissedKey"
    private const val KEY_PENDING_URL = "updPendingInstallUrl"
    private const val KEY_PENDING_NAME = "updPendingInstallName"
    private const val KEY_PENDING_SHA = "updPendingInstallSha"
    private const val CHECK_INTERVAL_MS = 6L * 60 * 60 * 1000
    private const val MAX_REDIRECTS = 6
    private const val FALLBACK_URL = "https://olivercraftboycompany-design.github.io/Bibley-/version.json"

    private val codeTag = Regex("^android-v(\\d+)$", RegexOption.IGNORE_CASE)
    private val semverTag = Regex("^(?:android-)?v?(\\d+\\.\\d+(?:\\.\\d+)?)(?:[-+].*)?$", RegexOption.IGNORE_CASE)

    private var dialog: BibleyDialog? = null

    private fun installedCode(c: Context): Long {
        val info = c.packageManager.getPackageInfo(c.packageName, 0)
        return if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
    }

    private fun installedName(c: Context): String = c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: "0.0.0"

    private fun userAgent(c: Context) = "Bibley-Android/${installedName(c)}"

    fun checkNow(activity: ComponentActivity) = checkIfDue(activity, manual = true)

    /** Called on every resume; throttled unless [manual] (Settings > Check for updates). */
    fun checkIfDue(activity: ComponentActivity, manual: Boolean = false) {
        // This copy has its own package name, so the Bibley releases cannot update it.
        if (BuildConfig.APPLICATION_ID.startsWith("com.bibley.webview")) {
            if (manual) (activity as? MainActivity)?.toast("This copy of Bibley does not update itself")
            return
        }
        val prefs = Prefs.of(activity)
        val pendingUrl = prefs.getString(KEY_PENDING_URL, null)
        if (!pendingUrl.isNullOrBlank() && canInstall(activity)) {
            // The user just allowed installs from Bibley in Settings: carry on with the download they started.
            val resumed = AppRelease(null, prefs.getString(KEY_PENDING_NAME, null) ?: "latest", pendingUrl, 0L, "",
                prefs.getString(KEY_PENDING_SHA, null))
            clearPending(prefs)
            show(activity, resumed, autoStart = true)
            return
        }
        // Debug builds are a separate package that release APKs can't update, so they only check when asked.
        if (!manual && BuildConfig.DEBUG) return
        val now = System.currentTimeMillis()
        if (!manual && now - prefs.getLong(KEY_LAST_CHECK, 0L) < CHECK_INTERVAL_MS) return
        prefs.edit().putLong(KEY_LAST_CHECK, now).apply()

        activity.lifecycleScope.launch {
            val release = withContext(Dispatchers.IO) { latestRelease(activity)?.takeIf { isNewer(activity, it) } }
            when {
                release != null && (manual || release.forceUpdate || prefs.getString(KEY_DISMISSED, null) != release.releaseKey) ->
                    show(activity, release, autoStart = false)
                manual && release == null -> (activity as? MainActivity)?.toast("Bibley ${installedName(activity)} is up to date")
            }
        }
    }

    internal fun isNewer(c: Context, release: AppRelease): Boolean {
        compareSemver(release.versionName, installedName(c))?.takeIf { it != 0 }?.let { return it > 0 }
        return release.versionCode != null && release.versionCode > installedCode(c)
    }

    internal fun compareSemver(a: String, b: String): Int? {
        val x = semverParts(a) ?: return null
        val y = semverParts(b) ?: return null
        for (i in 0 until maxOf(x.size, y.size)) {
            val cmp = x.getOrElse(i) { 0 }.compareTo(y.getOrElse(i) { 0 })
            if (cmp != 0) return cmp
        }
        return 0
    }

    private fun semverParts(raw: String): List<Int>? {
        val core = raw.trim().removePrefix("android-").removePrefix("v").removePrefix("V").substringBefore('-').substringBefore('+')
        val parts = core.split('.')
        if (parts.size < 2) return null
        return parts.map { it.toIntOrNull() ?: return null }
    }

    private fun latestRelease(c: Context): AppRelease? = fromGitHub(userAgent(c)) ?: fromVersionJson(userAgent(c))

    private fun fromGitHub(ua: String): AppRelease? = runCatching {
        val arr = JSONArray(httpText(BuildConfig.RELEASES_API, ua, "application/vnd.github+json") ?: return null)
        (0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let(::parseRelease) }.reduceOrNull { best, r -> if (isBetter(r, best)) r else best }
    }.getOrNull()

    private fun parseRelease(rel: JSONObject): AppRelease? {
        if (rel.optBoolean("draft") || rel.optBoolean("prerelease")) return null
        val tag = rel.optString("tag_name").trim()
        val code = codeTag.matchEntire(tag)?.groupValues?.get(1)?.toIntOrNull()
        val name = when {
            code != null -> rel.optString("name").trim().removePrefix("Bibley").trim().ifBlank { "build $code" }
            else -> semverTag.matchEntire(tag)?.groupValues?.get(1) ?: return null
        }
        val (url, size) = pickApk(rel.optJSONArray("assets")) ?: return null
        return AppRelease(code, name, url, size, rel.optString("body").trim())
    }

    private fun fromVersionJson(ua: String): AppRelease? = runCatching {
        val o = JSONObject(httpText(FALLBACK_URL, ua, "application/json") ?: return null)
        val url = o.optString("apkUrl").ifBlank { o.optString("url") }.trim().ifEmpty { return null }
        val code = if (o.has("versionCode")) o.optInt("versionCode") else null
        AppRelease(
            versionCode = code,
            versionName = o.optString("versionName").trim().ifBlank { code?.let { "build $it" } ?: "latest" },
            downloadUrl = url,
            sizeBytes = o.optLong("sizeBytes", 0L),
            notes = o.optString("notes").trim(),
            sha256 = o.optString("sha256").trim().ifBlank { null },
            forceUpdate = o.optBoolean("forceUpdate", false),
        )
    }.getOrNull()

    private fun isBetter(a: AppRelease, b: AppRelease): Boolean {
        compareSemver(a.versionName, b.versionName)?.takeIf { it != 0 }?.let { return it > 0 }
        if (a.versionCode != null && b.versionCode != null) return a.versionCode > b.versionCode
        return a.versionCode != null && b.versionCode == null
    }

    /** Bibley.apk, or an APK named for this phone's ABI, else the first APK attached. */
    private fun pickApk(assets: JSONArray?): Pair<String, Long>? {
        if (assets == null) return null
        val abis = Build.SUPPORTED_ABIS.map { it.lowercase() }
        val apks = (0 until assets.length()).mapNotNull { assets.optJSONObject(it) }
            .filter { it.optString("name").endsWith(".apk", true) && it.optString("browser_download_url").isNotBlank() }
        val best = apks.firstOrNull { asset ->
            val name = asset.optString("name").lowercase()
            name == "bibley.apk" || abis.any { abi -> name.contains(abi) }
        } ?: apks.firstOrNull()
        return best?.let { it.optString("browser_download_url").trim() to it.optLong("size", 0L) }
    }

    private fun httpText(url: String, ua: String, accept: String): String? {
        val conn = open(url, ua, accept) ?: return null
        return try {
            if (conn.responseCode in 200..299) conn.inputStream.bufferedReader().use { it.readText() } else null
        } finally {
            conn.disconnect()
        }
    }

    /** Follows redirects by hand (GitHub hands assets off to another host), at most [MAX_REDIRECTS] hops. */
    private fun open(start: String, ua: String, accept: String): HttpURLConnection? {
        var url = start
        repeat(MAX_REDIRECTS) {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("User-Agent", ua)
                setRequestProperty("Accept", accept)
            }
            if (conn.responseCode !in setOf(301, 302, 303, 307, 308)) return conn
            val location = conn.getHeaderField("Location")
            conn.disconnect()
            if (location.isNullOrBlank()) return null
            url = URL(URL(url), location).toString()
        }
        return null
    }

    private fun canInstall(c: Context) = Build.VERSION.SDK_INT < 26 || c.packageManager.canRequestPackageInstalls()

    private fun clearPending(prefs: SharedPreferences) =
        prefs.edit().remove(KEY_PENDING_URL).remove(KEY_PENDING_NAME).remove(KEY_PENDING_SHA).apply()

    private fun show(activity: ComponentActivity, release: AppRelease, autoStart: Boolean) {
        dialog?.dismiss()
        val size = if (release.sizeBytes > 0) " (%.1f MB)".format(release.sizeBytes / (1024.0 * 1024.0)) else ""
        val d = BibleyDialog(activity).cancelable(!release.forceUpdate)
        d.eyebrow("Bibley \u00b7 App update").title("Update available")
        d.message("Bibley ${release.versionName}$size is ready. Your notes, bookmarks, downloads and settings stay as they are.")
        if (release.notes.isNotBlank()) d.scrollText(release.notes)
        val status = d.status()
        val bar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply { visibility = View.GONE; max = 100 }
        d.add(bar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            .apply { topMargin = AppThemeTokens.dpInt(activity, 8) })
        val later = if (release.forceUpdate) null else d.button("Later") {
            Prefs.of(activity).edit().putString(KEY_DISMISSED, release.releaseKey).apply()
            it.dismiss()
        }
        lateinit var startDownload: () -> Unit
        val update = d.button("Update", primary = true) { startDownload() }

        startDownload = start@{
            if (!canInstall(activity)) {
                Prefs.of(activity).edit().putString(KEY_PENDING_URL, release.downloadUrl)
                    .putString(KEY_PENDING_NAME, release.versionName).putString(KEY_PENDING_SHA, release.sha256).apply()
                status.visibility = View.VISIBLE
                status.text = "Allow Bibley to install updates, then come back here."
                if (Build.VERSION.SDK_INT >= 26) {
                    runCatching {
                        activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
                    }
                }
                return@start
            }
            update.isEnabled = false
            later?.isEnabled = false
            status.visibility = View.VISIBLE
            status.setTextColor(d.palette.textSecondary)
            status.text = "Downloading\u2026"
            bar.visibility = View.VISIBLE
            bar.isIndeterminate = release.sizeBytes <= 0
            activity.lifecycleScope.launch {
                val apk = withContext(Dispatchers.IO) {
                    download(activity, release) { pct ->
                        activity.runOnUiThread {
                            bar.isIndeterminate = false
                            bar.progress = pct
                            status.text = "Downloading\u2026 $pct%"
                        }
                    }
                }
                if (apk == null) {
                    bar.visibility = View.GONE
                    status.setTextColor(d.palette.danger)
                    status.text = "The download didn't finish. Check your connection and try again."
                    update.isEnabled = true
                    update.text = "Try again"
                    later?.isEnabled = true
                } else {
                    d.dismiss()
                    install(activity, apk)
                }
            }
        }
        d.onDismiss { if (dialog === d) dialog = null }
        dialog = d.show()
        if (autoStart) startDownload()
    }

    private fun download(c: Context, release: AppRelease, onProgress: (Int) -> Unit): File? = runCatching {
        val dir = File(c.cacheDir, "updates").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val out = File(dir, "Bibley-" + release.versionName.replace(Regex("[^A-Za-z0-9._-]"), "_") + ".apk")
        val conn = open(release.downloadUrl, userAgent(c), "*/*") ?: return null
        try {
            if (conn.responseCode !in 200..299) return null
            val total = conn.contentLengthLong.takeIf { it > 0 } ?: release.sizeBytes
            val digest = release.sha256?.let { MessageDigest.getInstance("SHA-256") }
            var read = 0L
            var lastPct = -1
            conn.inputStream.buffered().use { input ->
                out.outputStream().use { output ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        output.write(buf, 0, n)
                        digest?.update(buf, 0, n)
                        read += n
                        if (total > 0) {
                            val pct = (read * 100 / total).toInt().coerceIn(0, 100)
                            if (pct != lastPct) { lastPct = pct; onProgress(pct) }
                        }
                    }
                }
            }
            if (digest != null && !digest.digest().joinToString("") { "%02x".format(it) }.equals(release.sha256, true)) {
                out.delete(); return null
            }
            // Only hand Android an APK that really is a newer Bibley.
            @Suppress("DEPRECATION")
            val info = c.packageManager.getPackageArchiveInfo(out.path, 0)
            val code = when {
                info == null -> -1L
                Build.VERSION.SDK_INT >= 28 -> info.longVersionCode
                else -> @Suppress("DEPRECATION") info.versionCode.toLong()
            }
            if (info == null || info.packageName != c.packageName || code <= installedCode(c) || out.length() == 0L) {
                out.delete(); return null
            }
            out
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun install(activity: Activity, apk: File) {
        runCatching {
            val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.files", apk)
            activity.startActivity(Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        }.onFailure { BibleyDialog.alert(activity, "Bibley couldn't open Android's installer. Try again from Settings > Check for updates.") }
    }
}
