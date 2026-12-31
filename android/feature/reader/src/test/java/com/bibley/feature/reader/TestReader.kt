package com.bibley.feature.reader

import com.bibley.core.bible.BibleFileCache
import com.bibley.core.bible.BibleRepository
import com.bibley.core.bible.BundledBibles
import com.bibley.core.bible.ReaderExtras
import com.bibley.core.model.store.BookmarksRepository
import com.bibley.core.model.store.HighlightsRepository
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.network.Http
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.CoroutineScope
import java.io.File

/** The repo root (tests run in android/feature/reader): the web's bibles/ and data files are read from there. */
internal val repoRoot = File("../../..")

internal object NoNet : Http {
    override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int): ByteArray = throw java.io.IOException("offline test")
    override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int): String =
        throw java.io.IOException("offline test")
}

internal class RecordingNav : Navigator {
    val opened = mutableListOf<String>()
    val scripts = mutableListOf<String>()
    override fun open(route: String, args: Map<String, String>) { opened += route }
    override fun openWeb(script: String) { scripts += script }
    override fun back() = false
}

internal fun testBible() = BibleRepository(
    NoNet,
    BundledBibles { File(repoRoot, "bibles/$it.json.gz").takeIf { f -> f.isFile }?.readBytes() },
    object : BibleFileCache { override fun read(id: String): ByteArray? = null; override fun write(id: String, bytes: ByteArray) {} },
)

internal fun testExtras() = ReaderExtras { File(repoRoot, it).takeIf { f -> f.isFile }?.readBytes() }

internal fun testController(scope: CoroutineScope, kv: InMemoryKvStore) = ReaderController(
    scope, testBible(), testExtras(), kv, HighlightsRepository(kv), BookmarksRepository(kv), ReadingPositionRepository(kv), clock = { 0L },
)

/**
 * waitUntil that also runs the main looper: under Robolectric the test is on the main thread and work posted back to
 * Dispatchers.Main (a chapter finished loading on a background thread) only runs when the looper is idled.
 */
internal fun androidx.compose.ui.test.junit4.ComposeContentTestRule.await(timeoutMs: Long = 20_000, condition: () -> Boolean) =
    waitUntil(timeoutMs) { org.robolectric.shadows.ShadowLooper.idleMainLooper(); condition() }
