package com.bibley.feature.reference

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.Density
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
import org.junit.Assert.assertEquals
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
    // Load the dictionaries first: a load that resumes from a background thread mid-frame made this test fail at random.
    @Test fun lexiconWord() = shot("05-lexicon-word", "KJV renders it", setup = { g ->
        kotlinx.coroutines.runBlocking { g.lexicon.word("G", 26)?.let { g.lexicon.usage(it) } }
    }) { LexiconWordScreen(nav, "G26") }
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
    // The whole kings chart is longer than a phone screen, so these run on a tall window to capture (and check) every reign.
    @Config(qualifiers = "w411dp-h2200dp-xxhdpi")
    @Test fun timelineKings() = kings("17-timeline-kings", 1f)
    // The same chart on a wider screen (large phone in landscape / small tablet).
    @Config(qualifiers = "w600dp-h2200dp-xxhdpi")
    @Test fun timelineKingsWide() = kings("17b-timeline-kings-600dp", 1f)
    // The largest system font size (200%): each block grows to fit one line of its name and the axis stretches to match.
    @Config(qualifiers = "w411dp-h2600dp-xxhdpi")
    @Test fun timelineKingsLargeFont() = kings("17c-timeline-kings-large-font", 2f)
    @Config(qualifiers = "w600dp-h2600dp-xxhdpi")
    @Test fun timelineKingsWideLargeFont() = kings("17d-timeline-kings-600dp-large-font", 2f)

    private fun kings(name: String, fontScale: Float) {
        shot(name, "Israel (north)") {
            val d = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale)) {
                com.bibley.feature.reference.ui.BibleMapsScreen(nav, "time")
            }
        }
        assertKingsClear()
    }

    // boundsInRoot is clipped to the screen; compare the full laid-out boxes.
    private fun SemanticsNode.unclipped() = Rect(positionInRoot, size.toSize())
    private fun SemanticsNode.text() = config.getOrNull(SemanticsProperties.Text)?.joinToString("") { it.text }

    /**
     * No king's block overlaps another block, no name overlaps another name or runs outside its block, and the milestone
     * labels ("Kingdom divides", "Samaria falls", "Jerusalem falls") overlap no block and no name.
     */
    private fun assertKingsClear() {
        val clickable = rule.onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsActions.OnClick), useUnmergedTree = true).fetchSemanticsNodes()
            .filter { n -> n.config.getOrNull(SemanticsActions.OnClick)?.label?.contains(" BC") == true }
        val blocks = clickable.map { it.config[SemanticsActions.OnClick].label!! to it.unclipped() }
        assertEquals("every reign has a block", 42, blocks.size)
        assertTrue("king blocks found", blocks.any { it.first.startsWith("Jeroboam I,") } && blocks.any { it.first.startsWith("Nadab,") })
        val names = clickable.map { n ->
            val label = n.children.firstOrNull { it.text() != null } ?: error("no name in ${n.config[SemanticsActions.OnClick].label}")
            Triple(label.text()!!, label.unclipped(), n.unclipped())
        }
        // Rounding to whole pixels can make neighbours share an edge; only count a real overlap.
        fun Rect.hits(o: Rect) = intersect(o).let { it.width > 0.5f && it.height > 0.5f }
        blocks.forEachIndexed { i, (a, ra) -> blocks.drop(i + 1).forEach { (b, rb) -> assertFalse("block $a overlaps $b ($ra vs $rb)", ra.hits(rb)) } }
        names.forEachIndexed { i, (a, ra, block) ->
            assertTrue("name $a has a size", ra.width > 0f && ra.height > 0f)
            assertTrue("name $a ($ra) fits in its block ($block)", ra.top >= block.top - 0.5f && ra.bottom <= block.bottom + 0.5f && ra.left >= block.left - 0.5f && ra.right <= block.right + 0.5f)
            names.drop(i + 1).forEach { (b, rb, _) -> assertFalse("name $a overlaps $b ($ra vs $rb)", ra.hits(rb)) }
        }
        val milestones = listOf("Kingdom divides", "Samaria falls", "Jerusalem falls").map { label ->
            val box = rule.onNodeWithText(label, substring = true).fetchSemanticsNode().unclipped()
            assertTrue("$label has a size", box.width > 0f && box.height > 0f)
            blocks.forEach { (king, b) -> assertFalse("$label overlaps $king ($box vs $b)", box.hits(b)) }
            names.forEach { (king, r, _) -> assertFalse("$label overlaps the name $king ($box vs $r)", box.hits(r)) }
            label to box
        }
        // The year ticks ("1050 BC" ... "600 BC") stay in their gutter at any font size.
        val ticks = rule.onAllNodes(SemanticsMatcher("year tick") { n -> n.text()?.matches(Regex("\\d{3,4} BC")) == true }, useUnmergedTree = true)
            .fetchSemanticsNodes().map { it.text()!! to it.unclipped() }
        assertEquals("year ticks", 10, ticks.size)
        ticks.forEach { (tk, r) ->
            blocks.forEach { (king, b) -> assertFalse("tick $tk overlaps $king ($r vs $b)", r.hits(b)) }
            names.forEach { (king, n, _) -> assertFalse("tick $tk overlaps the name $king ($r vs $n)", r.hits(n)) }
            milestones.forEach { (m, b) -> assertFalse("tick $tk overlaps $m ($r vs $b)", r.hits(b)) }
        }
    }
    @Test fun timelineJesus() = shot("18-timeline-jesus", "Jesus") { com.bibley.feature.reference.ui.BibleMapsScreen(nav, "time", startTab = "jesus") }
}
