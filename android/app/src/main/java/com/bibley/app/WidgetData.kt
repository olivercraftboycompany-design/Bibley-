package com.bibley.app

import android.content.Context
import com.bibley.core.model.Books
import com.bibley.core.model.store.KvStore
import com.bibley.core.model.store.ReadingPositionRepository
import com.bibley.core.model.store.WebKeys
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.PlansClock
import com.bibley.feature.plans.data.PlansRepository
import org.json.JSONObject

/** The widget numbers bibley-device.js's base() computes, worked out from the same saved data. */
object WidgetData {
    val KEYS = listOf(PlanKeys.PLAN, PlanKeys.ACTIVITY, PlanKeys.MY_PLANS, WebKeys.LAST_POSITION)

    suspend fun base(kv: KvStore, clock: PlansClock = PlansClock()): Map<String, Any> {
        val snap = PlansRepository(kv, clock).snapshot()
        val streak = PlanLogic.streak(snap, clock)
        val plan = PlanLogic.state(snap)
        val pos = ReadingPositionRepository(kv).get()
        val cont = pos?.takeIf { it.bookIdx in 0..65 }?.let { "${Books[it.bookIdx].name} ${it.chapter}" }.orEmpty()
        return mapOf(
            "cont" to cont, "streak" to streak.n, "streakToday" to streak.today,
            "plan" to (plan?.def?.name.orEmpty()), "planDay" to (plan?.let { it.idx + 1 } ?: 0),
            "planTotal" to (plan?.total ?: 0), "planPct" to (plan?.pct ?: 0),
        )
    }

    /** Overlays [base] on what the page last sent (its extras stay) and redraws the widgets. */
    suspend fun write(c: Context, kv: KvStore) {
        val values = base(kv)
        val prefs = Prefs.of(c)
        val json = runCatching { JSONObject(prefs.getString(Prefs.WIDGET_DATA, null) ?: "{}") }.getOrDefault(JSONObject())
        values.forEach { (k, v) -> json.put(k, v) }
        json.put("updated", System.currentTimeMillis())
        prefs.edit().putString(Prefs.WIDGET_DATA, json.toString()).apply()
        Widgets.updateQuick(c)
        Widgets.updateStreak(c)
    }
}
