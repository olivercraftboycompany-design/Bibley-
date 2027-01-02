package com.bibley.feature.plans

import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlansClock
import com.bibley.feature.plans.data.ProgressMarks
import com.bibley.feature.plans.data.RecapKeys
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.ui.ImageMakerScreen
import com.bibley.feature.plans.ui.OldMemorizeListScreen
import com.bibley.feature.plans.ui.PlanMakerScreen
import com.bibley.feature.plans.ui.PlanManageScreen
import com.bibley.feature.plans.ui.PlanQuizScreen
import com.bibley.feature.plans.ui.PlansEnv
import com.bibley.feature.plans.ui.PlatformActions
import com.bibley.feature.plans.ui.ProgressScreen
import com.bibley.feature.plans.ui.RecapScreen
import com.bibley.feature.plans.ui.image.ImgPrefs
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureRoboImage
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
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
 * Round 3 screens, light and dark at 411 dp: Plan maker (builder, quiz, manage), Reading progress (home, book, chapter),
 * Recap (day, week, month, year, story), the verse image maker and the older Memorize list. Saved to build/test-results/roborazzi.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h1600dp-xxhdpi")
@OptIn(ExperimentalRoborazziApi::class)
class Round3ScreenshotTest {
    @get:Rule val rule = createComposeRule()

    private val zone = TimeZone.getTimeZone("America/Chicago")
    private fun at(y: Int, m: Int, d: Int, h: Int): Long = Calendar.getInstance(zone).apply { clear(); set(y, m - 1, d, h, 0) }.timeInMillis
    private val now = at(2026, 12, 31, 9)
    private val clock = PlansClock(now = { now }, zone = { zone })
    private val nav = object : Navigator {
        override fun open(route: String, args: Map<String, String>) {}
        override fun openWeb(script: String) {}
        override fun back() = false
    }
    private val verses = VerseSource { _, _, c -> (1..60).associateWith { "Verse $it of chapter $c, as the translation reads it." } }

