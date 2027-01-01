package com.bibley.feature.grow

import android.content.Context
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.grow.data.AiAnswer
import com.bibley.feature.grow.data.PlanInfo
import com.bibley.feature.grow.platform.rememberAndroidGrowEnv
import com.bibley.feature.grow.ui.CalendarScreen
import com.bibley.feature.grow.ui.FastingScreen
import com.bibley.feature.grow.ui.ProphecyScreen

/** What Grow needs from the app, because features never depend on each other (plans, the AI, the live page). */
interface GrowHost {
    /** The active reading plan from bibley_plan_v1 and bibley_myplans_v1, or null. */
    fun plan(planRaw: String?, myPlansRaw: String?): PlanInfo? = null

    /** Whether Bibley's safety check says this needs help options rather than an AI answer. */
    suspend fun crisis(context: Context, text: String): Boolean = false

    suspend fun ask(context: Context, system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): AiAnswer =
        throw IllegalStateException("no-ai")
}

/** Calendar, Fasting and the Prophecy Finder, native. */
object GrowFeature : Feature {
    @Volatile var host: GrowHost = object : GrowHost {}
        private set

    fun with(host: GrowHost): GrowFeature { this.host = host; return this }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.CALENDAR) { nav, args -> CalendarScreen(nav, rememberAndroidGrowEnv(), args["day"]) },
        NativeScreen(Routes.FASTING) { nav, _ -> FastingScreen(nav, rememberAndroidGrowEnv()) },
        NativeScreen(Routes.PROPHECY) { nav, args -> ProphecyScreen(nav, rememberAndroidGrowEnv(), args["q"].orEmpty(), args["cat"].orEmpty()) },
    )
}
