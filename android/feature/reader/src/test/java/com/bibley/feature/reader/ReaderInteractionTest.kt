package com.bibley.feature.reader

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyBottomBar
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTabs
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.ExperimentalRoborazziApi
import com.github.takahirom.roborazzi.captureScreenRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.long
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import com.bibley.core.ui.nav.Routes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * The reader driven the way a person uses it: bottom tabs, version picker (every web version), verse sheet,
 * highlights and bookmarks written in the web's JSON, compare, search. Light + dark screenshots of each sheet.
 */
@OptIn(ExperimentalRoborazziApi::class, ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ReaderInteractionTest {
    @get:Rule val compose = createComposeRule()

    /** What the web app leaves in localStorage, including fields native code doesn't know. */
    private fun webKv() = InMemoryKvStore(mapOf(
        WebKeys.LAST_POSITION to """{"bookIdx":42,"chapter":3,"version":"kjv","t":1}""",
        WebKeys.VERSION_A to "kjv",
        WebKeys.VERSION_B to "bsb",
        WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","text":"For God so loved","ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"bookName":"John","added":5,"note":"web-only field"},"x-web-meta":{"v":2}}""",
        WebKeys.BOOKMARKS to """[{"bookIdx":0,"chapter":1,"bookName":"Genesis","added":7,"label":"web-only field"}]""",
    ))

    private lateinit var kv: InMemoryKvStore
    private lateinit var rc: ReaderController
    private val nav = RecordingNav()

    private fun open(look: BibleyLook) {
        kv = webKv()
        rc = testController(CoroutineScope(SupervisorJob() + Dispatchers.Main), kv)
        compose.setContent {
            BibleyTheme(look) {
                Column(Modifier.fillMaxSize()) {
                    Box(Modifier.weight(1f)) { ReaderScreen(rc, nav) }
                    BibleyBottomBar(selected = null, onSelect = { nav.open(it) })
                }
            }
        }
        rc.start()
        compose.await(20_000) { rc.paneA is Pane.Ready }
        compose.waitForIdle()
    }

    private fun shot(name: String, look: BibleyLook) {
        compose.waitForIdle()
        captureScreenRoboImage(File(repoRoot, "android/build/shots/reader-$name-${look.name.lowercase()}.png").path)
    }

    private fun json(key: String) = runBlocking { kv.get(key) }?.let { BibleyJson.parseToJsonElement(it) }

    // ---------- bottom tabs ----------

    @Test fun everyBottomTabOpensItsRoute() {
        open(BibleyLook.LIGHT)
        BibleyTabs.forEach { compose.onNodeWithText(it.label).performClick() }
        assertEquals(BibleyTabs.map { it.route }, nav.opened)
    }

    // ---------- version picker ----------

    private fun versionPicker(look: BibleyLook) {
        open(look)
        assertEquals(151, rc.catalog.all.size)
        assertEquals(151, rc.catalog.all.map { it.id }.toSet().size)
        compose.onNodeWithText("KJV").performClick()
        compose.onNodeWithText("Search 151 versions or languages").assertExists()
        shot("versions", look)
        // Every version is in the list: scroll to the last one of the last group.
        val last = rc.catalog.groups.last().versions.last().label
        compose.onNodeWithTag("versionList").performScrollToNode(hasText(last))
        compose.onNodeWithText(last).assertExists()
        // Filter and pick: the choice is saved where the web keeps it.
        compose.onNode(hasSetTextAction()).performTextInput("Berean")
        compose.onNodeWithText("BSB \u2014 Berean Standard Bible (modern)").performClick()
        compose.await(20_000) { (rc.paneA as? Pane.Ready)?.chapter?.version == "bsb" }
        compose.await(5_000) { runBlocking { kv.get(WebKeys.VERSION_A) } == "bsb" }
        compose.await(5_000) { json(WebKeys.LAST_POSITION)?.jsonObject?.get("version")?.jsonPrimitive?.content == "bsb" }
    }

    @Test fun versionPickerLight() = versionPicker(BibleyLook.LIGHT)
    @Test fun versionPickerDark() = versionPicker(BibleyLook.DARK)

    // ---------- verse sheet + highlights ----------

    private fun verseSheet(look: BibleyLook) {
        open(look)
        compose.onNode(hasText("For God so loved", substring = true)).performClick()
        compose.await(5_000) { rc.selected != null }
        compose.runOnIdle { rc.selected = 18 }
        compose.onNodeWithText("John 3:18 \u00b7", substring = true).assertExists()
        shot("verse-sheet", look)

        compose.onNodeWithContentDescription("Green highlight").performClick()
        compose.await(5_000) { json(WebKeys.HIGHLIGHTS)?.jsonObject?.containsKey("John-3-18") == true }
        val all = json(WebKeys.HIGHLIGHTS)!!.jsonObject
        val h = all["John-3-18"]!!.jsonObject
        assertEquals("green", h["color"]!!.jsonPrimitive.content)
        assertEquals("John 3:18", h["ref"]!!.jsonPrimitive.content)
        assertEquals(42, h["bookIdx"]!!.jsonPrimitive.int)
        assertEquals(3, h["chapter"]!!.jsonPrimitive.int)
        assertEquals(18, h["verseNum"]!!.jsonPrimitive.int)
        assertEquals("John", h["bookName"]!!.jsonPrimitive.content)
        assertEquals(0L, h["added"]!!.jsonPrimitive.long)
        assertTrue(h["text"]!!.jsonPrimitive.content.startsWith("He that believeth on him"))
        // What the web wrote survives the native write.
        assertEquals("web-only field", all["John-3-16"]!!.jsonObject["note"]!!.jsonPrimitive.content)
        assertEquals(JsonObject(mapOf("v" to JsonPrimitive(2))), all["x-web-meta"])
        shot("verse-highlighted", look)

        compose.onNodeWithContentDescription("Remove highlight").performClick()
        compose.await(5_000) { json(WebKeys.HIGHLIGHTS)?.jsonObject?.containsKey("John-3-18") == false }
        assertNotNull(json(WebKeys.HIGHLIGHTS)!!.jsonObject["John-3-16"])

        // The website's buttons, in its order.
        listOf("Bookmark", "Copy", "Share", "Image", "Memorize", "Explain", "Study", "Notebook", "Friends", "Fellowship", "Cross-refs", "Fathers", "Commentary",
            "Original", "Places").forEach { compose.onNode(hasText(it) and hasAnyAncestor(hasTestTag("versePanel"))).assertIsDisplayed() }
        compose.onNode(hasText("Bookmark") and hasAnyAncestor(hasTestTag("versePanel"))).performClick()
        compose.await(5_000) { json(WebKeys.VERSE_BOOKMARKS)?.jsonObject?.containsKey("John-3-18") == true }
        val saved = json(WebKeys.VERSE_BOOKMARKS)!!.jsonObject["John-3-18"]!!.jsonObject
        assertEquals("John 3:18", saved["ref"]!!.jsonPrimitive.content)
        assertEquals("kjv", saved["version"]!!.jsonPrimitive.content)
        compose.await(5_000) { compose.onAllNodesWithText("Saved").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Saved").performClick()
        compose.await(5_000) { json(WebKeys.VERSE_BOOKMARKS)?.jsonObject?.containsKey("John-3-18") == false }

        // A button Bibley has no screen for presses the same button on the web's panel.
        compose.onNodeWithText("Explain").performClick()
        compose.waitForIdle()
        assertTrue(nav.scripts.single().contains("goTo(42,3,18)") && nav.scripts.single().contains("data-a=\"ai\""))
        assertNull(rc.selected)
        compose.runOnIdle { rc.selected = 18 }
        compose.onNodeWithText("Cross-refs").performClick()
        assertEquals(Routes.AI_STUDY, nav.opened.last())
        assertNull(rc.selected)
    }

    @Test fun verseSheetLight() = verseSheet(BibleyLook.LIGHT)
    @Test fun verseSheetDark() = verseSheet(BibleyLook.DARK)

    // ---------- bookmarks ----------

    @Test fun bookmarkRoundTripsInWebFormat() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Bookmark this chapter").performClick()
        compose.await(5_000) { (json(WebKeys.BOOKMARKS) as JsonArray).size == 2 }
        val arr = json(WebKeys.BOOKMARKS) as JsonArray
        assertEquals("web-only field", arr[0].jsonObject["label"]!!.jsonPrimitive.content)
        val b = arr[1].jsonObject
        assertEquals(42, b["bookIdx"]!!.jsonPrimitive.int)
        assertEquals(3, b["chapter"]!!.jsonPrimitive.int)
        assertEquals("John", b["bookName"]!!.jsonPrimitive.content)
        compose.onNodeWithContentDescription("Remove chapter bookmark").performClick()
        compose.await(5_000) { (json(WebKeys.BOOKMARKS) as JsonArray).size == 1 }
        compose.onNodeWithContentDescription("Bookmark this chapter").assertExists()
    }

    // ---------- compare ----------

    private fun compare(look: BibleyLook) {
        open(look)
        compose.onNodeWithContentDescription("More options").performClick()
        compose.onNodeWithContentDescription("Compare translations").performClick()
        compose.await(20_000) { rc.compare && rc.paneB is Pane.Ready }
        assertEquals("bsb", (rc.paneB as Pane.Ready).chapter.version)
        assertEquals("kjv", (rc.paneA as Pane.Ready).chapter.version)
        shot("compare", look)
        compose.onNodeWithContentDescription("Compare translations").performClick()
        compose.waitForIdle()
        assertFalse(rc.compare)
    }

    @Test fun compareLight() = compare(BibleyLook.LIGHT)
    @Test fun compareDark() = compare(BibleyLook.DARK)

    // ---------- search ----------

    private fun search(look: BibleyLook) {
        open(look)
        compose.onNodeWithContentDescription("Search verses").performClick()
        compose.onNode(hasSetTextAction()).performTextInput("loved world")
        compose.onNode(hasSetTextAction()).performImeAction()
        compose.await(60_000) { !rc.searching && rc.searchResults != null }
        val hits = rc.searchResults!!
        assertTrue(hits.any { it.bookIdx == 42 && it.chapter == 3 && it.verse == 16 })
        shot("search", look)
        compose.onAllNodesWithText("John 3:16")[0].performClick()
        compose.waitForIdle()
        assertEquals(42, rc.bookIdx); assertEquals(3, rc.chapter)
    }

    @Test fun searchLight() = search(BibleyLook.LIGHT)
    @Test fun searchDark() = search(BibleyLook.DARK)

    // ---------- the web moves the reader ----------

    @Test fun followsAJumpMadeInTheWeb() {
        open(BibleyLook.LIGHT)
        runBlocking { kv.put(WebKeys.LAST_POSITION, """{"bookIdx":18,"chapter":23,"version":"kjv","t":9}""") }
        val p = runBlocking { com.bibley.core.model.store.ReadingPositionRepository(kv).get() }
        compose.runOnIdle { rc.follow(p) }
        compose.await(20_000) { (rc.paneA as? Pane.Ready)?.chapter?.let { it.bookIdx == 18 && it.chapter == 23 } == true }
        // Following doesn't write the position back (no echo to the web).
        assertEquals(9L, json(WebKeys.LAST_POSITION)!!.jsonObject["t"]!!.jsonPrimitive.long)
    }
}
