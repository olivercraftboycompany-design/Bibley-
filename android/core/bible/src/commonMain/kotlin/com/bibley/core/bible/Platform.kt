package com.bibley.core.bible

/** What this module needs from the platform. */

/** Unicode canonical decomposition (NFD), so accents can be stripped for search. */
internal expect fun decomposeNfd(s: String): String

internal expect fun gunzip(bytes: ByteArray): ByteArray

internal expect fun gzip(bytes: ByteArray): ByteArray

/** application/x-www-form-urlencoded, UTF-8 (a space becomes "+"). */
internal expect fun formUrlEncode(s: String): String

/** A UTF-8 text file shipped inside this module, by absolute resource path. */
internal expect fun readResourceText(path: String): String
