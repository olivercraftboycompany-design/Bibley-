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
import com.bibley.feature.plans.ui.ImageMakerScreen
import com.bibley.feature.plans.ui.OldMemorizeListScreen
import com.bibley.feature.plans.ui.OldMemorizeScreen
import com.bibley.feature.plans.ui.PlanMakerScreen
import com.bibley.feature.plans.ui.PlanManageScreen
import com.bibley.feature.plans.ui.PlanQuizScreen
import com.bibley.feature.plans.ui.ProgressScreen
import com.bibley.feature.plans.ui.RecapScreen
import com.bibley.feature.plans.platform.PlansAndroid
import android.content.Context
import kotlinx.coroutines.flow.Flow

/**
 * Today, Plans, Memory verses, the Plan maker (make, quiz, manage), Recap and recap stories, Reading progress, the
 * verse image maker and the older Memorize tool, native. Still on the web: Settings tips, calendar and fasting.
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
        NativeScreen(PlanRoutes.PLAN_MAKER) { nav, args -> WithEnv { PlanMakerScreen(nav, args) } },
        NativeScreen(PlanRoutes.PLAN_MANAGE) { nav, args -> WithEnv { PlanManageScreen(nav, args["id"].orEmpty()) } },
        NativeScreen(PlanRoutes.PLAN_QUIZ) { nav, args -> WithEnv { PlanQuizScreen(nav, args["first"] == "1") } },
        NativeScreen(PlanRoutes.RECAP) { nav, args -> WithEnv { RecapScreen(nav, args) } },
        NativeScreen(PlanRoutes.PROGRESS) { nav, args -> WithEnv { ProgressScreen(nav, args) } },
        NativeScreen(PlanRoutes.IMAGE_MAKER) { nav, args -> WithEnv { ImageMakerScreen(nav, args) } },
        NativeScreen(PlanRoutes.MEMORIZE) { nav, args -> WithEnv { OldMemorizeScreen(nav, args) } },
        NativeScreen(PlanRoutes.MEMORIZE_LIST) { nav, _ -> WithEnv { OldMemorizeListScreen(nav) } },
    )

    /** Not a badge: keeps audio's "Keep playing follows today's plan" hook (Playback.nextReading) in step for the app's life. */
    override fun tabBadges(context: Context): Flow<Map<String, Int>> = PlansAndroid.playbackHook(context)
}

/** Each screen gets its environment from the Android seam (platform/PlansAndroid.kt); a desktop shell provides its own. */
@Composable
private fun WithEnv(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalPlansEnvFactory provides { rememberAndroidPlansEnv() }, content = content)
}
