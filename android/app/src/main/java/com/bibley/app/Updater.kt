package com.bibley.app

import android.app.Dialog
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONArray
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * APK self-update. Web content updates never need this (the page loads live from GitHub Pages).
 * On launch, at most once a day, reads the GitHub Releases API, finds the highest android-vN tag,
 * and if N is newer than this build's versionCode shows a gold "Update available" sheet that
 * downloads the APK and opens Android's installer.
 */
object Updater {
    private const val DAY = 24L * 60 * 60 * 1000
    data class Release(val code: Int, val name: String, val url: String, val size: Long, val notes: String)

    private var showing = false
    private var pendingInstall: Release? = null

    fun check(a: MainActivity, force: Boolean = false) {
        if (BuildConfig.DEBUG) return
        val p = P.of(a)
        if (!force && System.currentTimeMillis() - p.getLong(P.UPD_LAST, 0) < DAY) return
        thread {
            val r = try { latest() } catch (e: Exception) { null }
            if (r != null || force) p.edit().putLong(P.UPD_LAST, System.currentTimeMillis()).apply()
            a.runOnUiThread {
                if (a.isFinishing || a.isDestroyed) return@runOnUiThread
                if (r != null && r.code > BuildConfig.VERSION_CODE) sheet(a, r)
                else if (force) Toast.makeText(a, "Bibley is up to date", Toast.LENGTH_SHORT).show()
            }
        }
    }

