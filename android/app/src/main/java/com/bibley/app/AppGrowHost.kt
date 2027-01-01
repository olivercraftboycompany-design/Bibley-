package com.bibley.app

import android.content.Context
import com.bibley.core.data.BibleyData
import com.bibley.feature.ai.AiConfig
import com.bibley.feature.ai.AnswerFormat
import com.bibley.feature.ai.CloudAi
import com.bibley.feature.ai.JvmAiHttp
import com.bibley.feature.ai.LocalLlm
import com.bibley.feature.ai.OnDeviceConfig
import com.bibley.feature.ai.TextAi
import com.bibley.feature.ai.Turn
import com.bibley.feature.grow.GrowHost
import com.bibley.feature.grow.data.AiAnswer
import com.bibley.feature.grow.data.PlanDayInfo
import com.bibley.feature.grow.data.PlanInfo
import com.bibley.feature.plans.data.PlanCatalog
import com.bibley.feature.plans.data.PlanLogic
import com.bibley.feature.plans.data.PlansSnapshot
import kotlinx.serialization.json.JsonPrimitive

/** Grow's link to the reading plan, the AI and the page's safety check (feature:grow can't depend on other features). */
object AppGrowHost : GrowHost {
    override fun plan(planRaw: String?, myPlansRaw: String?): PlanInfo? {
        val st = PlanLogic.state(PlansSnapshot(plan = planRaw, myPlans = myPlansRaw)) ?: return null
        val started = st.started?.takeIf { it.isNotEmpty() } ?: return null
        val days = st.def.days.mapIndexed { i, chs ->
            PlanDayInfo(chs.map { it.b to it.c }, st.def.labels?.getOrNull(i)?.takeIf { it.isNotEmpty() } ?: PlanCatalog.summarize(chs))
        }
        val done = st.done.entries.filter { (_, v) -> v.toString().let { it != "null" && it != "false" && it != "0" && it != "\"\"" } }
            .mapNotNull { it.key.toIntOrNull() }.toSet()
        return PlanInfo(st.def.name, started, st.def.weekdays, days, done)
    }

    /** The page's own BibleySafety (the full check); the short built-in pattern when the page can't answer. */
    override suspend fun crisis(context: Context, text: String): Boolean {
        val q = JsonPrimitive(text).toString()
        val page = runCatching {
            AppAiHost.runInPage(context, "window.BibleySafety?(window.BibleySafety.isCrisis($q)?'yes':'no'):'unknown'")
        }.getOrNull()
        return page == "yes" || AnswerFormat.CRISIS_RE.containsMatchIn(text)
    }

    override suspend fun ask(context: Context, system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): AiAnswer {
        val data = BibleyData.get(context)
        val local = LocalLlm(AppAiHost.onDevice(context), OnDeviceConfig(data.kv), AppAiHost.phone(context))
        val ai = TextAi(CloudAi(JvmAiHttp("BibleyAndroid")), AiConfig(data.kv)) { sys, usr, max ->
            local.chat(listOf(Turn("system", sys), Turn("user", usr)), max)
        }
        val r = ai.ask(system, user, maxTokens, accept)
        return AiAnswer(r.text, r.by)
    }
}
