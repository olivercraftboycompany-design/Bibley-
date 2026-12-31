package com.bibley.feature.plans

import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.plans.ui.MemoryCardScreen
import com.bibley.feature.plans.ui.MemoryListScreen
import com.bibley.feature.plans.ui.PlanRoutes
import com.bibley.feature.plans.ui.PlansScreen
import com.bibley.feature.plans.ui.ReviewScreen
import com.bibley.feature.plans.ui.TodayScreen
import com.bibley.feature.plans.ui.WisdomPastScreen

/**
 * Today, Plans and Memory verses, native. Still on the web (opened with Navigator.openWeb): Plan maker and its quiz,
 * recaps and recap stories, the Reading progress screen, calendar, fasting, image maker, and the reader itself.
 */
object PlansFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.TODAY) { nav, _ -> TodayScreen(nav) },
        NativeScreen(Routes.PLANS) { nav, _ -> PlansScreen(nav) },
        NativeScreen(PlanRoutes.MEMORY) { nav, _ -> MemoryListScreen(nav) },
        NativeScreen(PlanRoutes.MEMORY_CARD) { nav, args -> MemoryCardScreen(nav, args["id"].orEmpty()) },
        NativeScreen(PlanRoutes.REVIEW) { nav, args -> ReviewScreen(nav, args) },
        NativeScreen(PlanRoutes.WISDOM) { nav, _ -> WisdomPastScreen(nav) },
    )
}