    private fun data(): Map<String, String> {
        val day = { n: Int -> clock.addDays(clock.day(), n) }
        val ps119 = ProgressMarks.enc(IntArray(176) { if (it < 40 || it in 88..95) 1 else 0 })
        val read = buildString {
            append("{")
            val keys = ArrayList<String>()
            for (c in 1..50) keys += "\"Genesis-$c\":\"2026-${if (c < 20) "10" else "11"}-${"%02d".format(1 + c % 28)}\""
            for (c in 1..28) keys += "\"Matthew-$c\":\"2026-12-${"%02d".format(1 + c % 27)}\""
            for (c in 1..4) keys += "\"Ruth-$c\":\"${day(-3 + c % 4)}\""
            keys += "\"John-1\":\"${day(0)}\""; keys += "\"John-3\":\"${day(0)}\""; keys += "\"Psalms-23\":\"${day(-1)}\""
            append(keys.joinToString(",")); append("}")
        }
        val activity = (0..40).filter { it % 7 != 5 }.joinToString(",", "[", "]") { "\"${day(-it)}\"" }
        return mapOf(
            PlanKeys.PLAN to """{"id":"gospels30","started":"${day(-4)}","done":{"0":"${day(-4)}","1":"${day(-3)}","2":"${day(-2)}","3":"${day(-1)}"}}""",
            PlanKeys.READ to read,
            PlanKeys.ACTIVITY to activity,
            PlanKeys.MY_PLANS to """[{"id":"pm1","v":1,"name":"Sermon on the Mount","days":[[[39,5]],[[39,6]],[[39,7]]],"titles":["Blessed","Prayer","Two roads"],"blurb":"Passages · 3 days · ~1 chapter a day","weekdays":[1,2,3,4,5],"cfg":{"src":"passages","passages":"Matthew 5-7","pace":"days","days":3,"weekdays":[1,2,3,4,5]},"created":1,"updated":1}]""",
            PlanKeys.STASH to """{"pm1":{"started":"2026-12-01","done":{"0":"2026-12-01"},"at":"2026-12-05"}}""",
            PlanKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1}""",
            PlanKeys.VERSION_A to "kjv",
            PlanKeys.PROGRESS to """{"v":1,"c":{"Psalms-119":"$ps119","Psalms-1":1,"Exodus-1":1,"Exodus-2":1,"Romans-8":1},"x":{},"g":{}}""",
            RecapKeys.NOTES to """{"n1":{"ref":"John 1:1","bookIdx":42,"chapter":1,"verseNum":1,"text":"The Word was there before anything else.","verseText":"In the beginning was the Word, and the Word was with God, and the Word was God.","added":${at(2026, 12, 31, 8)}}}""",
            RecapKeys.HL to """{"h1":{"bookIdx":7,"chapter":1,"verseNum":16,"text":"Whither thou goest, I will go","color":"gold","added":${at(2026, 12, 30, 20)}},"h2":{"bookIdx":18,"chapter":23,"verseNum":1,"text":"The LORD is my shepherd; I shall not want.","color":"blue","added":${at(2026, 12, 14, 20)}}}""",
            RecapKeys.VBM to """{"b1":{"ref":"Ruth 4:14","bookIdx":7,"chapter":4,"verseNum":14,"text":"Blessed be the LORD","added":${at(2026, 12, 31, 7)}}}""",
            RecapKeys.LOG to """{"v":1,"d":{"${day(0)}":{"devA":{"s":1500,"o":["John-1","John-3","Mark-1"],"im":1}},"${day(-1)}":{"devA":{"s":720,"o":["Psalms-23"]}},"${day(-2)}":{"devA":{"s":600,"o":[]}}}}""",
            RecapKeys.PREF to """{"ws":"0"}""",
            PlanKeys.MEMORIZE_OLD to """{"v":1,"verses":{
                "ref:Psalm_23:1":{"ref":"Psalm 23:1","text":"The LORD is my shepherd; I shall not want.","version":"kjv","bookIdx":18,"chapter":23,"verseNum":1,"added":${at(2026, 12, 1, 9)},"level":5,"best":96,"tries":6,"practiced":${at(2026, 12, 30, 9)}},
                "ref:John_3:16":{"ref":"John 3:16","text":"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.","version":"kjv","bookIdx":42,"chapter":3,"verseNum":16,"added":${at(2026, 12, 20, 9)},"level":2,"best":64,"tries":3},
                "ref:Philippians_4:13":{"ref":"Philippians 4:13","text":"I can do all things through Christ which strengtheneth me.","version":"kjv","added":${at(2026, 12, 28, 9)},"level":0,"best":0,"tries":0}}}""",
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

    private fun shot(name: String, waitFor: String, kv: InMemoryKvStore = InMemoryKvStore(data()), settleMs: Long = 0, screen: Boolean = false, content: @Composable (PlansEnv) -> Unit) {
        Locale.setDefault(Locale.US)
        val dir = File(System.getProperty("bibley.shots") ?: "build/test-results/roborazzi").also { it.mkdirs() }
        val look = mutableStateOf(BibleyLook.LIGHT)
        val e = env(kv)
        rule.setContent { BibleyTheme(look.value) { content(e) } }
        rule.waitUntil(15_000) { rule.onAllNodesWithText(waitFor, substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }
        rule.waitForIdle()
        for (l in listOf(BibleyLook.LIGHT, BibleyLook.DARK)) {
            look.value = l
            rule.waitForIdle()
            if (settleMs > 0) { Thread.sleep(settleMs); rule.mainClock.advanceTimeBy(100); rule.waitForIdle() }
            val f = File(dir, "$name-${if (l == BibleyLook.LIGHT) "light" else "dark"}.png").path
            if (screen) captureScreenRoboImage(f) else rule.onRoot().captureRoboImage(f)
        }
    }

    @Test fun planMaker() = shot("20-plan-maker", "Preview", settleMs = 300) { PlanMakerScreen(nav, emptyMap(), it) }
    @Test fun planMakerEdit() = shot("21-plan-maker-edit", "Edit plan", settleMs = 300) { PlanMakerScreen(nav, mapOf("id" to "pm1"), it) }
    @Test fun planQuiz() = shot("22-plan-quiz", "What would you like to do?") { PlanQuizScreen(nav, false, it) }
    @Test fun planQuizWelcome() = shot("23-plan-quiz-welcome", "Let's build my plan") { PlanQuizScreen(nav, true, it) }
    @Test fun planManage() = shot("24-plan-manage", "Sermon on the Mount") { PlanManageScreen(nav, "pm1", it) }

    @Test fun progressHome() = shot("30-progress-home", "How progress is counted") { ProgressScreen(nav, emptyMap(), it) }
    @Test fun progressMark() = shot("31-progress-mark", "Tap the circle to mark a whole book") { ProgressScreen(nav, mapOf("mark" to "1"), it) }
    @Test fun progressBook() = shot("32-progress-book", "Chapters") { ProgressScreen(nav, mapOf("book" to "18"), it) }
    @Test fun progressChapter() = shot("33-progress-chapter", "Tap the verses you've read") { ProgressScreen(nav, mapOf("book" to "18", "chapter" to "119"), it) }

    @Test fun recapDay() = shot("40-recap-day", "How Recap counts") { RecapScreen(nav, mapOf("tab" to "day", "day" to "2026-12-31"), it) }
    @Test fun recapWeek() = shot("41-recap-week", "How Recap counts") { RecapScreen(nav, mapOf("tab" to "week"), it) }
    @Test fun recapMonth() = shot("42-recap-month", "How Recap counts") { RecapScreen(nav, mapOf("tab" to "month"), it) }
    @Test fun recapYear() = shot("43-recap-year", "How Recap counts") { RecapScreen(nav, mapOf("tab" to "year"), it) }
    @Test fun recapStory() = shot("44-recap-story", "Bibley \u00b7", screen = true) { RecapScreen(nav, mapOf("tab" to "week", "story" to "1"), it) }

    @Test fun imageMaker() = shot("50-image-maker", "Background", settleMs = 2500) {
        ImageMakerScreen(nav, mapOf("text" to "The LORD is my shepherd; I shall not want.", "ref" to "Psalm 23:1", "version" to "kjv"), it)
    }

    @Test fun oldMemorizeList() = shot("60-memorize-list", "memorized") { OldMemorizeListScreen(nav, it) }

    /** bibley_imagemaker_v1: the web's defaults and checks, unknown fields kept. */
    @Test fun imageMakerSettingsRoundTrip() {
        val raw = Json.parseToJsonElement("""{"bg":"dawn","font":"italic","align":"left","size":150,"format":"lock","mark":false,"shadow":true,"text":"light","zz":7}""").jsonObject
        val p = ImgPrefs.from(raw)
        assertEquals(ImgPrefs("dawn", "italic", "left", 140, "lock", false, true, "light", raw), p)
        val out = p.copy(size = 90).toJson()
        assertEquals(JsonPrimitive(7), out["zz"]); assertEquals(JsonPrimitive(90), out["size"]); assertEquals(JsonPrimitive("dawn"), out["bg"])
        val bad = ImgPrefs.from(Json.parseToJsonElement("""{"bg":"nope","font":"comic","align":"middle","size":"x","format":"poster","text":"blue"}""").jsonObject)
        assertEquals(listOf("midnight", "classic", "center", 100, "wall", true, true, "auto"), listOf(bad.bg, bad.font, bad.align, bad.size, bad.format, bad.mark, bad.shadow, bad.text))
    }
}
