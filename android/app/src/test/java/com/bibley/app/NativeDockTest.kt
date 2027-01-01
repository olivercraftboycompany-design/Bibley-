package com.bibley.app

import com.bibley.core.ui.BibleyTabs
import com.bibley.core.ui.nav.Routes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NativeDockTest {
    private fun labels(raw: String?) = NativeDock.from(raw).tabs.map { it.label }

    @Test fun defaultsAreTheSameBarAsBefore() {
        assertEquals(BibleyTabs.map { it.label }, labels(null))
        assertTrue(NativeDock.from(null).labels)
    }

    @Test fun orderHidingAndLabelsApply() {
        val raw = """{"dock":["notes","today","scroll","mb","fellow","plans","writings","progress","calendar","aa"],"dockHidden":["scroll","calendar"],"labels":false}"""
        assertEquals(listOf("Notes", "Today", "My Bible", "Fellowship", "Plans", "Writings", "More"), labels(raw))
        assertFalse(NativeDock.from(raw).labels)
    }

    @Test fun simpleModeHidesPlans() = assertFalse("Plans" in labels("""{"mode":"kids"}"""))

    @Test fun everyTabOpensSomething() {
        val native = Features.all.flatMap { it.screens }.map { it.route }.toSet()
        NativeDock.ALL.values.forEach { assertTrue(it.label, it.route in native || !WebFallbacks.script(it.route).isNullOrEmpty()) }
    }
}
