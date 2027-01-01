package com.bibley.feature.ai

import com.bibley.core.model.store.InMemoryKvStore

/** Answers every POST from a script: (url, body) -> response; SSE replies are given as lines. */
class FakeHttp(private val handler: (url: String, body: String) -> Pair<Int, List<String>>) : AiHttp {
    val calls = mutableListOf<Pair<String, String>>()
    val headers = mutableListOf<Map<String, String>>()
    override suspend fun post(url: String, headers: Map<String, String>, body: String, timeoutMs: Int, onLine: (suspend (String) -> Unit)?): AiResponse {
        calls += url to body; this.headers += headers
        val (code, lines) = handler(url, body)
        return if (onLine != null && code in 200..299) { lines.forEach { onLine(it) }; AiResponse(code, "") } else AiResponse(code, lines.joinToString("\n"))
    }
}

fun sse(vararg pieces: String): List<String> =
    pieces.map { "data: {\"choices\":[{\"delta\":{\"content\":${kotlinx.serialization.json.JsonPrimitive(it)}}}]}" } + "data: [DONE]"

class FakePhone(var models: List<PhoneModel> = listOf(PhoneModel("qwen3vl-4b", "Bibley Medium", true)), private val pieces: List<String> = listOf("Grace is ", "God's gift (Ephesians 2:8).")) : PhoneEngine {
    val requests = mutableListOf<String>()
    var managerOpened = 0
    override fun available() = true
    override fun readyModels() = models
    override fun generate(requestId: String, messagesJson: String, optionsJson: String, onEvent: (PhoneEvent) -> Unit) {
        requests += messagesJson
        onEvent(PhoneEvent.Loading("qwen3vl-4b"))
        pieces.forEach { onEvent(PhoneEvent.Token(it)) }
        onEvent(PhoneEvent.Done("cpu", 7.5))
    }
    override fun stop() {}
    override fun openManager() { managerOpened++ }
}

class RecordingEffects : ChatEffects {
    val refs = mutableListOf<VerseRef>()
    val web = mutableListOf<Pair<String, String?>>()
    var phoneManager = 0
    override fun openRef(ref: VerseRef) { refs += ref }
    override fun askOnWeb(q: String, convoId: String?) { web += q to convoId }
    override fun openPhoneManager() { phoneManager++ }
    override fun openWebModels() {}
}

/** A signed-in account on Bibley's new server, as bibley_account_v1 holds it. */
const val SIGNED_IN = """{"token":"tok123","user":{"id":"u1","username":"oliver"},"srv":"cf","extra":"keep"}"""

fun kvOf(vararg pairs: Pair<String, String>) = InMemoryKvStore(mapOf(*pairs))
