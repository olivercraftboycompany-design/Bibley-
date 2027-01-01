package com.bibley.feature.ai

import androidx.compose.runtime.Composable
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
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

/** Round 2 screens at phone width (411 dp), light and dark: call, On-device models, study tools, deep study, writing helper. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
@ConscryptMode(ConscryptMode.Mode.OFF)
class Round2ScreensTest {
    @get:Rule val compose = createComposeRule()

    private fun shot(name: String) {
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File("build/test-results/roborazzi/$name.png").path)
    }

    private fun show(look: BibleyLook, content: @Composable () -> Unit) = compose.setContent { BibleyTheme(look) { content() } }

    private class SilentIn : VoiceIn {
        override fun available() = true
        override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) {}
        override fun stop() {}
        override fun cancel() {}
    }
    private class SilentOut : VoiceOut { override fun speak(chunks: List<String>, onDone: () -> Unit) {}; override fun stop() {} }

    private val app = object : CallApp {
        override suspend fun position() = Triple(18, 23, "kjv")
        override suspend fun verses(version: String, b: Int, c: Int) = listOf(1 to "The LORD is my shepherd; I shall not want.")
        override fun openChapter(b: Int, c: Int, v: Int) {}
        override fun runWeb(script: String) {}
        override fun openWeb(script: String) {}
        override fun back() {}
        override suspend fun setHighlight(b: Int, c: Int, v: Int, color: String?, text: String) {}
        override suspend fun memoryBlock() = ""
        override fun saveCall(logJson: String, started: Long) {}
    }

    private fun call(): CallController {
        val c = CallController(CoroutineScope(SupervisorJob() + Dispatchers.Main), SilentIn(), SilentOut(),
            { _, _, _ -> "Yeah, Psalm 23 is a song of trust. David pictures God as a shepherd who guides and protects, so you're never alone. What part speaks to you?" }, app)
        c.open()
        c.afterHeard("What is Psalm 23 about?")
        return c
    }

    private fun callShot(look: BibleyLook, name: String) {
        val c = call()
        show(look) { CallScreen(c, onMinimize = {}, onEnded = {}, animate = false) }
        compose.await(5_000) { c.captions.size >= 2 }
        shot(name)
    }

    @Test fun callLight() = callShot(BibleyLook.LIGHT, "ai2-call-light")
    @Test fun callDark() = callShot(BibleyLook.DARK, "ai2-call-dark")

    @Test fun muteAndHangUp() {
        val c = call()
        var ended = false
        show(BibleyLook.LIGHT) { CallScreen(c, onMinimize = {}, onEnded = { ended = true }, animate = false) }
        compose.onNodeWithTag("call-mute").performClick()
        compose.await(2_000) { c.muted }
        compose.onNodeWithText("Unmute").assertExists()
        compose.onNodeWithTag("call-end").performClick()
        compose.await(3_000) { ended }
        assertEquals("ended", c.state)
    }

    private fun models(look: BibleyLook, name: String) {
        val engine = FakeOnDevice(ready = setOf("gemma3-1b"))
        val kv = kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma","model":"gemma3-1b"}""")
        show(look) { ModelsScreen(engine, OnDeviceConfig(kv), onPhoneModels = {}, onBack = {}) }
        compose.await(3_000) { runCatching { compose.onNodeWithText("\u2713 In use").assertExists() }.isSuccess }
        shot(name)
    }

    @Test fun modelsLight() = models(BibleyLook.LIGHT, "ai2-models-light")
    @Test fun modelsDark() = models(BibleyLook.DARK, "ai2-models-dark")

    @Test fun downloadStartsNatively() {
        val engine = FakeOnDevice()
        val kv = kvOf()
        show(BibleyLook.LIGHT) { ModelsScreen(engine, OnDeviceConfig(kv), onPhoneModels = null, onBack = {}) }
        compose.onNodeWithTag("dl-gemma3-270m").performClick()
        compose.await(2_000) { engine.downloads.isNotEmpty() }
        assertEquals("gemma3-270m" to false, engine.downloads.single())
    }

    private fun host(opened: MutableList<Triple<Int, Int, Int>> = mutableListOf()) = StudyHost(StudyData(JsonFiles(TestFiles.files)), StudyPrefs(kvOf()),
        verseText = { _, b, c, v -> "Preview of ${refOf(b, c, v)}." }, openRef = { b, c, v -> opened += Triple(b, c, v) }, openFather = {}, openInKjv = {})

    private fun study(look: BibleyLook, tool: StudyTool, name: String, ready: () -> Boolean) {
        show(look) { StudyToolsScreen(tool, StudyVerse(42, 3, 16), host(), onBack = {}) }
        compose.await(8_000) { ready() }
        shot(name)
    }

    private fun has(tag: String) = runCatching { compose.onAllNodesWithTag(tag).fetchSemanticsNodes().isNotEmpty() }.getOrDefault(false)

    @Test fun xrefLight() = study(BibleyLook.LIGHT, StudyTool.XREF, "ai2-study-xref-light") { has("ref-row") }
    @Test fun xrefDark() = study(BibleyLook.DARK, StudyTool.XREF, "ai2-study-xref-dark") { has("ref-row") }
    @Test fun commentaryLight() = study(BibleyLook.LIGHT, StudyTool.COMMENTARY, "ai2-study-commentary-light") { has("comm-section") }
    @Test fun fathersDark() = study(BibleyLook.DARK, StudyTool.FATHERS, "ai2-study-fathers-dark") { has("father-cite") }

    @Test fun wordStudyTapShowsTheCard() {
        show(BibleyLook.LIGHT) { StudyToolsScreen(StudyTool.WORDS, StudyVerse(42, 3, 16), host(), onBack = {}) }
        compose.await(8_000) { has("word") }
        compose.onAllNodesWithTag("word")[0].performClick()
        compose.await(8_000) { has("word-card") }
        compose.onNodeWithText("G2316").assertExists()
        shot("ai2-study-words-light")
    }

    @Test fun tappingACrossReferenceOpensIt() {
        val opened = mutableListOf<Triple<Int, Int, Int>>()
        show(BibleyLook.LIGHT) { StudyToolsScreen(StudyTool.XREF, StudyVerse(42, 3, 16), host(opened), onBack = {}) }
        compose.await(8_000) { has("ref-row") }
        compose.onAllNodesWithTag("ref-row")[0].performClick()
        assertEquals(Triple(44, 5, 8), opened.single())
    }

    private fun deep(look: BibleyLook, name: String) {
        show(look) { DeepStudyScreen("grkmss", 42, 3, JsonFiles(TestFiles.files), host(), onBack = {}) }
        compose.await(8_000) { has("mss-word") }
        compose.onAllNodesWithTag("mss-word")[4].performClick()
        compose.await(8_000) { has("word-card") }
        shot(name)
    }

    @Test fun deepStudyLight() = deep(BibleyLook.LIGHT, "ai2-deep-light")
    @Test fun deepStudyDark() = deep(BibleyLook.DARK, "ai2-deep-dark")

    private val feedback = "OVERALL: A heartfelt note about trusting God when plans fall apart; the honesty is its strength.\n" +
        "UNCLEAR:\n- \"it all works out\" could sound like a promise of an easy life\nSUGGESTIONS:\n- Name the promise you lean on.\n- Close with a short prayer.\n" +
        "SCRIPTURE:\n- Romans 8:28 | supports | God works all things for the good of those who love him.\n"

    private fun writeHost() = WriteHost(
        ai = TextAi(CloudAi(FakeHttp { _, body -> 200 to if (body.contains("proverb")) sse("<proverb>\nThe one who trusts is a tree by water;\nits leaves stay green in the dry year.\n</proverb>") else sse(feedback) }), AiConfig(kvOf())),
        prefs = WritePrefs(kvOf()), kjv = { r -> if (r.b == 44) "And we know that all things work together for good to them that love God." else null },
        search = { w -> if (w == "trust") listOf(WRef(19, 3, 5, 5, "Trust in the LORD with all thine heart.")) else emptyList() },
        readerVersion = { "kjv" }, textIn = { _, r -> r.text }, openRef = {},
    )

    private val note = "When my plans fell apart this year I learned to trust God more. I used to think it all works out if you pray enough, but trust is deeper than that."

    private fun write(look: BibleyLook, mode: WriteMode, name: String, tag: String) {
        show(look) { WriteHelpScreen(mode, note, "Trust", false, "notes", writeHost(), onBack = {}) }
        compose.await(8_000) { has(tag) }
        shot(name)
    }

    @Test fun feedbackLight() = write(BibleyLook.LIGHT, WriteMode.FEEDBACK, "ai2-write-feedback-light", "fb-overall")
    @Test fun feedbackDark() = write(BibleyLook.DARK, WriteMode.FEEDBACK, "ai2-write-feedback-dark", "fb-overall")
    @Test fun proverbLight() = write(BibleyLook.LIGHT, WriteMode.PROVERB, "ai2-write-proverb-light", "proverb")

    @Test fun chatHasTheCallButton() {
        var called = 0
        val c = ChatController(CoroutineScope(SupervisorJob() + Dispatchers.Main), MemoryChatStore(), AiConfig(kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}""")),
            CloudAi(FakeHttp { _, _ -> 500 to emptyList() }), null, { ReadingContext(null, null) }, RecordingEffects(),
            onDevice = FakeOnDevice(ready = setOf("gemma3-1b")), onDeviceConfig = OnDeviceConfig(kvOf(AiKeys.CHAT_MODE to """{"model":"gemma3-1b"}""")), bibley3 = Bibley3(TestFiles.b3))
        show(BibleyLook.DARK) { AiScreen(c, onBack = {}, onModels = {}, onCall = { called++ }) }
        c.start()
        compose.await(5_000) { c.ready }
        compose.waitForIdle()
        compose.onNodeWithText("Bibley Small \u2014 on this phone").assertExists()
        shot("ai2-chat-ondevice-dark")
        compose.onNodeWithTag("ai-call").performClick()
        assertTrue(called == 1)
    }
}
