package com.bibley.feature.ai

import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/*
 * The writing helper and Proverb maker (bibley-writehelp.js v8.4): prompts, parsers and prefs, platform-free.
 */

/** bibley_write_v1 {helper, proverb}: both on by default; unknown fields survive. */
class WritePrefs(private val kv: KvStore) {
    suspend fun get(): Pair<Boolean, Boolean> {
        val o = obj()
        fun b(k: String) = (o[k] as? JsonPrimitive)?.takeIf { !it.isString }?.content?.toBooleanStrictOrNull() ?: true
        return b("helper") to b("proverb")
    }
    suspend fun set(helper: Boolean? = null, proverb: Boolean? = null) {
        val m = obj().toMutableMap()
        helper?.let { m["helper"] = JsonPrimitive(it) }; proverb?.let { m["proverb"] = JsonPrimitive(it) }
        kv.put(KEY, BibleyJson.encodeToString(JsonElement.serializer(), JsonObject(m)))
    }
    private suspend fun obj(): JsonObject = runCatching { BibleyJson.parseToJsonElement(kv.get(KEY) ?: "{}") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())
    companion object { const val KEY = "bibley_write_v1" }
}

/** A Bible reference found in an answer, checked against the KJV ([text] filled in). b is 0-based. */
data class WRef(val b: Int, val c: Int, val v1: Int, val v2: Int, val text: String = "", val shown: String = "") {
    val label: String get() = Books[b].displayName + " " + c + ":" + v1 + if (v2 > v1) "-$v2" else ""
}

data class ScriptureNote(val ref: WRef, val how: String, val why: String)
data class Feedback(val overall: String, val unclear: List<String>, val suggestions: List<String>, val scripture: List<ScriptureNote>, val by: String = "") {
    val ok: Boolean get() = overall.isNotEmpty() && (unclear.isNotEmpty() || suggestions.isNotEmpty())
}

object WriteHelp {
    const val MAX_FB = 6000
    const val MAX_PARA = 1200
    val KINDS = listOf("general" to "General", "clarity" to "Clarity", "theology" to "Theology check", "tone" to "Tone", "grammar" to "Grammar")
    private val FOCUS = mapOf(
        "general" to "Give balanced, overall feedback on the ideas, structure and clarity.",
        "clarity" to "Focus on clarity: places a reader could get lost, vague claims, jumps in logic, long or tangled sentences.",
        "theology" to "Focus on theology: check each claim against the plain teaching of the Bible, gently flag anything doubtful or overstated, and name the verses that support or challenge it. Respect that Christians differ on secondary matters; say so where relevant.",
        "tone" to "Focus on tone: warmth, humility, how it would land with a reader, anything that sounds preachy, harsh or unclear in intent.",
        "grammar" to "Focus on spelling, grammar and punctuation. Quote each problem briefly and give the fix.",
    )
    const val FB_SYS = "You are a kind, honest writing coach helping a Christian write a personal Bible-study note or article. You give your opinion as suggestions only; you never rewrite the whole text.\n" +
        "Answer in exactly these four sections, each label on its own line, in this order:\n" +
        "OVERALL:\n(2-3 sentences: your overall take and what is strong about it)\n" +
        "UNCLEAR:\n- (up to 3 bullets: what is unclear, weak or unsupported; quote a few words so the writer can find it)\n" +
        "SUGGESTIONS:\n- (up to 4 bullets: concrete, specific suggestions, each one sentence or two)\n" +
        "SCRIPTURE:\n- <Book> <chapter>:<verse> | supports OR challenges | (one short sentence why)\n" +
        "(up to 3 verses; use the 66-book canon, standard English book names and King James verse numbering; only references you are sure exist; write NONE if no verse fits)\n" +
        "Rules: plain text, no Markdown, no headings other than the four labels, no preamble, no closing remarks. Do not quote Bible verse text, give only references. " +
        "Do not invent Hebrew or Greek words. If the text is very short, keep the feedback short."
    const val PV_SYS = "You write short sayings in the style of the book of Proverbs (King Solomon's wisdom sayings): 2 to 4 short lines, using Hebrew parallelism " +
        "(the second line echoes, contrasts or completes the first), concrete images, plain dignified English. " +
        "Write ONE new saying that draws the given Bible verses together into a single unified thought and fits the theme of the writer's paragraph. " +
        "Do not copy any verse word for word, do not add references, a title, quotation marks, commentary or explanation. " +
        "Reply with only the saying, wrapped exactly like this:\n<proverb>\nline one\nline two\n</proverb>"

    fun fbUser(text: String, kind: String, title: String?): String =
        "Kind of feedback wanted: " + (KINDS.firstOrNull { it.first == kind } ?: KINDS[0]).second + ". " + FOCUS.getValue(FOCUS.keys.firstOrNull { it == kind } ?: "general") + "\n\n" +
            (if (!title.isNullOrBlank()) "Title: $title\n" else "") + "Text:\n<text>\n" + text + "\n</text>"

