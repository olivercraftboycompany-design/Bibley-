package com.bibley.core.model

/** A heading inside a chapter, as the web's offline Bibles carry it (x.h): at a character [offset] of the verse. */
data class VerseHeading(val offset: Int, val text: String, val kind: String)

/** A verse a translation leaves out, shown as a note (x.o in the offline Bibles). */
data class OmittedVerse(val verse: Int, val note: String)

data class Verse(
    val number: Int,
    val text: String,
    /** Psalm superscription etc. shown above the first verse (x.t). */
    val title: String? = null,
    val headings: List<VerseHeading> = emptyList(),
    /** Verses combined into one in this translation (x.c), e.g. 17..18. */
    val range: IntRange? = null,
    val omittedAfter: List<OmittedVerse> = emptyList(),
    /** Left-out verses that come before the chapter's first printed verse (the web's omitBefore). */
    val omittedBefore: List<OmittedVerse> = emptyList(),
)

data class Chapter(val version: String, val bookIdx: Int, val chapter: Int, val verses: List<Verse>, val nativeBookName: String? = null)

/** Where a version's text comes from; same rules as the web's externalChapter(). */
enum class TextSource { BUNDLED, REMOTE_FILE, BOLLS, HELLOAO, NET, BIBLE_API, MANUSCRIPT }

data class BibleVersion(
    val id: String,
    val label: String,
    val group: String,
    val lang: String = "en",
    val rtl: Boolean = false,
    val source: TextSource,
    val license: String? = null,
)
