package com.bibley.core.bible

import java.io.ByteArrayInputStream
import java.net.URLEncoder
import java.text.Normalizer
import java.util.zip.GZIPInputStream

internal actual fun decomposeNfd(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFD)

internal actual fun gunzip(bytes: ByteArray): ByteArray = GZIPInputStream(ByteArrayInputStream(bytes)).use { it.readBytes() }

internal actual fun formUrlEncode(s: String): String = URLEncoder.encode(s, "UTF-8")

internal actual fun readResourceText(path: String): String =
    VersionCatalog::class.java.getResourceAsStream(path)!!.bufferedReader().use { it.readText() }
