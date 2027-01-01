package com.bibley.feature.notebook.writings

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.ProtocolException
import java.net.URL

/**
 * HttpURLConnection implementation (Android and desktop JVM). Android's HttpURLConnection accepts PATCH; the desktop
 * JDK's does not, so there the method is set on the connection's field, falling back to POST + X-HTTP-Method-Override.
 */
class JvmWritingsHttp(private val userAgent: String = "Bibley", private val timeoutMs: Int = 20_000) : WritingsHttp {
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): WReply = withContext(Dispatchers.IO) {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            useCaches = false
            setRequestProperty("User-Agent", userAgent)
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Cache-Control", "no-store")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        setMethod(c, method)
        try {
            if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) } }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            WReply(code, stream?.use { String(it.readBytes(), Charsets.UTF_8) }.orEmpty())
        } finally { c.disconnect() }
    }

    private fun setMethod(c: HttpURLConnection, method: String) {
        try { c.requestMethod = method; return } catch (_: ProtocolException) {}
        val ok = runCatching {
            val f = HttpURLConnection::class.java.getDeclaredField("method")
            f.isAccessible = true
            f.set(c, method)
        }.isSuccess
        if (!ok) { c.requestMethod = "POST"; c.setRequestProperty("X-HTTP-Method-Override", method) }
    }
}
