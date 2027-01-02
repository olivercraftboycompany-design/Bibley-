package com.bibley.feature.ai

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.ConscryptMode
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** The final native pass at phone width (411 dp), light and dark: Bibley 3.0's answers in the chat, Insert into note. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
@ConscryptMode(ConscryptMode.Mode.OFF)
class Round3ScreensTest {
    @get:Rule val compose = createComposeRule()

    private fun shot(name: String) {
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File("build/test-results/roborazzi/$name.png").path)
    }

    private fun show(look: BibleyLook, content: @Composable () -> Unit) = compose.setContent { BibleyTheme(look) { content() } }

    private fun bibley3Chat(look: BibleyLook, name: String, vararg qs: String) {
        val store = MemoryChatStore()
        val c = ChatController(CoroutineScope(SupervisorJob() + Dispatchers.Main), store, AiConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}""")),
            CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), null, { ReadingContext(null, null) }, RecordingEffects(),
            onDevice = FakeOnDevice(), onDeviceConfig = OnDeviceConfig(kvOf()), bibley3 = Bibley3(Round3Files.data))
        show(look) { AiScreen(c, onBack = {}, onModels = {}, onCall = {}) }
        c.start()
        compose.await(5_000) { c.ready }
        var n = 0
        for (q in qs) {
            c.send(q); n += 2
            compose.await(20_000) { !c.busy && c.messages.count { it.saved } >= n }
        }
        shot(name)
    }

    @Test fun peopleLight() = bibley3Chat(BibleyLook.LIGHT, "ai3-b3-people-light", "Who was Ruth?", "yes")
    @Test fun peopleDark() = bibley3Chat(BibleyLook.DARK, "ai3-b3-people-dark", "Who was Ruth?", "yes")
    @Test fun wordsLight() = bibley3Chat(BibleyLook.LIGHT, "ai3-b3-words-light", "what is the greek word for loved in John 3:16")
    @Test fun wordsDark() = bibley3Chat(BibleyLook.DARK, "ai3-b3-words-dark", "define grace")
    @Test fun readingOnDark() = bibley3Chat(BibleyLook.DARK, "ai3-b3-reading-dark", "Psalm 23:1", "next verse", "explain it")

    private val feedback = "OVERALL: A heartfelt note about trusting God when plans fall apart; the honesty is its strength.\n" +
        "UNCLEAR:\n- \"it all works out\" could sound like a promise of an easy life\nSUGGESTIONS:\n- Name the promise you lean on.\n- Close with a short prayer.\n" +
        "SCRIPTURE:\n- Romans 8:28 | supports | God works all things for the good of those who love him.\n"

    private fun writeHost(inserted: MutableList<String>) = WriteHost(
        ai = TextAi(CloudAi(FakeHttp { _, body -> 200 to if (body.contains("proverb")) sse("<proverb>\nThe one who trusts is a tree by water;\nits leaves stay green in the dry year.\n</proverb>") else sse(feedback) }), AiConfig(kvOf())),
        prefs = WritePrefs(kvOf()), kjv = { r -> if (r.b == 44) "And we know that all things work together for good to them that love God." else null },
        search = { w -> if (w == "trust") listOf(WRef(19, 3, 5, 5, "Trust in the LORD with all thine heart.")) else emptyList() },
        readerVersion = { "kjv" }, textIn = { _, r -> r.text }, openRef = {}, onInsert = { inserted += it },
    )

    private val note = "When my plans fell apart this year I learned to trust God more. I used to think it all works out if you pray enough, but trust is deeper than that."
    private fun has(tag: String) = runCatching { compose.onAllNodesWithTag(tag).fetchSemanticsNodes().isNotEmpty() }.getOrDefault(false)

    private fun insert(look: BibleyLook, name: String): List<String> {
        val inserted = mutableListOf<String>()
        show(look) { WriteHelpScreen(WriteMode.FEEDBACK, note, "Trust", false, "notes", writeHost(inserted), onBack = {}) }
        compose.await(8_000) { has("fb-overall") }
        shot(name)
        compose.onAllNodesWithText("Insert")[0].performClick()
        return inserted
    }

    @Test fun insertLight() { val got = insert(BibleyLook.LIGHT, "ai3-write-insert-light"); assertEquals(listOf("> [!NOTE] Suggestion: Name the promise you lean on."), got) }
    @Test fun insertDark() { assertTrue(insert(BibleyLook.DARK, "ai3-write-insert-dark").single().startsWith("> [!NOTE] Suggestion:")) }

    @Test fun proverbInsertIntoNote() {
        val inserted = mutableListOf<String>()
        show(BibleyLook.DARK) { WriteHelpScreen(WriteMode.PROVERB, note, "Trust", false, "notes", writeHost(inserted), onBack = {}) }
        compose.await(8_000) { has("proverb") }
        shot("ai3-write-proverb-insert-dark")
        compose.onAllNodesWithText("Insert into note")[0].performClick()
        assertTrue(inserted.single().contains("The one who trusts is a tree by water"))
    }
}
