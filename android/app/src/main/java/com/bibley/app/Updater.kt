package com.bibley.app

import android.app.Activity
import android.app.Dialog
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.Window
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.regex.Pattern

/**
 * Fixed in-app updater replacing obfuscated classes com.bibley.app.b0 (h/l), Z, T, U, W, X, Y, j.
 *
 * Fixes vs. Bibley-android-moe (1).apk (v3.0.1, versionCode=1):
 *  1. Supports tags: android-v2, android-v3.0.2, v3.0.2, 3.0.2 (was hardcoded ^android-v(\d+)$).
 *  2. Compares BOTH versionCode (for android-vN tags) AND semantic versionName (for vX.Y.Z tags)
 *     against installed PackageInfo — removes broken hardcoded "Bibley 3.0." prefix.
 *  3. Reads User-Agent and current version dynamically from PackageInfo (no hardcoded "3.0.1").
 *  4. Falls back to optional version.json hosted on GitHub Pages if GitHub Releases API rate-limits.
 *  5. Prefers matching arm64/universal APK asset instead of first arbitrary .apk file.
 *  6. Follows HTTP 301/302/303/307/308 redirects safely (capped at 6 hops).
 *  7. Styles update prompt in Bibley's Editorial Flat design system (Light / Sepia / Dark).
 *  8. Persists "Later" snooze per release so users aren't spammed on every resume, while
 *     still auto-resuming installation after returning from MANAGE_UNKNOWN_APP_SOURCES.
 *  9. Optional SHA-256 verification when provided by version.json.
 */
data class AppRelease(
    val versionCode: Int?,
    val versionName: String,
    val downloadUrl: String,
    val sizeBytes: Long,
    val notes: String,
    val sha256: String? = null,
    val forceUpdate: Boolean = false,
) {
    /** Stable key used to remember when a user taps "Later" for this release. */
    val releaseKey: String
        get() = versionCode?.let { "code:$it" } ?: "name:$versionName"
}

object Updater {
    private const val PREFS = "bibley"
    private const val KEY_LAST_CHECK = "updLastCheck"
    private const val KEY_DISMISSED_KEY = "updDismissedKey"
    private const val KEY_PENDING_URL = "updPendingInstallUrl"
    private const val KEY_PENDING_NAME = "updPendingInstallName"
    private const val KEY_PENDING_SHA = "updPendingInstallSha"

    private const val CHECK_INTERVAL_MS = 6L * 60L * 60L * 1000L // 6 hours
    private const val MAX_REDIRECTS = 6

    private const val GITHUB_RELEASES_URL =
        "https://api.github.com/repos/olivercraftboycompany-design/Bibley-/releases?per_page=30"
    private const val FALLBACK_VERSION_JSON_URL =
        "https://olivercraftboycompany-design.github.io/Bibley-/version.json"

    private val CODE_TAG_REGEX = Pattern.compile("^android-v(\\d+)$", Pattern.CASE_INSENSITIVE)
    private val SEMVER_TAG_REGEX = Pattern.compile("^(?:android-)?v?(\\d+\\.\\d+(?:\\.\\d+)?)(?:[-+].*)?$", Pattern.CASE_INSENSITIVE)

    private val executor = Executors.newSingleThreadExecutor()

    @Volatile
    private var activeDialog: Dialog? = null

    fun installedPackageInfo(context: Context): PackageInfo =
        context.packageManager.getPackageInfo(context.packageName, 0)

