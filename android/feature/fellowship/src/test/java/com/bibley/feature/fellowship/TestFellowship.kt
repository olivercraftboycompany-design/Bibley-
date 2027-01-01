package com.bibley.feature.fellowship

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.network.Http
import com.bibley.core.network.HttpException
import com.bibley.core.ui.nav.Navigator
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList

/** The repo root (tests run in android/feature/fellowship). */
internal val repoRoot = File("../../..")

internal const val TOKEN = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
internal const val ME_ID = "u-me"

/** What the web leaves in bibley_account_v1 for a signed-in Fellowship user (plus a field native doesn't know). */
internal val ACCOUNT = """{"token":"$TOKEN","user":{"id":"$ME_ID","username":"oliver","display_name":"Oliver"},"srv":"cf","auto":true,"since":5}"""

internal fun msg(n: Long, from: String, name: String, text: String, at: Long = 1_767_200_000_000 + n * 60_000, extra: String = "") =
    """{"id":"m$n","n":$n,"at":$at,"sender":{"id":"id-$from","username":"$from","name":"$name","online":true},"text":${q(text)},"verse":null$extra}"""

internal fun q(s: String) = "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

internal val CHATS = """[
 {"id":"c-ruth","kind":"direct","unread":2,"noteId":null,"last":{"from":{"username":"ruth","name":"Ruth Abara"},"text":"Did you finish Psalm 23?","at":1767200500000},"title":"Ruth Abara","username":"ruth","online":true},
 {"id":"c-sam","kind":"direct","unread":0,"noteId":null,"last":{"from":{"username":"oliver","name":"Oliver"},"text":"See you Sunday","at":1767100000000},"title":"Samuel Kim","username":"sam","online":false},
 {"id":"c-old","kind":"group","unread":5,"title":"Retired group","last":null}
]"""

internal val COMS = """[{"id":"k-grace","name":"Grace Church Youth","about":"Reading together","visibility":"public","members":41,"channelCount":3,"joined":true,"last":{"at":1767200600000}},
 {"id":"k-plan","name":"Bible in a Year","visibility":"invite","members":12,"joined":true,"last":{"at":1767000000000}}]"""

internal val COMMUNITY = """{"ok":true,"id":"k-grace","name":"Grace Church Youth","about":"Reading together through the Gospels.","visibility":"public","members":41,"joined":true,
 "isOwner":false,"last":{"at":1767200600000},"channels":[{"id":"ch-general","name":"general","topic":"Say hello"},{"id":"ch-prayer","name":"prayer-requests","topic":""},{"id":"ch-john","name":"john-study","topic":"One chapter a week"}]}"""

internal val FRIENDS = """{"friends":[{"username":"ruth","name":"Ruth Abara","online":true},{"username":"sam","name":"Samuel Kim","online":false},{"username":"ana","name":"Ana Lopez","online":true}],
 "requests":[{"id":"r1","dir":"in","username":"eli"},{"id":"r2","dir":"out","username":"zoe"}],"blocked":[]}"""

internal fun chatJson(id: String = "c-ruth", msgs: List<String>) =
    """{"ok":true,"id":"$id","kind":"direct","noteId":null,"title":"Ruth Abara","username":"ruth","online":true,"messages":[${msgs.joinToString(",")}]}"""

internal val RUTH_MSGS = listOf(
    msg(1, "ruth", "Ruth Abara", "Morning! Are you reading along today?"),
    msg(2, "oliver", "Oliver", "Yes, just finished John 3.", extra = ""","edited":1767200130000"""),
    msg(3, "ruth", "Ruth Abara", "This one stayed with me:", extra = ""","verse":{"ref":"John 3:16","text":"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.","b":42,"c":3,"v":16,"version":"kjv"},"reactions":[{"e":"🙏","n":2,"users":["oliver","sam"]}]"""),
    """{"id":"m4","n":4,"at":1767200300000,"sender":{"username":"ruth","name":"Ruth Abara"},"deleted":true,"text":"","verse":null}""",
    msg(5, "ruth", "Ruth Abara", "Did you finish Psalm 23?", extra = ""","replyTo":{"id":"m2","n":2,"sender":{"username":"oliver","name":"Oliver"},"text":"Yes, just finished John 3."}"""),
)

/** A cache exactly as the web's dsSave writes it, with a key native doesn't know. */
internal fun webCache(extraD: String = "") = """{"v":1,"acct":"$ME_ID","at":1,"d":{"me":{"user":{"id":"$ME_ID","username":"oliver","name":"Oliver"},"profile":{"status":"Reading John","showOnline":true}},
 "chats":$CHATS,"friends":$FRIENDS,"coms":$COMS,"notes":[],"x-web-only":{"keep":true}$extraD},"order":[],"webOnlyTop":7}"""

