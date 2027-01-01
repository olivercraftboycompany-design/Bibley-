package com.bibley.app

import com.bibley.core.ui.nav.Feature
import com.bibley.feature.account.AccountFeature
import com.bibley.feature.fellowship.FellowshipFeature
import com.bibley.feature.plans.PlansFeature
import com.bibley.feature.audio.AudioFeature
import com.bibley.feature.notebook.NotebookFeature
import com.bibley.feature.notes.NotesFeature
import com.bibley.feature.ai.AiFeature
import com.bibley.feature.reader.ReaderFeature
import com.bibley.feature.settings.SettingsFeature
import com.bibley.feature.reference.ReferenceFeature
import com.bibley.feature.scroll.ScrollFeature
import com.bibley.feature.grow.GrowFeature

/** Every native feature module. Add yours on its own line; any route it does not provide stays on the web fallback. */
object Features {
    init { com.bibley.core.ui.nav.AiAssist.provider = AppAiAssist::assistant }

    val all: List<Feature> = listOf(
        ReaderFeature,
        AccountFeature,
        FellowshipFeature,
        PlansFeature,
        AudioFeature,
        NotebookFeature,
        SettingsFeature,
        NotesFeature,
        AiFeature.with(AppAiHost),
        ReferenceFeature,
        ScrollFeature,
        GrowFeature.with(AppGrowHost),
    )
}
