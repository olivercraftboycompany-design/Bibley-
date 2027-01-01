package com.bibley.app

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ShellStackTest {
    private val native = Features.all.flatMap { it.screens }.map { it.route }.toSet()

    private fun tap(route: String) = ShellStack.open(ShellStack.tab(route, web = false), route)

    @Test fun tabsDoNotPileUp() {
        assertEquals(listOf(Routes.READER, Routes.PLANS), tap(Routes.PLANS).map { it.route })
        assertEquals(Routes.PLANS, tap(Routes.PLANS).last().tab)
    }

    @Test fun backKeepsTheRightTabHighlighted() {
        val deep = ShellStack.open(tap(Routes.PLANS), "memcard")
        assertEquals(Routes.PLANS, deep.last().tab)
        val notes = ShellStack.open(deep, Routes.NOTES)
        assertEquals(Routes.NOTES, notes.last().tab)
        assertEquals(Routes.PLANS, notes.dropLast(1).last().tab)
        assertNull(tap(Routes.PLANS).dropLast(1).last().tab)
    }

    @Test fun everyWidgetActionHasANativeScreen() {
        listOf("continue", "today", "streak", "notes", "focus").forEach {
            val t = ShellStack.target(it) as ActionTarget.Screen
            assertTrue("$it -> ${t.route}", t.route in native)
        }
        assertEquals(ActionTarget.VerseOfDay, ShellStack.target("votd"))
    }

    @Test fun everyVerseOfTheDayParses() {
        (1..31).forEach { d -> (1..12).forEach { m -> assertNotNull(Votd.refFor("2027-%02d-%02d".format(m, d)), ShellStack.parseRef(Votd.refFor("2027-%02d-%02d".format(m, d)))) } }
    }

    @Test fun widgetNumbersFollowSavedData() = runBlocking {
        val kv = InMemoryKvStore()
        kv.put(WebKeys.LAST_POSITION, """{"bookIdx":0,"chapter":3}""")
        val d = WidgetData.base(kv)
        assertEquals("Genesis 3", d["cont"])
        assertEquals(0, d["streak"])
        assertEquals(0, d["planTotal"])
    }

    @Test fun overlayWatcherReportsBack() {
        assertTrue(NativeShell.WATCH_WEB_OVERLAY_JS.contains("S.closed()"))
        assertFalse(NativeShell.WATCH_WEB_OVERLAY_JS.contains("\n"))
    }
}
