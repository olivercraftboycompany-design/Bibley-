package com.bibley.feature.notebook

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notebook.ui.NotebookPlatform
import com.bibley.feature.notebook.writings.WReply
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsHttp
import kotlinx.serialization.json.JsonObject
import java.io.File
import java.io.IOException

data class Req(val method: String, val url: String, val body: JsonObject?, val headers: Map<String, String>)

/** A scripted server: answers by "METHOD path?query" (path without the base); unscripted requests get a 404. */
class FakeHttp : WritingsHttp {
    val seen = mutableListOf<Req>()
    private val routes = mutableMapOf<String, ArrayDeque<WReply>>()
    var offline = false

    fun on(methodPath: String, status: Int, body: String) { routes.getOrPut(methodPath) { ArrayDeque() }.addLast(WReply(status, body)) }

    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): WReply {
        seen += Req(method, url, body?.let { BibleyJson.parseToJsonElement(it) as JsonObject }, headers)
        if (offline) throw IOException("offline")
        val path = url.removePrefix(WritingsClient.NEW_BASE).removePrefix(WritingsClient.OLD_BASE)
        val q = routes["$method $path"] ?: routes["$method ${path.substringBefore('?')}"] ?: return WReply(404, """{"ok":false,"error":"Not found"}""")
        return if (q.size > 1) q.removeFirst() else q.first()
    }
}

class RecordingNav : Navigator {
    val opened = mutableListOf<Pair<String, Map<String, String>>>()
    val shown = mutableListOf<String>()
    var backs = 0
    override fun open(route: String, args: Map<String, String>) { opened += route to args }
    override fun openWeb(script: String) { shown += script }
    override fun back(): Boolean { backs++; return true }
}

class FakePlatform : NotebookPlatform {
    val copied = mutableListOf<String>()
    val shared = mutableListOf<Pair<String, String>>()
    override fun copy(text: String) { copied += text }
    override fun share(title: String, text: String) { shared += title to text }
    val saved = mutableListOf<Pair<String, ByteArray>>()
    override fun saveFile(name: String, mime: String, bytes: ByteArray, done: (Boolean) -> Unit) { saved += name to bytes; done(true) }
    /** What Import file "picks" (null = the person backed out). */
    var pick: com.bibley.feature.notebook.ui.PickedFile? = null
    override fun pickFile(mimes: List<String>, maxBytes: Int, done: (com.bibley.feature.notebook.ui.PickedFile?) -> Unit) { done(pick) }
}

const val SIGNED_IN = """{"token":"tok","user":{"id":"u1","username":"oliver_reads","display_name":"Oliver"},"srv":"cf"}"""

/** The repo root (tests run in android/feature/notebook). */
internal val repoRoot = File("../../..")

/** Bible text for tests: John 3 and Psalm 23 in "kjv"/"asv", and a tiny keyword search. */
class FakeVerses : com.bibley.feature.notebook.ui.VerseSource {
    private val text = mapOf(
        (42 to 3) to listOf(16 to "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.",
            17 to "For God sent not his Son into the world to condemn the world; but that the world through him might be saved."),
        (18 to 23) to listOf(1 to "The LORD is my shepherd; I shall not want.", 2 to "He maketh me to lie down in green pastures: he leadeth me beside the still waters."),
    )
    override suspend fun readerVersion() = "kjv"
    override suspend fun versionName(version: String) = version.uppercase()
    override suspend fun chapter(version: String, b: Int, c: Int) = text[b to c] ?: listOf(1 to "In the beginning God created the heaven and the earth.")
    override suspend fun search(version: String, query: String, limit: Int) = text.flatMap { (k, vs) -> vs.map { (n, t) -> com.bibley.feature.notebook.data.FoundVerse(k.first, k.second, n, com.bibley.core.model.Books[k.first].name + " ${k.second}:$n", t) } }
        .filter { it.text.contains(query, ignoreCase = true) }.take(limit)
}

/** An AI that answers from a script. */
class FakeAi(private val answer: (system: String, user: String) -> String) : com.bibley.feature.notebook.live.NotebookAi {
    override suspend fun raw(system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): String = answer(system, user)
}

class FakeSpeaker : com.bibley.feature.notebook.ui.NoteSpeaker {
    val spoken = mutableListOf<String>()
    override val available = true
    override fun speak(parts: List<String>, listener: com.bibley.feature.notebook.ui.NoteSpeaker.Listener) { spoken += parts }
    override fun stop() {}
}

class FakeDictation : com.bibley.feature.notebook.ui.Dictation {
    override val available = true
    override fun start(phrases: List<String>, listener: com.bibley.feature.notebook.ui.Dictation.Listener) { listener.onPartial("the Lord is"); listener.onFinal("The Lord is my shepherd"); listener.onEnd() }
    override fun stop() {}
}
