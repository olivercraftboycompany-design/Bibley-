package com.bibley.core.bible

import com.bibley.core.model.Books
import com.bibley.core.model.Chapter
import com.bibley.core.model.OmittedVerse
import com.bibley.core.model.Verse
import com.bibley.core.model.VerseHeading
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.network.Http
import com.bibley.core.network.HttpException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull
import java.io.ByteArrayInputStream
import java.util.zip.GZIPInputStream

/** Whole-Bible files bundled in the app (the repo's bibles/ folder, copied into the APK at build time). */
fun interface BundledBibles { fun open(id: String): ByteArray? }

/** Downloaded whole-Bible files (the language Bibles the web downloads when picked) kept on the device. */
interface BibleFileCache {
    fun read(id: String): ByteArray?
    fun write(id: String, bytes: ByteArray)
}

data class SearchHit(val bookIdx: Int, val chapter: Int, val verse: Int, val text: String)

internal fun normalize(s: String): String =
    java.text.Normalizer.normalize(s.lowercase(), java.text.Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "")
        .replace(Regex("[^\\p{L}\\p{N}\\s]"), " ").replace(Regex("\\s+"), " ").trim()

class NotInTranslationException : Exception("not-in-this-translation")

/**
 * Chapter text for every version, with the same sources and fallbacks as the web's externalChapter():
 * bundled .json.gz (offline), Bibley's Cloudflare Bible files, bolls.life (licensed, read live, never stored whole),
 * bible.helloao.org, labs.bible.org (NET) and bible-api.com.
 */
