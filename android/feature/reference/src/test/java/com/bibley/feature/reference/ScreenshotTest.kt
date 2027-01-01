package com.bibley.feature.reference

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.toSize
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.reference.data.RefKeys
import com.bibley.feature.reference.ui.DictionaryEntryScreen
import com.bibley.feature.reference.ui.DictionaryScreen
import com.bibley.feature.reference.ui.FamilyTreeScreen
import com.bibley.feature.reference.ui.FathersArticleScreen
import com.bibley.feature.reference.ui.FathersHomeScreen
import com.bibley.feature.reference.ui.LexiconScreen
import com.bibley.feature.reference.ui.LexiconWordScreen
import com.bibley.feature.reference.ui.LostBooksScreen
import com.bibley.feature.reference.ui.LostReadScreen
import com.bibley.feature.reference.ui.ReferenceHubScreen
import com.bibley.feature.reference.ui.AlphaQuizScreen
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.LocalDate

/**
 * Light and dark screenshots of each native reference screen at 411 dp, with the web's real data files.
 * Saved to build/test-results/roborazzi (CI uploads them with the test report).
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ScreenshotTest(private val look: BibleyLook) {
    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun looks() = listOf(arrayOf<Any>(BibleyLook.LIGHT), arrayOf<Any>(BibleyLook.DARK))
    }

    @get:Rule val rule = createComposeRule()

    private val nav = object : Navigator {
        override fun open(route: String, args: Map<String, String>) {}
        override fun openWeb(script: String) {}
        override fun back() = false
    }

    private fun graph(kv: InMemoryKvStore = InMemoryKvStore()) = RefGraph(RepoHttp(), MemDisk(), AssetBundled, kv)

    private fun shot(name: String, waitFor: String?, kv: InMemoryKvStore = InMemoryKvStore(), setup: (RefGraph) -> Unit = {}, content: @Composable () -> Unit) {
        val dir = File(System.getProperty("bibley.shots") ?: "build/test-results/roborazzi").also { it.mkdirs() }
        val g = graph(kv).also(setup)
        rule.setContent {
            CompositionLocalProvider(LocalRefGraph provides g) { BibleyTheme(look) { content() } }
        }
        if (waitFor != null) rule.waitUntil(30_000) { rule.onAllNodesWithText(waitFor, substring = true).fetchSemanticsNodes().isNotEmpty() }
        rule.waitForIdle()
        Thread.sleep(300) // portraits decode off the main thread
        rule.waitForIdle()
        rule.onRoot().captureRoboImage(File(dir, "$name-${if (look == BibleyLook.LIGHT) "light" else "dark"}.png").path)
    }

    @Test fun hub() = shot("01-hub", "Bible dictionary") { ReferenceHubScreen(nav) }
    @Test fun dictionary() = shot("02-dictionary", "Look up a word") { DictionaryScreen(nav) }
    @Test fun dictionaryEntry() = shot("03-dictionary-entry", "eldest son of Amram") { DictionaryEntryScreen(nav, "Aaron") }
    @Test fun lexiconWords() = shot("04-lexicon", "Find the words behind") { LexiconScreen(nav, "words") }
    @Test fun lexiconWord() = shot("05-lexicon-word", "KJV renders it") { LexiconWordScreen(nav, "G26") }
    @Test fun alphabet() = shot("06-alphabet", "Alef", InMemoryKvStore(mapOf(RefKeys.ALPHA to """{"he0":{"id":"he0","state":"review","ivl":30,"due":1,"firstDay":"2026-12-01"}}"""))) { LexiconScreen(nav, "alpha") }
    @Test fun family() = shot("07-family-tree", "Line to Jesus") { FamilyTreeScreen(nav, "david") }
    @Test fun fathers() = shot("08-fathers", "Justin Martyr") { FathersHomeScreen(nav) }
    @Test fun summaArticle() = shot("09-summa-article", "I answer that") { FathersArticleScreen(nav, "I", "2", 2) }
    @Test fun lostWarning() = shot("10-lostbooks-warning", "I understand") { LostBooksScreen(nav) }
    @Test fun lostLibrary() = shot("11-lostbooks-library", "Tobit", setup = { it.lostWarningAccepted = true }) { LostBooksScreen(nav) }
    @Test fun lostRead() = shot("12-lostbooks-read", "But of the Jews") { LostReadScreen(nav, "gospelpeter", 0) }
    @Test fun words() = shot("14-words", "Thus") { com.bibley.feature.reference.ui.WordsScreen(nav, 42, 3, 16, "kjv") }
    @Test fun alphaQuiz() = shot("13-alphabet-quiz", "1 of 6") {
        AlphaQuizScreen(nav, "he", com.bibley.feature.reference.data.DeviceSchedClock { java.util.TimeZone.getTimeZone("UTC") }, { 1_798_675_200_000L }, kotlin.random.Random(3))
    }
    @Test fun alphaQuizAnswered() {
        val dir = File(System.getProperty("bibley.shots") ?: "build/test-results/roborazzi").also { it.mkdirs() }
        val g = graph()
        // A new learner's first letter is Alef; it is always among the four choices.
        rule.setContent {
            CompositionLocalProvider(LocalRefGraph provides g) { BibleyTheme(look) {
                AlphaQuizScreen(nav, "he", com.bibley.feature.reference.data.DeviceSchedClock { java.util.TimeZone.getTimeZone("UTC") }, { 1_798_675_200_000L }, kotlin.random.Random(3))
            } }
        }
        rule.waitUntil(30_000) { rule.onAllNodesWithText("1 of 6").fetchSemanticsNodes().isNotEmpty() }
        val byName = rule.onAllNodesWithText("What is this letter called?").fetchSemanticsNodes().isNotEmpty()
        rule.onAllNodesWithText(if (byName) "Alef" else "\u05d0").onFirst().performClick()
        rule.waitUntil(10_000) { rule.onAllNodesWithText("Next").fetchSemanticsNodes().isNotEmpty() }
        rule.waitForIdle()
        rule.onRoot().captureRoboImage(File(dir, "13b-alphabet-quiz-answered-${if (look == BibleyLook.LIGHT) "light" else "dark"}.png").path)
    }
    @Test fun maps() = shot("15-maps", "Places of the Bible") { com.bibley.feature.reference.ui.BibleMapsScreen(nav) }
    @Test fun mapsRoute() = shot("16-maps-route", "Abraham") { com.bibley.feature.reference.ui.BibleMapsScreen(nav, "map", "route", "abraham") }
    @Test fun timelineKings() {
        shot("17-timeline-kings", "Israel (north)") { com.bibley.feature.reference.ui.BibleMapsScreen(nav, "time") }
        assertKingsLabelsClear()
    }
    // The same chart on a wider screen (large phone in landscape / small tablet): the labels must stay clear there too.
    @Config(qualifiers = "w600dp-h891dp-xxhdpi")
    @Test fun timelineKingsWide() {
        shot("17b-timeline-kings-600dp", "Israel (north)") { com.bibley.feature.reference.ui.BibleMapsScreen(nav, "time") }
        assertKingsLabelsClear()
    }

    // boundsInRoot is clipped to the screen; the chart runs below it, so compare the full laid-out boxes.
    private fun SemanticsNode.unclipped() = Rect(positionInRoot, size.toSize())

    /** "Kingdom divides", "Samaria falls" and "Jerusalem falls" must not overlap any king's block (it used to cover Jeroboam I). */
    private fun assertKingsLabelsClear() {
        val blocks = rule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick)).fetchSemanticsNodes()
            .mapNotNull { n -> n.config.getOrNull(SemanticsActions.OnClick)?.label?.takeIf { it.contains(" BC") }?.let { it to n.unclipped() } }
        assertTrue("king blocks found", blocks.any { it.first.startsWith("Jeroboam I,") } && blocks.any { it.first.startsWith("Rehoboam,") })
        listOf("Kingdom divides", "Samaria falls", "Jerusalem falls").forEach { label ->
            val box = rule.onNodeWithText(label, substring = true).fetchSemanticsNode().unclipped()
            assertTrue("$label has a size", box.width > 0f && box.height > 0f)
            blocks.forEach { (king, b) -> assertFalse("$label overlaps $king ($box vs $b)", box.overlaps(b)) }
        }
    }
    @Test fun timelineJesus() = shot("18-timeline-jesus", "Jesus") { com.bibley.feature.reference.ui.BibleMapsScreen(nav, "time", startTab = "jesus") }
}
