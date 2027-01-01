package com.bibley.core.ui

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.LocalContentColor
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp

/** The web's three looks (Settings > Theme). The app learns which one the page uses from its theme colour. */
enum class BibleyLook { LIGHT, SEPIA, DARK }

/** Bibley's colours, as the website names them. `gold` is the accent. */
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
    /** Secondary pill buttons and chips (web --mh-pill). */
    val pill: Color,
    /** The floating bottom bar (web --mh-float). */
    val float: Color,
    /** Primary pill buttons (web --mh-black / --mh-on). */
    val action: Color,
    val onAction: Color,
    /** Hairline around a primary pill; only Dark has one, so black stays visible. */
    val actionRing: Color,
    /** Flame amber (streak, icons) and its readable text shade (web --mh-amber / --mh-amber-ink). */
    val amber: Color,
    val amberInk: Color,
    /** Hairline around secondary pills and cards; only Dark draws one. */
    val pillLine: Color = Color.Transparent,
    /** The top bar and the bottom bar (web --bg-header). */
    val header: Color = background,
    /** Text on secondary buttons (web --gold-soft). */
    val goldSoft: Color = ink,
)

object BibleyPalettes {
    // The live website's own tokens (--bg, --bg-panel, --bg-header, --ink, --gold...). Dark is its default.
    val Light = BibleyColors(
        background = Color(0xFFFBFAF7), surface = Color(0xFFF6F3EC), border = Color(0x268A6420),
        ink = Color(0xFF1D2230), inkSoft = Color(0xFF62656E), gold = Color(0xFF8A6420), onGold = Color(0xFFFBFAF7),
        danger = Color(0xFFB3261E), redLetter = Color(0xFFB3261E), isDark = false,
        pill = Color(0xFFFDFCFB), float = Color(0xFFF6F3EC),
        action = Color(0xFF8A6420), onAction = Color(0xFFFBFAF7), actionRing = Color.Transparent,
        amber = Color(0xFF8A6420), amberInk = Color(0xFF8A6420), pillLine = Color(0x268A6420),
        header = Color(0xFFF1EDE4), goldSoft = Color(0xFF6B4B14),
    )
    val Sepia = BibleyColors(
        background = Color(0xFFF4ECD8), surface = Color(0xFFEFE4C9), border = Color(0x268A6420),
        ink = Color(0xFF3B2F22), inkSoft = Color(0xFF6F6455), gold = Color(0xFF8A6420), onGold = Color(0xFFF4ECD8),
        danger = Color(0xFFB3261E), redLetter = Color(0xFFB3261E), isDark = false,
        pill = Color(0xFFF9F5EA), float = Color(0xFFEFE4C9),
        action = Color(0xFF8A6420), onAction = Color(0xFFF4ECD8), actionRing = Color.Transparent,
        amber = Color(0xFF8A6420), amberInk = Color(0xFF8A6420), pillLine = Color(0x268A6420),
        header = Color(0xFFEBDFC3), goldSoft = Color(0xFF6B4B14),
    )
    val Dark = BibleyColors(
        background = Color(0xFF141B2E), surface = Color(0xFF111A2F), border = Color(0x26C9A867),
        ink = Color(0xFFE8E1D0), inkSoft = Color(0xFF9E9C97), gold = Color(0xFFC9A867), onGold = Color(0xFF141B2E),
        danger = Color(0xFFFF8A80), redLetter = Color(0xFFFF8A80), isDark = true,
        pill = Color(0xFF1B2234), float = Color(0xFF111A2F),
        action = Color(0xFFC9A867), onAction = Color(0xFF141B2E), actionRing = Color.Transparent,
        amber = Color(0xFFC9A867), amberInk = Color(0xFFC9A867), pillLine = Color(0x26C9A867),
        header = Color(0xFF0F1524), goldSoft = Color(0xFFE8D9A8),
    )

    fun of(look: BibleyLook) = when (look) { BibleyLook.LIGHT -> Light; BibleyLook.SEPIA -> Sepia; BibleyLook.DARK -> Dark }
}

