package com.bibley.feature.plans

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.ReadingHooks
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Playback
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.plans.data.PlanReading
import com.bibley.feature.plans.data.PlansRepository
import com.bibley.feature.plans.platform.rememberAndroidPlansEnv
import com.bibley.feature.plans.ui.LocalPlansEnvFactory
import com.bibley.feature.plans.ui.MemoryCardScreen
import com.bibley.feature.plans.ui.MemoryListScreen
import com.bibley.feature.plans.ui.PlanRoutes
import com.bibley.feature.plans.ui.PlansScreen
import com.bibley.feature.plans.ui.ReviewScreen
import com.bibley.feature.plans.ui.TodayScreen
import com.bibley.feature.plans.ui.WISDOM_HUB_ROUTE
import com.bibley.feature.plans.ui.WisdomPastScreen

/**
 * Today, Plans and Memory verses, native. Still on the web (opened with Navigator.openWeb): Plan maker and its quiz,
 * recaps and recap stories, the Reading progress screen, calendar, fasting, image maker, and the reader itself.
 */
object PlansFeature : Feature {
    init { ReadingHooks.plans = PlanReading() }
    fun installPlayback(context: Context) {
        val app = context.applicationContext
        Playback.nextReading = { book, chapter -> PlansRepository(BibleyData.get(app).kv).nextReading(book, chapter) }
    }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.TODAY) { nav, _ -> WithEnv { TodayScreen(nav) } },
        NativeScreen(Routes.PLANS) { nav, _ -> WithEnv { PlansScreen(nav) } },
        NativeScreen(PlanRoutes.MEMORY) { nav, _ -> WithEnv { MemoryListScreen(nav) } },
        NativeScreen(PlanRoutes.MEMORY_CARD) { nav, args -> WithEnv { MemoryCardScreen(nav, args["id"].orEmpty()) } },
        NativeScreen(PlanRoutes.REVIEW) { nav, args -> WithEnv { ReviewScreen(nav, args) } },
        NativeScreen(PlanRoutes.WISDOM) { nav, _ -> WithEnv { WisdomPastScreen(nav) } },
        // The Study tools' "Daily dose of wisdom" (feature:reference's route) opens this same screen, with a Today tab.
        NativeScreen(WISDOM_HUB_ROUTE) { nav, args -> WithEnv { WisdomPastScreen(nav, startTab = args["tab"] ?: "today", showToday = true) } },
    )
}

/** Each screen gets its environment from the Android seam (platform/PlansAndroid.kt); a desktop shell provides its own. */
@Composable
private fun WithEnv(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPlansEnvFactory provides { rememberAndroidPlansEnv() }, content = content)
}
