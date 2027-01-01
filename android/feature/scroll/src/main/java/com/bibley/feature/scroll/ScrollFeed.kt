package com.bibley.feature.scroll

import com.bibley.core.model.Books
import kotlin.random.Random

/** What the next card should show (the web's nextSpec()). */
sealed interface CardSpec {
    data class Wisdom(val passage: Passage) : CardSpec
    data class Popular(val ref: String) : CardSpec
    data object AnyVerse : CardSpec
}

/** The chips above the feed (design spec 4.8). [books] limits a chip to those books; null = no limit. */
enum class ScrollFilter(val label: String, val books: List<Int>? = null) {
    ALL("All"), PSALMS("Psalms", listOf(18)), GOSPELS("Gospels", (39..42).toList()), WISDOM("Wisdom"), LIKED("Liked"),
}

data class Ref(val bookIdx: Int, val chapter: Int, val from: Int, val to: Int)

private val REF = Regex("^(.+?)\\s+(\\d+):(\\d+)(?:\\s*[-\u2013]\\s*(\\d+))?$")

/** "John 3:16" / "Proverbs 3:5-6", for the fixed lists below (full book names only). */
fun parseScrollRef(s: String): Ref? {
    val m = REF.find(s.trim()) ?: return null
    val name = m.groupValues[1].trim()
    val b = Books.all.indexOfFirst {
        it.name.equals(name, true) || it.key.equals(name, true) || it.displayName.equals(name, true)
    }
    if (b < 0) return null
    val from = m.groupValues[3].toInt()
    return Ref(b, m.groupValues[2].toInt(), from, m.groupValues[4].toIntOrNull() ?: from)
}

val POPULAR: List<String> = ("John 3:16|Jeremiah 29:11|Philippians 4:13|Romans 8:28|Proverbs 3:5|Isaiah 41:10|Psalm 23:1|Matthew 11:28|Joshua 1:9|2 Timothy 1:7|" +
    "Psalm 46:1|Romans 12:2|Isaiah 40:31|Matthew 6:33|1 Corinthians 13:4|Galatians 5:22|Psalm 119:105|Hebrews 11:1|Romans 5:8|Ephesians 2:8|" +
    "John 14:6|Psalm 27:1|Lamentations 3:22|Micah 6:8|1 Peter 5:7|James 1:5|Psalm 34:18|2 Corinthians 5:17|Matthew 5:16|John 16:33|" +
    "Romans 15:13|Philippians 4:6|Psalm 37:4|Deuteronomy 31:6|Isaiah 26:3|Colossians 3:23|Psalm 121:1|Hebrews 13:8|1 John 4:19|Zephaniah 3:17|" +
    "Matthew 5:9|John 1:5|Psalm 139:14|Romans 10:9|2 Corinthians 12:9|Psalm 51:10|Proverbs 16:3|Ecclesiastes 3:1|Isaiah 9:6|John 15:13|" +
    "1 Thessalonians 5:16|Psalm 91:1|Matthew 7:7|Hebrews 4:12|Psalm 16:8|Nahum 1:7|Psalm 100:4|1 John 1:9|James 4:8|Romans 8:38|" +
    "Joshua 24:15|Exodus 14:14|Psalm 145:18|John 8:12|Matthew 28:20|Ephesians 4:32|Colossians 3:2|Psalm 19:14|Isaiah 43:2|Psalm 118:24|" +
    "John 10:10|Romans 12:12|1 Corinthians 10:13|Galatians 6:9|Psalm 55:22|Proverbs 18:10|Mark 10:27|Luke 1:37|John 11:25|Revelation 21:4|" +
    "Psalm 62:1|Isaiah 53:5|2 Chronicles 7:14|Psalm 103:12|Matthew 22:37|1 Peter 2:9|Hebrews 12:1|Psalm 30:5|Genesis 1:1|Romans 6:23|" +
    "James 1:17|Philippians 1:6|Psalm 32:8|Isaiah 55:8|John 13:34|1 John 4:18|Ephesians 6:10|Psalm 4:8|Matthew 6:34|Psalm 73:26").split("|")

val RANDOM_BOOKS: List<Int> = listOf(0, 1, 4, 5, 7, 8, 18, 19, 20, 22, 23, 24, 32, 34, 35) + (39 until 66)

