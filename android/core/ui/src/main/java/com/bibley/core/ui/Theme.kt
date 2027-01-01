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

/**
 * Bibley's colours in the Ember design (web: bibley-modern.css): warm cream or near-black paper, ink pills, flat.
 * Light is measured from Oliver's screenshot (off-white sheets, soft-grey pills); Dark is measured from his phone's Night mode.
 * Ember replaces Light and Dark; Sepia keeps its own colours and takes Ember's shapes.
 * `gold` keeps its old name: it is the accent, which in Ember Light and Dark is the ink colour.
 */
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
)

object BibleyPalettes {
    // Light and Dark follow the approved mockups; Sepia, which they don't show, uses the design spec's tokens.
    val Light = BibleyColors(
        background = Color(0xFFF6F2EF), surface = Color(0xFFEEEAE6), border = Color(0xFFE2DDD8),
        ink = Color(0xFF161416), inkSoft = Color(0xFF504E4E), gold = Color(0xFF161416), onGold = Color(0xFFFFFFFF),
        danger = Color(0xFF9B2C2C), redLetter = Color(0xFFB0302A), isDark = false,
        pill = Color(0xFFEEEAE6), float = Color(0xFFFAF8F6),
        action = Color(0xFF161416), onAction = Color(0xFFFFFFFF), actionRing = Color.Transparent,
        amber = Color(0xFFFBAE3C), amberInk = Color(0xFFA26300),
    )
    val Sepia = BibleyColors(
        background = Color(0xFFF3E7CE), surface = Color(0xFFEBDCC0), border = Color(0x1F2B2118),
        ink = Color(0xFF2B2118), inkSoft = Color(0xFF6E5A44), gold = Color(0xFF8C5E1A), onGold = Color(0xFFFAF2E1),
        danger = Color(0xFF9F241C), redLetter = Color(0xFF8B2626), isDark = false,
        pill = Color(0xFFEBDCC0), float = Color(0xFFFAF2E1),
        action = Color(0xFF2B2118), onAction = Color(0xFFFAF2E1), actionRing = Color.Transparent,
        amber = Color(0xFF8C5E1A), amberInk = Color(0xFF8C5E1A), pillLine = Color(0x1F2B2118),
    )
    val Dark = BibleyColors(
        background = Color(0xFF0D0906), surface = Color(0xFF0F0C08), border = Color(0xFF211C16),
        ink = Color(0xFFC6AF8A), inkSoft = Color(0xFF8F7D62), gold = Color(0xFFB28A57), onGold = Color(0xFF0D0906),
        danger = Color(0xFFE07A74), redLetter = Color(0xFFDC928A), isDark = true,
        pill = Color(0xFF0F0C08), float = Color(0xFF120F0C),
        action = Color(0xFFB28A57), onAction = Color(0xFF0D0906), actionRing = Color.Transparent,
        amber = Color(0xFFB28A57), amberInk = Color(0xFF927344), pillLine = Color(0xFF17130E),
    )

    fun of(look: BibleyLook) = when (look) { BibleyLook.LIGHT -> Light; BibleyLook.SEPIA -> Sepia; BibleyLook.DARK -> Dark }
}

/**
 * Ember sets everything in the scripture face, Source Serif 4 (bundled, SIL OFL 1.1).
 * `Fraunces` is kept as a name so screens that ask for the heading font get the same face without edits.
 */
object BibleyFonts {
    val SourceSerif = FontFamily(Font(R.font.bibley_serif, FontWeight.Normal), Font(R.font.bibley_serif_semibold, FontWeight.SemiBold))
    val Fraunces = SourceSerif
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