class BibleRepository(
    private val http: Http,
    private val bundled: BundledBibles,
    private val files: BibleFileCache,
    val catalog: VersionCatalog = VersionCatalog.load(),
) {
    private val parsed = LinkedHashMap<String, JsonObject>()
    private val lock = Mutex()
    private val chapterCache = LinkedHashMap<String, Chapter>()

    suspend fun chapter(version: String, bookIdx: Int, chapter: Int): Chapter {
        val k = "$version/$bookIdx/$chapter"
        synchronized(chapterCache) { chapterCache[k] }?.let { return it }
        val c = load(version, bookIdx, chapter)
        synchronized(chapterCache) {
            chapterCache[k] = c
            if (chapterCache.size > 40) chapterCache.remove(chapterCache.keys.first())
        }
        return c
    }

    private suspend fun load(version: String, bookIdx: Int, chapter: Int): Chapter {
        val e = catalog.entry(version) ?: throw IllegalArgumentException("Unknown version $version")
        return when (e.source) {
            "BUNDLED", "REMOTE_FILE" -> try {
                fromWholeBible(version, bookIdx, chapter)
            } catch (x: NotInTranslationException) {
                throw x
            } catch (x: kotlinx.coroutines.CancellationException) {
                throw x
            } catch (x: Exception) {
                // Same fallback as the web when the whole file is not available.
                when {
                    e.bolls != null -> bolls(e.bolls, version, bookIdx, chapter)
                    e.haoLive != null -> helloao(e.haoLive, version, bookIdx, chapter)
                    e.live || version in setOf("web", "kjv", "asv", "darby", "dra") -> bibleApi(e.bibleApi ?: version, version, bookIdx, chapter)
                    e.hao != null -> helloao(e.hao, version, bookIdx, chapter)
                    else -> throw x
                }
            }
            "BOLLS" -> {
                val r = e.books
                if (r != null && (bookIdx + 1 < r[0] || bookIdx + 1 > r[1])) throw NotInTranslationException()
                bolls(e.bolls!!, version, bookIdx, chapter)
            }
            "HELLOAO" -> helloao(e.haoLive ?: e.hao!!, version, bookIdx, chapter)
            "NET" -> net(version, bookIdx, chapter)
            "MANUSCRIPT" -> Manuscripts.chapter(version, bookIdx, chapter, originalWords(version, bookIdx, chapter))
            else -> bibleApi(e.bibleApi ?: version, version, bookIdx, chapter)
        }
    }

    /** True when [version] has a whole-Bible file (bundled or downloadable), so it can be searched offline. */
    fun searchable(version: String): Boolean = catalog.entry(version)?.source.let { it == "BUNDLED" || it == "REMOTE_FILE" }

    /**
     * Keyword search over a whole Bible, like the web's: every word must appear, case- and accent-insensitive.
     * Returns (bookIdx, chapter, verse, text).
     */
    suspend fun search(version: String, query: String, limit: Int = 300): List<SearchHit> {
        val words = normalize(query).split(' ').filter { it.isNotBlank() }
        if (words.isEmpty() || !searchable(version)) return emptyList()
        val d = wholeBible(version)
        return withContext(Dispatchers.Default) {
            val out = ArrayList<SearchHit>()
            val books = d["b"] as JsonArray
            loop@ for (b in books.indices) {
                val chs = books[b] as? JsonArray ?: continue
                for (c in chs.indices) {
                    val vs = chs[c] as? JsonArray ?: continue
                    for (v in vs.indices) {
                        val t = (vs[v] as? JsonPrimitive)?.content ?: continue
                        val n = normalize(t)
                        if (words.all { n.contains(it) }) { out += SearchHit(b, c + 1, v + 1, t); if (out.size >= limit) break@loop }
                    }
                }
            }
            out
        }
    }

    // ---------- whole-Bible JSON (the web's format: b[book][chapter][verse], x = extras, n = native book names) ----------

    private suspend fun wholeBible(id: String): JsonObject = lock.withLock {
        parsed[id]?.let { return it }
        val e = catalog.entry(id)
        // A new edition has a new sha, so the old download is not reused.
        val key = e?.sha?.let { "$id-$it" } ?: id
        suspend fun parse(bytes: ByteArray) = withContext(Dispatchers.Default) { parseBibleFile(bytes) }
        val saved = bundled.open(id)?.let { parse(it) }
            // A damaged saved file is downloaded again instead of failing forever.
            ?: files.read(key)?.let { runCatching { parse(it) }.getOrNull() }
        val obj = saved ?: run {
            val url = if (e?.source == "REMOTE_FILE" && e.bytes > 0) REMOTE_BASE + id + ".json.gz" + (e.sha?.let { "?v=$it" } ?: "")
                else WEB_BIBLES + id + ".json.gz"
            val bytes = http.get(url, timeoutMs = 120_000)
            parse(bytes).also { files.write(key, bytes) } // only a file that parses is kept
        }
        parsed[id] = obj
        while (parsed.size > 2) parsed.remove(parsed.keys.first())
        obj
    }

    private suspend fun fromWholeBible(id: String, bookIdx: Int, chapter: Int): Chapter {
        val d = wholeBible(id)
        return chapterFromBibleJson(id, d, bookIdx, chapter)
    }

    // ---------- original-language texts (the web's data files, downloaded once) ----------

    private val manuscriptFiles = LinkedHashMap<String, JsonObject>()
    private val manuscriptLock = Mutex()

    /** verse -> words with Strong's numbers, for [Manuscripts] versions. */
    suspend fun originalWords(version: String, bookIdx: Int, chapter: Int): Map<Int, List<OriginalWord>> {
        val name = Manuscripts.fileFor(version, bookIdx) ?: throw NotInTranslationException()
        val data = manuscriptFile(name)
        return Manuscripts.chapterWords(data, bookIdx, chapter).ifEmpty { throw NotInTranslationException() }
    }

    private suspend fun manuscriptFile(name: String): JsonObject = manuscriptLock.withLock {
        manuscriptFiles[name]?.let { return it }
        val id = "mss-" + name.removeSuffix(".json")
        val cached = files.read(id)
        val obj = withContext(Dispatchers.Default) { cached?.let { runCatching { Manuscripts.parse(gunzip(it)) }.getOrNull() } }
            ?: http.get(SITE + name, timeoutMs = 120_000).let { raw ->
                withContext(Dispatchers.Default) { Manuscripts.parse(raw).also { files.write(id, gzip(raw)) } }
            }
        manuscriptFiles[name] = obj
        while (manuscriptFiles.size > 2) manuscriptFiles.remove(manuscriptFiles.keys.first())
        obj
    }

    private fun gzip(b: ByteArray): ByteArray = java.io.ByteArrayOutputStream().also { out -> java.util.zip.GZIPOutputStream(out).use { it.write(b) } }.toByteArray()
    private fun gunzip(b: ByteArray): ByteArray = GZIPInputStream(ByteArrayInputStream(b)).use { it.readBytes() }

    // ---------- live sources ----------

    private suspend fun bolls(code: String, version: String, bookIdx: Int, chapter: Int): Chapter {
        val arr = getJson("https://bolls.life/get-text/$code/${bookIdx + 1}/$chapter/") as? JsonArray
        val verses = arr.orEmpty().mapNotNull { v ->
            val o = v as? JsonObject ?: return@mapNotNull null
            val n = (o["verse"] as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            val t = cleanBollsText((o["text"] as? JsonPrimitive)?.content.orEmpty())
            if (t.isEmpty()) null else Verse(n, t)
        }
        if (verses.isEmpty()) throw NotInTranslationException()
        return Chapter(version, bookIdx, chapter, verses)
    }

    private suspend fun helloao(trans: String, version: String, bookIdx: Int, chapter: Int): Chapter {
        val o = try { getJson("https://bible.helloao.org/api/$trans/${USFM[bookIdx]}/$chapter.json") as? JsonObject }
            catch (e: HttpException) { throw NotInTranslationException() }
        val items = ((o?.get("chapter") as? JsonObject)?.get("content") as? JsonArray).orEmpty()
        val verses = items.mapNotNull { it as? JsonObject }.filter { (it["type"] as? JsonPrimitive)?.content == "verse" }.mapNotNull {
            val n = (it["number"] as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            val t = flatten(it["content"]).replace(Regex("\\s+([,.;:!?])"), "$1").replace(Regex("\\s+"), " ").trim()
            if (t.isEmpty()) null else Verse(n, t)
        }
        if (verses.isEmpty()) throw NotInTranslationException()
        return Chapter(version, bookIdx, chapter, verses)
    }

    private suspend fun net(version: String, bookIdx: Int, chapter: Int): Chapter {
        val q = java.net.URLEncoder.encode("${Books[bookIdx].key} $chapter", "UTF-8")
        val arr = getJson("https://labs.bible.org/api/?passage=$q&type=json&formatting=plain") as? JsonArray
        val verses = arr.orEmpty().mapNotNull { v ->
            val o = v as? JsonObject ?: return@mapNotNull null
            val n = (o["verse"] as? JsonPrimitive)?.content?.toIntOrNull() ?: return@mapNotNull null
            Verse(n, (o["text"] as? JsonPrimitive)?.content.orEmpty().replace(Regex("<[^>]+>"), "").replace("&nbsp;", " ").replace(Regex("\\s+"), " ").trim())
        }
        if (verses.isEmpty()) throw NotInTranslationException()
        return Chapter(version, bookIdx, chapter, verses)
    }

    private suspend fun bibleApi(id: String, version: String, bookIdx: Int, chapter: Int): Chapter {
        val o = try { getJson("https://bible-api.com/data/$id/${USFM[bookIdx]}/$chapter") as? JsonObject }
            catch (e: HttpException) { throw NotInTranslationException() }
        val verses = (o?.get("verses") as? JsonArray).orEmpty().mapNotNull { v ->
            val x = v as? JsonObject ?: return@mapNotNull null
            val n = (x["verse"] as? JsonPrimitive)?.intOrNull ?: return@mapNotNull null
            val t = (x["text"] as? JsonPrimitive)?.content.orEmpty().replace(Regex("\\s+"), " ").trim()
            if (t.isEmpty()) null else Verse(n, t)
        }
        if (verses.isEmpty()) throw NotInTranslationException()
        return Chapter(version, bookIdx, chapter, verses)
    }

    /**
     * A live chapter. Chapters you've opened are kept for offline reading, as the web's bibley-chapters-v1 does;
     * NET and ESV are not kept (their publishers' terms).
     */
    private suspend fun getJson(url: String): JsonElement {
        val keep = !url.startsWith("https://labs.bible.org/") && !url.contains("/get-text/ESV/")
        val key = "ch-" + java.security.MessageDigest.getInstance("SHA-1").digest(url.toByteArray()).joinToString("") { "%02x".format(it) }
        return try {
            val bytes = http.get(url)
            BibleyJson.parseToJsonElement(String(bytes)).also { if (keep && it is JsonObject || keep && it is JsonArray && it.isNotEmpty()) files.write(key, bytes) }
        } catch (e: java.io.IOException) {
            val saved = if (keep) files.read(key) else null
            saved?.let { BibleyJson.parseToJsonElement(String(it)) } ?: throw e
        }
    }

    companion object {
        const val SITE = "https://olivercraftboycompany-design.github.io/Bibley-/"
        const val WEB_BIBLES = "https://olivercraftboycompany-design.github.io/Bibley-/bibles/"
        const val REMOTE_BASE = "https://bibley-bibles.bibley.workers.dev/"

        val USFM = listOf("GEN","EXO","LEV","NUM","DEU","JOS","JDG","RUT","1SA","2SA","1KI","2KI","1CH","2CH","EZR","NEH","EST","JOB","PSA","PRO","ECC","SNG","ISA","JER","LAM","EZK","DAN","HOS","JOL","AMO","OBA","JON","MIC","NAM","HAB","ZEP","HAG","ZEC","MAL","MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL","1TH","2TH","1TI","2TI","TIT","PHM","HEB","JAS","1PE","2PE","1JN","2JN","3JN","JUD","REV")

        fun parseBibleFile(bytes: ByteArray): JsonObject {
            val raw = if (bytes.size > 2 && bytes[0] == 0x1f.toByte() && bytes[1] == 0x8b.toByte())
                GZIPInputStream(ByteArrayInputStream(bytes)).use { it.readBytes() } else bytes
            val o = BibleyJson.parseToJsonElement(String(raw, Charsets.UTF_8)) as? JsonObject
            require(o != null && (o["b"] as? JsonArray)?.size == 66) { "json-bible-bad" }
            return o
        }

        /** The web's fetchJsonChapter(), field for field. */
        fun chapterFromBibleJson(id: String, d: JsonObject, bookIdx: Int, chapter: Int): Chapter {
            val arr = (((d["b"] as JsonArray).getOrNull(bookIdx) as? JsonArray)?.getOrNull(chapter - 1) as? JsonArray)
            if (arr == null || arr.isEmpty()) throw NotInTranslationException()
            val x = d["x"] as? JsonObject
            val heads = x?.get("h") as? JsonObject
            val combined = x?.get("c") as? JsonObject
            val titles = x?.get("t") as? JsonObject
            val omitted = x?.get("o") as? JsonObject
            val kp = "$bookIdx.$chapter."
            val verses = ArrayList<Verse>()
            arr.forEachIndexed { i, el ->
                val t = (el as? JsonPrimitive)?.content.orEmpty()
                if (t.isEmpty()) return@forEachIndexed
                val n = i + 1
                val h = (heads?.get(kp + n) as? JsonArray).orEmpty().mapNotNull { hv ->
                    val a = hv as? JsonArray ?: return@mapNotNull null
                    VerseHeading((a.getOrNull(0) as? JsonPrimitive)?.intOrNull ?: 0, (a.getOrNull(1) as? JsonPrimitive)?.content.orEmpty(),
                        (a.getOrNull(2) as? JsonPrimitive)?.content ?: "s")
                }
                val c = (combined?.get(kp + n) as? JsonArray)?.let { r ->
                    val a = (r.getOrNull(0) as? JsonPrimitive)?.intOrNull; val b = (r.getOrNull(1) as? JsonPrimitive)?.intOrNull
                    if (a != null && b != null) a..b else null
                }
                verses += Verse(n, t, headings = h, range = c)
            }
            if (verses.isEmpty()) throw NotInTranslationException()
            (titles?.get("$bookIdx.$chapter") as? JsonPrimitive)?.content?.let { verses[0] = verses[0].copy(title = it) }
            if (omitted != null) {
                val notes = omitted.entries.filter { it.key.startsWith(kp) }.mapNotNull { (k, v) ->
                    val n = k.removePrefix(kp).toIntOrNull() ?: return@mapNotNull null
                    OmittedVerse(n, (v as? JsonPrimitive)?.content.orEmpty())
                }.sortedBy { it.verse }
                for (o in notes) {
                    val host = verses.indexOfLast { it.number < o.verse }
                    if (host >= 0) verses[host] = verses[host].copy(omittedAfter = verses[host].omittedAfter + o)
                    else verses[0] = verses[0].copy(omittedBefore = verses[0].omittedBefore + o)
                }
            }
            val native = ((d["n"] as? JsonArray)?.getOrNull(bookIdx) as? JsonPrimitive)?.content?.trim()?.takeIf { it.isNotEmpty() }
            return Chapter(id, bookIdx, chapter, verses, native)
        }

        fun cleanBollsText(t: String): String = t
            .replace(Regex("(?is)<sup>.*?</sup>"), "")
            .replace(Regex("(?i)^\\s*<b>[^<]*</b>\\s*<br\\s*/?>"), "")
            .replace(Regex("(?i)<br\\s*/?>"), " ")
            .replace(Regex("<S>\\d+</S>"), "")
            .replace(Regex("<[^>]+>"), "")
            .replace(Regex("[\\u24b6-\\u24e9]"), "")
            .replace(Regex("\\[\\d+]"), "")
            .replace("&nbsp;", " ").replace("&amp;", "&").replace("&quot;", "\"").replace("&#39;", "'")
            .replace(Regex("([.;:!?])(?=[A-Z\\u201c])"), "$1 ")
            .replace(Regex("\\s+([,.;:!?])"), "$1")
            .replace(Regex("\\s+"), " ").trim()

        private fun flatten(e: JsonElement?): String = when (e) {
            null -> ""
            is JsonPrimitive -> if (e.isString) e.content else ""
            is JsonArray -> e.joinToString(" ") { flatten(it) }
            is JsonObject -> (e["text"] as? JsonPrimitive)?.content ?: ""
        }
    }
}
