package com.bibley.feature.fellowship

import com.bibley.core.network.Http
import com.bibley.core.network.HttpException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

/**
 * Fellowship's HTTP: OkHttp (already here for the live sockets; runs on desktop JVM too), and unlike the shared JvmHttp
 * it hands back the Worker's JSON on a 4xx, so the person sees the Worker's own words ("That username is taken.") as on
 * the web, and a 409 on a shared note carries the newer note.
 */
class FsHttp(
    private val userAgent: String = "Bibley",
    private val client: OkHttpClient = OkHttpClient.Builder().connectTimeout(12, TimeUnit.SECONDS).readTimeout(20, TimeUnit.SECONDS).build(),
) : Http, FsRawHttp {
    private val json = "application/json".toMediaType()

    override suspend fun exchange(method: String, url: String, body: String?, headers: Map<String, String>): FsResponse = withContext(Dispatchers.IO) {
        val rb = when {
            body != null -> body.toRequestBody(json)
            method == "POST" || method == "PUT" || method == "PATCH" -> "".toRequestBody(json)
            else -> null
        }
        val req = Request.Builder().url(url).method(method, rb).header("User-Agent", userAgent).apply { headers.forEach { (k, v) -> header(k, v) } }.build()
        client.newCall(req).execute().use { r -> FsResponse(r.code, r.body?.string().orEmpty()) }
    }

    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray {
        val r = exchange("GET", url, null, headers)
        if (r.code !in 200..299) throw HttpException(r.code, "HTTP ${r.code} for $url")
        return r.text.toByteArray()
    }

    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String {
        val r = exchange(method, url, body, headers)
        if (r.code !in 200..299) throw HttpException(r.code, "HTTP ${r.code} for $url")
        return r.text
    }
}
