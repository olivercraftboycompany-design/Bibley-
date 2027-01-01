package com.bibley.feature.scroll

import android.content.Context
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.scroll.ui.LikedScreen
import com.bibley.feature.scroll.ui.ScrollScreen
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/** Scroll verses (the bottom-bar tab) and Liked verses, ported from bibley-scroll.js. */
object ScrollFeature : Feature {
    @Volatile private var controller: ScrollController? = null

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.SCROLL) { nav, _ ->
            val context = LocalContext.current
            ScrollScreen(nav, remember { controller(context) })
        },
        NativeScreen(Routes.LIKED) { nav, _ ->
            val context = LocalContext.current
            LikedScreen(nav, remember { controller(context) })
        },
    )

    private fun controller(context: Context): ScrollController = controller ?: synchronized(this) {
        controller ?: create(context.applicationContext).also { controller = it }
    }

    private fun create(context: Context): ScrollController {
        val data = BibleyData.get(context)
        val wisdom = Passage.parseList(context.assets.open("scroll/wisdom.json").bufferedReader().use { it.readText() })
        val catalog = data.bible.catalog
        val feed = ScrollFeed(
            wisdom,
            day = { Passage.dayNumber(System.currentTimeMillis()) },
            chapterText = { version, b, c -> data.bible.chapter(version, b, c).verses.map { it.number to it.text } },
        )
        return ScrollController(
            feed, ScrollStore(data.kv), data.position, CoroutineScope(SupervisorJob() + Dispatchers.Main),
            versionName = catalog::shortName,
            usable = { catalog[it] != null && it !in MANUSCRIPTS },
        )
    }

    private val MANUSCRIPTS = setOf("hebmss", "grkmss")
}
