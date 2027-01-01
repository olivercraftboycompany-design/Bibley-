package com.bibley.core.network

import com.sun.net.httpserver.HttpServer
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException
import java.net.InetSocketAddress

class JvmHttpTest {
    private fun withServer(block: suspend (String) -> Unit) {
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        server.createContext("/echo") { x ->
            val body = x.requestBody.readBytes()
            x.sendResponseHeaders(200, body.size.toLong()); x.responseBody.use { it.write(body) }
        }
        server.createContext("/gone") { x -> x.sendResponseHeaders(404, -1); x.close() }
        server.start()
        try { runBlocking { block("http://127.0.0.1:${server.address.port}") } } finally { server.stop(0) }
    }

    @Test fun bodiesAreUtf8BothWays() = withServer { base ->
        val text = """{"t":"\u05d0 \u03bb \u2014 \u201cGod\u201d"}"""
        assertEquals(text, JvmHttp().send("POST", "$base/echo", text))
    }

    @Test fun errorStatusIsStillAnIOException() = withServer { base ->
        val e: Throwable = runCatching { JvmHttp().get("$base/gone") }.exceptionOrNull()!!
        assertTrue(e is IOException)
        assertEquals(404, (e as HttpException).code)
    }
}
