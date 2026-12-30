package com.bibley.app

import android.app.Activity
import android.graphics.Color
import android.webkit.JavascriptInterface
import androidx.core.view.WindowCompat
import java.util.regex.Pattern

class BibleyNativeUi(private val activity: Activity) {

    @JavascriptInterface
    fun themeColor(rawColor: String?) {
        val parsed = parseCssColor(rawColor) ?: return
        activity.runOnUiThread {
            if (activity.isFinishing || activity.isDestroyed) return@runOnUiThread
            val palette = AppThemeTokens.saveFromWebColor(activity, parsed)
            val window = activity.window
            @Suppress("DEPRECATION")
            window.statusBarColor = parsed
            @Suppress("DEPRECATION")
            window.navigationBarColor = parsed
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            val useDarkIcons = !palette.isDarkBars
            controller.isAppearanceLightStatusBars = useDarkIcons
            controller.isAppearanceLightNavigationBars = useDarkIcons
        }
    }

    companion object {
        private val NUMBER_PATTERN = Pattern.compile("[\\d.]+")

        fun parseCssColor(input: String?): Int? {
            val s = input?.trim()?.lowercase().orEmpty()
            if (s.isEmpty()) return null

            if (s.startsWith("#")) {
                val hex = s.substring(1)
                val normalized = when (hex.length) {
                    3 -> hex.map { "$it$it" }.joinToString("")
                    6, 8 -> hex
                    else -> return null
                }
                return runCatching { Color.parseColor("#$normalized") }.getOrNull()
            }

            if (s.startsWith("rgb")) {
                val matcher = NUMBER_PATTERN.matcher(s)
                val parts = mutableListOf<Double>()
                while (matcher.find() && parts.size < 4) {
                    matcher.group().toDoubleOrNull()?.let { parts.add(it) }
                }
                if (parts.size < 3) return null
                val r = parts[0].toInt().coerceIn(0, 255)
                val g = parts[1].toInt().coerceIn(0, 255)
                val b = parts[2].toInt().coerceIn(0, 255)
                if (parts.size == 4 && parts[3] <= 0.05) return null
                return Color.rgb(r, g, b)
            }

            return null
        }
    }
}
