package com.bibley.feature.ai

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class CloudAndConfigTest {
    @Test fun modeIsWrittenInTheWebsKeyKeepingOtherFields() = runTest {
        val kv = kvOf(AiKeys.CHAT_MODE to """{"mode":"cloud","model":"gemma3-1b","engine":"cpu","later":1}""")
        val cfg = AiConfig(kv)
        assertEquals(ChatMode.CLOUD, cfg.mode(phoneAvailable = true))
        cfg.setMode(ChatMode.PHONE)
        assertEquals("""{"mode":"phone","model":"gemma3-1b","engine":"cpu","later":1}""", kv.get(AiKeys.CHAT_MODE))
        assertEquals(ChatMode.PHONE, cfg.mode(true))
        assertEquals("phone mode without the engine reads as cloud, like the web", ChatMode.CLOUD, cfg.mode(false))
        cfg.setMode(ChatMode.ON_DEVICE)
        assertEquals(ChatMode.ON_DEVICE, cfg.mode(false))
    }

    @Test fun tierFollowsAccountPauseAndPick() = runTest {
        val kv = kvOf(AiKeys.ACCOUNT to SIGNED_IN, AiKeys.ENGINE to """{"cloud":"gemini","bc":"bc3"}""")
        val cfg = AiConfig(kv, clock = { 1_000L })
        assertEquals(CloudTier.BIBLEY_CLOUD, cfg.tier())
        assertEquals("Bibley Cloud 3.0", cfg.engine().bcName)
        assertEquals("Bibley Flash", cfg.engine().apiName)
        cfg.pauseCloud(5_000L, "cap")
        assertEquals(CloudTier.BIBLEY_API, cfg.tier())
        assertEquals(5_000L, cfg.cloudPausedUntil())
        kv.put(AiKeys.CLOUD_PAUSE, """{"until":500}""")
        assertEquals(CloudTier.BIBLEY_CLOUD, cfg.tier())
        kv.put(AiKeys.ENGINE, """{"tier":"api"}""")
        assertEquals(CloudTier.BIBLEY_API, cfg.tier())
        kv.put(AiKeys.ACCOUNT, """{"token":"t","user":{}}""")
        assertNull("an account still on the old server can't use Bibley Cloud", cfg.cloudToken())
    }

    @Test fun privateConversationsKeepLast300() = runTest {
        val kv = kvOf(AiKeys.PRIVATE_CONVOS to """["a"]""")
        val cfg = AiConfig(kv)
        cfg.markPrivate("b"); cfg.markPrivate("b")
        assertEquals("""["a","b"]""", kv.get(AiKeys.PRIVATE_CONVOS))
    }

    @Test fun sseLinesGiveContentOnly() {
        assertEquals("Ruth", CloudAi.sseDelta("""data: {"choices":[{"delta":{"content":"Ruth"}}]}"""))
        assertNull(CloudAi.sseDelta("""data: {"choices":[{"delta":{"reasoning":"Need short"}}]}"""))
        assertNull(CloudAi.sseDelta("data: [DONE]"))
        assertNull(CloudAi.sseDelta(": keep-alive"))
        assertEquals(CloudAi.SSE_ERROR, CloudAi.sseDelta("""data: {"error":{"code":"x"}}"""))
    }

    @Test fun bibleyCloudSendsTheWebsBodyAndReadsTheReply() = runTest {
        val http = FakeHttp { _, _ -> 200 to listOf("""{"ok":true,"text":"Hi (John 1:1)","suggest":["Why?"],"used":3,"limit":100,"unlimited":false,"remaining":97,"model":"Bibley Cloud 4.0"}""") }
        val r = CloudAi(http).askCloud("tok", "bc4", "ctx", (1..12).map { Turn(if (it % 2 == 0) "assistant" else "user", "m$it") })
        assertEquals("https://bibley-api.bibley.workers.dev/api/ai/chat", http.calls[0].first)
        val body = http.calls[0].second
        assertTrue(body, body.startsWith("""{"model":"bc4","context":"ctx","messages":[{"role":"assistant","content":"m4"}"""))
        assertTrue(body.endsWith(""""chips":true}"""))
        assertEquals("Bearer tok", http.headers[0]["Authorization"])
        assertEquals(CloudAi.ORIGIN, http.headers[0]["Origin"])
        assertEquals("Bibley Cloud 4.0 \u00b7 97 of 100 left today", r.note)
        assertEquals(listOf("Why?"), r.suggest)
    }

    @Test fun capErrorsSayToFallBack() = runTest {
        val http = FakeHttp { _, _ -> 429 to listOf("""{"ok":false,"code":"cap","fallback":"local","error":"You've used today's 100 Cloud AI replies.","limit":100}""") }
        try { CloudAi(http).askCloud("t", "bc4", "", listOf(Turn("user", "q"))); fail() } catch (e: CloudError) {
            assertTrue(e.fallbackLocal); assertEquals("cap", e.code)
            assertEquals("You've used today's 100 Bibley Cloud replies. Bibley Cloud is back at 9:00.", CloudAi.capNote(e, "9:00"))
        }
    }

    @Test fun bibleyApiStreamsAndFallsBackToPublicBackupsWithoutHistory() = runTest {
        val http = FakeHttp { url, _ -> if (url == CloudAi.PROXY) 429 to listOf("{}") else 200 to sse("Grace ", "is a gift.") }
        val seen = mutableListOf<String>()
        val text = CloudAi(http).streamApi("groq", "SYS", listOf(Turn("user", "old"), Turn("assistant", "old answer"), Turn("user", "What is grace?"))) { seen += it }
        assertEquals("Grace is a gift.", text)
        assertEquals(listOf("Grace ", "Grace is a gift."), seen)
        assertTrue(http.calls[0].second.contains(""""mode":"chat","provider":"groq""""))
        val backup = http.calls[1].second
        assertTrue(backup, backup.contains(""""messages":[{"role":"system","content":"SYS"},{"role":"user","content":"What is grace?"}]"""))
    }
}