    fun pvUser(para: String, verses: List<WRef>): String =
        "The writer's paragraph:\n<paragraph>\n$para\n</paragraph>\n\nThe Bible verses to draw together (KJV):\n" + verses.joinToString("\n") { "- ${it.label}: ${it.text}" }

    fun stripThink(t: String) = t.replace(Regex("<think>[\\s\\S]*?(</think>|$)"), "").replace(Regex("</?think>"), "").trim()

    /** bibley-writehelp.js plain(): Markdown to plain text. */
    fun plain(md: String): String = md.replace(Regex("(?m)^\\s*```.*$"), "").replace(Regex("\\*\\*([^*\\n]+?)\\*\\*"), "$1")
        .replace(Regex("(^|[^*\\w])\\*([^*\\n]+?)\\*(?!\\w)"), "$1$2").replace(Regex("(?m)^#{1,3}\\s+"), "")
        .replace(Regex("(?m)^\\s*>\\s?\\[!(\\w+)]\\s*"), "").replace(Regex("(?m)^\\s*>\\s?"), "").replace(Regex("(?m)^\\s*(-{3,}|\\*{3,}|_{3,})\\s*$"), "")
        .replace(Regex("(?m)^\\s*[-*]\\s\\[[ xX]]\\s?"), "- ").replace(Regex("\\n{3,}"), "\n\n").trim()

    private val REF_RE = Regex("((?:[1-3]\\s?)?[A-Za-z][A-Za-z .]{1,24}?)\\s+(\\d{1,3}):(\\d{1,3})(?:\\s*[-\\u2013]\\s*(\\d{1,3}))?")

    fun parseRef(s: String): WRef? {
        val m = REF_RE.find(s) ?: return null
        val b = Books.indexOf(m.groupValues[1].trim()).takeIf { it >= 0 } ?: return null
        val v1 = m.groupValues[3].toInt()
        val v2 = m.groupValues[4].toIntOrNull()?.let { maxOf(v1, minOf(it, v1 + 5)) } ?: v1
        return WRef(b, m.groupValues[2].toInt(), v1, v2)
    }

    fun parseFeedback(raw: String): Feedback {
        val t = stripThink(raw).replace("\r", "").replace("**", "").replace(Regex("(?m)^#+\\s*"), "")
        val re = Regex("(?im)^\\s*(OVERALL|UNCLEAR|SUGGESTIONS|SCRIPTURE)(?:\\s*\\([^)]*\\))?\\s*:\\s*")
        val idx = re.findAll(t).map { Triple(it.groupValues[1].uppercase(), it.range.first, it.range.last + 1) }.toList()
        var overall = ""; var unclear = emptyList<String>(); var sugg = emptyList<String>(); var scr = emptyList<ScriptureNote>()
        idx.forEachIndexed { i, x ->
            val s = t.substring(x.third, if (i + 1 < idx.size) idx[i + 1].second else t.length).trim()
            val items = s.split("\n").map { it.replace(Regex("^\\s*(?:[-*\\u2022]|\\d+[.)])\\s*"), "").trim() }
                .filter { it.isNotEmpty() && !Regex("^\\(?none\\)?\\.?$", RegexOption.IGNORE_CASE).matches(it) }
            when (x.first) {
                "OVERALL" -> overall = items.joinToString(" ")
                "UNCLEAR" -> unclear = items.take(5)
                "SUGGESTIONS" -> sugg = items.take(6)
                "SCRIPTURE" -> scr = items.take(4).mapNotNull { l ->
                    val p = l.split("|").map { it.trim() }
                    val r = parseRef(p[0]) ?: return@mapNotNull null
                    val how = if (Regex("challeng", RegexOption.IGNORE_CASE).containsMatchIn(p.getOrNull(1) ?: l)) "challenges" else "supports"
                    val why = (if (p.size > 2) p.drop(2).joinToString(" ") else p.getOrNull(1)?.takeIf { !Regex("^(supports|challenges)$", RegexOption.IGNORE_CASE).matches(it) } ?: "")
                        .replace(Regex("^(supports|challenges)\\s*[:,-]?\\s*", RegexOption.IGNORE_CASE), "")
                    ScriptureNote(r, how, why)
                }
            }
        }
        return Feedback(overall, unclear, sugg, scr)
    }

    fun parseProverb(raw: String): List<String>? {
        var t = stripThink(raw)
        val m = Regex("(?i)<proverb>\\s*([\\s\\S]*?)\\s*(?:</proverb>|$)").find(t)
        t = m?.groupValues?.get(1) ?: t.replace(Regex("(?i)^\\s*(here(?:'s| is)[^\\n]*|sure[^\\n]*|proverb:?)\\s*\\n"), "")
        var lines = t.replace("**", "").split("\n").map {
            it.replace(Regex("^\\s*(?:[-*>\\u2022]|\\d+[.)])\\s*"), "").replace(Regex("^[\"\\u201c\\u201d]+|[\"\\u201c\\u201d]+$"), "").trim()
        }.filter { it.isNotEmpty() && !Regex("(?i)^(\\(|note:|inspired by|references?:|[1-3]?\\s?[A-Z][a-z]+ \\d+:\\d+)").containsMatchIn(it) }
        if (lines.size > 4) lines = lines.take(4)
        return lines.takeIf { it.size >= 2 && it.all { l -> l.length <= 160 } }
    }

