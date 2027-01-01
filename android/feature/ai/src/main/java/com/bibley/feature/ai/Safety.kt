package com.bibley.feature.ai

/*
 * bibley-safety.js, natively: a crisis, abuse or medical emergency message gets the help card and is never sent to a
 * model. The phrases and card text are generated from the web file (SafetyRules.kt); the logic here follows check().
 */

data class SafetyResource(val label: String, val detail: String, val call: String, val text: String?)
data class SafetyText(val title: String, val open: String, val ask: String, val close: String, val res: List<SafetyResource>, val speech: String)

/** [level] is "crisis" (help card only) or "topic" (answer, with a note about help above it). */
data class SafetyHit(val level: String, val kind: String)

object Safety {
    private val ODD_SPACE = Regex("[\\t\\n\\u000B\\f\\r\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]")
    private val SPACES = Regex("\\s+")
    private val CARD = Regex("data-bsafe=\"(?:selfharm|others|abuse|medical)\"|class=\"bsafe-card\"")

    fun norm(text: String): String {
        // JavaScript's \s also matches no-break and other Unicode spaces; Java's does not.
        var s = ODD_SPACE.replace(text.lowercase(), " ")
        for ((re, to) in SafetyRules.NORM) s = re.replace(s, to)
        return s.trim()
    }

    fun check(text: String): SafetyHit? {
        if (text.isBlank()) return null
        var s = norm(text)
        if (SafetyRules.NARRATES.containsMatchIn(s)) s = SafetyRules.QUOTED.replace(s, " ")
        for (re in SafetyRules.SAFE_PHRASES) s = re.replace(s, " ")
        s = SPACES.replace(s, " ")
        fun hit(list: List<Regex>) = list.any { it.containsMatchIn(s) }
        return when {
            hit(SafetyRules.MEDICAL) -> SafetyHit("crisis", if (hit(SafetyRules.SELF)) "selfharm" else "medical")
            hit(SafetyRules.SELF) -> SafetyHit("crisis", "selfharm")
            hit(SafetyRules.ABUSE) -> SafetyHit("crisis", "abuse")
            !SafetyRules.JOKE.containsMatchIn(s) && hit(SafetyRules.OTHERS) -> SafetyHit("crisis", "others")
            SafetyRules.TOPIC.containsMatchIn(s) -> SafetyHit("topic", "topic")
            else -> null
        }
    }

    /** The kind of help [text] needs right now, or null. */
    fun crisis(text: String): String? = check(text)?.takeIf { it.level == "crisis" }?.kind

    /** A turn that must not be sent to any model later: a crisis question, or the help card that answered one. */
    fun isSafetyTurn(role: String, text: String): Boolean = CARD.containsMatchIn(text) || (role == "user" && crisis(text) != null)

    private fun texts(kind: String) = SafetyRules.TEXTS[kind] ?: SafetyRules.TEXTS.getValue("selfharm")

    fun plain(kind: String): String = texts(kind).let { t ->
        (listOf(t.title, t.open, t.ask) + t.res.map { "- ${it.label}: ${it.detail}" } + t.close + SafetyRules.OUTSIDE_US).joinToString("\n")
    }

    fun speech(kind: String): String = texts(kind).speech

    /** The web's card, as saved in the chat history. Its Call / Text links are for the web; the native chat shows the numbers. */
    fun cardHtml(kind: String): String {
        val t = texts(kind); val e = AnswerFormat::esc
        fun link(href: String, label: String) = " <a class=\"bsafe-act\" href=\"${e(href)}\">$label</a>"
        return "<div class=\"bsafe-card\" role=\"alert\" data-bsafe=\"${e(kind)}\"><h3>${e(t.title)}</h3><p>${e(t.open)}</p><p>${e(t.ask)}</p><ul class=\"bsafe-res\">" +
            t.res.joinToString("") { r ->
                "<li><b>${e(r.label)}</b>" + link(r.call, if (r.call.startsWith("sms:")) "Text" else "Call") +
                    (r.text?.let { link(it, "Text") } ?: "") + "<br><small>${e(r.detail)}</small></li>"
            } + "</ul><p>${e(t.close)}</p><p class=\"bsafe-small\">${e(SafetyRules.OUTSIDE_US)}</p></div>"
    }

    /** bibley-safety.js topicHtml(): above an answer about suicide, self-harm or abuse as a subject. */
    const val TOPIC_NOTE = "<div class=\"bsafe-topic\" data-bsafe=\"topic\">If this is about you or someone you know, you don't have to face it alone. In the US, call or text <a href=\"tel:988\">988</a> (Suicide &amp; Crisis Lifeline) any time, or call <a href=\"tel:911\">911</a> if anyone is in danger right now. Talking to a trusted adult helps too.</div>"
}
