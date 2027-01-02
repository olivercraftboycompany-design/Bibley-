package com.bibley.feature.plans

import com.bibley.core.ui.ShellSheet
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.onNodeWithText
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlansClock
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.ui.MemoryCardScreen
import com.bibley.feature.plans.ui.MemoryListScreen
import com.bibley.feature.plans.ui.PlansEnv
import com.bibley.feature.plans.ui.PlanMakerScreen
import com.bibley.feature.plans.ui.PlanRoutes
import com.bibley.feature.plans.ui.PlansScreen
import com.bibley.feature.plans.ui.PlatformActions
import com.bibley.feature.plans.ui.ReviewScreen
import com.bibley.feature.plans.ui.TodayScreen
import com.bibley.feature.plans.ui.WisdomPastScreen
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Light and dark screenshots of Today, Plans and Memory verses at 411 dp, with a user's data in the web's JSON.
 * Saved to build/test-results/roborazzi (CI uploads them with the test report).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h1600dp-xxhdpi")
class ScreenshotTest {
    @get:Rule val rule = createComposeRule()

    private val zone = TimeZone.getTimeZone("America/Chicago")
    private val now = Calendar.getInstance(zone).apply { clear(); set(2026, 11, 31, 9, 0) }.timeInMillis
    private val clock = PlansClock(now = { now }, zone = { zone })
    private val opened = ArrayList<String>()
    private val webScripts = ArrayList<String>()

    private val nav = object : Navigator {
        override fun open(route: String, args: Map<String, String>) { opened += route }
        override fun openWeb(script: String) { webScripts += script }
        override fun back() = false
    }

    private val verses = VerseSource { _, b, c ->
        if (b == 18 && c == 23) mapOf(1 to "The LORD is my shepherd; I shall not want.") else (1..40).associateWith { "Verse $it of chapter $c, as the translation reads it." }
    }

