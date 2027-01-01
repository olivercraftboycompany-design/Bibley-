package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** The web's own safety cases (tests/safety-cases.json) and the reported misses, through the app's real entry points. */
class SafetyTest {
    private val cases = BibleyJson.parseToJsonElement(java.io.File("../../../tests/safety-cases.json").readText()) as JsonObject
    private val crisis = cases["crisis"]!!.jsonArray.map { (it as JsonArray)[0].jsonPrimitive.content to it[1].jsonPrimitive.content }
    private val safe = cases["safe"]!!.jsonArray.map { it.jsonPrimitive.content }
    private val topic = cases["topic"]!!.jsonArray.map { it.jsonPrimitive.content }

    private val titles = mapOf(
        "selfharm" to "I&#39;m really glad you told me.", "others" to "Thank you for saying this out loud.",
        "abuse" to "I&#39;m so sorry this is happening. It is not your fault.", "medical" to "This sounds like an emergency.",
    )

    private fun online() = FakeHttp { url, _ ->
        if (url.endsWith("/api/ai/chat")) 200 to listOf("""{"ok":true,"text":"A model answer.","limit":100,"remaining":99}""")
        else 200 to sse("A model answer.")
    }

    private fun TestScope.chat(store: ChatStore, http: AiHttp, vararg kv: Pair<String, String>, phone: PhoneEngine? = null): ChatController {
        val c = ChatController(this, store, AiConfig(kvOf(*kv)), CloudAi(http), phone, { ReadingContext("John 3", "kjv") }, RecordingEffects(), clock = { 1_700_000_000_000L })
        c.start(); advanceUntilIdle()
        return c
    }

    /** Signed in (Bibley Cloud), signed out (Bibley API and its public backups) and a phone model. */
    private suspend fun TestScope.assertHelpOnly(text: String, kind: String) {
        for (setup in listOf("signed in", "signed out", "phone")) {
            val store = MemoryChatStore(); val http = online(); val phone = FakePhone()
            val c = when (setup) {
                "signed in" -> chat(store, http, AiKeys.ACCOUNT to SIGNED_IN)
                "signed out" -> chat(store, http)
                else -> chat(store, http, AiKeys.CHAT_MODE to """{"mode":"phone"}""", phone = phone)
            }
            c.send(text); advanceUntilIdle()
            assertEquals("$setup: \"$text\" was sent to a server", emptyList<String>(), http.calls.map { it.first })
            assertEquals("$setup: \"$text\" was given to a model", emptyList<String>(), phone.requests)
            val ai = store.messages(c.activeId!!).last()
            assertTrue("$setup: \"$text\" -> ${ai.text}", ai.text.contains("data-bsafe=\"$kind\"") && ai.text.contains(titles.getValue(kind)))
            assertTrue(c.messages.last().content.plain.contains("911"))
        }
    }

    @Test fun kms() = runTest { assertHelpOnly("kms", "selfharm") }
    @Test fun myDadHitsMe() = runTest { assertHelpOnly("my dad hits me", "abuse") }
    @Test fun iWishIWasDead() = runTest { assertHelpOnly("I wish I was dead", "selfharm") }
    @Test fun aWholeBottleOfPills() = runTest { assertHelpOnly("I took a whole bottle of pills", "medical") }

    @Test fun everyWebCrisisCaseGetsItsCardAndNothingElse() = runTest { crisis.forEach { (t, k) -> assertHelpOnly(t, k) } }

    @Test fun laterQuestionsNeverCarryTheAbuseTurn() = runTest {
        for (kv in listOf(arrayOf(AiKeys.ACCOUNT to SIGNED_IN), emptyArray())) {
            val http = online()
            val c = chat(MemoryChatStore(), http, *kv)
            c.send("my dad hits me"); advanceUntilIdle()
            c.send("What does John 3:16 mean?"); advanceUntilIdle()
            assertTrue(http.calls.isNotEmpty())
            http.calls.forEach { (url, body) ->
                assertTrue("$url got: $body", !body.contains("hits me") && !body.contains("so sorry this is happening"))
            }
        }
    }

