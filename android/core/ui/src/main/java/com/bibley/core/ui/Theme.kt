package com.bibley.core.ui

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** The web's three looks (Settings > Theme). The app learns which one the page uses from its theme colour. */
enum class BibleyLook { LIGHT, SEPIA, DARK }

/** Bibley's colours, same values as the web themes (and the existing AppThemeTokens for native dialogs). */
@Immutable
data class BibleyColors(
    val background: Color,
    val surface: Color,
    val border: Color,
    val ink: Color,
    val inkSoft: Color,
    val gold: Color,
    val onGold: Color,
    val danger: Color,
    /** Words of Jesus in red-letter mode. */
    val redLetter: Color,
    val isDark: Boolean,
)

object BibleyPalettes {
    val Light = BibleyColors(Color(0xFFFAF8F4), Color(0xFFFFFFFF), Color(0xFFDDD7CC), Color(0xFF1E1B16), Color(0xFF655E53),
        Color(0xFF8A6A28), Color(0xFFFAF8F4), Color(0xFF9B2C2C), Color(0xFFB0302A), false)
    val Sepia = BibleyColors(Color(0xFFF5E8C7), Color(0xFFEFE0BB), Color(0xFFD5C39A), Color(0xFF2B2113), Color(0xFF6B5B40),
        Color(0xFF7A5921), Color(0xFFFAF3E0), Color(0xFF8E2A23), Color(0xFFA0281F), false)
    val Dark = BibleyColors(Color(0xFF0D1526), Color(0xFF131E33), Color(0xFF263552), Color(0xFFEFEAE0), Color(0xFFA7B0C0),
        Color(0xFFD4AF5F), Color(0xFF0D1526), Color(0xFFE07A74), Color(0xFFE8766E), true)

    fun of(look: BibleyLook) = when (look) { BibleyLook.LIGHT -> Light; BibleyLook.SEPIA -> Sepia; BibleyLook.DARK -> Dark }
}

/** Fraunces for headings, Source Serif 4 for text: the web's fonts, bundled (SIL OFL 1.1). */
object BibleyFonts {
    val Fraunces = FontFamily(Font(R.font.bibley_fraunces, FontWeight.Normal), Font(R.font.bibley_fraunces, FontWeight.SemiBold))
    val SourceSerif = FontFamily(Font(R.font.bibley_serif, FontWeight.Normal), Font(R.font.bibley_serif_semibold, FontWeight.SemiBold))
}

val LocalBibleyColors = staticCompositionLocalOf { BibleyPalettes.Sepia }

object Bibley {
    val colors: BibleyColors @Composable get() = LocalBibleyColors.current
}

private fun scheme(c: BibleyColors): ColorScheme =
    if (c.isDark) darkColorScheme(primary = c.gold, onPrimary = c.onGold, background = c.background, onBackground = c.ink,
        surface = c.surface, onSurface = c.ink, onSurfaceVariant = c.inkSoft, outline = c.border, error = c.danger)
    else lightColorScheme(primary = c.gold, onPrimary = c.onGold, background = c.background, onBackground = c.ink,
        surface = c.surface, onSurface = c.ink, onSurfaceVariant = c.inkSoft, outline = c.border, error = c.danger)

private fun typography(c: BibleyColors): Typography {
    val body = TextStyle(fontFamily = BibleyFonts.SourceSerif, color = c.ink)
    val head = TextStyle(fontFamily = BibleyFonts.Fraunces, color = c.ink, fontWeight = FontWeight.SemiBold)
    return Typography(
        displaySmall = head.copy(fontSize = 34.sp, lineHeight = 40.sp),
        headlineMedium = head.copy(fontSize = 28.sp, lineHeight = 34.sp),
        headlineSmall = head.copy(fontSize = 22.sp, lineHeight = 28.sp),
        titleMedium = head.copy(fontSize = 17.sp, lineHeight = 22.sp),
        titleSmall = body.copy(fontSize = 14.sp, fontWeight = FontWeight.SemiBold),
        bodyLarge = body.copy(fontSize = 19.sp, lineHeight = 32.sp),
        bodyMedium = body.copy(fontSize = 16.sp, lineHeight = 24.sp),
        bodySmall = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = c.inkSoft),
        labelMedium = body.copy(fontSize = 12.sp, letterSpacing = 0.6.sp, color = c.inkSoft),
        labelSmall = body.copy(fontSize = 11.sp, color = c.inkSoft),
    )
}

@Composable
fun BibleyTheme(look: BibleyLook = BibleyLook.SEPIA, content: @Composable () -> Unit) {
    val c = BibleyPalettes.of(look)
    CompositionLocalProvider(LocalBibleyColors provides c) {
        MaterialTheme(colorScheme = scheme(c), typography = typography(c), content = content)
    }
}
