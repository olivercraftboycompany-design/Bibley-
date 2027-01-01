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
        assertEquals(Color(0xFFFDFCFA), BibleyPalettes.Light.background)
        assertEquals(Color(0xFF161416), BibleyPalettes.Light.action)
        assertEquals(Color(0xFFF5F1EE), BibleyPalettes.Light.pill)
        assertEquals(Color(0xFF100C09), BibleyPalettes.Dark.background)
        assertEquals(Color(0xFFB28A57), BibleyPalettes.Dark.action)
        assertEquals(Color(0xFFDC928A), BibleyPalettes.Dark.redLetter)
    }

    @Test fun sepiaKeepsItsColours() {
        assertEquals(Color(0xFFF5E8C7), BibleyPalettes.Sepia.background)
        assertEquals(Color(0xFF7A5921), BibleyPalettes.Sepia.gold)
    }

    @Test fun textIsReadable() {
        BibleyLook.entries.map(BibleyPalettes::of).forEach { c ->
            listOf(
                c.ink to c.background, c.inkSoft to c.background, c.ink to c.pill, c.gold to c.background,
                c.onGold to c.gold, c.onAction to c.action,
            ).forEach { (fg, bg) -> assertTrue("$fg on $bg", contrast(fg, bg) >= 4.5f) }
        }
    }
}
