package com.bibley.core.network

/** The platform's I/O failure type (java.io.IOException on the JVM), so `catch (e: IOException)` still works. */
expect open class PlatformIOException(message: String) : Exception

class HttpException(val code: Int, message: String) : PlatformIOException(message)

/** The small HTTP surface the app needs. One implementation per platform (this JVM one also runs on Android). */
interface Http {
    suspend fun get(url: String, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 12_000): ByteArray
    suspend fun send(method: String, url: String, body: String?, headers: Map<String, String> = emptyMap(), timeoutMs: Int = 15_000): String
}

