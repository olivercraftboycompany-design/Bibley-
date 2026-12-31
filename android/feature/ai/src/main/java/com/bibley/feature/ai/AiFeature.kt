package com.bibley.feature.ai

import android.content.Context
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Routes

/**
 * The native Study Assistant chat (route [Routes.AI]). Call Bibley, deep study, the write helper and the in-browser
 * On-device model stay in the web app for now: the chat hands those questions to the web chat, in the same conversation.
 */
object AiFeature : Feature {
    @Volatile var host: AiHost = NoHost
        private set

    /** The app gives its host (Phone AI engine + the live page) here, in Features.kt. */
    fun with(host: AiHost): AiFeature { this.host = host; return this }

    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.AI) { nav, _ -> AiRoute(nav) },
    )

    /** Until the app gives a host: no Phone AI, history in memory only. */
    private object NoHost : AiHost {
        override fun phone(context: Context): PhoneEngine? = null
        override suspend fun runInPage(context: Context, promiseExpr: String): String? = null
        override fun hasNativeScreen(route: String) = false
    }
}