/** The website's two faces: Fraunces for headings and buttons, Source Serif 4 for text (both bundled, SIL OFL 1.1). */
object BibleyFonts {
    val SourceSerif = FontFamily(Font(R.font.bibley_serif, FontWeight.Normal), Font(R.font.bibley_serif_semibold, FontWeight.SemiBold))
    val Fraunces = FontFamily(Font(R.font.bibley_fraunces, FontWeight.Medium))
    /** Buttons, chips and labels. The mockups set them in the serif too. */
    val Sans = SourceSerif
}

/** Ember's rounding for Material components that use theme shapes. Buttons are already full pills. */
val BibleyShapes = Shapes(
    extraSmall = RoundedCornerShape(24.dp),
    small = RoundedCornerShape(24.dp),
    medium = RoundedCornerShape(24.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

val LocalBibleyColors = staticCompositionLocalOf { BibleyPalettes.Sepia }

object Bibley {
    val colors: BibleyColors @Composable get() = LocalBibleyColors.current
}

// Every role is set: any left out would fall back to Material's purple.
private fun scheme(c: BibleyColors): ColorScheme =
    (if (c.isDark) darkColorScheme() else lightColorScheme()).copy(
        primary = c.gold, onPrimary = c.onGold, primaryContainer = c.pill, onPrimaryContainer = c.ink, inversePrimary = c.onGold,
        secondary = c.gold, onSecondary = c.onGold, secondaryContainer = c.pill, onSecondaryContainer = c.ink,
        tertiary = c.amberInk, onTertiary = c.background, tertiaryContainer = c.pill, onTertiaryContainer = c.ink,
        background = c.background, onBackground = c.ink, surface = c.surface, onSurface = c.ink,
        surfaceVariant = c.pill, onSurfaceVariant = c.inkSoft, surfaceTint = Color.Transparent,
        inverseSurface = c.ink, inverseOnSurface = c.background,
        error = c.danger, onError = c.background, errorContainer = c.pill, onErrorContainer = c.danger,
        outline = c.inkSoft, outlineVariant = c.border,
        surfaceBright = c.surface, surfaceDim = c.background,
        surfaceContainerLowest = c.background, surfaceContainerLow = c.surface, surfaceContainer = c.surface,
        surfaceContainerHigh = c.surface, surfaceContainerHighest = c.pill,
    )

private fun typography(c: BibleyColors): Typography {
    // No colour on the base styles: a style colour beats the content colour, which left button labels ink on black.
    val body = TextStyle(fontFamily = BibleyFonts.SourceSerif)
    val head = TextStyle(fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold)
    return Typography(
        displaySmall = head.copy(fontSize = 34.sp, lineHeight = 40.sp, letterSpacing = (-0.02).em),
        headlineMedium = head.copy(fontSize = 28.sp, lineHeight = 34.sp, letterSpacing = (-0.02).em),
        headlineSmall = head.copy(fontSize = 22.sp, lineHeight = 28.sp),
        titleMedium = head.copy(fontSize = 17.sp, lineHeight = 22.sp),
        titleSmall = body.copy(fontSize = 14.sp, fontWeight = FontWeight.SemiBold),
        bodyLarge = body.copy(fontSize = 19.sp, lineHeight = 32.sp),
        bodyMedium = body.copy(fontSize = 16.sp, lineHeight = 24.sp),
        bodySmall = body.copy(fontSize = 13.sp, lineHeight = 18.sp, color = c.inkSoft),
        labelMedium = body.copy(fontSize = 12.sp, letterSpacing = 1.8.sp, color = c.inkSoft),
        labelSmall = body.copy(fontSize = 11.sp, color = c.inkSoft),
    )
}

@Composable
fun BibleyTheme(look: BibleyLook = BibleyLook.SEPIA, content: @Composable () -> Unit) {
    val c = BibleyPalettes.of(look)
    CompositionLocalProvider(LocalBibleyColors provides c, LocalContentColor provides c.ink) {
        MaterialTheme(colorScheme = scheme(c), shapes = BibleyShapes, typography = typography(c), content = content)
    }
}
