package com.bibley.feature.reference

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import com.bibley.core.model.store.KvStore
import com.bibley.core.network.Http
import com.bibley.feature.reference.data.AlphaStore
import com.bibley.feature.reference.data.EastonDictionary
import com.bibley.feature.reference.data.FamilyTree
import com.bibley.feature.reference.data.FathersLibrary
import com.bibley.feature.reference.data.FathersStore
import com.bibley.feature.reference.data.Lexicon
import com.bibley.feature.reference.data.LostBooks
import com.bibley.feature.reference.data.LostBooksStore
import com.bibley.feature.reference.data.RefBundled
import com.bibley.feature.reference.data.RefDiskCache
import com.bibley.feature.reference.data.RefFiles
import com.bibley.feature.reference.data.WebsterDictionary
import com.bibley.feature.reference.data.WisdomStore
import kotlinx.coroutines.flow.map
import java.io.File

/** Everything the reference screens need, built once per process (tests build their own). */
class RefGraph(http: Http, disk: RefDiskCache, private val bundled: RefBundled, val kv: KvStore) {
    val files = RefFiles(http, disk, bundled)
    val easton = EastonDictionary(files)
    val webster = WebsterDictionary(files)
    val lexicon = Lexicon(files)
    val fathers = FathersLibrary(files)
    val lostBooks = LostBooks(files)
    val words = com.bibley.feature.reference.data.OriginalWords(files)
    val fathersStore = FathersStore(kv)
    val lostStore = LostBooksStore(kv)
    val wisdom = WisdomStore(kv)
    val alpha = AlphaStore(kv)
    val position = com.bibley.core.model.store.ReadingPositionRepository(kv)
    /** For short writes that must outlive the screen (opening a verse). */
    val scope = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.SupervisorJob() + kotlinx.coroutines.Dispatchers.Main.immediate)
    val family: FamilyTree by lazy {
        FamilyTree.parse(String(bundled.read("reference/family-tree.json") ?: error("family-tree.json missing")))
    }

    /** wisdom.json: the site's copy, or the one the app already bundles for the Daily Wisdom widget. */
    suspend fun wisdomItems(): List<WisdomStore.Item> {
        val text = runCatching { files.text("wisdom.json") }.getOrNull() ?: bundled.read("wisdom.json")?.let { String(it) } ?: throw com.bibley.feature.reference.data.RefUnavailable("wisdom.json")
        return WisdomStore.parseItems(text)
    }

    /** Bible maps: the site's bibley-maps-data.json (downloaded once, then cached like the other reference files). */
    @Volatile private var mapsData: com.bibley.feature.reference.data.MapsData? = null
    suspend fun maps(): com.bibley.feature.reference.data.MapsData =
        mapsData ?: kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) {
            com.bibley.feature.reference.data.MapsData.parse(files.json(com.bibley.feature.reference.data.MapsData.FILE))
        }.also { mapsData = it }

    fun mapsIfLoaded(): com.bibley.feature.reference.data.MapsData? = mapsData

    /** Timelines, bundled (TL in bibley-maps.js). */
    val timelines: com.bibley.feature.reference.data.Timelines by lazy {
        com.bibley.feature.reference.data.Timelines.parse(kotlinx.serialization.json.Json.parseToJsonElement(
            String(bundled.read(com.bibley.feature.reference.data.Timelines.FILE) ?: error("maps-timelines.json missing"))))
    }

    /** Settings > Explore > Maps & timelines (bibley_explore_v1.maps, on unless false). */
    fun mapsOn(): kotlinx.coroutines.flow.Flow<Boolean> = kv.observe("bibley_explore_v1").map { raw ->
        val o = raw?.let { runCatching { kotlinx.serialization.json.Json.parseToJsonElement(it) as? kotlinx.serialization.json.JsonObject }.getOrNull() }
        (o?.get("maps") as? kotlinx.serialization.json.JsonPrimitive)?.content != "false"
    }

    /** The Lost Books warning is shown once per app session, like the web (it is not stored). */
    @Volatile var lostWarningAccepted = false
}

/** Disk cache in the app's cache folder: Android may clear it when space is low, and the files download again. */
class FileCache(private val dir: File) : RefDiskCache {
    private fun f(name: String) = File(dir, name.replace('/', '_'))
    override fun read(name: String): ByteArray? = f(name).takeIf { it.isFile }?.readBytes()
    override fun write(name: String, bytes: ByteArray) {
        dir.mkdirs()
        val tmp = File(dir, name.replace('/', '_') + ".part")
        tmp.writeBytes(bytes)
        tmp.renameTo(f(name))
    }
    override fun ageMs(name: String): Long? = f(name).takeIf { it.isFile }?.let { System.currentTimeMillis() - it.lastModified() }
}

val LocalRefGraph = staticCompositionLocalOf<RefGraph?> { null }

@Composable
fun refGraph(): RefGraph {
    LocalRefGraph.current?.let { return it }
    val platform = refPlatform()
    return remember(platform) { platform.graph() }
}
