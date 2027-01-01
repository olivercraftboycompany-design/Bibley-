package com.bibley.core.bible

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

class PlatformTest {
    @Test fun searchNormalizationDropsAccentsAndPunctuation() {
        assertEquals("λογος and the word", normalize("Λόγος, and the Word!"))
    }

    @Test fun gunzipRoundTrips() {
        val raw = "In the beginning".encodeToByteArray()
        val out = ByteArrayOutputStream()
        GZIPOutputStream(out).use { it.write(raw) }
        assertArrayEquals(raw, gunzip(out.toByteArray()))
    }

    @Test fun urlEncodingMatchesTheNetApiQuery() {
        assertEquals("1+Samuel+3", formUrlEncode("1 Samuel 3"))
    }
}
