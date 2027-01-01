package com.bibley.app

import android.content.Context
import com.bibley.core.data.BibleyData
import com.bibley.core.ui.nav.AiAssistError
import com.bibley.core.ui.nav.AiAssistant
import com.bibley.feature.ai.AiConfig
import com.bibley.feature.ai.AiFeature
import com.bibley.feature.ai.CloudAi
import com.bibley.feature.ai.CloudError
import com.bibley.feature.ai.JvmAiHttp
import com.bibley.feature.ai.LocalLlm
import com.bibley.feature.ai.OnDeviceConfig
import com.bibley.feature.ai.SafetyStop
import com.bibley.feature.ai.TextAi
import com.bibley.feature.ai.Turn

/** feature:ai's one-shot answer (Bibley API, then a downloaded model) for other features, through core AiAssist. */
object AppAiAssist {
    fun assistant(context: Context): AiAssistant {
        val ctx = context.applicationContext
        val data = BibleyData.get(ctx); val host = AiFeature.host
        val local = LocalLlm(host.onDevice(ctx), OnDeviceConfig(data.kv), host.phone(ctx))
        val ai = TextAi(CloudAi(JvmAiHttp("BibleyAndroid")), AiConfig(data.kv)) { s, u, m -> local.chat(listOf(Turn("system", s), Turn("user", u)), m) }
        return AiAssistant { s, u, m, accept ->
            try { ai.ask(s, u, m, accept).text }
            catch (e: SafetyStop) { throw AiAssistError("safety") }
            catch (e: CloudError) { if (e.offline) throw AiAssistError("offline") else throw e }
        }
    }
}