    fun installedVersionCode(context: Context): Int {
        val info = installedPackageInfo(context)
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.longVersionCode.toInt()
        } else {
            @Suppress("DEPRECATION")
            info.versionCode
        }
    }

    fun installedVersionName(context: Context): String =
        installedPackageInfo(context).versionName ?: "0.0.0"

    /**
     * Call from MainActivity.onResume().
     * Throttled automatically unless [manual] is true (e.g., user tapped "Check for updates").
     */
    fun checkIfDue(activity: Activity, manual: Boolean = false) {
        val prefs = activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        // Resume-aware continuation if user just enabled "Allow from this source"
        val pendingUrl = prefs.getString(KEY_PENDING_URL, null)
        if (!pendingUrl.isNullOrBlank() && canInstallUnknownApps(activity)) {
            val pendingName = prefs.getString(KEY_PENDING_NAME, "latest") ?: "latest"
            val pendingSha = prefs.getString(KEY_PENDING_SHA, null)
            clearPendingInstall(prefs)
            val resumed = AppRelease(
                versionCode = null,
                versionName = pendingName,
                downloadUrl = pendingUrl,
                sizeBytes = 0L,
                notes = "",
                sha256 = pendingSha,
            )
            showUpdateDialog(activity, resumed, autoStartDownload = true)
            return
        }

        val now = System.currentTimeMillis()
        val last = prefs.getLong(KEY_LAST_CHECK, 0L)
        if (!manual && now - last < CHECK_INTERVAL_MS) return

        executor.execute {
            prefs.edit().putLong(KEY_LAST_CHECK, now).apply()
            val release = fetchLatestRelease(activity)
            val isNewer = release != null && isNewerThanInstalled(activity, release)
            val dismissed = prefs.getString(KEY_DISMISSED_KEY, null)

            activity.runOnUiThread {
                if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                if (isNewer && release != null) {
                    if (manual || release.forceUpdate || dismissed != release.releaseKey) {
                        showUpdateDialog(activity, release, autoStartDownload = false)
                    }
                } else if (manual) {
                    val v = installedVersionName(activity)
                    Toast.makeText(activity, "Bibley $v is up to date", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    /** Exposed for manual check button / JS bridge AndroidApp.checkForUpdate(). */
    fun checkNow(activity: Activity) = checkIfDue(activity, manual = true)

    internal fun isNewerThanInstalled(context: Context, release: AppRelease): Boolean {
        val currentCode = installedVersionCode(context)
        val currentName = installedVersionName(context)

        // Compare semantic versionName first when both look like semver (e.g. 3.0.2 > 3.0.1)
        val nameCmp = compareSemver(release.versionName, currentName)
        if (nameCmp != null && nameCmp != 0) {
            return nameCmp > 0
        }

        // Fall back to numeric versionCode (e.g. android-v2 vs versionCode=1)
        if (release.versionCode != null && release.versionCode > currentCode) {
            return true
        }

        return false
    }

    internal fun compareSemver(candidate: String, current: String): Int? {
        val c1 = parseSemverParts(candidate) ?: return null
        val c2 = parseSemverParts(current) ?: return null
        val maxLen = maxOf(c1.size, c2.size)
        for (i in 0 until maxLen) {
            val a = c1.getOrElse(i) { 0 }
            val b = c2.getOrElse(i) { 0 }
            if (a != b) return a.compareTo(b)
        }
        return 0
    }

    private fun parseSemverParts(raw: String): List<Int>? {
        val clean = raw.trim().removePrefix("android-").removePrefix("v").removePrefix("V")
        val core = clean.substringBefore('-').substringBefore('+')
        val parts = core.split('.')
        if (parts.size < 2) return null
        return parts.map { it.toIntOrNull() ?: return null }
    }

    private fun fetchLatestRelease(context: Context): AppRelease? {
        val ua = "Bibley-Android/${installedVersionName(context)}"
        return fetchFromGitHubReleases(ua) ?: fetchFromVersionJson(ua)
    }

    private fun fetchFromGitHubReleases(userAgent: String): AppRelease? = runCatching {
        val body = httpGetText(GITHUB_RELEASES_URL, userAgent, accept = "application/vnd.github+json")
            ?: return null
        val arr = JSONArray(body)
        var best: AppRelease? = null

        for (i in 0 until arr.length()) {
            val rel = arr.optJSONObject(i) ?: continue
            if (rel.optBoolean("draft", false) || rel.optBoolean("prerelease", false)) continue

            val tag = rel.optString("tag_name", "").trim()
            val codeMatcher = CODE_TAG_REGEX.matcher(tag)
            val semverMatcher = SEMVER_TAG_REGEX.matcher(tag)

            val parsedCode: Int?
            val parsedName: String?
            when {
                codeMatcher.matches() -> {
                    parsedCode = codeMatcher.group(1)?.toIntOrNull()
                    parsedName = rel.optString("name", "").trim()
                        .removePrefix("Bibley").trim()
                        .ifBlank { "build $parsedCode" }
                }
                semverMatcher.matches() -> {
                    parsedCode = null
                    parsedName = semverMatcher.group(1)
                }
                else -> continue
            }

            val apkAsset = pickBestApkAsset(rel.optJSONArray("assets")) ?: continue
            val candidate = AppRelease(
                versionCode = parsedCode,
                versionName = parsedName ?: tag,
                downloadUrl = apkAsset.url,
                sizeBytes = apkAsset.size,
                notes = rel.optString("body", "").trim(),
            )

            if (best == null || isCandidateBetter(candidate, best)) {
                best = candidate
            }
        }
        best
    }.getOrNull()

    private fun fetchFromVersionJson(userAgent: String): AppRelease? = runCatching {
        val body = httpGetText(FALLBACK_VERSION_JSON_URL, userAgent, accept = "application/json")
            ?: return null
        val obj = JSONObject(body)
        val url = obj.optString("apkUrl", "").ifBlank { obj.optString("url", "") }.trim()
        if (url.isEmpty()) return null
        val code = if (obj.has("versionCode")) obj.optInt("versionCode") else null
        val name = obj.optString("versionName", "").trim().ifBlank { code?.let { "build $it" } ?: "latest" }
        AppRelease(
            versionCode = code,
            versionName = name,
            downloadUrl = url,
            sizeBytes = obj.optLong("sizeBytes", 0L),
            notes = obj.optString("notes", "").trim(),
            sha256 = obj.optString("sha256", "").trim().ifBlank { null },
            forceUpdate = obj.optBoolean("forceUpdate", false),
        )
    }.getOrNull()

    private fun isCandidateBetter(a: AppRelease, b: AppRelease): Boolean {
        val cmp = compareSemver(a.versionName, b.versionName)
        if (cmp != null && cmp != 0) return cmp > 0
        if (a.versionCode != null && b.versionCode != null) return a.versionCode > b.versionCode
        return a.versionCode != null && b.versionCode == null
    }

    private data class ApkAsset(val url: String, val size: Long)

    private fun pickBestApkAsset(assets: JSONArray?): ApkAsset? {
        if (assets == null) return null
        var fallback: ApkAsset? = null
        var preferred: ApkAsset? = null
        val abis = Build.SUPPORTED_ABIS.map { it.lowercase() }

        for (i in 0 until assets.length()) {
            val a = assets.optJSONObject(i) ?: continue
            val name = a.optString("name", "")
            val url = a.optString("browser_download_url", "").trim()
            if (url.isEmpty() || !name.endsWith(".apk", ignoreCase = true)) continue
            val asset = ApkAsset(url, a.optLong("size", 0L))
            val lower = name.lowercase()
            if (lower == "bibley.apk" || abis.any { lower.contains(it) }) {
                preferred = asset
                break
            }
            if (fallback == null) fallback = asset
        }
        return preferred ?: fallback
    }

    private fun httpGetText(url: String, userAgent: String, accept: String): String? {
        val conn = openWithRedirects(url, userAgent, accept) ?: return null
        return try {
            if (conn.responseCode !in 200..299) null
            else conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    private fun openWithRedirects(initialUrl: String, userAgent: String, accept: String): HttpURLConnection? {
        var current = initialUrl
        repeat(MAX_REDIRECTS) {
            val conn = (URL(current).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 10_000
                readTimeout = 15_000
                setRequestProperty("User-Agent", userAgent)
                setRequestProperty("Accept", accept)
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val loc = conn.getHeaderField("Location")
                conn.disconnect()
                if (loc.isNullOrBlank()) return null
                current = URL(URL(current), loc).toString()
            } else {
                return conn
            }
        }
        return null
    }

    private fun canInstallUnknownApps(context: Context): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }

    private fun clearPendingInstall(prefs: android.content.SharedPreferences) {
        prefs.edit()
            .remove(KEY_PENDING_URL)
            .remove(KEY_PENDING_NAME)
            .remove(KEY_PENDING_SHA)
            .apply()
    }

    /**
     * Non-blocking Editorial Flat update dialog styled to match Light / Sepia / Dark theme.
     */
    fun showUpdateDialog(
        activity: Activity,
        release: AppRelease,
        autoStartDownload: Boolean = false,
    ) {
        activeDialog?.takeIf { it.isShowing }?.dismiss()

        val palette = AppThemeTokens.current(activity)
        val dialog = Dialog(activity).apply {
            requestWindowFeature(Window.FEATURE_NO_TITLE)
            setCancelable(!release.forceUpdate)
            setCanceledOnTouchOutside(!release.forceUpdate)
            window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        }

        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            background = AppThemeTokens.panelDrawable(activity, palette, radiusDp = 6f)
            val padH = AppThemeTokens.dpInt(activity, 20)
            val padV = AppThemeTokens.dpInt(activity, 18)
            setPadding(padH, padV, padH, padV)
        }

        val eyebrow = TextView(activity).apply {
            text = "BIBLEY · APP UPDATE"
            setTextColor(palette.accent)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            letterSpacing = 0.08f
            typeface = AppThemeTokens.sansTypeface(bold = true)
        }
        root.addView(eyebrow)

        val title = TextView(activity).apply {
            text = "Update available"
            setTextColor(palette.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            typeface = AppThemeTokens.serifTypeface(bold = true)
            setPadding(0, AppThemeTokens.dpInt(activity, 4), 0, AppThemeTokens.dpInt(activity, 8))
        }
        root.addView(title)

        val sizeLabel = if (release.sizeBytes > 0) {
            String.format(" (%.1f MB)", release.sizeBytes / (1024.0 * 1024.0))
        } else {
            ""
        }

        val summary = TextView(activity).apply {
            text = "Bibley ${release.versionName}$sizeLabel is ready. Your notes, bookmarks, downloads, and settings stay intact."
            setTextColor(palette.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = AppThemeTokens.sansTypeface(bold = false)
            setLineSpacing(0f, 1.25f)
        }
        root.addView(summary)

        if (release.notes.isNotBlank()) {
            val notesScroll = ScrollView(activity).apply {
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    AppThemeTokens.dpInt(activity, 120),
                ).apply {
                    topMargin = AppThemeTokens.dpInt(activity, 12)
                }
                background = AppThemeTokens.buttonDrawable(
                    activity,
                    fillColor = palette.background,
                    strokeColor = palette.border,
                    radiusDp = 4f,
                )
                val p = AppThemeTokens.dpInt(activity, 10)
                setPadding(p, p, p, p)
            }
            val notesText = TextView(activity).apply {
                text = release.notes
                setTextColor(palette.textSecondary)
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
                typeface = AppThemeTokens.sansTypeface(bold = false)
                setLineSpacing(0f, 1.2f)
            }
            notesScroll.addView(notesText)
            root.addView(notesScroll)
        }

        val statusText = TextView(activity).apply {
            visibility = View.GONE
            setTextColor(palette.textSecondary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
            typeface = AppThemeTokens.sansTypeface(bold = false)
            setPadding(0, AppThemeTokens.dpInt(activity, 12), 0, 0)
        }
        root.addView(statusText)

        val progressBar = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
            visibility = View.GONE
            max = 100
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply {
                topMargin = AppThemeTokens.dpInt(activity, 8)
            }
        }
        root.addView(progressBar)

        val actions = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply {
                topMargin = AppThemeTokens.dpInt(activity, 16)
            }
        }

        val laterBtn = Button(activity).apply {
            text = "Later"
            isAllCaps = false
            visibility = if (release.forceUpdate) View.GONE else View.VISIBLE
            setTextColor(palette.textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = AppThemeTokens.sansTypeface(bold = false)
            background = AppThemeTokens.buttonDrawable(
                activity,
                fillColor = palette.surface,
                strokeColor = palette.border,
                radiusDp = 4f,
            )
            minHeight = AppThemeTokens.dpInt(activity, 40)
            val pH = AppThemeTokens.dpInt(activity, 16)
            setPadding(pH, 0, pH, 0)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply {
                marginEnd = AppThemeTokens.dpInt(activity, 8)
            }
            setOnClickListener {
                activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(KEY_DISMISSED_KEY, release.releaseKey)
                    .apply()
                dialog.dismiss()
            }
        }

        val updateBtn = Button(activity).apply {
            text = "Update"
            isAllCaps = false
            setTextColor(palette.onAccent)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            typeface = AppThemeTokens.sansTypeface(bold = true)
            background = AppThemeTokens.buttonDrawable(
                activity,
                fillColor = palette.accent,
                strokeColor = null,
                radiusDp = 4f,
            )
            minHeight = AppThemeTokens.dpInt(activity, 40)
            val pH = AppThemeTokens.dpInt(activity, 18)
            setPadding(pH, 0, pH, 0)
        }

        fun startDownload() {
            if (!canInstallUnknownApps(activity)) {
                activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                    .putString(KEY_PENDING_URL, release.downloadUrl)
                    .putString(KEY_PENDING_NAME, release.versionName)
                    .putString(KEY_PENDING_SHA, release.sha256)
                    .apply()
                Toast.makeText(
                    activity,
                    "Allow Bibley to install updates, then return here",
                    Toast.LENGTH_LONG,
                ).show()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    val settingsIntent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${activity.packageName}"),
                    )
                    activity.startActivity(settingsIntent)
                }
                return
            }

            updateBtn.isEnabled = false
            laterBtn.isEnabled = false
            statusText.visibility = View.VISIBLE
            statusText.text = "Downloading…"
            progressBar.visibility = View.VISIBLE
            progressBar.isIndeterminate = release.sizeBytes <= 0

            executor.execute {
                val apkFile = downloadApk(activity, release) { pct ->
                    activity.runOnUiThread {
                        if (!dialog.isShowing) return@runOnUiThread
                        if (pct in 0..100) {
                            progressBar.isIndeterminate = false
                            progressBar.progress = pct
                            statusText.text = "Downloading… $pct%"
                        }
                    }
                }

                activity.runOnUiThread {
                    if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
                    if (apkFile == null) {
                        progressBar.visibility = View.GONE
                        statusText.setTextColor(palette.danger)
                        statusText.text = "The download didn't finish. Check your connection and try again."
                        updateBtn.isEnabled = true
                        updateBtn.text = "Try again"
                        laterBtn.isEnabled = true
                        return@runOnUiThread
                    }
                    dialog.dismiss()
                    launchInstaller(activity, apkFile)
                }
            }
        }

        updateBtn.setOnClickListener { startDownload() }
        actions.addView(laterBtn)
        actions.addView(updateBtn)
        root.addView(actions)

        dialog.setContentView(root)
        dialog.setOnDismissListener { if (activeDialog === dialog) activeDialog = null }
        dialog.show()
        dialog.window?.setLayout(
            (activity.resources.displayMetrics.widthPixels * 0.90).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
        activeDialog = dialog

        if (autoStartDownload) {
            startDownload()
        }
    }

    private fun downloadApk(
        context: Context,
        release: AppRelease,
        onProgress: (Int) -> Unit,
    ): File? = runCatching {
        val dir = File(context.cacheDir, "updates").apply { mkdirs() }
        val safeName = release.versionName.replace(Regex("[^A-Za-z0-9._-]"), "_")
        val outFile = File(dir, "Bibley-$safeName.apk")
        val ua = "Bibley-Android/${installedVersionName(context)}"
        val conn = openWithRedirects(release.downloadUrl, ua, accept = "*/*") ?: return null

        try {
            if (conn.responseCode !in 200..299) return null
            val total = if (conn.contentLengthLong > 0) conn.contentLengthLong else release.sizeBytes
            var readTotal = 0L
            var lastPct = -1
            val buf = ByteArray(16 * 1024)
            val digest = if (!release.sha256.isNullOrBlank()) MessageDigest.getInstance("SHA-256") else null

            BufferedInputStream(conn.inputStream).use { input ->
                FileOutputStream(outFile).use { output ->
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        output.write(buf, 0, n)
                        digest?.update(buf, 0, n)
                        readTotal += n
                        if (total > 0) {
                            val pct = ((readTotal * 100L) / total).toInt().coerceIn(0, 100)
                            if (pct != lastPct) {
                                lastPct = pct
                                onProgress(pct)
                            }
                        }
                    }
                }
            }

            if (digest != null) {
                val actualHex = digest.digest().joinToString("") { "%02x".format(it) }
                if (!actualHex.equals(release.sha256, ignoreCase = true)) {
                    outFile.delete()
                    return null
                }
            }

            // Only hand Android an APK that really is a newer Bibley.
            @Suppress("DEPRECATION")
            val info = context.packageManager.getPackageArchiveInfo(outFile.path, 0)
            val vc = if (info == null) -1L else if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
            if (info == null || info.packageName != context.packageName || vc <= installedVersionCode(context)) {
                outFile.delete()
                return null
            }

            if (outFile.length() == 0L) null else outFile
        } finally {
            conn.disconnect()
        }
    }.getOrNull()

    private fun launchInstaller(activity: Activity, apkFile: File) {
        runCatching {
            val uri = FileProvider.getUriForFile(
                activity,
                "${activity.packageName}.files",
                apkFile,
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(installIntent)
        }.onFailure {
            Toast.makeText(activity, "Couldn't open the installer", Toast.LENGTH_LONG).show()
        }
    }
}
