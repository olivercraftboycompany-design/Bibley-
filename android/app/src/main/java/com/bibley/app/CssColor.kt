package com.bibley.app

import android.graphics.Color

/** Parses the colours a page reports for its theme: #rgb, #rrggbb, #rrggbbaa and rgb()/rgba(). */
object CssColor {
    private val number = Regex("[\\d.]+")

    fun parse(input: String?): Int? {
        val s = input?.trim()?.lowercase().orEmpty()
        return when {
            s.startsWith("#") -> parseHex(s.substring(1))
            s.startsWith("rgb") -> parseRgb(s)
            else -> null
        }
    }

    private fun parseHex(hex: String): Int? {
        val full = when (hex.length) {
            3 -> hex.map { "$it$it" }.joinToString("")
            6 -> hex
            8 -> hex.take(6)
            else -> return null
        }
        return runCatching { Color.parseColor("#$full") }.getOrNull()
    }

    /** A mostly transparent colour (alpha below 0.5) says nothing about the page, so it is ignored. */
    private fun parseRgb(s: String): Int? {
        val n = number.findAll(s).mapNotNull { it.value.toFloatOrNull() }.take(4).toList()
        if (n.size < 3) return null
        if (n.size == 4 && n[3] < 0.5f) return null
        return Color.rgb(n[0].toInt().coerceIn(0, 255), n[1].toInt().coerceIn(0, 255), n[2].toInt().coerceIn(0, 255))
    }
}
