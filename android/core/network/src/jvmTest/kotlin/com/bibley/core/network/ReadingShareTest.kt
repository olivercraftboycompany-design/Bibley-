package com.bibley.core.network

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ReadingShareTest {
    private val sent = mutableListOf<Pair<String, String?>>()
    private val http = object : Http {
        override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int) = ByteArray(0)
        override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String {
            sent += url to body; return """{"ok":true}"""
        }
    }

    @Test fun reportsWhereIAmReadingAsTheWebDoes() = runTest {
        val kv = InMemoryKvStore(mapOf(WebKeys.ACCOUNT to """{"token":"t","srv":"cf"}"""))
        val share = ReadingShare(BibleyApi(http, kv, "https://api.test"), kv) { testScheduler.currentTime }
        share.report("KJV", 42, 3, 16)
        share.report("kjv", 42, 3, 16) // unchanged
        assertEquals(1, sent.size)
        assertEquals("https://api.test/api/fs/reading", sent[0].first)
        assertEquals("""{"version":"kjv","book":"JHN","chapter":3,"verse":16}""", sent[0].second)
        share.report("kjv", 42, 4, 1)
        assertEquals(2, sent.size); assertEquals(15_000L, testScheduler.currentTime)
        kv.put("bibley_share_reading_v1", "0")
        share.report("kjv", 0, 1, 1)
        assertEquals(2, sent.size)
    }
}
