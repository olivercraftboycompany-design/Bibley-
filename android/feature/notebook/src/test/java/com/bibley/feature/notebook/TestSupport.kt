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
}

const val SIGNED_IN = """{"token":"tok","user":{"id":"u1","username":"oliver_reads","display_name":"Oliver"},"srv":"cf"}"""

/** The repo root (tests run in android/feature/notebook). */
internal val repoRoot = File("../../..")
