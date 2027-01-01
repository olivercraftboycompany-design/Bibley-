package com.bibley.feature.ai

import com.bibley.core.model.Books

/*
 * Bibley 3.0, the offline assistant (bibley-offline-assistant.js), in its Lite mode: it answers with real verses and
 * dictionary entries, never its own words, and needs no language model. Look-ups of references and chapters, Strong's
 * numbers, greetings and feelings, and "find a verse about…" (the KJV keyword search with the web's synonyms).
 * Questions that need its classifier, people facts, Webster definitions or the original-words reasoning go to the web
 * chat's Bibley 3.0 ([Bibley3Answer.needsWeb]). Platform-free.
 */

data class B3Verse(val b: Int, val c: Int, val v: Int, val text: String) {
    val ref: String get() = Books[b].displayName + " $c:$v"
    val nice: String get() = ref.replace(Regex("^Psalms (\\d+:)"), "Psalm $1")
}

/** An earlier answer of the chat, as the follow-up buttons need it: its plain text and the verses saved with it. */
data class B3Turn(val text: String, val sources: List<String>)

data class Bibley3Answer(val text: String, val refs: List<B3Verse> = emptyList(), val suggest: List<String> = emptyList(), val needsWeb: Boolean = false)

/** What Bibley 3.0 reads: the KJV on this phone and the Strong's dictionary. */
interface Bibley3Data {
    suspend fun verse(b: Int, c: Int, v: Int): B3Verse?
    suspend fun chapter(b: Int, c: Int): List<B3Verse>
    /** KJV verses containing [word] (accent- and case-insensitive). */
    suspend fun search(word: String): List<B3Verse>
    suspend fun lex(pre: String, n: Int): LexEntry?
    suspend fun conc(pre: String, n: Int): Concordance?
}

