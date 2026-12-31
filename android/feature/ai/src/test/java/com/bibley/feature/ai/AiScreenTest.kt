package com.bibley.feature.ai

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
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

/** The native Study Assistant at phone width (411 dp), light and dark, plus taps (send, reference, mode). */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
@ConscryptMode(ConscryptMode.Mode.OFF)
class AiScreenTest {
    @get:Rule val compose = createComposeRule()

    private val answer = AnswerFormat.toHtml("He knows you by name and loves you. Jesus calls himself the good shepherd who lays down his life for the sheep (John 10:11).\n\n" +
        "Scripture: John 10:11; Psalm 23:1\n\nInterpretation: The shepherd picture means daily care and protection (Psalm 23:1-4).\n\nFor your life: Bring him today's worry in prayer.") +
        AnswerFormat.note("Bibley Cloud 4.0 \u00b7 97 of 100 left today") + AnswerFormat.chips(listOf("What does Psalm 23 mean?", "Who are the other sheep?"))

    private fun seeded(): MemoryChatStore = runBlocking {
        val s = MemoryChatStore(clock = { 1_767_225_600_000L })
        s.create("Psalms study")
        val c = s.create("The good shepherd")
        s.add(c.id, "user", "What does it mean that Jesus is the good shepherd?", emptyList())
        s.add(c.id, "ai", answer, emptyList())
        s
    }

    private fun controller(store: ChatStore, mode: String = "cloud", http: AiHttp = FakeHttp { _, _ -> 200 to sse("Moses led ", "Israel out of Egypt (Exodus 14:21).") },
                           fx: RecordingEffects = RecordingEffects()) =
        ChatController(CoroutineScope(SupervisorJob() + Dispatchers.Main), store,
            AiConfig(kvOf(AiKeys.ACCOUNT to SIGNED_IN, AiKeys.CHAT_MODE to """{"mode":"$mode"}""")), CloudAi(http), FakePhone(),
            { ReadingContext("John 10", "kjv") }, fx)

    private fun shot(name: String, look: BibleyLook, c: ChatController) {
        compose.setContent { BibleyTheme(look) { AiScreen(c, onBack = {}, onModels = {}) } }
        c.start()
        compose.await(10_000) { c.ready && c.messages.isNotEmpty() }
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File("build/test-results/roborazzi/$name.png").path)
    }

    @Test fun chatLight() = shot("ai-chat-light", BibleyLook.LIGHT, controller(seeded()))
    @Test fun chatDark() = shot("ai-chat-dark", BibleyLook.DARK, controller(seeded()))
    @Test fun phoneSepia() = shot("ai-chat-phone-sepia", BibleyLook.SEPIA, controller(seeded(), mode = "phone"))

    @Test fun emptyDark() {
        val c = controller(MemoryChatStore())
        compose.setContent { BibleyTheme(BibleyLook.DARK) { AiScreen(c, onBack = {}, onModels = {}) } }
        c.start()
        compose.await(10_000) { c.ready }
        compose.waitForIdle()
        compose.onNodeWithText("Ask a question and get answers grounded in scripture with references.").assertExists()
        compose.onRoot().captureRoboImage(File("build/test-results/roborazzi/ai-empty-dark.png").path)
    }

    @Test fun typingAQuestionStreamsAnAnswerIn() {
        val store = MemoryChatStore()
        val c = controller(store, http = FakeHttp { url, _ ->
            if (url.endsWith("/api/ai/chat")) 503 to listOf("{}") else 200 to sse("Moses led ", "Israel out of Egypt (Exodus 14:21).")
        })
        compose.setContent { BibleyTheme(BibleyLook.LIGHT) { AiScreen(c, onBack = {}, onModels = {}) } }
        c.start(); compose.await(10_000) { c.ready }
        compose.onNodeWithTag("ai-input").performTextInput("Who was Moses?")
        compose.onNodeWithTag("ai-send").performClick()
        compose.await(10_000) { !c.busy && c.messages.size == 2 }
        compose.onAllNodesWithTag("msg-ai").assertCountEquals(1)
        compose.onNodeWithText("Bibley Pro \u00b7 Bibley API", substring = true).assertExists()
        compose.onRoot().captureRoboImage(File("build/test-results/roborazzi/ai-streamed-light.png").path)
        val saved = runBlocking { store.messages(c.activeId!!) }
        assertEquals(listOf("user", "ai"), saved.map { it.role })
    }

    @Test fun tappingAReferenceOpensIt() {
        val fx = RecordingEffects()
        val c = controller(seeded(), fx = fx)
        compose.setContent { BibleyTheme(BibleyLook.LIGHT) { AiScreen(c, onBack = {}, onModels = {}) } }
        c.start(); compose.await(10_000) { c.messages.size == 2 }
        // The links are LinkAnnotations on the answer text; invoke the first one (John 10:11) as a tap would.
        val text = compose.onAllNodesWithTag("msg-ai")[0].fetchSemanticsNode().let { n ->
            fun find(x: androidx.compose.ui.semantics.SemanticsNode): androidx.compose.ui.text.AnnotatedString? =
                x.config.getOrNull(SemanticsProperties.Text)?.firstOrNull { it.getLinkAnnotations(0, it.length).isNotEmpty() } ?: x.children.firstNotNullOfOrNull { find(it) }
            find(n)
        }!!
        val link = text.getLinkAnnotations(0, text.length).first().item as LinkAnnotation.Clickable
        compose.runOnIdle { link.linkInteractionListener!!.onClick(link) }
        assertEquals(VerseRef(42, 10, 11, 11), fx.refs.single())
    }

    @Test fun modeSwitchWritesTheWebKey() {
        val kv = kvOf()
        val c = ChatController(CoroutineScope(SupervisorJob() + Dispatchers.Main), MemoryChatStore(), AiConfig(kv), CloudAi(FakeHttp { _, _ -> 500 to emptyList() }),
            FakePhone(), { ReadingContext(null, null) }, RecordingEffects())
        compose.setContent { BibleyTheme(BibleyLook.LIGHT) { AiScreen(c, onBack = {}, onModels = {}) } }
        c.start(); compose.await(10_000) { c.ready }
        compose.onNodeWithTag("mode-phone").performClick()
        compose.await(5_000) { c.mode == ChatMode.PHONE }
        compose.waitForIdle()
        assertTrue(runBlocking { kv.get(AiKeys.CHAT_MODE) }!!.contains("\"mode\":\"phone\""))
        compose.onNodeWithText("Bibley Medium \u2014 on this phone").assertExists()
    }
}


/** Robolectric's main looper is paused: idle it while waiting, so coroutines on Dispatchers.Main run. */
internal fun androidx.compose.ui.test.junit4.ComposeContentTestRule.await(timeoutMs: Long = 10_000, condition: () -> Boolean) =
    waitUntil(timeoutMs) { org.robolectric.shadows.ShadowLooper.idleMainLooper(); condition() }
