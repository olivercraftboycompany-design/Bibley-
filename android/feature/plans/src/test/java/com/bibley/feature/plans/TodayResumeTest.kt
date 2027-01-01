package com.bibley.feature.plans

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Navigator
import com.bibley.feature.plans.data.PlansClock
import com.bibley.feature.plans.data.VerseSource
import com.bibley.feature.plans.data.Wisdom
import com.bibley.feature.plans.ui.PlansEnv
import com.bibley.feature.plans.ui.PlatformActions
import com.bibley.feature.plans.ui.TodayScreen
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.util.TimeZone

/** An app left open past midnight shows the new day when it comes back. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class TodayResumeTest {
    @get:Rule val rule = createComposeRule()

    private class Owner : LifecycleOwner {
        val registry = LifecycleRegistry(this)
        override val lifecycle: Lifecycle get() = registry
    }

    private val nav = object : Navigator {
        override fun open(route: String, args: Map<String, String>) {}
        override fun openWeb(script: String) {}
        override fun back() = false
    }

    private fun shows(text: String) =
        rule.waitUntil(10_000) { rule.onAllNodesWithText(text, substring = true, ignoreCase = true).fetchSemanticsNodes().isNotEmpty() }

    @Test fun greetingFollowsTheClockOnResume() {
        var now = 1_798_758_000_000L // 2026-12-31 23:00 UTC
        val clock = PlansClock({ now }, { TimeZone.getTimeZone("UTC") })
        val root = File(System.getProperty("bibley.repoRoot") ?: "../../..")
        val wisdom = Wisdom.parse(File(root, "android/feature/plans/src/main/assets/plans/wisdom.json").readText())
        val env = PlansEnv(InMemoryKvStore(), VerseSource { _, _, _ -> (1..40).associateWith { "Verse $it" } }, clock, wisdom,
            versionName = { it.uppercase() }, knownVersion = { true }, actions = object : PlatformActions {
                override fun copy(text: String) = true
                override fun share(title: String, text: String) {}
            })
        val owner = rule.runOnUiThread { Owner().also { it.registry.currentState = Lifecycle.State.RESUMED } }
        rule.setContent { CompositionLocalProvider(LocalLifecycleOwner provides owner) { BibleyTheme(BibleyLook.LIGHT) { TodayScreen(nav, env) } } }
        shows("Good evening")
        now += 10 * 3_600_000L // 09:00 the next morning
        rule.runOnUiThread {
            owner.registry.handleLifecycleEvent(Lifecycle.Event.ON_PAUSE)
            owner.registry.handleLifecycleEvent(Lifecycle.Event.ON_RESUME)
        }
        shows("Good morning")
    }
}
