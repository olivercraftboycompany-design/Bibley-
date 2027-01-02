package com.bibley.feature.account

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/** One HTTP answer, error bodies included (the Worker explains every refusal in JSON: {ok:false, error, code}). */
class HttpReply(val status: Int, val body: String)

/** The account screens' HTTP: like core:network's Http, but a 4xx/5xx comes back with its body instead of throwing. */
fun interface AccountHttp {
    /** Throws an IOException only when nothing answered (offline, DNS, timeout). */
    suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): HttpReply
}

class JvmAccountHttp(private val userAgent: String = "Bibley", private val timeoutMs: Int = 20_000) : AccountHttp {
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>): HttpReply = withContext(Dispatchers.IO) {
        val c = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = timeoutMs
            readTimeout = timeoutMs
            useCaches = false
            setRequestProperty("User-Agent", userAgent)
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Cache-Control", "no-store")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) } }
            val code = c.responseCode
            val stream = if (code in 200..299) c.inputStream else c.errorStream
            HttpReply(code, stream?.use { String(it.readBytes(), Charsets.UTF_8) }.orEmpty())
        } finally { c.disconnect() }
    }
}
