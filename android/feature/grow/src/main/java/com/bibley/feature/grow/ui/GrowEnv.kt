package com.bibley.feature.grow.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.remember
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.grow.data.AiSearch
import com.bibley.feature.grow.data.CalendarRepository
import com.bibley.feature.grow.data.FastingRepository
import com.bibley.feature.grow.data.GrowClock
import com.bibley.feature.grow.data.KjvSource
import com.bibley.feature.grow.data.PlanInfo
import com.bibley.feature.grow.data.Prophecies
import com.bibley.feature.grow.data.ProphecyFinder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** What the Grow screens work with. Built by platform/GrowAndroid.kt; tests pass an in-memory one. */
class GrowEnv(
    val kv: KvStore,
    val clock: GrowClock,
    val kjv: KjvSource,
    val library: suspend () -> Prophecies.Library,
    val plan: (planRaw: String?, myPlansRaw: String?) -> PlanInfo?,
    val finder: ProphecyFinder,
    val copy: (String) -> Boolean,
    /** Ask for the notification permission if it isn't granted yet. */
    val askNotifications: () -> Unit,
    val notificationsAllowed: () -> Boolean,
) {
    val calendar = CalendarRepository(kv, clock)
    val fasting = FastingRepository(kv, clock)

    /** Saves outlive the screen (a note typed just before leaving is still written). */
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    /**
     * Calendar reminders and fasting goals are posted by the web page's own timers through the app's notification
     * bridge, so a native write is pushed into the page at once and the page checks for due reminders.
     */
    fun save(nav: Navigator, block: suspend () -> Unit) {
        scope.launch {
            block()
            nav.runWeb("window.BibleyCalendar&&window.BibleyCalendar._test&&window.BibleyCalendar._test.tick()")
        }
    }

    fun openPassage(nav: Navigator, b: Int, c: Int, verse: Int? = null) {
        scope.launch {
            val pos = ReadingPositionRepository(kv)
            val version = pos.get()?.version?.takeIf { it.isNotEmpty() } ?: pos.versionA()?.takeIf { it.isNotEmpty() } ?: "web"
            pos.save(b, c, version, verse?.takeIf { it > 0 }, clock.now())
            nav.open(Routes.READER)
        }
    }

    companion object {
        const val PLAN_KEY = "bibley_plan_v1"
        const val MY_PLANS_KEY = "bibley_myplans_v1"
        const val VERSION_KEY = WebKeys.VERSION_A
    }
}

@Composable
internal fun GrowEnv.watch(key: String): State<String?> = remember(key) { kv.observe(key) }.collectAsState(initial = null)