    /** After the user comes back from the "install unknown apps" setting. */
    fun onResume(a: MainActivity) {
        val r = pendingInstall ?: return
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) return
        pendingInstall = null
        sheet(a, r)
    }

    private fun latest(): Release? {
        val c = (URL(BuildConfig.RELEASES_API).openConnection() as HttpURLConnection).apply {
            connectTimeout = 10000; readTimeout = 15000
            setRequestProperty("Accept", "application/vnd.github+json")
            setRequestProperty("User-Agent", "Bibley-Android/" + BuildConfig.VERSION_NAME)
        }
        if (c.responseCode != 200) { c.disconnect(); return null }
        val arr = JSONArray(c.inputStream.bufferedReader().use { it.readText() }); c.disconnect()
        var best: Release? = null
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            if (o.optBoolean("draft") || o.optBoolean("prerelease")) continue
            val m = Regex("^android-v(\\d+)$").find(o.optString("tag_name")) ?: continue
            val code = m.groupValues[1].toInt()
            val assets = o.optJSONArray("assets") ?: continue
            var url = ""; var size = 0L
            for (k in 0 until assets.length()) {
                val asset = assets.getJSONObject(k); val n = asset.optString("name")
                if (n.endsWith(".apk") && (url.isEmpty() || n == "Bibley.apk")) { url = asset.optString("browser_download_url"); size = asset.optLong("size") }
            }
            if (url.isEmpty()) continue
            if (best == null || code > best.code) best = Release(code, o.optString("name").ifBlank { "Bibley 3.0.$code" }, url, size, o.optString("body"))
        }
        return best
    }

    private fun dp(a: MainActivity, v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), a.resources.displayMetrics).toInt()

    private fun sheet(a: MainActivity, r: Release) {
        if (showing) return
        showing = true
        val gold = ContextCompat.getColor(a, R.color.gold)
        val ink = ContextCompat.getColor(a, R.color.ink)
        val d = Dialog(a, R.style.Theme_Bibley_Sheet)
        val box = LinearLayout(a).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundResource(R.drawable.sheet_bg)
            setPadding(dp(a, 24), dp(a, 22), dp(a, 24), dp(a, 24))
        }
        val title = TextView(a).apply { text = "Update available"; setTextColor(gold); textSize = 20f; typeface = Typeface.create(Typeface.SERIF, Typeface.BOLD) }
        val mb = if (r.size > 0) " (%.1f MB)".format(r.size / 1048576.0) else ""
        val body = TextView(a).apply {
            text = "Bibley ${r.name.removePrefix("Bibley ").ifBlank { "3.0." + r.code }} is ready$mb. Your notes, downloads and settings stay as they are."
            setTextColor(ink); textSize = 15f; setPadding(0, dp(a, 8), 0, dp(a, 16))
        }
        val bar = ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100; visibility = android.view.View.GONE
            progressTintList = android.content.res.ColorStateList.valueOf(gold)
        }
        val row = LinearLayout(a).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END; setPadding(0, dp(a, 12), 0, 0) }
        val later = Button(a, null, android.R.attr.borderlessButtonStyle).apply { text = "Later"; setTextColor(ink); isAllCaps = false; textSize = 15f }
        val go = Button(a, null, android.R.attr.borderlessButtonStyle).apply {
            text = "Update"; isAllCaps = false; textSize = 15f; setTextColor(ContextCompat.getColor(a, R.color.navy_dark))
            setBackgroundResource(R.drawable.gold_btn); setPadding(dp(a, 22), 0, dp(a, 22), 0)
        }
        row.addView(later); row.addView(go, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(a, 44)).apply { marginStart = dp(a, 8) })
        box.addView(title); box.addView(body); box.addView(bar); box.addView(row)
        d.setContentView(box)
        d.window?.apply {
            setGravity(Gravity.BOTTOM)
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND); setDimAmount(0.5f)
        }
        d.setOnDismissListener { showing = false }
        later.setOnClickListener { d.dismiss() }
        go.setOnClickListener {
            if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
                pendingInstall = r
                Toast.makeText(a, "Allow Bibley to install updates, then come back", Toast.LENGTH_LONG).show()
                try { a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.packageName))) } catch (e: Exception) {}
                d.dismiss(); return@setOnClickListener
            }
            go.isEnabled = false; later.isEnabled = false; d.setCancelable(false)
            bar.visibility = android.view.View.VISIBLE; body.text = "Downloading\u2026"
            download(a, r, { pct -> a.runOnUiThread { bar.progress = pct } }) { file ->
                a.runOnUiThread {
                    d.setCancelable(true); later.isEnabled = true
                    if (file == null) { body.text = "The download didn't finish. Check your connection and try again."; go.isEnabled = true; go.text = "Try again"; bar.visibility = android.view.View.GONE }
                    else { d.dismiss(); install(a, file) }
                }
            }
        }
        d.show()
    }

    private fun download(a: MainActivity, r: Release, progress: (Int) -> Unit, done: (File?) -> Unit) = thread {
        try {
            val dir = File(a.cacheDir, "updates").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
            val out = File(dir, "Bibley-${r.code}.apk")
            var url = URL(r.url); var c: HttpURLConnection
            var hops = 0
            while (true) {
                c = (url.openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000; instanceFollowRedirects = false; setRequestProperty("User-Agent", "Bibley-Android") }
                val code = c.responseCode
                if (code in 300..399 && hops++ < 5) { url = URL(url, c.getHeaderField("Location")); c.disconnect(); continue }
                if (code != 200) throw IllegalStateException("HTTP $code")
                break
            }
            val total = c.contentLengthLong.takeIf { it > 0 } ?: r.size
            c.inputStream.use { inp -> out.outputStream().use { o ->
                val buf = ByteArray(64 * 1024); var n: Int; var got = 0L; var last = -1
                while (inp.read(buf).also { n = it } > 0) {
                    o.write(buf, 0, n); got += n
                    if (total > 0) { val pct = (got * 100 / total).toInt(); if (pct != last) { last = pct; progress(pct) } }
                }
            } }
            c.disconnect()
            // Only hand Android an APK that really is a newer Bibley.
            @Suppress("DEPRECATION")
            val info = a.packageManager.getPackageArchiveInfo(out.path, 0)
            val vc = if (info == null) -1L else if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
            if (info == null || info.packageName != a.packageName || vc <= BuildConfig.VERSION_CODE) { out.delete(); done(null) } else done(out)
        } catch (e: Exception) { done(null) }
    }

    private fun install(a: MainActivity, f: File) {
        val uri = FileProvider.getUriForFile(a, a.packageName + ".files", f)
        val i = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        try { a.startActivity(i) } catch (e: Exception) { Toast.makeText(a, "Couldn't open the installer", Toast.LENGTH_LONG).show() }
    }
}