internal fun signedInKv(cache: String? = webCache()) = InMemoryKvStore(buildMap {
    put(WebKeys.ACCOUNT, ACCOUNT)
    if (cache != null) put(FsKeys.CACHE, cache)
})

/** An Http that answers from a route table and records every request. */
internal class FakeHttp(var route: (method: String, path: String, body: String?) -> String) : Http {
    data class Req(val method: String, val url: String, val body: String?, val headers: Map<String, String>) {
        val path: String get() = url.substringAfter("/api/fs")
    }
    val requests = CopyOnWriteArrayList<Req>()
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray = send("GET", url, null, headers, timeoutMs).toByteArray()
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String {
        val r = Req(method, url, body, headers); requests += r
        return route(method, r.path, body)
    }
    fun paths(prefix: String) = requests.filter { it.path.startsWith(prefix) }
}

internal fun httpError(code: Int): Nothing = throw HttpException(code, "HTTP $code")

/** Standard Worker answers for the fixtures above. */
internal fun workerRoutes(extra: (String, String, String?) -> String? = { _, _, _ -> null }): (String, String, String?) -> String = { m, p, b ->
    extra(m, p, b) ?: when {
        p == "/bootstrap" -> """{"ok":true,"user":{"id":"$ME_ID","username":"oliver","name":"Oliver"},"profile":{"status":"Reading John","shareReading":true},"chats":$CHATS,"friends":$FRIENDS,"communities":$COMS,"notes":[],"mentions":{"total":3,"rooms":{"channel:ch-prayer":2,"chat:c-ruth":1},"servers":{"k-grace":2}}}"""
        p.startsWith("/chats/c-ruth/messages") -> """{"ok":true,"message":${msg(9, "oliver", "Oliver", Regex("\"text\":\"([^\"]*)\"").find(b ?: "")?.groupValues?.get(1) ?: "")}}"""
        p.startsWith("/chats/c-ruth/read") -> """{"ok":true}"""
        p.startsWith("/chats/c-ruth") -> chatJson(msgs = RUTH_MSGS)
        p.startsWith("/chats") -> """{"ok":true,"chats":$CHATS}"""
        p.startsWith("/communities/k-grace/channels/ch-general/messages") -> """{"ok":true,"message":${msg(31, "oliver", "Oliver", "Amen")}}"""
        p.startsWith("/communities/k-grace/channels/ch-general/read") -> """{"ok":true}"""
        p.startsWith("/communities/k-grace/channels/ch-general") -> """{"ok":true,"id":"ch-general","name":"general","topic":"Say hello","messages":[${msg(30, "ana", "Ana Lopez", "Welcome, everyone! @oliver glad you're here.", extra = ""","mentions":{"users":["oliver"],"everyone":false,"here":false}""")}]}"""
        p.startsWith("/communities/k-grace") -> COMMUNITY
        p.startsWith("/communities") -> """{"ok":true,"communities":$COMS}"""
        p.startsWith("/friends") -> """{"ok":true,${FRIENDS.trim().removePrefix("{")}"""
        p.startsWith("/poll") -> """{"ok":true,"now":1767200900000,"s":7,"signals":[],"call":null,"requests":1,"stamp":1767200500000,"kstamp":1767200600000,"unread":2,"mentions":{"total":3,"rooms":{"channel:ch-prayer":2,"chat:c-ruth":1},"servers":{"k-grace":2}}}"""
        else -> """{"ok":true}"""
    }
}

internal class RecordingNav : Navigator {
    val opened = mutableListOf<String>()
    val scripts = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { scripts += script }
    override fun back() = false
}

/** A live-room factory the test drives: it records what was opened and lets the test push frames. */
internal class FakeLive : LiveRooms {
    inner class Conn(val room: String, val token: String, val listener: LiveListener) : LiveConnection {
        val sent = mutableListOf<String>()
        var closed = false
        override fun send(text: String): Boolean { sent += text; return !closed }
        override fun close() { closed = true }
        fun push(text: String) = listener.onText(text)
        fun drop() = listener.onClosed()
    }
    val opened = mutableListOf<Conn>()
    val last: Conn get() = opened.last()
    override fun open(room: String, token: String, listener: LiveListener): LiveConnection = Conn(room, token, listener).also { opened += it }
}

internal fun androidx.compose.ui.test.junit4.ComposeContentTestRule.await(timeoutMs: Long = 10_000, condition: () -> Boolean) =
    waitUntil(timeoutMs) { org.robolectric.shadows.ShadowLooper.idleMainLooper(); condition() }
