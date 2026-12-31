package com.bibley.app

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import org.json.JSONArray
import java.io.File

/** Android's share sheet for text and for files (verse images, recap stories, notebook exports). */
object Sharing {
    private const val MAX_AGE_MS = 60 * 60_000L

    fun safeName(name: String): String =
        name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]"), "_").trim().take(120).ifBlank { "download" }

    fun shareText(a: MainActivity, title: String?, body: String) {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, body)
        if (!title.isNullOrBlank()) send.putExtra(Intent.EXTRA_SUBJECT, title)
        a.startActivity(Intent.createChooser(send, title?.ifBlank { null } ?: "Share"))
    }

    /** Writes the files to cache/share and opens the share sheet. Called on the bridge thread. */
    fun shareFiles(a: MainActivity, title: String?, text: String?, files: JSONArray): Boolean {
        if (files.length() == 0) return false
        val dir = File(a.cacheDir, "share").apply { mkdirs() }
        val cutoff = System.currentTimeMillis() - MAX_AGE_MS
        dir.listFiles()?.filter { it.lastModified() < cutoff }?.forEach { it.deleteRecursively() }
        val batch = File(dir, System.currentTimeMillis().toString()).apply { mkdirs() }

        val uris = ArrayList<Uri>()
        val types = mutableSetOf<String>()
        for (i in 0 until files.length()) {
            val f = files.getJSONObject(i)
            val bytes = Base64.decode(f.optString("b64"), Base64.DEFAULT)
            val out = File(batch, safeName(f.optString("name").ifBlank { "bibley-$i" })).apply { writeBytes(bytes) }
            uris += FileProvider.getUriForFile(a, a.packageName + ".files", out)
            types += f.optString("type").ifBlank { "application/octet-stream" }
        }

        val send = if (uris.size == 1) {
            Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris[0])
        } else {
            Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris)
        }
        send.type = commonType(types)
        if (!text.isNullOrBlank()) send.putExtra(Intent.EXTRA_TEXT, text)
        if (!title.isNullOrBlank()) send.putExtra(Intent.EXTRA_SUBJECT, title)
        send.clipData = ClipData.newRawUri(title.orEmpty(), uris[0]).apply { uris.drop(1).forEach { addItem(ClipData.Item(it)) } }
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        a.runOnUiThread { runCatching { a.startActivity(Intent.createChooser(send, title?.ifBlank { null } ?: "Share")) } }
        return true
    }

    private fun commonType(types: Set<String>): String = when {
        types.size == 1 -> types.first()
        types.map { it.substringBefore('/') }.toSet().size == 1 -> types.first().substringBefore('/') + "/*"
        else -> "*/*"
    }
}
