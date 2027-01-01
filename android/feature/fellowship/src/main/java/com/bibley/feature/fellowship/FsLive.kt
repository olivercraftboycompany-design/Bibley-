package com.bibley.feature.fellowship

import com.bibley.core.network.BibleyApi
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/** What a live room tells its owner. Called on any thread. */
interface LiveListener {
    fun onText(text: String)
    fun onClosed()
}

interface LiveConnection {
    fun send(text: String): Boolean
    fun close()
}

/** Opens a real-time room ("chat:<id>" or "channel:<id>") on the Worker. */
fun interface LiveRooms {
    fun open(room: String, token: String, listener: LiveListener): LiveConnection?
}

/**
 * The Worker's WebSocket rooms: GET /ws/fellowship/<room>, with the session token in the subprotocol list
 * ("bibley", "bt.<64 hex>") exactly like the web (a browser can't set headers on a WebSocket, and a token in the URL
 * would end up in logs). The Worker saves every message before pushing it, so what arrives is already stored.
 */
class OkHttpLiveRooms(
    private val base: String = BibleyApi.BASE,
    private val userAgent: String = "Bibley",
    private val client: OkHttpClient = OkHttpClient.Builder().pingInterval(0, TimeUnit.SECONDS).readTimeout(0, TimeUnit.SECONDS).build(),
) : LiveRooms {
    override fun open(room: String, token: String, listener: LiveListener): LiveConnection? {
        if (!ROOM_RE.matches(room)) return null
        val url = base.replaceFirst(Regex("^http"), "ws") + "/ws/fellowship/" + URLEncoder.encode(room, "UTF-8")
        val req = Request.Builder().url(url)
            .header("Sec-WebSocket-Protocol", "bibley, bt.$token")
            .header("User-Agent", userAgent)
            .build()
        val ws = client.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) = listener.onText(text)
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = listener.onClosed()
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = listener.onClosed()
        })
        return object : LiveConnection {
            override fun send(text: String) = ws.send(text)
            override fun close() { ws.close(1000, "left") }
        }
    }
}

/** The web's reconnect back-off: 1 s, 2 s, 4 s … 30 s, plus up to 0.4 s of jitter. */
internal fun liveRetryDelay(tries: Int, jitter: Long): Long = minOf(30_000L, 1000L * (1L shl tries.coerceIn(0, 6))) + jitter