    private fun data(): Map<String, String> {
        val day = { n: Int -> clock.addDays(clock.day(), n) }
        val cards = """{"v":1,"imported":1,"log":{"${day(-1)}":3,"${day(-2)}":2},"cards":{
            "Psalms-119-11":{"id":"Psalms-119-11","state":"review","step":0,"ivl":30,"ease":2.6,"reps":6,"lapses":0,"due":${now - 3_600_000},"last":${now - 30L * 86_400_000},"ref":"Psalm 119:11","b":18,"c":119,"vs":[11],"ver":"kjv","text":"Thy word have I hid in mine heart, that I might not sin against thee.","added":1,"del":0},
            "John-3-16":{"id":"John-3-16","state":"new","step":0,"ivl":0,"ease":2.5,"reps":0,"lapses":0,"due":${now - 60_000},"last":0,"ref":"John 3:16","b":42,"c":3,"vs":[16],"ver":"kjv","text":"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.","added":2,"del":0},
            "Romans-8-28":{"id":"Romans-8-28","state":"review","step":0,"ivl":9,"ease":2.5,"reps":4,"lapses":1,"due":${now + 4L * 86_400_000},"last":${now - 5L * 86_400_000},"ref":"Romans 8:28","b":44,"c":8,"vs":[28],"ver":"kjv","text":"And we know that all things work together for good to them that love God.","added":3,"del":0}}}"""
        return mapOf(
            PlanKeys.PLAN to """{"id":"gospels30","started":"${day(-4)}","done":{"0":"${day(-4)}","1":"${day(-3)}","2":"${day(-2)}","3":"${day(-1)}"}}""",
            PlanKeys.READ to """{"Matthew-1":"${day(-4)}","Matthew-9":"${day(0)}"}""",
            PlanKeys.ACTIVITY to """["${day(-4)}","${day(-3)}","${day(-2)}","${day(-1)}"]""",
            PlanKeys.STASH to """{"nt90":{"started":"2026-11-01","done":{"0":"2026-11-01","1":"2026-11-02","2":"2026-11-03"},"at":"2026-11-20"}}""",
            PlanKeys.MY_PLANS to """[{"id":"pm1","v":1,"name":"Sermon on the Mount","days":[[[39,5]],[[39,6]],[[39,7]]],"blurb":"3 days · Matthew 5–7","weekdays":null}]""",
            PlanKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1}""",
            PlanKeys.VERSION_A to "kjv",
            PlanKeys.WISDOM_DAYS to """["${day(-2)}","${day(-1)}"]""",
            PlanKeys.MEMVERSES to cards,
            PlanKeys.MEMVERSES_PREFS to """{"on":true,"goal":5,"mode":"flash"}""",
            PlanKeys.PROGRESS to """{"v":1,"c":{"Psalms-23":1,"Genesis-1":1},"x":{},"g":{}}""",
        )
    }

    private fun env(kv: InMemoryKvStore): PlansEnv {
        val root = File(System.getProperty("bibley.repoRoot") ?: "../../..")
        val wisdom = Wisdom.parse(File(root, "android/feature/plans/src/main/assets/plans/wisdom.json").readText())
        return PlansEnv(kv, verses, clock, wisdom, versionName = { it.uppercase() }, knownVersion = { true }, actions = object : PlatformActions {
            override fun copy(text: String) = true
            override fun share(title: String, text: String) {}
        })
    }

    private fun shot(name: String, waitFor: String, kv: InMemoryKvStore = InMemoryKvStore(data()), act: (() -> Unit)? = null, content: @Composable (PlansEnv) -> Unit) {
        Locale.setDefault(Locale.US)
        val dir = File(System.getProperty("bibley.shots") ?: "build/test-results/roborazzi").also { it.mkdirs() }
        val look = mutableStateOf(BibleyLook.LIGHT)
        val e = env(kv)
        rule.setContent { BibleyTheme(look.value) { content(e) } }
        rule.waitUntil(10_000) { rule.onAllNodesWithText(waitFor, substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
        if (act != null) { act(); rule.waitForIdle() }
        for (l in listOf(BibleyLook.LIGHT, BibleyLook.DARK)) {
            look.value = l
            rule.waitForIdle()
            rule.onRoot().captureRoboImage(File(dir, "$name-${if (l == BibleyLook.LIGHT) "light" else "dark"}.png").path)
        }
    }

    @Test fun today() = shot("01-today", "as the translation reads it") { TodayScreen(nav, it) }

    @Test fun todayEmpty() = shot("02-today-new-user", "Start a reading plan", InMemoryKvStore()) { TodayScreen(nav, it) }

    @Test fun plans() = shot("03-plans", "Make your own plan") { PlansScreen(nav, it) }

    @Test fun plansCompleted() {
        val kv = InMemoryKvStore(data() + (PlanKeys.STASH to """{"pm1":{"started":"2026-11-01","done":{"0":"2026-11-01","1":"2026-11-02","2":"2026-11-03"},"at":"2026-11-20"}}"""))
        shot("03c-plans-completed", "Make your own plan", kv, act = { rule.onNodeWithText("Completed").performSemanticsAction(SemanticsActions.OnClick) }) { PlansScreen(nav, it) }
        assertTrue(rule.onAllNodesWithText("completed", substring = true).fetchSemanticsNodes().isNotEmpty())
    }

    @Test fun todayTimeWithGodOpens() {
        shot("01c-today-time-with-god", "Time with God", act = { rule.onNodeWithText("Time with God").performSemanticsAction(SemanticsActions.OnClick) }) { TodayScreen(nav, it) }
        assertTrue(opened.toString(), Routes.TIME_WITH_GOD in opened)
    }

    @Test fun planMaker() = shot("13-plan-maker", "What to read") { PlanMakerScreen(nav, emptyMap(), it) }

    @Test fun markDayDone() {
        val kv = InMemoryKvStore(data())
        shot("04-plans-day-done", "Mark today's reading done", kv, act = { rule.onNodeWithText("Mark today's reading done").performClick() }) { PlansScreen(nav, it) }
        rule.waitUntil(5_000) { rule.onAllNodesWithText("Day 6 of 30", substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
        assertTrue(kv.dump()[PlanKeys.PLAN]!!.contains("\"4\":\"2026-12-31\""))
    }

    @Test fun memoryList() = shot("05-memory-verses", "Due today") { MemoryListScreen(nav, it) }

    @Test fun memoryCard() = shot("06-memory-card", "Next review") { MemoryCardScreen(nav, "Romans-8-28", it) }

    @Test fun review() = shot("07-review-flashcard", "Say it from memory") { ReviewScreen(nav, emptyMap(), it) }

    @Test fun reviewRevealed() = shot("08-review-grades", "Say it from memory", act = { rule.onNodeWithText("Say it from memory").performClick() }) { ReviewScreen(nav, emptyMap(), it) }

    @Test fun reviewFillIn() {
        val kv = InMemoryKvStore(data() + (PlanKeys.MEMVERSES_PREFS to """{"on":true,"goal":5,"mode":"blanks"}"""))
        shot("09-review-fill-in", "Show the verse", kv) { ReviewScreen(nav, emptyMap(), it) }
    }

    @Test fun wisdomPast() = shot("10-wisdom-past", "Past 7 days") { WisdomPastScreen(nav, it) }

    /** The Study tools' entry (feature:reference's route) opens this same screen with a Today tab. */
    @Test fun wisdomFromStudyTools() = shot("10b-wisdom-study-tools", "REFLECTION") { WisdomPastScreen(nav, it, startTab = "today", showToday = true) }

    @Test fun chapterChipOpensTheNativeReader() {
        val kv = InMemoryKvStore(data())
        shot("12-today-before-reader", "Matthew 13", kv) { TodayScreen(nav, it) }
        rule.onNodeWithText("Matthew 13").performClick()
        rule.waitUntil(5_000) { opened.contains("reader") }
        val pos = kv.dump()[PlanKeys.LAST_POSITION]!!
        assertTrue(pos, pos.contains("\"bookIdx\":39") && pos.contains("\"chapter\":13") && pos.contains("\"version\":\"kjv\""))
    }

    @Test fun makeYourOwnPlanOpensTheNativeMaker() {
        shot("11-plans-open-maker", "Make your own plan", act = { rule.onNodeWithText("+ Make your own plan").performClick() }) { PlansScreen(nav, it) }
        assertTrue(opened.contains(PlanRoutes.PLAN_MAKER))
        assertTrue(webScripts.isEmpty())
    }

    /** Today as the website shows it to a new reader on the evening of Jan 1: the sheet, then scrolled, for a side-by-side. */
    @Config(sdk = [34], qualifiers = "w412dp-h892dp-420dpi")
    @Test fun webTodayDark() {
        Locale.setDefault(Locale.US)
        // the folder CI uploads, beside the reader's renders
        val dir = File(System.getProperty("bibley.repoRoot") ?: "../../..", "android/build/shots").also { it.mkdirs() }
        val evening = Calendar.getInstance(zone).apply { clear(); set(2027, 0, 1, 20, 0) }.timeInMillis
        val isaiah = "When you pass through the waters, I will be with you, and through the rivers, they will not overflow you. When you walk through the fire, you will not be burned, and flame will not scorch you."
        val kv = InMemoryKvStore(mapOf(PlanKeys.LAST_POSITION to """{"bookIdx":0,"chapter":1,"version":"web"}""", PlanKeys.VERSION_A to "web"))
        val wisdom = env(kv).wisdom
        val e = PlansEnv(kv, VerseSource { _, b, c -> if (b == 22 && c == 43) mapOf(2 to isaiah) else emptyMap() }, PlansClock(now = { evening }, zone = { zone }), wisdom,
            versionName = { it.uppercase() }, knownVersion = { true }, actions = object : PlatformActions {
                override fun copy(text: String) = true
                override fun share(title: String, text: String) {}
            })
        rule.setContent { BibleyTheme(BibleyLook.DARK) { ShellSheet(onClose = {}) { TodayScreen(nav, e) } } }
        rule.waitUntil(10_000) { rule.onAllNodesWithText("pass through the waters", substring = true).fetchSemanticsNodes().isNotEmpty() }
        rule.waitForIdle()
        fun take(name: String) = rule.onRoot().captureRoboImage(File(dir, "$name.png").path)
        fun scroll(dp: Float) {
            rule.onNode(hasScrollAction()).performSemanticsAction(SemanticsActions.ScrollBy) { it(0f, dp * 420f / 160f) }
            rule.waitForIdle()
        }
        take("web-match-today-1")
        scroll(633f); take("web-match-today-2")
        scroll(9000f); take("web-match-today-3")
    }
}
