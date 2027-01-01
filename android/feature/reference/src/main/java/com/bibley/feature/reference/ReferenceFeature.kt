package com.bibley.feature.reference

import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes
import com.bibley.core.ui.nav.SearchRow
import com.bibley.core.ui.nav.SearchSources
import com.bibley.feature.reference.ui.DictionaryEntryScreen
import com.bibley.feature.reference.ui.DictionaryScreen
import com.bibley.feature.reference.ui.FamilyTreeScreen
import com.bibley.feature.reference.ui.FathersArticleScreen
import com.bibley.feature.reference.ui.FathersCreditsScreen
import com.bibley.feature.reference.ui.FathersFatherScreen
import com.bibley.feature.reference.ui.FathersHomeScreen
import com.bibley.feature.reference.ui.FathersPartScreen
import com.bibley.feature.reference.ui.FathersQuestionScreen
import com.bibley.feature.reference.ui.FathersReadScreen
import com.bibley.feature.reference.ui.FathersWorkScreen
import com.bibley.feature.reference.ui.LexiconScreen
import com.bibley.feature.reference.ui.LexiconWordScreen
import com.bibley.feature.reference.ui.LostBookScreen
import com.bibley.feature.reference.ui.LostBooksAboutScreen
import com.bibley.feature.reference.ui.LostBooksScreen
import com.bibley.feature.reference.ui.LostReadScreen
import com.bibley.feature.reference.ui.ReferenceHubScreen
import com.bibley.feature.reference.ui.AlphaQuizScreen
import com.bibley.feature.reference.ui.BibleMapsScreen
import com.bibley.feature.reference.ui.WordsScreen

/**
 * Routes of the native reference tools. Top-level ones (the hub and each tool) also have a web fallback script in the
 * app's WebFallbacks, so they still open when the native shell is switched off.
 */
object RefRoutes {
    val HUB = Routes.web("reference")
    val DICTIONARY = Routes.web("reference-dictionary")
    val DICTIONARY_ENTRY = Routes.web("reference-dictionary-entry")       // term
    val LEXICON = Routes.web("reference-lexicon")                         // tab = words | alpha
    val LEXICON_WORD = Routes.web("reference-lexicon-word")               // id (H430 / G26)
    val FAMILY = Routes.web("reference-family")                           // focus (person id)
    val FATHERS = Routes.web("reference-fathers")
    val FATHERS_FATHER = Routes.web("reference-fathers-father")           // f
    val FATHERS_WORK = Routes.web("reference-fathers-work")               // w
    val FATHERS_READ = Routes.web("reference-fathers-read")               // w, s
    val FATHERS_PART = Routes.web("reference-fathers-part")               // p
    val FATHERS_QUESTION = Routes.web("reference-fathers-question")       // p, q
    val FATHERS_ARTICLE = Routes.web("reference-fathers-article")         // p, q, a
    val FATHERS_CREDITS = Routes.web("reference-fathers-credits")
    val LOST_BOOKS = Routes.web("reference-lostbooks")
    val LOST_BOOK = Routes.web("reference-lostbooks-book")                // id
    val LOST_READ = Routes.web("reference-lostbooks-read")                // id, c
    val LOST_ABOUT = Routes.web("reference-lostbooks-about")
    /** Daily dose of wisdom: drawn by feature:plans (the app's one wisdom screen, with a Today tab when opened from here). */
    val WISDOM = Routes.web("reference-wisdom")                           // tab = today | past | saved
    val WORDS = Routes.web("reference-words")                             // b, c, v (0-based book, KJV numbering), version
    val ALPHA_QUIZ = Routes.web("reference-lexicon-quiz")                 // lang = he | gr
    /** Bible maps and timelines: view = map | time, mode = all | chapter | route, route (id), tab (timeline). */
    val MAPS = Routes.web("reference-maps")