/**
 * The web's feed rules: today's wisdom first, another wisdom passage every 8th card, a random verse every 3rd,
 * otherwise a well-known verse. [chapterText] returns (verse number, text) for a chapter.
 */
class ScrollFeed(
    private val wisdom: List<Passage>,
    private val day: () -> Long,
    private val chapterText: suspend (version: String, bookIdx: Int, chapter: Int) -> List<Pair<Int, String>>,
    private val random: Random = Random.Default,
    private val filter: ScrollFilter = ScrollFilter.ALL,
) {
    private val popQueue = ArrayDeque<String>()
    private val wisdomOrder = ArrayDeque<Passage>()
    private var made = 0
    private val popular: List<String> = filter.books?.let { books -> POPULAR.filter { parseScrollRef(it)!!.bookIdx in books } } ?: POPULAR
    private val randomBooks: List<Int> = filter.books ?: RANDOM_BOOKS

    /** The same sources, narrowed to one chip. */
    fun filtered(filter: ScrollFilter): ScrollFeed = ScrollFeed(wisdom, day, chapterText, random, filter)

    fun nextSpec(): CardSpec {
        val n = made++
        if (filter == ScrollFilter.WISDOM) {
            if (n == 0) Passage.today(wisdom, day())?.let { return CardSpec.Wisdom(it) }
            return nextWisdom()
        }
        if (filter.books != null) return if (n % 3 == 2) CardSpec.AnyVerse else nextPopular()
        if (n == 0) Passage.today(wisdom, day())?.let { return CardSpec.Wisdom(it) }
        if (wisdom.isNotEmpty() && n % 8 == 0) return nextWisdom()
        if (n % 3 == 2) return CardSpec.AnyVerse
        return nextPopular()
    }

    private fun nextWisdom(): CardSpec {
        if (wisdomOrder.isEmpty()) wisdomOrder.addAll(wisdom.shuffled(random))
        return CardSpec.Wisdom(wisdomOrder.removeLast())
    }

    private fun nextPopular(): CardSpec {
        if (popQueue.isEmpty()) popQueue.addAll(popular.shuffled(random))
        return CardSpec.Popular(popQueue.removeLast())
    }

    /** The card's verse, or a popular one if it can't be loaded (3 tries, as the web). Null = couldn't load. */
    suspend fun load(spec: CardSpec, version: String): ScrollItem? {
        repeat(3) { attempt ->
            val s = if (attempt == 0) spec else CardSpec.Popular(popular[random.nextInt(popular.size)])
            try {
                return resolve(s, version)
            } catch (e: kotlin.coroutines.cancellation.CancellationException) {
                throw e
            } catch (e: Exception) {
                // try another verse
            }
        }
        return null
    }

    private suspend fun resolve(spec: CardSpec, version: String): ScrollItem {
        if (spec is CardSpec.Wisdom) {
            val p = spec.passage
            val r = requireNotNull(parseScrollRef(p.ref)) { "bad-ref" }
            return ScrollItem(r.bookIdx, r.chapter, r.from, (r.from..r.to).toList(), p.ref, p.text, "web", p.note, wisdom = true)
        }
        val any = spec is CardSpec.AnyVerse
        var b = 0
        var c = 1
        var v = 0
        if (spec is CardSpec.Popular) {
            val r = requireNotNull(parseScrollRef(spec.ref)) { "bad-ref" }
            b = r.bookIdx; c = r.chapter; v = r.from
        }
        for (tries in 0 until 4) {
            if (any) {
                b = randomBooks[random.nextInt(randomBooks.size)]
                c = 1 + random.nextInt(Books[b].chapters)
            }
            val chapter = chapterText(version, b, c)
            check(chapter.isNotEmpty()) { "no-chapter" }
            if (any) {
                val good = chapter.filter { it.second.length in 71..299 }
                if (good.isEmpty()) continue
                v = good[random.nextInt(good.size)].first
            }
            val text = chapter.firstOrNull { it.first == v }?.second
            if (!text.isNullOrEmpty()) {
                return ScrollItem(b, c, v, listOf(v), "${Books[b].name} $c:$v", text.replace(Regex("\\s+"), " ").trim(), version)
            }
            if (!any) break
        }
        error("verse-not-found")
    }
}
