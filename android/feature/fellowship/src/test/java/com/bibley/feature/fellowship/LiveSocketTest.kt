package com.bibley.feature.fellowship

import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * The real OkHttp socket against a local server that behaves like the Worker's room: the token rides in
 * Sec-WebSocket-Protocol ("bibley, bt.<token>", never in the URL), the room answers "bibley", sends hello and pushes a
 * message; "ping" gets "pong".
 */
class LiveSocketTest {
    private val server = MockWebServer()

    @Before fun up() = server.start()
    @After fun down() = server.shutdown()

    @Test fun opensTheRoomWithTheTokenAsSubprotocolAndReceivesFrames() {
        server.enqueue(MockResponse().setHeader("Sec-WebSocket-Protocol", "bibley").withWebSocketUpgrade(object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                webSocket.send("""{"t":"hello","room":"chat:c-ruth","at":1}""")
                webSocket.send("""{"t":"msg","room":"chat:c-ruth","message":${msg(6, "ruth", "Ruth", "hi")}}""")
            }
            override fun onMessage(webSocket: WebSocket, text: String) { if (text == "ping") webSocket.send("pong") }
            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) { webSocket.close(1000, null) }
        }))
        val base = server.url("/").toString().removeSuffix("/")
        val frames = LinkedBlockingQueue<String>()
        val closed = CountDownLatch(1)
        val conn = OkHttpLiveRooms(base = base).open("chat:c-ruth", TOKEN, object : LiveListener {
            override fun onText(text: String) { frames.put(text) }
            override fun onClosed() { closed.countDown() }
        })!!
        val req = server.takeRequest(5, TimeUnit.SECONDS)!!
        assertEquals("/ws/fellowship/chat%3Ac-ruth", req.path)
        assertEquals("bibley, bt.$TOKEN", req.getHeader("Sec-WebSocket-Protocol"))
        assertTrue("token never in the URL", !req.path!!.contains(TOKEN))
        assertTrue(frames.poll(5, TimeUnit.SECONDS)!!.contains("\"hello\""))
        assertTrue(frames.poll(5, TimeUnit.SECONDS)!!.contains("\"n\":6"))
        assertTrue(conn.send("ping"))
        assertEquals("pong", frames.poll(5, TimeUnit.SECONDS))
        conn.close()
        assertTrue(closed.await(5, TimeUnit.SECONDS))
    }

    @Test fun refusedRoomReportsClosed() {
        server.enqueue(MockResponse().setResponseCode(403).setBody("Not in this conversation"))
        val closed = CountDownLatch(1)
        OkHttpLiveRooms(base = server.url("/").toString().removeSuffix("/")).open("channel:ch-x", TOKEN, object : LiveListener {
            override fun onText(text: String) {}
            override fun onClosed() { closed.countDown() }
        })
        assertTrue(closed.await(5, TimeUnit.SECONDS))
    }

    @Test fun badRoomNamesAreNotDialled() {
        assertNull(OkHttpLiveRooms(base = "http://127.0.0.1:1").open("user:u1", TOKEN, object : LiveListener { override fun onText(text: String) {}; override fun onClosed() {} }))
    }
}
