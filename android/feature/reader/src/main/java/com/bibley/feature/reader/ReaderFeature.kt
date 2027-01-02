package com.bibley.feature.reader

import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes

/** The native reader. Everything it doesn't do yet (verse notes, share, study, AI, audio…) opens the web's own screens. */
object ReaderFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.READER) { nav, args -> ReaderRoute(nav, args) },
    )
}
