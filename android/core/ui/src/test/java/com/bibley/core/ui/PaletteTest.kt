package com.bibley.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.max
import kotlin.math.min

/** The website's colours, and all stay readable. */
class PaletteTest {
    private fun contrast(a: Color, b: Color) =
        (max(a.luminance(), b.luminance()) + 0.05f) / (min(a.luminance(), b.luminance()) + 0.05f)

    @Test fun matchesTheWebsite() {
        assertEquals(Color(0xFF141B2E), BibleyPalettes.Dark.background)
        assertEquals(Color(0xFF0F1524), BibleyPalettes.Dark.header)
        assertEquals(Color(0xFFC9A867), BibleyPalettes.Dark.gold)
        assertEquals(Color(0xFFFF8A80), BibleyPalettes.Dark.redLetter)
        assertEquals(Color(0xFFFBFAF7), BibleyPalettes.Light.background)
        assertEquals(Color(0xFFF4ECD8), BibleyPalettes.Sepia.background)
        assertEquals(Color(0xFF8A6420), BibleyPalettes.Sepia.gold)
    }

    @Test fun textIsReadable() {
        BibleyLook.entries.map(BibleyPalettes::of).forEach { c ->
            listOf(
                c.ink to c.background, c.inkSoft to c.background, c.ink to c.pill, c.gold to c.background,
                c.onAction to c.action,
            ).forEach { (fg, bg) -> assertTrue("$fg on $bg", contrast(fg, bg) >= 4.5f) }
        }
    }
}
