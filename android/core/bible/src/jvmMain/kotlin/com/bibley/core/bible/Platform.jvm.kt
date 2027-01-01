package com.bibley.core.bible

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.net.URLEncoder
import java.text.Normalizer
import java.util.zip.GZIPInputStream
import java.util.zip.GZIPOutputStream

internal actual fun decomposeNfd(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD)

internal actual fun gunzip(bytes: ByteArray): ByteArray = GZIPInputStream(ByteArrayInputStream(bytes)).use { it.readBytes() }

internal actual fun gzip(bytes: ByteArray): ByteArray =
    ByteArrayOutputStream().also { out -> GZIPOutputStream(out).use { it.write(bytes) } }.toByteArray()

internal actual fun formUrlEncode(s: String): String = URLEncoder.encode(s, "UTF-8")

internal actual fun readResourceText(path: String): String =
    VersionCatalog::class.java.getResourceAsStream(path)!!.bufferedReader().use { it.readText() }