    fun proverbMd(lines: List<String>, verses: List<WRef>): String =
        lines.joinToString("\n") { "> *" + it.replace("*", "") + "*" } + "\n>\n> \u2014 AI-written saying inspired by " + verses.joinToString("; ") { it.label } + " (not Scripture)"

    fun proverbCopy(lines: List<String>, verses: List<WRef>): String =
        lines.joinToString("\n") + "\n\u2014 AI-written saying inspired by " + verses.joinToString("; ") { it.label } + " (not Scripture)"

    /** bibley-writehelp.js paragraphAt(md, selStart, selEnd): the selection, else the paragraph the caret is in. */
    fun paragraphAt(md: String, s: Int, e: Int): Pair<String, Boolean> {
        if (e > s && md.substring(s, e).isNotBlank()) return md.substring(s, e) to true
        val a = md.lastIndexOf("\n\n", maxOf(0, s - 1)); val b = md.indexOf("\n\n", s)
        val from = if (a < 0) 0 else a + 2; val to = if (b < 0) md.length else b
        var t = if (from <= to) md.substring(from, to) else ""
        if (t.isBlank()) { val before = md.substring(0, s).trimEnd(); val p = before.lastIndexOf("\n\n"); t = before.substring(if (p < 0) 0 else p + 2) }
        return t to false
    }

    fun errText(e: Throwable, what: String): String {
        val m = e.message.orEmpty()
        return when {
            e is CloudError && e.offline || Regex("offline", RegexOption.IGNORE_CASE).containsMatchIn(m) ->
                "You're offline. $what needs the internet, or an on-device AI model that's already downloaded (Settings > AI Engine)."
            Regex("no-ai").containsMatchIn(m) -> "The AI isn't available here yet. Try again in a moment."
            Regex("429|busy|quota", RegexOption.IGNORE_CASE).containsMatchIn(m) -> "The AI is busy right now. Try again in a minute."
            else -> "Couldn't reach the AI (" + m.take(80) + "). Try again."
        }
    }

    private val STOP = setOf("the", "and", "that", "with", "have", "this", "from", "they", "will", "would", "there", "their", "what", "about", "which",
        "when", "your", "were", "been", "because", "into", "than", "then", "them", "these", "those", "some", "just", "like", "only", "even", "also",
        "very", "much", "more", "most", "such", "each", "every", "other", "over", "after", "before", "where", "while", "should", "could", "shall")

    /** Throws the help options when [text] needs them, before anything is looked up or sent. */
    fun requireSafe(text: String) { Safety.crisis(text)?.let { throw SafetyStop(it) } }

    /** The paragraph's strongest words for the KJV keyword search (the web's VerseFind is semantic; this is its keyword half). */
    fun keywords(text: String, n: Int = 4): List<String> =
        Regex("[A-Za-z']{4,}").findAll(plain(text).lowercase()).map { it.value.trim('\'') }.filter { it.length >= 4 && it !in STOP }
            .groupingBy { it }.eachCount().entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenByDescending { it.key.length })
            .map { it.key }.take(n).toList()
}

/** One AI answer for the helpers (bibley-ai.js raw()): Bibley API first, then a downloaded on-device model. */
data class AiText(val text: String, val by: String)

class TextAi(
    private val cloud: CloudAi,
    private val config: AiConfig,
    /** A downloaded model on this phone: (system, user, maxTokens) -> (text, model name), or null when there is none. */
    private val local: (suspend (String, String, Int) -> AiText?)? = null,
) {
    suspend fun ask(system: String, user: String, maxTokens: Int, accept: (String) -> Boolean = { true }): AiText {
        WriteHelp.requireSafe(user)
        var last: Exception? = null
        val eng = config.engine()
        try {
            if (cloud.blocked(config)) throw IllegalStateException("Cloud AI is turned off for your account")
            val t = cloud.streamApi(eng.cloud, system, listOf(Turn("user", user)), maxTokens) {}
            if (t.isNotBlank() && accept(t)) return AiText(t, "${eng.apiName} \u00b7 Bibley API")
            last = IllegalStateException("The AI's answer didn't look right")
        } catch (e: Exception) { last = e }
        val l = local
        if (l != null) {
            try {
                val r = l(system, user, minOf(480, maxTokens))
                if (r != null && r.text.isNotBlank() && accept(r.text)) return r
            } catch (_: Exception) { // keep the cloud error: it says what to fix (offline, busy)
            }
        }
        throw last ?: IllegalStateException("no-ai")
    }
}

class SafetyStop(kind: String) : Exception(Safety.plain(kind))
