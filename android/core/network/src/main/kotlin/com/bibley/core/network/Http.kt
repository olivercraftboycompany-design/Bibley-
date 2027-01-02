package com.bibley.core.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class HttpException(val code: Int, message: String) : IOException(message)

/** The small HTTP surface the app needs. One implementation per platform (this JVM one also runs on Android). */
interface Http {
    suspend fun get(url: String, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 12_000): ByteArray
    suspend fun send(method: String, url: String, body: String?, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 15_000): String
}

class JvmHttp(private val userAgent: String = "Bibley") : Http {
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray = withContext(Dispatchers.IO) {
        val c = open(url, "GET", headers, timeoutMs)
        try { read(c) } finally { c.disconnect() }
    }

    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String =
        withContext(Dispatchers.IO) {
            val c = open(url, method, headers + ("Content-Type" to "application/json"), timeoutMs)
            try {
                if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body.toByteArray()) } }
                String(read(c))
            } finally { c.disconnect() }
        }

    private fun open(url: String, method: String, headers: Map<String, String>, timeoutMs: Int): HttpURLConnection =
        (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            setRequestProperty("User-Agent", userAgent)
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }

    private fun read(c: HttpURLConnection): ByteArray {
        val code = c.responseCode
        if (code !in 200..299) throw HttpException(code, "HTTP $code for ${c.url}")
        return c.inputStream.use { it.readBytes() }
    }
}
