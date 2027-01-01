package com.bibley.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.max
import kotlin.math.min

/** The three looks carry the design spec's hex values and stay readable. */
class PaletteTest {
    private fun contrast(a: Color, b: Color) =
        (max(a.luminance(), b.luminance()) + 0.05f) / (min(a.luminance(), b.luminance()) + 0.05f)

    @Test fun matchesTheReference() {
        assertEquals(Color(0xFFFBF8F3), BibleyPalettes.Light.background)
        assertEquals(Color(0xFF141210), BibleyPalettes.Light.action)
        assertEquals(Color(0xFFF3EFE7), BibleyPalettes.Light.pill)
        assertEquals(Color(0xFF0F1420), BibleyPalettes.Dark.background)
        assertEquals(Color(0xFFD4AF37), BibleyPalettes.Dark.gold)
        assertEquals(Color(0xFFE27D78), BibleyPalettes.Dark.redLetter)
        assertEquals(Color(0xFFF3E7CE), BibleyPalettes.Sepia.background)
        assertEquals(Color(0xFF8C5E1A), BibleyPalettes.Sepia.gold)
    }

    @Test fun textIsReadable() {
        BibleyLook.entries.map(BibleyPalettes::of).forEach { c ->
            listOf(
                c.ink to c.background, c.inkSoft to c.background, c.ink to c.pill, c.onAction to c.action,
            ).forEach { (fg, bg) -> assertTrue("$fg on $bg", contrast(fg, bg) >= 4.5f) }
            // the accent marks verse numbers and small icons
            assertTrue(contrast(c.gold, c.background) >= 3f)
        }
    }
}
