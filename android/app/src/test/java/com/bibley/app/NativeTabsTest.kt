package com.bibley.app

import com.bibley.core.ui.BibleyTabs
import com.bibley.core.ui.nav.Routes
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Every bottom tab lands somewhere: a native screen, or a script that opens it in the web app. */
class NativeTabsTest {
    private val native = Features.all.flatMap { it.screens }.map { it.route }.toSet()

    @Test fun readerIsNative() = assertTrue(Routes.READER in native)

    @Test fun everyTabHasAScreen() {
        BibleyTabs.forEach { t ->
            val script = WebFallbacks.script(t.route)
            assertTrue("${t.label} has no screen", t.route in native || !script.isNullOrEmpty())
        }
    }

    @Test fun sheetWatcherReportsBack() {
        assertTrue(NativeShell.WATCH_WEB_SHEET_JS.contains("BibleyNativeShell"))
        assertTrue(NativeShell.WATCH_WEB_SHEET_JS.contains("S.closed()"))
        assertFalse(NativeShell.WATCH_WEB_SHEET_JS.contains("\n"))
    }
}
