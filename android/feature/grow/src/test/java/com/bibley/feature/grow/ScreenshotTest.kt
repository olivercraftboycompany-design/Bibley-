package com.bibley.feature.grow

import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.grow.data.AiAnswer
import com.bibley.feature.grow.data.GrowClock
import com.bibley.feature.grow.data.GrowKeys
import com.bibley.feature.grow.data.KjvSource
import com.bibley.feature.grow.data.PlanDayInfo
import com.bibley.feature.grow.data.PlanInfo
import com.bibley.feature.grow.data.Prophecies
import com.bibley.feature.grow.data.ProphecyFinder
import com.bibley.feature.grow.ui.CalendarScreen
import com.bibley.feature.grow.ui.FastingScreen
import com.bibley.feature.grow.ui.GrowEnv
import com.bibley.feature.grow.ui.ProphecyScreen
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.Calendar
import java.util.TimeZone

/** Light and dark screenshots of Calendar, Fasting and the Prophecy Finder at 411 dp, with data in the web's JSON. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h1600dp-xxhdpi")
class ScreenshotTest {
    @get:Rule val rule = createComposeRule()

    private val zone = TimeZone.getTimeZone("America/Chicago")
    private val now = Calendar.getInstance(zone).apply { clear(); set(2026, 11, 31, 9, 0) }.timeInMillis
    private val opened = ArrayList<String>()
    private val nav = object : Navigator {
        override fun open(route: String, args: Map<String, String>) { opened += route }
        override fun openWeb(script: String) {}
        override fun back() = false
    }

    private val calendar = """{"c1":{"id":"c1","title":"Youth group","date":"2026-12-31","time":"19:00","remind":"30","repeat":"weekly","note":"Bring snacks","ref":"Psalm 118:24","updated":1,"created":1},
        "c2":{"id":"c2","title":"Grandma's birthday","date":"2025-12-18","time":"","remind":"","repeat":"yearly","updated":1,"created":1}}"""
    private val doneFast = """"f1":{"id":"f1","start":${now - 5 * 86_400_000L},"end":${now - 5 * 86_400_000L + 17 * 3_600_000L},"goal":16,"kind":"sunset","focus":"Wisdom for school","notes":"Read Isaiah 58.","updated":1,"created":1}"""
    private val activeFast = """"f2":{"id":"f2","start":${now - 10 * 3_600_000L},"end":null,"goal":16,"kind":"daniel","focus":"Our church","notes":"","updated":1,"created":1}"""

    private fun env(data: Map<String, String>): GrowEnv {
        val root = File(System.getProperty("bibley.repoRoot") ?: "../../..")
        val lib = Prophecies.library(File(root, "bibley-prophecies.json").readText())
        return GrowEnv(
            kv = InMemoryKvStore(data),
            clock = GrowClock(now = { now }, zone = { zone }),
            kjv = KjvSource { _, c -> (1..80).associateWith { "Verse $it of chapter $c, as the King James reads it." } },
            library = { lib },
            plan = { _, _ -> PlanInfo("Gospels in 30 days", "2026-12-27", null, List(30) { PlanDayInfo(listOf(39 to it + 1), "Matthew ${it + 1}") }, setOf(0, 1, 2, 3)) },
            finder = ProphecyFinder(crisis = { false }) { _, _, _, _ -> AiAnswer("PROPHECY: Haggai 1:1-2 | Haggai, c. 520 BC | FUTURE | none | David's tent rebuilt.", "Bibley") },
            copy = { true },
            askNotifications = {},
            notificationsAllowed = { true },
        )
    }

    private fun shoot(name: String, before: () -> Unit = {}, content: @Composable () -> Unit) {
        val look = mutableStateOf(BibleyLook.LIGHT)
        rule.setContent { BibleyTheme(look.value) { content() } }
        rule.waitForIdle()
        before()
        rule.waitForIdle()
        val dir = System.getProperty("bibley.shots") ?: "build/test-results/roborazzi"
        rule.onRoot().captureRoboImage("$dir/$name-light.png")
        look.value = BibleyLook.DARK
        rule.waitForIdle()
        rule.onRoot().captureRoboImage("$dir/$name-dark.png")
    }

    // Card eyebrows are drawn in capitals (Components.kt), so expect them that way.
    private fun see(text: String) = assertEquals(text, true, rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty())

    @Test fun calendar() {
        val env = env(mapOf(GrowKeys.CALENDAR to calendar))
        shoot("grow-calendar") { CalendarScreen(nav, env) }
        see("December 2026"); see("Christmas"); see("Youth group"); see("GOSPELS IN 30 DAYS")
    }

    @Test fun eventEditor() {
        val env = env(emptyMap())
        shoot("grow-calendar-new", before = { rule.onNodeWithText("+ Add").performClick() }) { CalendarScreen(nav, env) }
        see("New event"); see("Reminder")
    }

    @Test fun startAFast() {
        val env = env(mapOf(GrowKeys.FASTS to "{$doneFast}"))
        shoot("grow-fasting-start") { FastingScreen(nav, env) }
        see("START A FAST"); see("Wisdom for school"); see("17 h")
    }

    @Test fun activeFast() {
        val env = env(mapOf(GrowKeys.FASTS to "{$doneFast,$activeFast}"))
        shoot("grow-fasting-active") { FastingScreen(nav, env) }
        see("10:00:00"); see("Praying for: Our church")
    }

    @Test fun prophecyHome() {
        val env = env(emptyMap())
        shoot("grow-prophecy-home") { ProphecyScreen(nav, env) }
        see("All prophecies")
    }

    @Test fun prophecyCategoryOpensTheReader() {
        val env = env(emptyMap())
        shoot("grow-prophecy-category") { ProphecyScreen(nav, env, startCat = "messiah") }
        see("Genesis 3:15")
        rule.onAllNodesWithText("Open")[0].performClick()
        rule.waitForIdle()
        assertEquals(listOf(Routes.READER), opened)
    }
}
