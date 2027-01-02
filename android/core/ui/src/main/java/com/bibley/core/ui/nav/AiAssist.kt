package com.bibley.core.ui.nav

import android.content.Context

/**
 * One AI answer (the web's BibleyAI.raw) for features that are not feature:ai, such as the Plan maker's "Ask AI to
 * build it". The app sets [provider] from feature:ai (Features.kt); null means no AI here.
 * The answer throws [AiAssistError] "safety" (crisis words: show help instead) or "offline".
 */
fun interface AiAssistant {
    suspend fun ask(system: String, user: String, maxTokens: Int, accept: (String) -> Boolean): String
}

class AiAssistError(val code: String) : Exception(code)

object AiAssist {
    @Volatile var provider: ((Context) -> AiAssistant?)? = null
}
