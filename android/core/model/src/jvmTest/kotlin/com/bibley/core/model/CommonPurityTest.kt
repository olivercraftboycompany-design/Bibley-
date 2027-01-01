package com.bibley.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * With only a JVM target the compiler would accept java.* in commonMain, so this guards the three shared modules.
 */
class CommonPurityTest {
    private val banned = Regex("""(^import\s+(java|javax|android|androidx|dalvik)\.)|\b(java|javax|android)\.[a-z]+\.|\bMath\.|\bSystem\.|\bsynchronized\s*\(|::class\.java|@Jvm""")

    @Test fun commonMainHasNoPlatformApis() {
        val found = ArrayList<String>()
        for (m in listOf("model", "network", "bible")) {
            val dir = File("../$m/src/commonMain")
            assertTrue("missing $dir", dir.isDirectory)
            dir.walk().filter { it.extension == "kt" }.forEach { f ->
                f.readLines().forEachIndexed { i, line ->
                    val code = line.trim()
                    if (code.startsWith("*") || code.startsWith("/*") || code.startsWith("//")) return@forEachIndexed
                    if (banned.containsMatchIn(code)) found += "${f.path}:${i + 1} $code"
                }
            }
        }
        assertEquals(emptyList<String>(), found)
    }
}