class Bibley3(private val data: Bibley3Data) {
    companion object {
        const val NAME = "Bibley 3.0"
        private fun q(t: String) = "\u201c$t\u201d"
        val CAN = "I can look up any verse (try ${q("John 3:16")}), find a verse you half-remember, explain a Hebrew or Greek word by its Strong's number (${q("H430")}), or just talk about what you're reading."
        private val STRONGS_RE = Regex("\\b(?:strong'?s\\s*(?:number\\s*|no\\.?\\s*|#\\s*)?)?([HhGg])\\s?0*(\\d{1,4})[a-z]?\\b")
        private val GREET = listOf(
            Regex("^(hi|hello|hey|hiya|yo|sup|howdy|greetings|good (morning|afternoon|evening)|morning|evening|hey bibley|hi bibley|hello bibley|shalom)\\b[\\s!,.]*(how are (you|u)( doing| today)?|how's it going|what's up)?[\\s!?.]*$", RegexOption.IGNORE_CASE) to "greet",
            Regex("^(how are (you|u)( doing| today)?|how's it going|how is it going|what's up|whats up|how do you do)[\\s!?.]*$", RegexOption.IGNORE_CASE) to "howareyou",
            Regex("^(thanks|thank you|thank u|thx|ty|cheers|much appreciated)( so much| a lot| very much| bibley)?[\\s!.]*$", RegexOption.IGNORE_CASE) to "thanks",
            Regex("^(bye|goodbye|good bye|see (you|ya)( later)?|good ?night|later|farewell)[\\s!.]*$", RegexOption.IGNORE_CASE) to "bye",
            Regex("^(who are you|what are you|what is your name|what's your name|are you an? (ai|robot|bot|person|human)|what can you do|what do you do|how do you work|what version are you|are you bibley)[\\s?!.]*$", RegexOption.IGNORE_CASE) to "who",
            Regex("^(ok|okay|k|cool|nice|awesome|great|got it|alright|sure|yes|yeah|yep|no|nope|lol|haha|wow|amen)[\\s!.]*$", RegexOption.IGNORE_CASE) to "ack",
            Regex("^(?:(?:i(?:'m| am| feel| had| have had)|feeling|today (?:was|is)|it(?:'s| was| has been| is)|kind of|so|really|very|just|a|an|been|such|pretty|super|\\s)+)\\s*(long day|tired|exhausted|worn out|stressed|stressed out|sad|down|anxious|worried|lonely|happy|great day|good day|bad day|hard day|rough day|upset|angry|scared|afraid|bored|sick)\\b[\\w\\s,.!']{0,40}$", RegexOption.IGNORE_CASE) to "feel",
            Regex("^(?:my name is|i am|i'm|call me)\\s+([A-Z][a-z]{1,20})[\\s!.]*$", RegexOption.IGNORE_CASE) to "name",
        )
        private val FEEL = listOf(
            Regex("long|hard|rough|bad|tired|exhausted|worn") to "I'm sorry, that sounds like a draining day. Do you want to talk about what made it so long? If it helps, Jesus said, \u201cCome unto me, all ye that labour and are heavy laden, and I will give you rest\u201d (Matthew 11:28).",
            Regex("stress|anxious|worried|scared|afraid") to "I'm sorry you're carrying that. What's weighing on you most right now? Philippians 4:6 says, \u201cBe careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God.\u201d",
            Regex("sad|down|lonely|upset") to "I'm sorry you're feeling that way. Would you like to tell me what's going on? Psalm 34:18 says, \u201cThe LORD is nigh unto them that are of a broken heart.\u201d",
            Regex("angry") to "That sounds frustrating. Do you want to talk about what happened? James 1:19 says to be \u201cswift to hear, slow to speak, slow to wrath.\u201d",
            Regex("sick") to "I'm sorry you're not feeling well. I hope you can rest and feel better soon. Is there anything I can look up for you?",
            Regex("bored") to "Let's find something interesting! Want to see a verse in its original Hebrew or Greek, or look up a word like \u201cselah\u201d?",
            Regex("happy|great|good") to "That's wonderful to hear! What made it a good one? Psalm 118:24 fits: \u201cThis is the day which the LORD hath made; we will rejoice and be glad in it.\u201d",
        )
        private val SYN = mapOf("tomorrow" to "morrow", "worry" to "thought careful anxious", "worrying" to "thought careful", "worried" to "thought careful",
            "anxious" to "careful thought", "anxiety" to "careful anxious", "scared" to "afraid fear", "afraid" to "afraid fear", "forgive" to "forgive forgiven",
            "kids" to "children", "money" to "money riches", "sad" to "sorrow heavy comfort", "lonely" to "forsake alone", "strength" to "strength strengthen",
            "enemies" to "enemies", "neighbor" to "neighbour", "neighbors" to "neighbour", "sickness" to "sick heal", "angry" to "anger wrath", "stressed" to "careful rest weary", "tired" to "weary rest")
        private val SEARCH_STRIP = Regex("\\b(find|search|look for|show me|give me|i need|is there|where (does|is|in)|which|what|verse|verses|scripture|scriptures|passage|bible|about|on|for|the|that|says|say|talks|talk|it|a|me)\\b")
        private val STOP = setOf("and", "but", "with", "have", "this", "from", "they", "will", "would", "there", "their", "when", "your", "were", "been", "into",
            "than", "then", "them", "some", "just", "like", "does", "did", "how", "why", "who", "you", "are", "was", "can", "could", "should", "tell", "more", "help", "my", "our", "his", "her", "its")
        private val FAMOUS = listOf("John 3:16", "1 John 4:8", "1 Corinthians 13:4", "1 Corinthians 13:13", "Romans 5:8", "Genesis 1:1", "John 1:1", "Psalms 23:1", "Romans 3:24",
            "Ephesians 2:8", "Hebrews 11:1", "Matthew 5:6", "Romans 1:17", "Galatians 5:22", "Deuteronomy 6:4", "Psalms 136:1", "Micah 6:8", "Genesis 15:6", "Isaiah 53:5", "Matthew 6:33")
        private val FILLER = Regex("\\b(read|show|open|quote|recite|look up|go to|give|me|please|kjv|the|text|of|what|does|do|is|say|says|can|you|verse|chapter|whats|what's|it|to|for|in|tell|about)\\b", RegexOption.IGNORE_CASE)
        private val LANG_RE = Regex("\\b(hebrew|greek|aramaic|original(?:\\s+language)?|interlinear|lexicon|underlying|originally)\\b", RegexOption.IGNORE_CASE)
        private val CHAPTER_INTRO = Regex("^(.+?) (\\d{1,3}) has \\d+ verses")
        private val NUMBERED = Regex("(?m)^(\\d{1,3}) ")
        private val NEXT_RE = Regex("^(?:(?:and|ok|okay|now|so)[,\\s]+)?(?:read |show me )?(?:the )?(?:next (?:verse|one|few verses|part|verses)|keep (?:reading|going)|continue reading|read on|read more)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val PREV_RE = Regex("^(?:(?:and|ok|now|so)[,\\s]+)?(?:read |show me )?(?:the )?(?:previous (?:verse|one)|verse before(?: it| that)?)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val NOT_THAT_RE = Regex("^(?:no[,\\s]+)?(?:no|nope|not that one|that'?s not it|not it|wrong(?: one| verse)?|another one)[\\s!.]*$", RegexOption.IGNORE_CASE)
        private val OFFERED = Regex("Is that the one")
        private val MORE_RE = Regex("^(?:yes[,\\s]+)?(?:explain (?:it|that|this)|tell me more)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val WHO_IS = Regex("^\\s*(who|what)\\s+(was|were|is)\\s+", RegexOption.IGNORE_CASE)
    }

    fun greetKind(q: String): Pair<String, MatchResult>? = GREET.firstNotNullOfOrNull { (re, k) -> re.find(q.trim())?.let { k to it } }

    private fun feelReply(w: String) = FEEL.firstOrNull { it.first.containsMatchIn(w.lowercase()) }?.second ?: "Thanks for telling me how you're doing. Do you want to talk about it?"

    fun chatTemplate(kind: String, m: MatchResult, q: String): String = when (kind) {
        "greet" -> if (Regex("how", RegexOption.IGNORE_CASE).containsMatchIn(q)) "Hi! I'm doing well, thank you for asking. How are you? " + CAN.replace(Regex("^I can"), "Whenever you're ready, I can") else "Hi there! I'm Bibley 3.0. $CAN"
        "howareyou" -> "I'm doing well, thanks for asking! How are you doing today? If something's on your mind, I'm happy to find a verse for it."
        "thanks" -> "You're welcome! Ask me anything else whenever you like."
        "bye" -> "Goodbye, and God bless! I'll be here when you come back."
        "who" -> "I'm Bibley 3.0, the AI built into Bibley. I run right on this phone, so I work offline. $CAN I only quote real verses, and if something isn't in my dictionaries I'll tell you instead of guessing."
        "ack" -> if (q.trim().startsWith("amen", true)) "Amen! Is there a verse or a word you'd like to look at next?" else "Okay! What would you like to look at next?"
        "feel" -> feelReply(m.groupValues.getOrNull(1).orEmpty())
        "name" -> "Nice to meet you, ${m.groupValues[1]}! What would you like to read or study today?"
        else -> CAN
    }

    /** Every reference in [q], in any capitals ("john 3:16", "Song of Solomon 2:4"), and bare chapters ("Psalm 23"). */
    fun refsIn(q: String): List<VerseRef> {
        val all = Refs.find(q).map { it.first }
        return all.filter { it.from > 0 }.ifEmpty { all }
    }

    /** What the last answer with a verse in it showed: book, chapter, first and last verse. */
    private class Shown(val b: Int, val c: Int, val first: Int, val last: Int, val turn: B3Turn)

    private fun shown(history: List<B3Turn>): Shown? {
        for (turn in history.asReversed()) {
            val chapter = CHAPTER_INTRO.find(turn.text)
            if (chapter != null) {
                val b = Books.indexOf(chapter.groupValues[1]); val c = chapter.groupValues[2].toInt()
                val last = NUMBERED.findAll(turn.text).map { it.groupValues[1].toInt() }.maxOrNull()
                if (b >= 0 && last != null) return Shown(b, c, 1, last, turn)
            }
            val r = Refs.find(turn.text).firstOrNull { it.first.from > 0 }?.first ?: continue
            return if (r.chapter2 > 0) Shown(r.bookIdx, r.chapter2, 1, r.to2, turn) else Shown(r.bookIdx, r.chapter, r.from, r.to, turn)
        }
        return null
    }

    /** The suggestion chips (bibley-offline-assistant.js followUp()): they continue from the last answer, never search. */
    private suspend fun followUp(q: String, history: List<B3Turn>): Bibley3Answer? {
        if (MORE_RE.matches(q)) return Bibley3Answer("", needsWeb = true) // explaining needs the language model
        val last = history.lastOrNull()
        if (NOT_THAT_RE.matches(q) && last != null && OFFERED.containsMatchIn(last.text)) {
            val current = Refs.find(last.text).firstOrNull { it.first.from > 0 }?.first
            val refs = last.sources.mapNotNull(Refs::parse)
            val rest = refs.drop(refs.indexOf(current) + 1)
            val verses = rest.mapNotNull { data.verse(it.bookIdx, it.chapter, it.from) }
            val next = verses.firstOrNull() ?: return Bibley3Answer("That was my closest match. Try a few more words from the verse, or tell me the topic.")
            return Bibley3Answer("How about this one? ${next.nice}: ${q(next.text)}\n\nIs that the one?", verses, listOf("Yes, explain it", "Not that one"))
        }
        val next = NEXT_RE.matches(q); val back = PREV_RE.matches(q)
        if (!next && !back) return null
        val s = shown(history) ?: return Bibley3Answer("Which passage? Tell me where you are, like ${q("John 3:16")} or ${q("Psalm 23")}.")
        var c = s.c
        var from = if (back) s.first - 1 else s.last + 1
        if (back && from < 1) { c--; from = VerseCounts.verses(s.b, c) }
        if (!back && from > VerseCounts.verses(s.b, c)) { c++; from = 1 }
        if (VerseCounts.verses(s.b, c) == 0) return Bibley3Answer("That's the ${if (back) "first" else "last"} verse of ${Books[s.b].displayName}.")
        val count = if (back || q.contains("next verse", ignoreCase = true) || q.contains("next one", ignoreCase = true)) 1 else 5
        return answerRef(VerseRef(s.b, c, from, minOf(from + count - 1, VerseCounts.verses(s.b, c))))
    }

    suspend fun answer(question: String, history: List<B3Turn> = emptyList()): Bibley3Answer {
        val q = question.trim()
        followUp(q, history)?.let { return it }
        // Strong's numbers
        val ids = STRONGS_RE.findAll(q).map { it.groupValues[1].uppercase() to it.groupValues[2].toInt() }.distinct().take(4).toList()
        if (ids.isNotEmpty()) {
            val parts = ids.map { (p, n) -> strongCard(p, n) }
            return Bibley3Answer(parts.joinToString("\n\n") { it.first }, parts.flatMap { it.second })
        }
        greetKind(q)?.let { (k, m) -> return Bibley3Answer(chatTemplate(k, m, q)) }
        val refs = refsIn(q)
        if (refs.isNotEmpty() && LANG_RE.containsMatchIn(q)) return Bibley3Answer("", needsWeb = true)
        var other = q
        Refs.find(q).asReversed().forEach { other = other.removeRange(it.second) }
        val rest = other.replace(FILLER, " ").replace(Regex("[^a-z]+", RegexOption.IGNORE_CASE), "")
        if (refs.isNotEmpty() && rest.isEmpty()) return answerRef(refs.first())
        if (WHO_IS.containsMatchIn(q) && refs.isEmpty()) return Bibley3Answer("", needsWeb = true)
        return answerSearch(q)
    }

    /** bibley-offline-assistant.js strongCard(). */
    suspend fun strongCard(p: String, n: Int): Pair<String, List<B3Verse>> {
        val id = "$p$n"
        val lang = if (p == "H") "Hebrew" else "Greek"
        val e = data.lex(p, n) ?: return "I couldn't find $id in Strong's $lang dictionary, so I won't guess at it." to emptyList()
        val def = e.def.replace(Regex("[{}]"), "").replace(Regex("\\s+"), " ").trim().trimEnd('.')
        var t = "**$id ${e.lemma}** (${e.translit}" + (if (e.pron.isNotEmpty()) ", said ${e.pron}" else "") + ") is a $lang word" + (if (def.isNotEmpty()) " meaning $def" else "") + "."
        if (e.kjv.isNotEmpty()) t += " The King James Version translates it as " + e.kjv.replace(Regex("\\s+"), " ").trimEnd('.') + "."
        if (e.der.isNotEmpty()) t += " Strong's notes: " + e.der.trimEnd(';').trim() + "."
        val refs = mutableListOf<B3Verse>()
        data.conc(p, n)?.let { c ->
            val cands = c.verseIds.map { StudyText.vidRef(it) }
            val pick = cands.firstOrNull { (b, ch, v) -> (Books[b].displayName + " $ch:$v") in FAMOUS } ?: cands.firstOrNull()
            val v = pick?.let { (b, ch, vv) -> data.verse(b, ch, vv) }
            if (v != null) { t += " In the KJV it stands behind ${c.count} word${if (c.count == 1) "" else "s"} in ${c.verseIds.size} verse${if (c.verseIds.size == 1) "" else "s"}, for example ${v.nice}: ${q(v.text)}"; refs += v }
        }
        return t.replace("..", ".") to refs
    }

    /** bibley-offline-assistant.js answerRef(): a verse, a range, or the start of a chapter. */
    suspend fun answerRef(r: VerseRef): Bibley3Answer {
        if (r.from == 0) {
            val vs = data.chapter(r.bookIdx, r.chapter)
            if (vs.isEmpty()) return Bibley3Answer("I couldn't open ${Books[r.bookIdx].displayName} ${r.chapter} on this phone right now.")
            val head = vs.take(5)
            val nm = Books[r.bookIdx].displayName.replace(Regex("^Psalms$"), "Psalm") + " ${r.chapter}"
            return Bibley3Answer("$nm has ${vs.size} verses. Here's how it begins:\n\n" + head.joinToString("\n") { "${it.v} ${it.text}" } + if (vs.size > 5) "\n\nWant me to keep reading?" else "",
                head.take(1), listOf("Keep reading", "Explain it"))
        }
        var vs = (r.from..minOf(r.to, r.from + 11)).mapNotNull { data.verse(r.bookIdx, r.chapter, it) }
        if (r.chapter2 > 0 && vs.size < 12) vs = vs + (1..minOf(r.to2, 12 - vs.size)).mapNotNull { data.verse(r.bookIdx, r.chapter2, it) }
        if (vs.isEmpty()) return Bibley3Answer("I couldn't find ${r.label} in the King James Bible.")
        if (vs.size == 1) return Bibley3Answer("Here's ${vs[0].nice}:\n\n" + q(vs[0].text), vs, listOf("Explain it", "Next verse"))
        val label = vs.first().nice + "-" + (if (vs.last().c != vs.first().c) "${vs.last().c}:" else "") + vs.last().v
        return Bibley3Answer("$label (KJV):\n\n" + vs.joinToString("\n") { "${it.v} ${it.text}" }, vs.take(1), listOf("Explain it", "Keep reading"))
    }

    /** searchQuery() + answerSearch() + searchReply(), with a ranked keyword search over the KJV. */
    suspend fun answerSearch(qs: String): Bibley3Answer {
        val s = qs.lowercase().replace(SEARCH_STRIP, " ")
        val words = Regex("[a-z']+").findAll(s).map { it.value.trim('\'') }.filter { it.length >= 3 && it !in STOP }.toList()
        val extra = words.mapNotNull { SYN[it] }.flatMap { it.split(' ') }
        val terms = (words + extra).distinct().take(8)
        if (terms.isEmpty()) return Bibley3Answer("In Lite mode I answer with verses rather than my own words. $CAN")
        val score = HashMap<String, Pair<B3Verse, Double>>()
        for (t in terms) {
            val hits = data.search(t)
            if (hits.isEmpty()) continue
            val w = if (t in extra) 0.6 else 1.0 + 1.0 / kotlin.math.ln(hits.size + 2.0)
            hits.forEach { v -> val k = v.ref; val cur = score[k]; score[k] = v to ((cur?.second ?: 0.0) + w) }
        }
        val ranked = score.values.sortedWith(compareByDescending<Pair<B3Verse, Double>> { it.second }.thenBy { it.first.text.length }).map { it.first }
        if (ranked.isEmpty()) return Bibley3Answer("I searched all 31,102 verses of the King James Bible and didn't find one that matches that. Try a few key words from the verse, or a topic like ${q("peace")} or ${q("forgiveness")}.")
        val top = ranked.first(); val rest = ranked.drop(1).take(3)
        val find = Regex("\\b(find|which|where|the verse|that says|half|remember|forgot|goes like|how does it go|something like)\\b", RegexOption.IGNORE_CASE).containsMatchIn(qs)
        var t = if (find) "That sounds like ${top.nice}: ${q(top.text)}\n\nIs that the one you were thinking of?"
            else "In Lite mode I answer with verses rather than my own words. Here's what I found: ${top.nice} says, ${q(top.text)}"
        if (rest.isNotEmpty() && !find) t += "\n\nA few more:\n" + rest.joinToString("\n") { "- ${it.nice}: ${q(it.text)}" }
        return Bibley3Answer(t, listOf(top) + rest, if (find) listOf("Yes, explain it", "Not that one") else listOf("Explain it", "Tell me more"))
    }
}
