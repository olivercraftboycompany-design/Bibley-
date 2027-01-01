package com.bibley.feature.scroll

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.ReadingPositionRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

class ScrollCard(val spec: CardSpec) {
    var item by mutableStateOf<ScrollItem?>(null)
    var failed by mutableStateOf(false)
    internal var loading = false
}

/**
 * The feed's state. Kept for the life of the app (see [ScrollFeature]), so leaving Scroll and coming back shows the
 * same card, as the web's overlay does.
 */
class ScrollController(
    private val feed: ScrollFeed,
    val store: ScrollStore,
    private val position: ReadingPositionRepository,
    private val scope: CoroutineScope,
    /** Short translation name, the web's vname(). */
    val versionName: (String) -> String,
    /** Versions this app can't draw natively (original-language manuscripts) fall back to KJV. */
    private val usable: (String) -> Boolean = { true },
    private val clock: () -> Long = System::currentTimeMillis,
) {
    val cards = mutableStateListOf<ScrollCard>()
    var page = 0
    var version by mutableStateOf("kjv")
        private set

    suspend fun open() {
        version = currentVersion()
        if (cards.isEmpty()) more(5)
        show(page)
    }

    private suspend fun currentVersion(): String = position.versionA()?.takeIf { it.isNotBlank() && usable(it) } ?: "kjv"

    private fun more(n: Int) = repeat(n) { cards += ScrollCard(feed.nextSpec()) }

    /** The card on screen changed: keep the feed long enough and load this card and the next three. */
    fun show(index: Int) {
        page = index
        if (cards.isEmpty()) return
        if (index + 4 >= cards.size) more(4)
        for (i in index..minOf(index + 3, cards.lastIndex)) load(cards[i])
    }

    private fun load(card: ScrollCard) {
        if (card.item != null || card.loading) return
        card.loading = true
        card.failed = false
        scope.launch {
            try {
                val item = feed.load(card.spec, version)
                card.item = item
                card.failed = item == null
            } finally {
                card.loading = false
            }
        }
    }

    /** Opens the reader on a verse: saves the position the reader follows, then returns the route's arguments. */
    suspend fun jumpArgs(bookIdx: Int, chapter: Int, verse: Int?, ref: String): Map<String, String> {
        position.save(bookIdx, chapter, position.versionA() ?: "kjv", verse, clock())
        return buildMap {
            put("book", bookIdx.toString()); put("chapter", chapter.toString())
            verse?.let { put("verse", it.toString()) }
            put("ref", ref)
        }
    }

    fun quote(it: ScrollItem): String = "\"${it.text}\" - ${it.ref} (${versionName(it.version)})"

    /** Explain stays on the web: its verse sheet has Explain, Simple, Ask, Related, Prayer and Words. */
    fun explainScript(it: ScrollItem): String {
        val t = JsonObject(
            mapOf(
                "bookIdx" to JsonPrimitive(it.bookIdx), "chapter" to JsonPrimitive(it.chapter), "verseNum" to JsonPrimitive(it.verseNum),
                "verses" to JsonArray(it.verses.map(::JsonPrimitive)), "ref" to JsonPrimitive(it.ref), "text" to JsonPrimitive(it.text),
                "version" to JsonPrimitive(it.version),
            ),
        )
        val json = BibleyJson.encodeToString(JsonElement.serializer(), t)
        return "(function(){var t=$json;var go=function(){var A=window.BibleyVerseAI;if(!A)return false;A.open(t,'explain');return true};" +
            "if(!go()&&window.BibleyLazy){window.BibleyLazy.load().then(go)}})()"
    }
}
