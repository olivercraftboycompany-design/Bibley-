package com.bibley.feature.notes

import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.notes.data.HighlightColors
import com.bibley.feature.notes.data.NotebookKeys

/** A real-looking web localStorage dump (fields exactly as bibley-study-notebook.js / bibley-features.js write them). */
object Fixtures {
    // 2024 timestamps, so dates always print with a year ("Mar 4, 2024") whatever day CI runs.
    const val T = 1_709_560_800_000L // 2024-03-04

    val notebooks = """[{"id":"nb_main","name":"My Study","color":"gold","created":$T},{"id":"nb_rom","name":"Romans study","color":"sage","created":$T,"cover":"x"}]"""

    val notes = """[
      {"id":"sn_1","nb":"nb_main","title":"Sermon: Love never fails","body":"# Sermon\nSpeaker: Pastor Dan\nPassage: 1 Corinthians 13:4-7\n\n## Main points\n1. Love is **patient**\n2. Love is *kind*\n\n> \"Love never fails.\" \u2014 1 Corinthians 13:8\n\n> [!PRAYER] Help me love well\n\n## Takeaways\n- [x] Call Mum\n- [ ] Read John 15","tags":["love","sermon"],"pinned":true,"tpl":"sermon","created":${T},"updated":${T + 3_600_000},"futureField":{"keep":1}},
      {"id":"sn_2","nb":"nb_rom","title":"Romans 8 notes","body":"No condemnation (Romans 8:1). Nothing can separate us, see Rom 8:38-39.","tags":["grace"],"pinned":false,"tpl":"blank","created":${T - 86_400_000},"updated":${T - 86_400_000}},
      {"id":"sn_3","nb":"nb_main","title":"Private prayer list","body":"","lock":{"v":2,"salt":"abc","ct":"zzz"},"tags":[],"pinned":false,"tpl":"prayer","created":${T - 172_800_000},"updated":${T - 172_800_000}},
      {"id":"sn_4","nb":"nb_main","title":"Old draft","body":"something","tags":[],"pinned":false,"tpl":"blank","created":${T - 900_000_000},"updated":${T - 900_000_000},"trash":true,"trashedAt":${T - 900_000_000}},
      {"id":"sn_gone","purged":true,"updated":${T}}
    ]"""

    val meta = """{"pins":{},"converted":{},"mode":"write","sort":"recent","paper":"clean"}"""

    val verseNotes = """{"John-3-16":{"text":"The heart of the gospel.","ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"verseText":"For God so loved the world, that he gave his only begotten Son","version":"kjv","updated":${T - 5_000_000},"added":${T - 9_000_000}}}"""

    val highlights = """{
      "John-3-16":{"color":"yellow","text":"For God so loved the world, that he gave his only begotten Son","ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"bookName":"John","added":${T - 1000}},
      "Psalms-23-1":{"color":"green","text":"The LORD is my shepherd; I shall not want.","ref":"Psalm 23:1","bookIdx":18,"chapter":23,"verseNum":1,"bookName":"Psalm","added":${T - 2000}},
      "Romans-8-28":{"color":"blue","text":"And we know that all things work together for good to them that love God","ref":"Romans 8:28","bookIdx":44,"chapter":8,"verseNum":28,"bookName":"Romans","added":${T - 3000}},
      "Philippians-4-13":{"color":"yellow","text":"I can do all things through Christ which strengtheneth me.","ref":"Philippians 4:13","bookIdx":49,"chapter":4,"verseNum":13,"bookName":"Philippians","added":${T - 4000}}
    }"""

    val verseBookmarks = """{"Isaiah-40-31":{"ref":"Isaiah 40:31","bookIdx":22,"chapter":40,"verseNum":31,"text":"But they that wait upon the LORD shall renew their strength","version":"kjv","added":${T - 500}}}"""
    val chapterBookmarks = """[{"bookIdx":18,"chapter":23,"bookName":"Psalm","added":${T - 700}}]"""
    val labels = """{"pink":{"name":"Prayers answered","updated":$T}}"""

    fun store() = InMemoryKvStore(mapOf(
        NotebookKeys.NOTEBOOKS to notebooks, NotebookKeys.NOTES to notes, NotebookKeys.META to meta, NotebookKeys.VERSE_NOTES to verseNotes,
        WebKeys.HIGHLIGHTS to highlights, WebKeys.VERSE_BOOKMARKS to verseBookmarks, WebKeys.BOOKMARKS to chapterBookmarks,
        HighlightColors.LABELS_KEY to labels,
    ))
}

class RecordingNavigator : Navigator {
    val opened = ArrayList<Pair<String, Map<String, String>>>()
    val web = ArrayList<String>()
    var backs = 0
    override fun open(route: String, args: Map<String, String>) { opened += route to args }
    override fun openWeb(script: String) { web += script }
    override fun back(): Boolean { backs++; return true }
}