    /** Web scripts for the top-level routes (registered in the app's WebFallbacks). */
    val webScripts: Map<String, String> = mapOf(
        HUB to "(function(){var b=document.getElementById('bnMoreBtn');if(b){b.click();return true}return false})()",
        DICTIONARY to "(function(){if(window.BibleyDict){BibleyDict.open();return true}return false})()",
        LEXICON to "(function(){if(window.BibleyLexicon){BibleyLexicon.open();return true}return false})()",
        FAMILY to "(function(){if(window.BibleyFamily){BibleyFamily.open();return true}return false})()",
        FATHERS to "(function(){if(window.BibleyFathers){BibleyFathers.open();return true}return false})()",
        LOST_BOOKS to "(function(){if(window.BibleyLostBooks){BibleyLostBooks.open();return true}return false})()",
        WISDOM to "(function(){if(window.BibleyWisdom){BibleyWisdom.pastSheet('past');return true}return false})()",
        MAPS to "(function(){if(window.BibleyMaps){BibleyMaps.open();return true}return false})()",
    )
}

object ReferenceFeature : Feature {
    init {
        // The reader's Search, "Dictionary" chip: Easton's entry names.
        SearchSources.dictionary = { ctx, query ->
            AndroidRefPlatform(ctx.applicationContext).graph().easton.search(query).take(30)
                .map { SearchRow(it.term, it.kindLabel.ifEmpty { "Easton's Bible Dictionary" }, RefRoutes.DICTIONARY_ENTRY, mapOf("term" to it.term)) }
        }
    }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(RefRoutes.HUB) { nav, _ -> ReferenceHubScreen(nav) },
        NativeScreen(RefRoutes.DICTIONARY) { nav, _ -> DictionaryScreen(nav) },
        NativeScreen(RefRoutes.DICTIONARY_ENTRY) { nav, a -> DictionaryEntryScreen(nav, a["term"].orEmpty()) },
        NativeScreen(RefRoutes.LEXICON) { nav, a -> LexiconScreen(nav, a["tab"] ?: "words") },
        NativeScreen(RefRoutes.LEXICON_WORD) { nav, a -> LexiconWordScreen(nav, a["id"].orEmpty()) },
        NativeScreen(RefRoutes.FAMILY) { nav, a -> FamilyTreeScreen(nav, a["focus"]) },
        NativeScreen(RefRoutes.FATHERS) { nav, _ -> FathersHomeScreen(nav) },
        NativeScreen(RefRoutes.FATHERS_FATHER) { nav, a -> FathersFatherScreen(nav, a["f"].orEmpty()) },
        NativeScreen(RefRoutes.FATHERS_WORK) { nav, a -> FathersWorkScreen(nav, a["w"].orEmpty()) },
        NativeScreen(RefRoutes.FATHERS_READ) { nav, a -> FathersReadScreen(nav, a["w"].orEmpty(), a["s"]?.toIntOrNull() ?: 0) },
        NativeScreen(RefRoutes.FATHERS_PART) { nav, a -> FathersPartScreen(nav, a["p"].orEmpty()) },
        NativeScreen(RefRoutes.FATHERS_QUESTION) { nav, a -> FathersQuestionScreen(nav, a["p"].orEmpty(), a["q"].orEmpty()) },
        NativeScreen(RefRoutes.FATHERS_ARTICLE) { nav, a -> FathersArticleScreen(nav, a["p"].orEmpty(), a["q"].orEmpty(), a["a"]?.toIntOrNull() ?: 0) },
        NativeScreen(RefRoutes.FATHERS_CREDITS) { nav, _ -> FathersCreditsScreen(nav) },
        NativeScreen(RefRoutes.LOST_BOOKS) { nav, _ -> LostBooksScreen(nav) },
        NativeScreen(RefRoutes.LOST_BOOK) { nav, a -> LostBookScreen(nav, a["id"].orEmpty()) },
        NativeScreen(RefRoutes.LOST_READ) { nav, a -> LostReadScreen(nav, a["id"].orEmpty(), a["c"]?.toIntOrNull() ?: 0) },
        NativeScreen(RefRoutes.LOST_ABOUT) { nav, _ -> LostBooksAboutScreen(nav) },
        NativeScreen(RefRoutes.WORDS) { nav, a ->
            WordsScreen(nav, a["b"]?.toIntOrNull() ?: 0, a["c"]?.toIntOrNull() ?: 1, a["v"]?.toIntOrNull() ?: 1, a["version"] ?: "kjv")
        },
        NativeScreen(RefRoutes.MAPS) { nav, a -> BibleMapsScreen(nav, a["view"] ?: "map", a["mode"] ?: "all", a["route"], a["tab"]) },
        NativeScreen(RefRoutes.ALPHA_QUIZ) { nav, a -> AlphaQuizScreen(nav, a["lang"] ?: "he") },
    )
}
