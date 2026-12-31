package com.bibley.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PureLogicTest {
    /** Expected values come from votdRef() in the web app's bibley-features.js for the same dates. */
    @Test fun verseOfTheDayMatchesTheWebApp() {
        assertEquals("Zephaniah 3:17", Votd.refFor("2026-12-30"))
        assertEquals("Isaiah 43:2", Votd.refFor("2027-01-01"))
        assertEquals("Psalm 51:10", Votd.refFor("2024-02-29"))
    }

    @Test fun semverComparison() {
        assertTrue(Updater.compareSemver("3.0.10", "3.0.9")!! > 0)
        assertTrue(Updater.compareSemver("v3.1", "3.0.99")!! > 0)
        assertEquals(0, Updater.compareSemver("3.0", "3.0.0"))
        assertNull(Updater.compareSemver("for Android 3.0.10", "3.0.9"))
    }

    @Test fun fileNamesAreMadeSafe() {
        assertEquals("a_b_c.png", Sharing.safeName("a/b:c.png"))
        assertEquals("download", Sharing.safeName("   "))
        assertEquals(120, Sharing.safeName("x".repeat(300)).length)
    }
}
