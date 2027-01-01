package com.bibley.core.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.max
import kotlin.math.min

/** Light matches Oliver's screenshot, Dark matches the Ember CSS, and all stay readable. */
class PaletteTest {
    private fun contrast(a: Color, b: Color) =
        (max(a.luminance(), b.luminance()) + 0.05f) / (min(a.luminance(), b.luminance()) + 0.05f)

    @Test fun matchesTheReference() {
        assertEquals(Color(0xFFF6F2EF), BibleyPalettes.Light.background)
        assertEquals(Color(0xFF161416), BibleyPalettes.Light.action)
        assertEquals(Color(0xFFEEEAE6), BibleyPalettes.Light.pill)
        assertEquals(Color(0xFF0D0906), BibleyPalettes.Dark.background)
        assertEquals(Color(0xFFB28A57), BibleyPalettes.Dark.action)
        assertEquals(Color(0xFFDC928A), BibleyPalettes.Dark.redLetter)
    }

    @Test fun sepiaKeepsItsColours() {
        assertEquals(Color(0xFFF3E7CE), BibleyPalettes.Sepia.background)
        assertEquals(Color(0xFF8C5E1A), BibleyPalettes.Sepia.gold)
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
