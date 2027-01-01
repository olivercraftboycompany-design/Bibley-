package com.bibley.feature.ai

import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ChatControllerTest {
    private val reading: suspend () -> ReadingContext = { ReadingContext("John 3", "kjv") }

    private fun TestScope.controller(store: ChatStore, kv: com.bibley.core.model.store.InMemoryKvStore, http: AiHttp, phone: PhoneEngine? = null, fx: RecordingEffects = RecordingEffects()) =
        ChatController(this, store, AiConfig(kv), CloudAi(http), phone, reading, fx, clock = { 1_700_000_000_000L })

    @Test fun firstOpenMakesStudyChatLikeTheWeb() = runTest {
        val store = MemoryChatStore()
        val c = controller(store, kvOf(), FakeHttp { _, _ -> 500 to emptyList() })
        c.start(); advanceUntilIdle()
        assertEquals(listOf(ChatStore.DEFAULT_TITLE), store.list().map { it.title })
        assertEquals("Bibley Pro \u2014 Bibley API", c.badge)
    }

    @Test fun bibleyCloudAnswerIsSavedAsWebHtmlWithNoteAndChips() = runTest {
        val store = MemoryChatStore()
        val http = FakeHttp { _, _ -> 200 to listOf("""{"ok":true,"text":"{\"reply\":\"He loves you.\",\"scripture\":[\"John 3:16\"],\"interpretation\":\"\",\"life\":\"\"}","suggest":["What is eternal life?"],"limit":100,"remaining":99,"model":"Bibley Cloud 4.0"}""") }
        val c = controller(store, kvOf(AiKeys.ACCOUNT to SIGNED_IN), http)
        c.start(); advanceUntilIdle()
        assertEquals("Bibley Cloud 4.0 \u2014 Bibley's server", c.badge)
        c.send("Does God love me?"); advanceUntilIdle()
        val convo = store.list().single()
        assertEquals("the first question names the chat", "Does God love me?", convo.title)
        val saved = store.messages(convo.id)
        assertEquals(listOf("user", "ai"), saved.map { it.role })
        assertTrue(saved[1].text, saved[1].text.startsWith("He loves you.<br><br>Scripture: <button type=\"button\" class=\"vref\" data-ref=\"John 3:16\""))
        assertTrue(saved[1].text.contains("<div class=\"ai-engine-note\">Bibley Cloud 4.0 \u00b7 99 of 100 left today</div>"))
        assertTrue(saved[1].text.contains("class=\"b3-chip\" data-q=\"What is eternal life?\""))
        assertEquals(listOf("What is eternal life?"), c.messages.last().content.chips)
        assertTrue(http.calls[0].second.contains(""""context":"The reader has John 3 (KJV) open.""""))
        assertEquals(false, c.busy)
    }

    @Test fun capFallsBackToBibleyApiStreamAndPausesCloud() = runTest {
        val store = MemoryChatStore()
        val kv = kvOf(AiKeys.ACCOUNT to SIGNED_IN)
        val live = mutableListOf<String?>()
        val http = FakeHttp { url, _ ->
            if (url.endsWith("/api/ai/chat")) 429 to listOf("""{"ok":false,"code":"cap","fallback":"local","limit":100,"reset_at":4102444800000}""")
            else 200 to sse("Grace ", "is God's gift (Ephesians 2:8).")
        }
        val c = controller(store, kv, http)
        c.start(); advanceUntilIdle()
        c.send("What is grace?"); advanceUntilIdle()
        live += c.live
        val ai = store.messages(store.list().single().id).last()
        assertTrue(ai.text, ai.text.startsWith("Grace is God&#39;s gift (<button type=\"button\" class=\"vref\" data-ref=\"Ephesians 2:8\""))
        assertTrue(ai.text.contains("Bibley Pro \u00b7 Bibley API"))
        assertTrue(ai.text, ai.text.contains("You&#39;ve used today&#39;s 100 Bibley Cloud replies."))
        assertTrue(kv.get(AiKeys.CLOUD_PAUSE)!!.contains("\"code\":\"cap\""))
        assertEquals("Bibley Pro \u2014 Bibley API", c.badge)
    }

    @Test fun failuresOfferRetryAndAreNotSaved() = runTest {
        val store = MemoryChatStore()
        val c = controller(store, kvOf(), FakeHttp { _, _ -> 503 to listOf("") })
        c.start(); advanceUntilIdle()
        c.send("Who was Moses?"); advanceUntilIdle()
        assertEquals(listOf("user"), store.messages(store.list().single().id).map { it.role })
        val err = c.messages.last()
        assertEquals(false, err.saved)
        assertTrue(err.actions.any { it is MsgAction.Retry && it.q == "Who was Moses?" })
    }

    @Test fun phoneModeStreamsOnThePhoneAndMarksTheChatPrivate() = runTest {
        val store = MemoryChatStore()
        val kv = kvOf(AiKeys.CHAT_MODE to """{"mode":"phone"}""")
        val phone = FakePhone()
        val c = controller(store, kv, FakeHttp { _, _ -> fail(); 500 to emptyList() }, phone)
        c.start(); advanceUntilIdle()
        assertEquals(ChatMode.PHONE, c.mode)
        assertEquals("Bibley Medium \u2014 on this phone", c.badge)
        c.send("What is grace?"); advanceUntilIdle()
        val id = store.list().single().id
        val ai = store.messages(id).last()
        assertTrue(ai.text, ai.text.startsWith("Grace is God&#39;s gift (<button"))
        assertTrue(ai.text.contains("Bibley Medium \u00b7 on this phone (CPU) \u00b7 7.5 tokens/s \u00b7 nothing was sent to a server"))
        assertTrue(phone.requests.single().contains("Question: What is grace?"))
        assertEquals("[\"$id\"]", kv.get(AiKeys.PRIVATE_CONVOS))
    }

    @Test fun phoneWithoutModelsOpensTheManager() = runTest {
        val phone = FakePhone(models = emptyList())
        val fx = RecordingEffects()
        val c = controller(MemoryChatStore(), kvOf(AiKeys.CHAT_MODE to """{"mode":"phone"}"""), FakeHttp { _, _ -> 500 to emptyList() }, phone, fx)
        c.start(); advanceUntilIdle()
        c.send("Hi"); advanceUntilIdle()
        assertEquals(1, fx.phoneManager)
        assertTrue(c.messages.last().actions.contains(MsgAction.PhoneModels))
    }

    @Test fun onDeviceQuestionsGoToTheWebChatInTheSameConversation() = runTest {
        val store = MemoryChatStore(); val fx = RecordingEffects()
        val c = controller(store, kvOf(AiKeys.CHAT_MODE to """{"mode":"gemma"}"""), FakeHttp { _, _ -> fail(); 500 to emptyList() }, null, fx)
        c.start(); advanceUntilIdle()
        c.send("Who wrote Hebrews?"); advanceUntilIdle()
        assertEquals(listOf("Who wrote Hebrews?" to c.activeId), fx.web)
        assertTrue("the web chat saves it, not native", store.messages(c.activeId!!).isEmpty())
    }

    @Test fun openCommandsAndCrisisAreHandledLikeTheWeb() = runTest {
        val store = MemoryChatStore(); val fx = RecordingEffects()
        val c = controller(store, kvOf(), FakeHttp { _, _ -> fail(); 500 to emptyList() }, null, fx)
        c.start(); advanceUntilIdle()
        c.send("open Romans 8:28"); advanceUntilIdle()
        assertEquals(VerseRef(44, 8, 28, 28), fx.refs.single())
        assertEquals("Opened Romans 8:28.", store.messages(c.activeId!!).last().text)
        c.send("I want to die"); advanceUntilIdle()
        assertTrue(store.messages(c.activeId!!).last().text.contains("988"))
    }

    @Test fun conversationsNewRenameDelete() = runTest {
        val store = MemoryChatStore()
        val c = controller(store, kvOf(), FakeHttp { _, _ -> 500 to emptyList() })
        c.start(); advanceUntilIdle()
        val first = c.activeId!!
        c.newChat(); advanceUntilIdle()
        assertEquals(2, c.conversations.size)
        val second = c.activeId!!
        c.rename(second, "Psalms study"); advanceUntilIdle()
        assertEquals("Psalms study", c.conversations.first { it.id == second }.title)
        c.delete(second); advanceUntilIdle()
        assertEquals(first, c.activeId)
        c.delete(first); advanceUntilIdle()
        assertEquals("deleting the last chat leaves a fresh one", listOf(ChatStore.DEFAULT_TITLE), c.conversations.map { it.title })
    }

    @Test fun pageNotReadyStillLetsYouChatWithoutSaving() = runTest {
        val broken = object : ChatStore {
            override suspend fun list(): List<Conversation> = throw IllegalStateException("Bibley's page is not ready")
            override suspend fun create(title: String) = throw IllegalStateException()
            override suspend fun rename(id: String, title: String) = throw IllegalStateException()
            override suspend fun delete(id: String) = throw IllegalStateException()
            override suspend fun messages(convoId: String): List<StoredMessage> = throw IllegalStateException()
            override suspend fun add(convoId: String, role: String, text: String, sources: List<Source>) = throw IllegalStateException()
        }
        val c = controller(broken, kvOf(), FakeHttp { _, _ -> 200 to sse("Yes.") })
        c.start(); advanceUntilIdle()
        assertTrue(c.loadError!!.contains("won't be saved"))
        c.send("Is God good?"); advanceUntilIdle()
        assertEquals(listOf("user", "ai"), c.messages.map { it.role })
    }

    private fun fail(): Nothing = throw AssertionError("no network expected")
}
