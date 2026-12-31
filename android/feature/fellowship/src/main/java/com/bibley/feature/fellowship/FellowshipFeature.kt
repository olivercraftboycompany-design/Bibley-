package com.bibley.feature.fellowship

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleStartEffect
import com.bibley.core.data.BibleyData
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.nav.Feature
import com.bibley.core.ui.nav.NativeScreen
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

/**
 * Native Fellowship (chats, servers, channels, live messages). Voice/video calls, friends, shared notes, discover,
 * server settings and message actions open the web's own Fellowship (WebFs).
 */
object FellowshipFeature : Feature {
    override val screens: List<NativeScreen> = listOf(
        NativeScreen(Routes.FELLOWSHIP) { nav, _ -> FellowshipRoute(nav) },
    )

    /**
     * The Fellowship tab's red count, as the web dock shows it. It reads the web's own cache (which the web's
     * background poll keeps fresh on every screen) plus the @mention counts native Fellowship last heard, so it costs
     * no extra requests.
     */
    override fun tabBadges(context: Context): Flow<Map<String, Int>> {
        val data = BibleyData.get(context)
        return combine(data.kv.observe(FsKeys.CACHE), data.kv.observe(WebKeys.ACCOUNT), FellowshipHolder.mentions) { cache, acct, m ->
            mapOf(Routes.FELLOWSHIP to tabBadge(cache, acct, m))
        }.distinctUntilChanged()
    }
}

/*
 * The Android seam of this feature (Kotlin Multiplatform rule): Context, BibleyData, the system back button and the
 * lifecycle live here. Everything else (FsApi, FsStore, FellowshipController, FellowshipScreen, LiveRooms) has no
 * android.* imports; the live socket is OkHttp behind the LiveRooms interface, which runs on desktop JVM too.
 */

/** One controller for the app's life, so the open chat survives a trip to a web screen (a call, a friend's page). */
internal object FellowshipHolder {
    @Volatile private var instance: FellowshipController? = null
    /** The Worker's @mention counts as native Fellowship last heard them (for the tab badge). */
    val mentions = MutableStateFlow<Mentions?>(null)
    fun get(context: Context): FellowshipController = instance ?: synchronized(this) {
        instance ?: run {
            val data = BibleyData.get(context)
            FellowshipController(CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate), FsApi(data.http, data.kv), data.kv, OkHttpLiveRooms(), mentionsFlow = mentions)
        }.also { instance = it }
    }
}

@Composable
fun FellowshipRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val c = remember { FellowshipHolder.get(ctx) }
    val data = remember { BibleyData.get(ctx) }
    val scope = rememberCoroutineScope()
    BackHandler(enabled = c.room != null) { c.closeRoom() }
    LifecycleStartEffect(c) {
        c.resume()
        onStopOrDispose { c.pause() }
    }
    FellowshipScreen(c, nav, onOpenPassage = { v ->
        val b = v.b ?: return@FellowshipScreen
        scope.launch {
            val version = v.version?.lowercase()?.takeIf { it.isNotBlank() } ?: data.position.get()?.version ?: data.position.versionA() ?: "kjv"
            data.position.save(b, v.c ?: 1, version, v.v, System.currentTimeMillis())
            nav.open(Routes.READER)
        }
    })
}
