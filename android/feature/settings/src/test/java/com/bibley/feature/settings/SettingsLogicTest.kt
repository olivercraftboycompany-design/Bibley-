package com.bibley.feature.settings

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.SettingsKeys
import com.bibley.core.model.store.SettingsRepository
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowLooper
import java.io.File

@RunWith(RobolectricTestRunner::class)
class SettingsLogicTest {
    @Test fun contentIsGeneratedFromTheWebAndUpToDate() {
        // Same check as tools/gen-content.mjs --check, without node: the versions in the JSON match bibley-settings.js.
        val web = File(repoRoot, "bibley-settings.js").readText()
        val m = Regex("const APP_VER = \"([^\"]+)\", WEB_VER = \"([^\"]+)\"").find(web)!!
        assertEquals(m.groupValues[1], SettingsContent.appVersion)
        assertEquals(m.groupValues[2], SettingsContent.webVersion)
        val webTips = Regex("^    \\[\"(nb|ai|read|lb|acct|look|ten)\", \"", RegexOption.MULTILINE)
            .findAll(web.substring(web.indexOf("const TIPS = ["), web.indexOf("let tipCat"))).count()
        assertEquals(webTips, SettingsContent.tips.size)
        assertTrue(SettingsContent.privacy.first().startsWith("**The short version.**"))
        assertTrue(SettingsContent.credits.any { it.contains("STEPBible.org") })
        assertEquals("All", SettingsContent.tipCats.first().name)
    }

    @Test fun tipSearchLikeTheWeb() {
        val hits = SettingsContent.searchTips("memory verses", "all")
        assertTrue(hits.any { it.title == "Memory verses" })
        assertTrue(SettingsContent.searchTips("", "lb").all { it.cat == "lb" })
        assertTrue(SettingsContent.searchTips("zzzz-nothing", "all").isEmpty())
    }

    @Test fun settingsSearchFindsNativeAndWebPages() {
        val hits = SettingsContent.search("text size", tester = false)
        val (e, _) = hits.first { it.first.title == "Text size" }
        assertEquals("potter", e.page); assertEquals("size", e.anchor)
        assertEquals(SettingsRoutes.TEXT, SettingsRoutes.nativeFor(e.page, e.anchor))
        assertEquals(SettingsRoutes.LOOK, SettingsRoutes.nativeFor("potter", "theme"))
        assertEquals(SettingsRoutes.LOOK, SettingsRoutes.nativeFor("potter", "palettes")) // colour themes are native since round 2
        assertEquals(SettingsRoutes.AI, SettingsRoutes.nativeFor("aiengine"))
        assertEquals(SettingsRoutes.PW_TESTER, SettingsRoutes.nativeFor("potter", "bgpick")) // the app-background photo picker is native since round 3
        assertEquals(SettingsRoutes.POTTER, SettingsRoutes.nativeFor("appbg", "bgpick", testerUnlocked = false))
        assertNull(SettingsRoutes.nativeFor("nosuchpage"))
        assertEquals(SettingsRoutes.AUDIO, SettingsRoutes.nativeFor("audio", "voice"))
        assertEquals(Routes.web("account"), SettingsRoutes.nativeFor("account", "acct")) // feature:account
        assertEquals(Routes.web("friends"), SettingsRoutes.nativeFor("friends"))
        assertTrue(SettingsContent.search("tester", tester = true).any { it.first.page == "tester" })
        assertFalse(SettingsContent.search("tester labs", tester = false).any { it.first.page == "tester" })
    }

    @Test fun openFallsBackToTheWebPageWithItsAnchor() {
        val nav = FakeNav()
        SettingsRoutes.open(nav, "potter", "nosuchanchor")
        SettingsRoutes.open(nav, "reading", "studytools")
        assertEquals(listOf(SettingsRoutes.READING), nav.opened)
        assertEquals(1, nav.web.size)
        assertTrue(nav.web[0].contains("S.open('potter','nosuchanchor')"))
    }

    @Test fun writesGoToTheWebKeysThenTheWebReapplies() {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.PREFS to """{"size":19,"theme":"dark"}"""))
        val c = controller(kv)
        val nav = FakeNav()
        c.setTheme(nav, "sepia")
        c.write(nav) { setSize(23) }
        ShadowLooper.idleMainLooper()
        val s = runBlocking { SettingsRepository(kv).get() }
        assertEquals("sepia", s.baseTheme); assertEquals(23, s.size)
        assertEquals(listOf(WebScripts.REAPPLY, WebScripts.REAPPLY), nav.ran)
    }

    @Test fun deviceSettingsUseTheAppFileAndScheduleThroughTheBridge() {
        val dev = FakeDevice()
        val c = controller(InMemoryKvStore(), device = dev)
        val nav = FakeNav()
        c.setQuiet(true, 1290, 360)
        c.setReminder(nav, true, 480)
        assertTrue(c.deviceState.value.quietOn); assertEquals(1290, c.deviceState.value.quietStart)
        assertEquals(480, dev.state.reminderTime)
        assertTrue(nav.ran.single().contains("N.setReminder(true,480)"))
        assertTrue(nav.ran.single().contains("requestNotifPermission"))
        assertEquals("7:30 AM", niceTime(450)); assertEquals("12:00 AM", niceTime(0)); assertEquals("9:30 PM", niceTime(1290))
    }

    @Test fun moreMenuFollowsTheSettings() {
        val kv = InMemoryKvStore(mapOf(SettingsKeys.PROGRESS_PREFS to """{"on":false}""", SettingsKeys.EXPLORE to """{"maps":false}"""))
        val groups = moreGroups(runBlocking { SettingsRepository(kv).get() }).toMap()
        assertEquals(listOf("More", "Read", "Listen", "Study", "Grow", "Go to", "App"), moreGroups(runBlocking { SettingsRepository(kv).get() }).map { it.first })
        assertFalse(groups["Grow"]!!.any { it.key == "pg" }); assertFalse(groups["Study"]!!.any { it.key == "bxmaps" })
        assertEquals(Routes.TODAY, groups["Grow"]!!.first { it.key == "today" }.route)
        assertTrue(moreScript("dict").contains("[data-k=\"dict\"]"))
        // native screens where they exist (core Routes names), the web's own menu item otherwise
        assertEquals(Routes.REF_DICTIONARY, groups["Study"]!!.first { it.key == "dict" }.route)
        assertEquals(Routes.REFERENCE, groups["Study"]!!.first { it.key == "tools" }.route)
        assertEquals(Routes.AUDIO, groups["Listen"]!!.first { it.key == "voice" }.route)
        assertEquals(Routes.PROPHECY, groups["Study"]!!.first { it.key == "bpf" }.route)
        assertEquals(listOf(Routes.MY_BIBLE, Routes.NOTEBOOK, Routes.PLANS, Routes.FELLOWSHIP, Routes.AI), groups["Go to"]!!.map { it.route })
        // the website's More tab starts with Notes, Writings, (Progress, off here) and Settings
        assertEquals(listOf("notes", "writings", "set"), groups["More"]!!.map { it.key })
    }
}
