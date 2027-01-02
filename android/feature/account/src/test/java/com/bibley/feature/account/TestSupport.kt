package com.bibley.feature.account

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.ui.nav.Navigator
import kotlinx.serialization.json.JsonObject
import java.io.File
import java.io.IOException

/** One request the fake server saw. */
data class Req(val method: String, val url: String, val body: JsonObject?, val headers: Map<String, String>)

/** A scripted server: answers by "METHOD path" (path without the base); unscripted requests get a 404. */
class FakeHttp : AccountHttp {
    val seen = mutableListOf<Req>()
    val routes = mutableMapOf<String, ArrayDeque<HttpReply>>()
    var offline = false

    fun on(methodPath: String, status: Int, body: String) { routes.getOrPut(methodPath) { ArrayDeque() }.addLast(HttpReply(status, body)) }

    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): HttpReply {
        seen += Req(method, url, body?.let { BibleyJson.parseToJsonElement(it) as JsonObject }, headers)
        if (offline) throw IOException("offline")
        val path = url.removePrefix(AccountClient.BASE).removePrefix(AccountClient.SOCIAL_BASE)
        val q = routes["$method $path"] ?: return HttpReply(404, """{"ok":false,"error":"Not found"}""")
        return if (q.size > 1) q.removeFirst() else q.first()
    }
}

class RecordingNav : Navigator {
    val opened = mutableListOf<String>()
    val shown = mutableListOf<String>()
    val ran = mutableListOf<String>()
    var backs = 0
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { shown += script }
    override fun runWeb(script: String) { ran += script }
    override fun back(): Boolean { backs++; return true }
}

/** Fast fake key so tests don't spend 100k PBKDF2 rounds per sign-in (AccountKeyTest checks the real one). */
val fakeKey: (String, String) -> String = { u, p -> "K(" + u.lowercase() + ":" + p + ")" }

/** The repo root (tests run in android/feature/account). */
internal val repoRoot = File("../../..")
