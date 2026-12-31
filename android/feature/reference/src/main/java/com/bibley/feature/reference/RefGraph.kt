package com.bibley.feature.reference

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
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

    /** The Lost Books warning is shown once per app session, like the web (it is not stored). */
    @Volatile var lostWarningAccepted = false

    companion object {
        @Volatile private var instance: RefGraph? = null

        fun get(context: Context): RefGraph = instance ?: synchronized(this) {
            instance ?: run {
                val app = context.applicationContext
                val data = BibleyData.get(app)
                RefGraph(data.http, FileCache(File(app.cacheDir, "bibley-reference")), RefBundled { name ->
                    runCatching { app.assets.open(name).use { it.readBytes() } }.getOrNull()
                }, data.kv).also { instance = it }
            }
        }
    }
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
    val ctx = LocalContext.current
    return remember { RefGraph.get(ctx) }
}
