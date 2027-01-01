package com.bibley.core.network

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Fellowship's "Currently on", as bibley-reading-position.js reports it: POST /api/fs/reading with {version, book (USFM),
 * chapter, verse}. At most once every 15 s, only when it changed, never while "Share what I'm reading" is off.
 */
class ReadingShare(private val api: BibleyApi, private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    private var sent = ""
    private var sentAt: Long? = null

    /** Suspends through the 15 s gap, so cancelling (the reader moved on) drops a place that was only passed by. */
    suspend fun report(version: String, bookIdx: Int, chapter: Int, verse: Int) {
        val v = version.lowercase()
        val book = USFM.getOrNull(bookIdx) ?: return
        if (!VERSION_RE.matches(v)) return
        val key = "$v|$book|$chapter|$verse"
        if (!allowed() || key == sent) return
        sentAt?.let { val wait = GAP_MS - (clock() - it); if (wait > 0) delay(wait) }
        if (!allowed()) return
        sent = key; sentAt = clock()
        try {
            api.post("/api/fs/reading", JsonObject(mapOf(
                "version" to JsonPrimitive(v), "book" to JsonPrimitive(book), "chapter" to JsonPrimitive(chapter), "verse" to JsonPrimitive(verse))))
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            sent = "" // offline or signed out: try again next time
        }
    }

    /** Sharing is on and there is an account on the new server (the web's hasAccount). */
    private suspend fun allowed(): Boolean {
        if (kv.get("bibley_share_reading_v1") == "0") return false
        val a = runCatching { BibleyJson.parseToJsonElement(kv.get(WebKeys.ACCOUNT) ?: "") as? JsonObject }.getOrNull() ?: return false
        return (a["srv"] as? JsonPrimitive)?.content == "cf" && api.token() != null
    }

    private companion object {
        const val GAP_MS = 15_000L
        val VERSION_RE = Regex("^[a-z0-9][a-z0-9_-]{0,23}$")
        val USFM = ("GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN " +
            "HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM " +
            "HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV").split(" ")
    }
}
