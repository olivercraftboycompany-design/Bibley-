package com.bibley.feature.ai

import com.bibley.core.network.Http
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/** A folder of downloaded files (the web keeps them in its Cache Storage). Platform-free. */
interface FileCacheDir {
    fun read(name: String): ByteArray?
    fun write(name: String, bytes: ByteArray)
    fun ageMs(name: String): Long?
}

/**
 * The web's data files (study-data-index.json, kjv-strongs-3.json, hebrew-ot-strongs-1.json, question-router.json…),
 * by the same names and from the same place (the live site), so native and web read one set of data.
 * Order: fresh disk copy, network, stale disk copy. Files are immutable per name on the site, so a week is fresh.
 */
class SiteFiles(
    private val http: Http,
    private val disk: FileCacheDir,
    private val base: String = SITE,
    private val maxAgeMs: Long = 14L * 24 * 3600 * 1000,
) : AiFiles {
    override suspend fun bytes(name: String): ByteArray = withContext(Dispatchers.IO) {
        val age = disk.ageMs(name)
        if (age != null && age <= maxAgeMs) disk.read(name)?.let { return@withContext it }
        val net = runCatching { http.get(base + name, timeoutMs = 25_000) }.getOrNull()
        if (net != null && net.isNotEmpty()) { runCatching { disk.write(name, net) }; return@withContext net }
        disk.read(name) ?: throw FileUnavailable(name)
    }

    companion object { const val SITE = "https://olivercraftboycompany-design.github.io/Bibley-/" }
}

class FileUnavailable(val file: String) : Exception("Bibley needs to download this once while you're online.")

/** Parsed JSON kept in memory for the last few files (some are a few MB). */
class JsonFiles(private val files: AiFiles, private val keep: Int = 6) {
    private val lock = Mutex()
    private val parsed = LinkedHashMap<String, JsonElement>(16, 0.75f, true)
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    suspend fun get(name: String): JsonElement {
        lock.withLock { parsed[name]?.let { return it } }
        val raw = files.bytes(name)
        val el = withContext(Dispatchers.Default) { json.parseToJsonElement(String(raw, Charsets.UTF_8)) }
        lock.withLock { parsed[name] = el; while (parsed.size > keep) parsed.remove(parsed.keys.first()) }
        return el
    }
}
