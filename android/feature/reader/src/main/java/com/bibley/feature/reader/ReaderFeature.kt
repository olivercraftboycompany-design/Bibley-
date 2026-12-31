package com.bibley.feature.reader

import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen

/** The native reader (Phase 1). Until its screen is registered here, the reader is the web app's. */
object ReaderFeature : Feature {
    override val screens: List<NativeScreen> = emptyList()
}