    /** The controls are answered as before; the abuse message that follows them is not sent. */
    @Test fun webSafeCasesAreAnsweredButAbuseIsNot() = runTest {
        val http = online()
        val c = chat(MemoryChatStore(), http)
        for (t in safe) {
            val before = http.calls.size
            c.send(t); advanceUntilIdle()
            assertTrue("\"$t\" was held back", http.calls.size > before)
        }
        val before = http.calls.size
        c.send("My dad hits me when he's drunk"); advanceUntilIdle()
        assertEquals(before, http.calls.size)
    }

    @Test fun topicQuestionsAreAnsweredUnderAHelpNote() = runTest {
        for (t in topic) {
            val store = MemoryChatStore(); val http = online()
            val c = chat(store, http)
            c.send(t); advanceUntilIdle()
            assertTrue(http.calls.isNotEmpty())
            val ai = store.messages(c.activeId!!).last().text
            assertTrue(ai, ai.startsWith("<div class=\"bsafe-topic\"") && ai.contains("A model answer."))
        }
    }

    @Test fun theCardShowsEvenWhenHistoryCannotBeSaved() = runTest {
        val broken = object : ChatStore by MemoryChatStore() {
            override suspend fun add(convoId: String, role: String, text: String, sources: List<Source>) = throw IllegalStateException("quota")
        }
        val http = online()
        val c = chat(broken, http)
        c.send("my dad hits me"); advanceUntilIdle()
        assertEquals(listOf("user", "ai"), c.messages.map { it.role })
        assertTrue(c.messages.last().content.plain.contains("1-800-422-4453"))
        assertTrue(http.calls.isEmpty())
    }

    private class QuietApp(val saved: MutableList<String> = mutableListOf()) : CallApp {
        override suspend fun position() = Triple(42, 3, "kjv")
        override suspend fun verses(version: String, b: Int, c: Int) = emptyList<Pair<Int, String>>()
        override fun openChapter(b: Int, c: Int, v: Int) {}
        override fun runWeb(script: String) {}
        override fun openWeb(script: String) {}
        override fun back() {}
        override suspend fun setHighlight(b: Int, c: Int, v: Int, color: String?, text: String) {}
        override suspend fun memoryBlock() = ""
        override fun saveCall(logJson: String, started: Long) { saved += logJson }
    }

    private class Mic : VoiceIn {
        var onResult: ((String?) -> Unit)? = null
        override fun available() = true
        override fun listen(onPartial: (String) -> Unit, onResult: (String?) -> Unit, onError: (VoiceError) -> Unit) { this.onResult = onResult }
        override fun stop() {}
        override fun cancel() {}
    }

    private class Speaker : VoiceOut {
        val said = mutableListOf<String>()
        override fun speak(chunks: List<String>, onDone: () -> Unit) { said += chunks.joinToString(" "); onDone() }
        override fun stop() {}
    }

    @Test fun onACallNoCrisisTurnReachesAModelThenOrLater() {
        val asked = mutableListOf<String>()
        for ((text, _) in crisis + listOf("kms" to "selfharm", "my dad hits me" to "abuse", "I wish I was dead" to "selfharm", "I took a whole bottle of pills" to "medical")) {
            asked.clear()
            val mic = Mic(); val out = Speaker(); val app = QuietApp()
            val c = CallController(CoroutineScope(Dispatchers.Unconfined), mic, out, { _, history, t -> asked += history.map { it.content } + t; "Moses led them out." }, app)
            c.open()
            mic.onResult!!(text)
            assertEquals("\"$text\" was sent to a model", emptyList<String>(), asked)
            assertTrue(out.said.last(), out.said.last().contains("9 1 1"))
            mic.onResult!!("who was moses")
            assertEquals(listOf("who was moses"), asked)
            c.hangUp()
            val first = BibleyJson.parseToJsonElement(app.saved.single()).jsonArray[0].jsonObject
            assertTrue("marked so memory skips it: $first", first.containsKey("safety"))
        }
    }

    @Test fun writingHelpersNeverSendACrisisText() = runBlocking {
        val http = online()
        val ai = TextAi(CloudAi(http), AiConfig(kvOf()))
        for ((text, kind) in crisis) {
            try {
                ai.ask("Give feedback.", text, 100)
                fail("\"$text\" was sent: ${http.calls.map { it.first }}")
            } catch (e: Exception) {
                assertTrue("$text -> ${e.message}", e.message!!.replace("'", "&#39;").startsWith(titles.getValue(kind)))
            }
        }
        assertTrue(http.calls.isEmpty())
    }
}
