package com.bibley.feature.reference.data

import com.bibley.core.network.Http
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

/** Where downloaded reference files are kept between launches (the web keeps them in its service-worker cache). */
interface RefDiskCache {
    fun read(name: String): ByteArray?
    fun write(name: String, bytes: ByteArray)
    /** Milliseconds since the file was written, or null when it isn't cached. */
    fun ageMs(name: String): Long?
}

/** Files bundled in the APK (small indexes, so the tools open offline on the very first launch). */
fun interface RefBundled {
    fun read(name: String): ByteArray?
}

/**
 * Loads the web's reference data files (`eastons-dictionary-3.json`, `strongs-lexicon-greek-1.json`, `cf-confessions.json`…)
 * by the same names and from the same place the web does (the live site), so native and web read one set of data.
 *
 * Order: memory → fresh disk copy → network → stale disk copy → bundled copy. A disk copy older than [maxAgeMs] is
 * refreshed from the network when online and still used when offline.
 */
class RefFiles(
    private val http: Http,
    private val disk: RefDiskCache,
    private val bundled: RefBundled,
    private val base: String = SITE,
    private val maxAgeMs: Long = 7L * 24 * 3600 * 1000,
    private val keepParsed: Int = 8,
) {
    private val lock = Mutex()
    private val parsed = LinkedHashMap<String, JsonElement>(16, 0.75f, true)
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    suspend fun bytes(name: String): ByteArray = withContext(Dispatchers.IO) {
        val age = disk.ageMs(name)
        if (age != null && age <= maxAgeMs) disk.read(name)?.let { return@withContext it }
        val net = runCatching { http.get(base + name, timeoutMs = 20_000) }.getOrNull()
        if (net != null && net.isNotEmpty()) {
            runCatching { disk.write(name, net) }
            return@withContext net
        }
        disk.read(name) ?: bundled.read("reference/$name") ?: throw RefUnavailable(name)
    }

    suspend fun text(name: String): String = String(bytes(name), Charsets.UTF_8)

    /** Parsed JSON, kept in memory for the last [keepParsed] files (the big ones are a few MB each). */
    suspend fun json(name: String): JsonElement {
        lock.withLock { parsed[name]?.let { return it } }
        val el = withContext(Dispatchers.Default) { json.parseToJsonElement(text(name)) }
        lock.withLock {
            parsed[name] = el
            while (parsed.size > keepParsed) parsed.remove(parsed.keys.first())
        }
        return el
    }

    companion object {
        const val SITE = "https://olivercraftboycompany-design.github.io/Bibley-/"
    }
}

class RefUnavailable(val file: String) : Exception("It needs to download once while you're online.")
