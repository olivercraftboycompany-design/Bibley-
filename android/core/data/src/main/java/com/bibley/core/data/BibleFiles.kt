package com.bibley.core.data

import android.content.Context
import com.bibley.core.bible.BibleFileCache
import com.bibley.core.bible.BundledBibles
import com.bibley.core.bible.BundledFiles
import java.io.File
import java.io.FileNotFoundException

/** The repo bibles folder (.json.gz files), packed into the APK under assets/bibles/ by app/build.gradle.kts. */
class AssetBibles(private val context: Context) : BundledBibles {
    // The build unpacks .gz assets and drops the suffix, so the APK holds bibles/<id>.json. The parser reads either.
    override fun open(id: String): ByteArray? = read("bibles/$id.json") ?: read("bibles/$id.json.gz")

    private fun read(path: String): ByteArray? = try {
        context.assets.open(path).use { it.readBytes() }
    } catch (e: FileNotFoundException) { null }
}

/** Downloaded Bibles in app storage (not cache: the user expects them offline). */
class DiskBibleCache(context: Context) : BibleFileCache {
    private val dir = File(context.filesDir, "bibles").apply { mkdirs() }
    override fun read(id: String): ByteArray? = File(dir, "$id.json.gz").takeIf { it.isFile }?.readBytes()
    override fun write(id: String, bytes: ByteArray) {
        val tmp = File(dir, "$id.json.gz.part")
        tmp.writeBytes(bytes)
        tmp.renameTo(File(dir, "$id.json.gz"))
    }
}

/** The web's reader data files, packed under assets/data/ (see app/build.gradle.kts). */
class AssetDataFiles(private val context: Context) : BundledFiles {
    override fun open(name: String): ByteArray? = try {
        context.assets.open("data/$name").use { it.readBytes() }
    } catch (e: FileNotFoundException) { null }
}
