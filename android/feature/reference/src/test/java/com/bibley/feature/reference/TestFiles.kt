package com.bibley.feature.reference

import com.bibley.core.network.Http
import com.bibley.core.network.HttpException
import com.bibley.feature.reference.data.RefBundled
import com.bibley.feature.reference.data.RefDiskCache
import com.bibley.feature.reference.data.RefFiles
import java.io.File

/** The web app's files at the repository root (tests run in android/feature/reference). */
object Repo {
    val root: File = generateSequence(File("").absoluteFile) { it.parentFile }.first { File(it, "eastons-dictionary-index.json").isFile }
    val assets = File("src/main/assets").absoluteFile
}

/** "Network" that serves the web app's files from the repository, counting requests. */
class RepoHttp(var online: Boolean = true) : Http {
    val requests = mutableListOf<String>()
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray {
        requests += url
        if (!online) throw java.io.IOException("offline")
        val f = File(Repo.root, url.substringAfter(RefFiles.SITE))
        if (!f.isFile) throw HttpException(404, url)
        return f.readBytes()
    }
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int) = error("no")
}

class MemDisk : RefDiskCache {
    val files = HashMap<String, Pair<ByteArray, Long>>()
    var now = 0L
    override fun read(name: String) = files[name]?.first
    override fun write(name: String, bytes: ByteArray) { files[name] = bytes to now }
    override fun ageMs(name: String) = files[name]?.let { now - it.second }
}

val AssetBundled = RefBundled { name -> File(Repo.assets, name).takeIf { it.isFile }?.readBytes() }

fun repoFiles(http: Http = RepoHttp(), disk: RefDiskCache = MemDisk(), bundled: RefBundled = AssetBundled) = RefFiles(http, disk, bundled)
