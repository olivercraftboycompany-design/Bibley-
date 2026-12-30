package com.bibley.app

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.Typeface
import kotlin.math.abs

enum class BibleyThemeMode { LIGHT, SEPIA, DARK }

data class EditorialPalette(
    val mode: BibleyThemeMode,
    val background: Int,
    val surface: Int,
    val border: Int,
    val textPrimary: Int,
    val textSecondary: Int,
    val accent: Int,
    val onAccent: Int,
    val danger: Int,
    val isDarkBars: Boolean,
)

object AppThemeTokens {
    private const val PREFS = "bibley"
    private const val KEY_MODE = "themeMode"
    private const val KEY_BG = "themeBgColor"

    val CORNER_RADIUS_DP = 6f
    val BUTTON_RADIUS_DP = 4f
    val BORDER_WIDTH_PX = 1

    val LIGHT = EditorialPalette(
        mode = BibleyThemeMode.LIGHT,
        background = Color.parseColor("#FAF8F4"),
        surface = Color.parseColor("#FFFFFF"),
        border = Color.parseColor("#DDD7CC"),
        textPrimary = Color.parseColor("#1E1B16"),
        textSecondary = Color.parseColor("#655E53"),
        accent = Color.parseColor("#8A6A28"),
        onAccent = Color.parseColor("#FAF8F4"),
        danger = Color.parseColor("#9B2C2C"),
        isDarkBars = false,
    )

    val SEPIA = EditorialPalette(
        mode = BibleyThemeMode.SEPIA,
        background = Color.parseColor("#F5E8C7"),
        surface = Color.parseColor("#EFE0BB"),
        border = Color.parseColor("#D5C39A"),
        textPrimary = Color.parseColor("#2B2113"),
        textSecondary = Color.parseColor("#6B5B40"),
        accent = Color.parseColor("#7A5921"),
        onAccent = Color.parseColor("#FAF3E0"),
        danger = Color.parseColor("#8E2A23"),
        isDarkBars = false,
    )

    val DARK = EditorialPalette(
        mode = BibleyThemeMode.DARK,
        background = Color.parseColor("#0D1526"),
        surface = Color.parseColor("#131E33"),
        border = Color.parseColor("#263552"),
        textPrimary = Color.parseColor("#EFEAE0"),
        textSecondary = Color.parseColor("#A7B0C0"),
        accent = Color.parseColor("#D4AF5F"),
        onAccent = Color.parseColor("#0D1526"),
        danger = Color.parseColor("#E07A74"),
        isDarkBars = true,
    )

    fun saveFromWebColor(context: Context, color: Int): EditorialPalette {
        val mode = inferMode(color)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_MODE, mode.name)
            .putInt(KEY_BG, color)
            .apply()
        return paletteFor(mode)
    }

    fun current(context: Context): EditorialPalette {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_MODE, BibleyThemeMode.SEPIA.name)
        val mode = runCatching { BibleyThemeMode.valueOf(raw ?: "SEPIA") }
            .getOrDefault(BibleyThemeMode.SEPIA)
        return paletteFor(mode)
    }

    fun paletteFor(mode: BibleyThemeMode): EditorialPalette = when (mode) {
        BibleyThemeMode.LIGHT -> LIGHT
        BibleyThemeMode.SEPIA -> SEPIA
        BibleyThemeMode.DARK -> DARK
    }

    fun inferMode(color: Int): BibleyThemeMode {
        val r = Color.red(color)
        val g = Color.green(color)
        val b = Color.blue(color)
        val luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
        if (luminance < 0.45) return BibleyThemeMode.DARK
        val warmth = r - b
        return if (warmth >= 22 && abs(r - g) <= 45) BibleyThemeMode.SEPIA else BibleyThemeMode.LIGHT
    }

    fun serifTypeface(bold: Boolean = false): Typeface =
        Typeface.create(Typeface.SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL)

    fun sansTypeface(bold: Boolean = false): Typeface =
        Typeface.create(Typeface.SANS_SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL)

    fun panelDrawable(context: Context, palette: EditorialPalette, radiusDp: Float = CORNER_RADIUS_DP): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            setColor(palette.surface)
            cornerRadius = dp(context, radiusDp)
            setStroke(BORDER_WIDTH_PX.coerceAtLeast(1), palette.border)
        }

    fun buttonDrawable(
        context: Context,
        fillColor: Int,
        strokeColor: Int? = null,
        radiusDp: Float = BUTTON_RADIUS_DP,
    ): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        setColor(fillColor)
        cornerRadius = dp(context, radiusDp)
        if (strokeColor != null) {
            setStroke(BORDER_WIDTH_PX.coerceAtLeast(1), strokeColor)
        }
    }

    fun dp(context: Context, value: Float): Float =
        value * context.resources.displayMetrics.density

    fun dpInt(context: Context, value: Int): Int =
        (value * context.resources.displayMetrics.density).toInt()
}
