package com.bibley.feature.ai

import com.bibley.core.model.Books
import com.bibley.feature.ai.B3.bookName
import com.bibley.feature.ai.B3.cap
import com.bibley.feature.ai.B3.joinAnd
import com.bibley.feature.ai.B3.langLabel
import com.bibley.feature.ai.B3.niceRef
import com.bibley.feature.ai.B3.q
import com.bibley.feature.ai.B3.quoteShort
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.JsonElement

/*
 * Bibley 3.0, the offline assistant (bibley-offline-assistant.js), as it answers with no language model on the device
 * (its Lite mode): real verses and dictionary entries, never its own words. Everything the web's version does without a
 * model is here: the question classifier (question-router.json) and routing, conversation state and follow-ups
 * ("keep reading", "explain it", "what about Boaz?", "yes" to an offer, pronouns), verse / chapter look-ups, Strong's
 * numbers, English words (Webster's 1913 + the KJV's Hebrew and Greek words), transliterations, Hebrew / Greek script,
 * the original words of a verse, people facts (bible-people.json: who, family, death, where their story is), counts and
 * lists, comparisons, advice verses, plain-English wording of a verse, and "find a verse about…". Platform-free: the
 * KJV, the Strong's dictionary and the site's data files come through [Bibley3Data].
 */

data class B3Verse(val b: Int, val c: Int, val v: Int, val text: String) {
    /** The web's ref ("Psalms 23:1", "Song of Solomon 2:4"). */
    val ref: String get() = B3.bookName(b) + " $c:$v"
    val nice: String get() = niceRef(ref)
}

/** One reply. [lite]: a question only a language model could answer fully; this is the look-up answer instead. */
data class Bibley3Answer(val text: String, val refs: List<B3Verse> = emptyList(), val suggest: List<String> = emptyList(), val needsWeb: Boolean = false,
                         val lite: Boolean = false, val intent: String = "", val source: String = "")

/** What Bibley 3.0 reads: the KJV on this phone, the Strong's dictionary and the site's data files. */
interface Bibley3Data {
    suspend fun verse(b: Int, c: Int, v: Int): B3Verse?
    suspend fun chapter(b: Int, c: Int): List<B3Verse>
    /** KJV verses containing [word] (accent- and case-insensitive). */
    suspend fun search(word: String): List<B3Verse>
    suspend fun lex(pre: String, n: Int): LexEntry?
    suspend fun conc(pre: String, n: Int): Concordance?
    /** A data file from the site (question-router.json, bible-people.json, webster-dictionary-N.json …); throws when missing. */
    suspend fun json(name: String): JsonElement = throw FileUnavailable(name)
    /** Every KJV verse containing [word] (no limit), for counts. */
    suspend fun scan(word: String): List<B3Verse> = search(word)
}

internal data class B3Offer(val q: String, val text: String = "")
internal data class B3Pending(val opts: List<B3Opt>, val rel: String = "", val mode: String = "", val count: Boolean = false)
internal data class B3Focus(val kind: String? = null, val ref: String? = null, val refStart: String? = null, val refEnd: String? = null, val chap: String? = null, val last: Int? = null,
                            val person: String? = null, val person2: String? = null, val word: String? = null, val lang: String? = null, val topic: String? = null,
                            val rel: String? = null, val cites: List<String>? = null)

/** The conversation state the web keeps on each reply (msg.st) and in LAST. */
internal data class B3State(
    val kind: String? = null, val ref: String? = null, val refStart: String? = null, val refEnd: String? = null, val chap: String? = null, val last: Int? = null,
    val person: String? = null, val person2: String? = null, val word: String? = null, val lang: String? = null, val topic: String? = null, val rel: String? = null,
    val q: String? = null, val qtype: String? = null, val intent: String? = null, val offer: B3Offer? = null, val pending: B3Pending? = null, val alt: List<String>? = null,
    val offerAsked: Boolean = false, val cites: List<String>? = null, val turns: Int = 0,
)

/** A routed question (route() / followUp() / understand()). */
internal data class B3Route(
    var intent: String, val why: String = "", val strongs: List<String> = emptyList(), val ambiguous: Boolean = false,
    var ref: B3Verse? = null, val end: Int = 0, var lang: String = "", var target: String = "", var verseGiven: Boolean = false,
    var refs: List<B3Verse> = emptyList(), var chapterOnly: Boolean = false, var term: String = "", val script: String = "",
    val chat: String? = null, val name: String = "", val m1: String = "", val text: String = "", val pending: B3Pending? = null, val suggest: List<String> = emptyList(),
    val key: String? = null, val ids: List<String> = emptyList(), val id: String? = null, val mode: String? = null, val rel: String? = null, val relOf: String? = null,
    val count: Boolean = false, val b: Int = -1, val fact: String = "", val word: String = "", val terms: Pair<String, String>? = null, val pre: B3Out? = null,
    val kind: String = "", val fu: Boolean = false, val alt: List<String> = emptyList(), val lead: String = "", var needRef: Boolean = false, var cls: String = "",
    var qkind: String = "", var persons: List<String> = emptyList(), var q: String? = null, var orig: String? = null, var qtype: String = "",
)

internal data class B3Out(val text: String, val refs: List<B3Verse> = emptyList(), val suggest: List<String> = emptyList(), val offer: B3Offer? = null,
                          val pending: B3Pending? = null, val focus: B3Focus? = null, val alt: List<String>? = null, val shown: List<B3Verse>? = null, val weak: Boolean = false)

class Bibley3(private val data: Bibley3Data) {
    companion object {
        const val NAME = "Bibley 3.0"
        val CAN = "I can look up any verse (try ${q("John 3:16")}), find a verse you half-remember, explain an English, Hebrew or Greek word (${q("what does agape mean")}, ${q("H430")}), show the original words of a verse with their Strong's numbers (${q("what is the Hebrew in Genesis 1:1")}), or just talk about what you're reading."
        const val LITE_NOTE = "(Lite mode: on this phone I answer with look-ups and short replies. Download an On-device model for full conversation.)"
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

        private val YES_RE = Regex("^(?:yes|yeah|yea|yep|yup|sure|ok|okay|please|yes please|sure thing|go ahead|do it|let'?s do (?:it|that)|why not|absolutely|definitely|of course|i'?d like that|sounds good|ya|yes!)[\\s!.,]*(?:please|thanks|thank you)?[\\s!.]*$", RegexOption.IGNORE_CASE)
        private val NO_RE = Regex("^(?:no|nope|nah|no thanks?|no thank you|not really|i'?m good|that'?s all|not that one|wrong(?: one| verse)?|that'?s not it|not it|not the one|no,? (?:the )?other one|another one|next one please)[\\s!.]*$", RegexOption.IGNORE_CASE)
        private val NAV_VERSE_RE = Regex("^(?:and |ok(?:ay)? |now |so )?(?:what about |how about |read |show me |and |what does |what's |whats )?(?:verse|vs\\.?|v\\.?)\\s*(\\d{1,3})(?:\\s*(?:-|\u2013|to|through)\\s*(\\d{1,3}))?(?:\\s+(?:too|please|say|says|next))?[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val NEXT_RE = Regex("^(?:(?:and|ok|okay|now|so|cool)[,\\s]+)?(?:the |read the |show me the |what'?s the |what is the )?(?:next (?:verse|one|few verses|part|verses)|keep (?:reading|going)|continue reading|read on|read more|go on reading)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val PREV_RE = Regex("^(?:(?:and|ok|now|so)[,\\s]+)?(?:the |read the |show me the |what'?s the )?(?:previous (?:verse|one)|verse before(?: it| that)?|one before|the verse before (?:it|that)|before that)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val CHAP_RE = Regex("^(?:(?:and|ok|now|so)[,\\s]+)?(?:read |show me |open )?(?:the )?(?:whole|entire|rest of the|full)\\s+(?:chapter|passage|thing)[\\s?!.]*$|^(?:read |show me )?(?:the |this |that )chapter[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val CHAPN_RE = Regex("^(?:(?:and|ok|now|so)[,\\s]+)?(?:what about |how about |read |show me )?chapter\\s+(\\d{1,3})[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val EXPLAIN_RE = Regex("^(?:(?:ok|okay|so|and|but|hmm|um|wait|yes|yeah|sure)[,\\s]+)?(?:(?:can|could|would|will) you (?:please )?|please )?(?:what (?:does|do|did) (?:it|that|this|that verse|this verse|this chapter|that chapter|that one|that passage|this passage|that part|those words|the verse) (?:mean|say|teach|mean for me|mean for us|really mean)|what(?:'s| is) (?:it|that|this|that verse|this verse|the verse) (?:about|saying|mean|talking about)|explain(?: (?:it|that|this|that verse|this verse|this chapter|that chapter|this passage|that passage|that one|the verse|that to me|it to me|this to me|please))?(?: please)?|meaning|what'?s the meaning(?: of (?:it|that|this))?|what does that mean|i don'?t (?:get|understand)(?: it| that| this)?|what is (?:jesus|god|paul|he) saying(?: here)?|help me understand(?: it| that| this)?|break (?:it|that) down)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val SIMPLE_RE = Regex("\\b(simpler|more simply|simple(?: words| terms| english| way)|easier(?: words| way| to understand)?|plain(?:er)? (?:english|words|language)|normal words|modern (?:english|words|language)|like i'?m (?:5|five|10|ten|12|twelve|a kid|a child)|eli5|dumb it down|for (?:a )?kids?|too hard|in today'?s (?:english|words|language)|easier way)\\b", RegexOption.IGNORE_CASE)
        private val MORE_RE = Regex("^(?:(?:ok|okay|so|and|cool|wow|interesting|nice|great)[,!\\s]+)?(?:tell me more|more|say more|go on|keep going|continue|and\\??|what else|anything else|more please|elaborate|expand(?: on (?:that|it|this))?|tell me more about (?:it|that|this|him|her|them)|more about (?:it|that|this|him|her|them)|go deeper|deeper|more detail|more details|can you say more|what more|tell me about (?:it|that|him|her))[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val WHY_RE = Regex("^(?:(?:but|and|so|ok|okay|hmm|wait)[,\\s]+)?(?:why|how|how come|why not|why is that|why did (?:he|she|they|it|god|jesus) (?:do|say) (?:that|it)|why would (?:he|she|they|god) do that|what for|how so|really|is that true|how do (?:you|we) know(?: that)?|when|when was that|when did (?:that|it|this) happen|who said (?:it|that|this)|who wrote (?:it|that|this)|what happened (?:next|then|after that)|what does that teach us|what can i learn from (?:it|that|this))[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val LANG_FU_RE = Regex("^(?:(?:and|ok|okay|so|now|but|what about|how about)[,\\s]+)?(?:(?:can you |could you )?(?:show|give|tell)(?: me)? )?(?:it |that |this )?(?:in |the |what(?:'s| is) the |what about the )?(greek|hebrew|original(?: language| text| words?)?|aramaic)(?: word| words| version| text| please| for (?:it|that|this|that word))?(?: please)?[\\s?!.]*$|^what(?:'s| is| does) (?:that|this|the|it)(?: word)? (?:mean )?in (greek|hebrew|the original)[\\s?!.]*$|^what does (?:that|this|the) word mean in (greek|hebrew)[\\s?!.]*$|^show (?:me )?the (greek|hebrew)(?: words?)?[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val WHERE_RE = Regex("^(?:(?:and|so|ok|okay)[,\\s]+)?(?:where (?:is|does|do|can i find|would i find|do i find|can i read)(?: that| it| this| she| he| they| her story| his story| their story| the story| about (?:her|him|it|that))?(?: (?:found|come from|say that|said|appear|in the bible|written|happen|mentioned|told))*|which (?:book|chapter|verse)(?: is (?:that|it|this|she|he) in| (?:is|was) that| says that)?|where does it say (?:that|this)|where in the bible(?: is (?:that|this|it))?|what (?:book|chapter|verse) is (?:that|it|this)(?: in)?|where is (?:her|his|their) story)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val AGAIN_RE = Regex("^(?:(?:can you |could you |please )?(?:say|read|show) (?:that|it) again|again|repeat(?: that| it)?|one more time)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val WHATABOUT_RE = Regex("^(?:and |ok |okay |so )?(?:what about|how about|and)\\s+(.{2,40}?)[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val COUNT_IT_RE = Regex("^how (?:many times|often) (?:is|does|do|was) (?:it|that|that word|this word|the word) (?:in|appear(?: in)?|show up(?: in)?|used(?: in)?|mentioned(?: in)?)(?: the bible| the kjv| scripture)?[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val NOT_THAT_RE = Regex("not that|wrong|not it|not the one|the other one|another one|next one", RegexOption.IGNORE_CASE)
        private val ONE_MORE_RE = Regex("\\bnext (?:verse|one)\\b")
        private val CHAPTER_INTRO = Regex("(?:^|start of )([1-3]?\\s?[A-Z][A-Za-z ]+?) (\\d{1,3}) (?:has \\d+ verses|\\(\\d+ verses\\))")
        private val NUMBERED = Regex("(?m)^(\\d{1,3}) ")
        private val EXAMPLE_RE = Regex("^(?:(?:can you |could you )?(?:show|give)(?: me)? )?(?:an |another |a )?(?:example|example verse|verse with (?:it|that word))s?[\\s?!.]*$|^use (?:it|that|that word) in a (?:sentence|verse)[\\s?!.]*$|^where is (?:it|that word) used[\\s?!.]*$", RegexOption.IGNORE_CASE)
        private val EXPLAIN_REF_RE = Regex("^(?:(?:yes|yeah|sure|ok|okay|so|and|please|hey|hi)[,\\s]+)?(?:(?:can|could|would|will) you (?:please )?|please |i (?:want|would like|'d like) (?:you )?to |help me )?(?:explain|what does .{0,40}\\bmean|what is the meaning of|what's the meaning of|whats the meaning of|meaning of|help me understand|understand|what is .{0,30} about|what's .{0,30} about|interpret|tell me about|talk (?:to me )?about|break down|summari[sz]e|unpack|walk me through|(?:what is|what's|whats|give me|tell me) the (?:context|background|meaning) (?:of|for|behind)|context of)\\b", RegexOption.IGNORE_CASE)

        private val FACTS = listOf(
            Triple(Regex("how many books (?:are )?(?:there )?in the old testament|how many old testament books"), "The Old Testament has 39 books, from Genesis to Malachi.", emptyList()),
            Triple(Regex("how many books (?:are )?(?:there )?in the new testament|how many new testament books"), "The New Testament has 27 books, from Matthew to Revelation.", emptyList()),
            Triple(Regex("how many books (?:are )?(?:there )?in the (?:whole |entire )?bible|how many books (?:does|do) the bible have|how many books are there\\b"), "The Bible has 66 books: 39 in the Old Testament and 27 in the New Testament.", emptyList()),
            Triple(Regex("how many (?:disciples|apostles)"), "Jesus chose twelve apostles. Matthew 10:2\u20134 names them: Simon Peter, Andrew, James and John (the sons of Zebedee), Philip, Bartholomew, Thomas, Matthew, James the son of Alphaeus, Lebbaeus Thaddaeus, Simon the Canaanite and Judas Iscariot.", listOf("Matthew 10:2")),
            Triple(Regex("how many commandments"), "There are ten. Exodus 34:28 calls them \u201cthe ten commandments,\u201d and you can read them all in Exodus 20:3\u201317.", listOf("Exodus 34:28")),
            Triple(Regex("how many tribes"), "Israel had twelve tribes, named after the sons of Jacob (Genesis 49:28).", listOf("Genesis 49:28")),
            Triple(Regex("how many fruits? of the spirit|how many (?:are there in the )?fruit of the spirit"), "Galatians 5:22\u201323 names nine: love, joy, peace, longsuffering, gentleness, goodness, faith, meekness and temperance.", listOf("Galatians 5:22")),
            Triple(Regex("how many days (?:did it take|of creation|did god (?:take to )?create|to create)"), "Genesis 1 describes six days of creation, and on the seventh day God rested (Genesis 2:2).", listOf("Genesis 2:2")),
            Triple(Regex("how many verses (?:are )?(?:there )?in the (?:whole |entire )?bible"), "The King James Bible has 31,102 verses.", emptyList()),
            Triple(Regex("how many chapters (?:are )?(?:there )?in the (?:whole |entire )?bible"), "The King James Bible has 1,189 chapters.", emptyList()),
            Triple(Regex("how (?:old|long) did methuselah live|how old was methuselah"), "Methuselah lived 969 years, the longest life in the Bible (Genesis 5:27).", listOf("Genesis 5:27")),
            Triple(Regex("how (?:old|long) did adam live|how old was adam"), "Adam lived 930 years (Genesis 5:5).", listOf("Genesis 5:5")),
        )
        private val LISTS = listOf(
            Triple(Regex("\\b(?:list|name|what are|who (?:are|were))\\b.*\\b(?:12 |twelve )?(?:disciples|apostles)\\b"), "Matthew 10:2-4", "Here are the twelve apostles, as Matthew 10:2\u20134 lists them:"),
            Triple(Regex("\\b(?:list|name|what are|tell me)\\b.*\\b(?:10 |ten )?commandments\\b"), "Exodus 20:3-17", "Here are the Ten Commandments, from Exodus 20:3\u201317:"),
            Triple(Regex("\\b(?:list|name|what are|tell me)\\b.*\\bfruits? of the spirit\\b"), "Galatians 5:22-23", "Here's the fruit of the Spirit, from Galatians 5:22\u201323:"),
            Triple(Regex("\\b(?:list|name|what are|tell me)\\b.*\\bbeatitudes\\b"), "Matthew 5:3-12", "Here are the Beatitudes, from Matthew 5:3\u201312:"),
            Triple(Regex("\\b(?:what is|say|tell me|teach me)\\b.*\\b(?:the )?lord'?s prayer\\b|\\bour father prayer\\b"), "Matthew 6:9-13", "Here's the Lord's Prayer, from Matthew 6:9\u201313:"),
            Triple(Regex("\\b(?:list|name|what are)\\b.*\\bbooks (?:of|in) the (?:bible|old testament|new testament)\\b"), "", ""),
        )
        private val ADVICE = listOf(
            Regex("\\bpray|prayer\\b") to listOf("Matthew 6:6", "Matthew 6:9", "Philippians 4:6", "1 Thessalonians 5:17"),
            Regex("\\bforgiv") to listOf("Ephesians 4:32", "Matthew 6:14", "Colossians 3:13"),
            Regex("\\b(?:worr|anxi|stress)") to listOf("Philippians 4:6", "1 Peter 5:7", "Matthew 6:34"),
            Regex("\\b(?:afraid|fear|scared)") to listOf("Isaiah 41:10", "Joshua 1:9", "2 Timothy 1:7"),
            Regex("\\b(?:saved|salvation|go to heaven|become a christian|be a christian|eternal life)\\b") to listOf("Romans 10:9", "Ephesians 2:8", "John 3:16"),
            Regex("\\b(?:read the bible|study the bible|bible study)\\b") to listOf("Psalms 119:105", "Joshua 1:8", "2 Timothy 3:16"),
            Regex("\\btempt") to listOf("1 Corinthians 10:13", "James 4:7"),
            Regex("\\b(?:love (?:others|my|people|enemies)|be kind|kindness)\\b") to listOf("John 13:34", "1 Corinthians 13:4", "Matthew 5:44"),
            Regex("\\b(?:grie|died|death|loss|lost someone)") to listOf("Matthew 5:4", "Revelation 21:4", "Psalms 34:18"),
            Regex("\\b(?:faith|trust god|believe)\\b") to listOf("Hebrews 11:1", "Proverbs 3:5", "Hebrews 11:6"),
            Regex("\\b(?:lonely|alone)\\b") to listOf("Deuteronomy 31:6", "Psalms 34:18", "Matthew 28:20"),
        )
        private val MODERN = mapOf("thee" to "you", "thou" to "you", "thy" to "your", "thine" to "your", "ye" to "you", "unto" to "to", "hath" to "has", "hast" to "have",
            "doth" to "does", "dost" to "do", "saith" to "says", "shalt" to "will", "shall" to "will", "wilt" to "will", "art" to "are", "wast" to "were", "spake" to "spoke",
            "shew" to "show", "shewed" to "showed", "whosoever" to "whoever", "whatsoever" to "whatever", "wherefore" to "so", "verily" to "truly", "behold" to "look",
            "lo" to "look", "ere" to "before", "nigh" to "near", "yea" to "yes", "nay" to "no", "begat" to "was the father of", "brethren" to "brothers and sisters",
            "hither" to "here", "thither" to "there", "whither" to "where", "hence" to "from here", "wherein" to "in which", "thereof" to "of it", "howbeit" to "but",
            "peradventure" to "perhaps", "twain" to "two", "raiment" to "clothes", "kine" to "cows", "sore" to "very", "quickened" to "made alive", "quicken" to "give life to",
            "meat" to "food", "charity" to "love", "conversation" to "way of life", "prevent" to "go before", "let" to "hinder", "suffer" to "allow", "wist" to "knew",
            "trow" to "think", "holpen" to "helped", "an" to "a")
        private val SHAPE_ORDER = listOf("father", "earthly father", "mother", "husband", "wife", "son", "daughter", "brother", "sister")

        /** modernize(): a rough modern wording of a KJV verse (not a translation). */
        fun modernize(t: String): String {
            var s = Regex("\\b(thou|ye)\\s+(\\w+?)(est|st)\\b", RegexOption.IGNORE_CASE).replace(t) { "you " + it.groupValues[2] }
            s = Regex("\\b([A-Za-z]+?)eth\\b").replace(s) { m ->
                val low = m.value.lowercase()
                if (Regex("^(beth|seth|teeth|death|breath|heth|japheth|elisabeth|nazareth|lameth|teth|meth|keth|reth|seeth)$").matches(low) && low != "seeth") return@replace m.value
                var b = m.groupValues[1]
                if (Regex("([b-df-hj-np-tv-z])\\1$").containsMatchIn(b) && !Regex("(ss|ll)$").containsMatchIn(b)) b = b.dropLast(1)
                if (Regex("(v|c|z|g|i|o|x|sh|ch|ss|[aeiou]s|ur|[^aeiou][aeiou][kmntdpb])$", RegexOption.IGNORE_CASE).containsMatchIn(b) && !Regex("(ll|ow|ew)$", RegexOption.IGNORE_CASE).containsMatchIn(b)) b + "es" else b + "s"
            }
            s = Regex("\\b[A-Za-z]+\\b").replace(s) { m -> val r = MODERN[m.value.lowercase()] ?: return@replace m.value; if (m.value[0].isUpperCase()) cap(r) else r }
            return s.replace(Regex("\\bLORD\\b"), "the LORD").replace(Regex("\\bthe the LORD\\b", RegexOption.IGNORE_CASE), "the LORD").replace(Regex("\\ba ([aeiou])", RegexOption.IGNORE_CASE), "an $1")
        }

        /** qType(): the shape of a question (yes/no, who, count, advice …). */
        fun qType(q: String): String {
            val s = q.lowercase().trim()
            if (Regex("\\b(difference|differ|different from|compare|comparison|versus|vs\\.?)\\b|\\bthe same (thing )?as\\b").containsMatchIn(s)) return "compare"
            if (Regex("^(list|name)\\b|\\b(list|name) (all|the|every)\\b|^what are (all )?the\\b|^who (were|are) the\\b").containsMatchIn(s)) return "list"
            if (Regex("^how (many|much|long|old)\\b").containsMatchIn(s)) return "count"
            if (Regex("\\bhow (do|can|should|could) (i|we|you)\\b|\\bwhat should i\\b|\\bshould i\\b|\\bhelp me\\b|\\badvice\\b|\\bwhat do i do\\b").containsMatchIn(s)) return "advice"
            if (Regex("^(i feel|i'm feeling|i am feeling|i'm so|i am so|feeling)\\b").containsMatchIn(s)) return "feeling"
            if (Regex("^(is|are|was|were|do|does|did|can|could|will|would|has|have|am|shall)\\b").containsMatchIn(s)) return "yesno"
            Regex("^(?:but |and |so |ok |okay )?(who|what|when|where|why|how|which)\\b").find(s)?.let { return if (it.groupValues[1] == "which") "what" else it.groupValues[1] }
            if (Regex("^(tell me|explain|describe|teach me)\\b").containsMatchIn(s)) return "explain"
            return "other"
        }
    }

    // ---------------- data access ----------------

    private val chapters = object : LinkedHashMap<Long, List<B3Verse>>(16, 0.75f, true) { override fun removeEldestEntry(e: MutableMap.MutableEntry<Long, List<B3Verse>>) = size > 24 }
    @Volatile private var router: B3.Router? = null
    @Volatile private var trx: JsonElement? = null
    @Volatile private var people: People? = null
    private val states = HashMap<String, B3State>()

    internal suspend fun vAt(b: Int, c: Int, v: Int): B3Verse? = if (b !in Books.all.indices || c < 1 || v < 1) null else runCatching { data.verse(b, c, v) }.getOrNull()
    private suspend fun chapterOf(b: Int, c: Int): List<B3Verse> {
        if (b !in Books.all.indices || c < 1 || c > Books[b].chapters) return emptyList()
        val k = b * 1000L + c
        synchronized(chapters) { chapters[k] }?.let { return it }
        val l = runCatching { data.chapter(b, c) }.getOrDefault(emptyList())
        if (l.isNotEmpty()) synchronized(chapters) { chapters[k] = l }
        return l
    }
    internal suspend fun chapLen(b: Int, c: Int) = chapterOf(b, c).size
    internal fun chapCount(b: Int) = Books.all.getOrNull(b)?.chapters ?: 0
    internal fun findOne(ref: String): B3.Found? = B3.findRefs(ref).firstOrNull()
    internal suspend fun verseObj(ref: String): B3Verse? = findOne(ref)?.let { vAt(it.b, it.c, it.v1) }
    /** findByReference(): every verse the text names (a chapter alone gives its first six). */
    internal suspend fun refsOf(q: String): List<B3Verse> {
        // A range into a later chapter (Genesis 1:31-2:3); the web's finder stops at the first verse.
        val cross = Refs.find(q).firstOrNull { it.first.from > 0 && it.first.chapter2 > it.first.chapter }?.first
        if (cross != null) {
            val spots = (cross.chapter..minOf(cross.chapter2, chapCount(cross.bookIdx))).flatMap { c ->
                val from = if (c == cross.chapter) cross.from else 1
                val to = if (c == cross.chapter2) cross.to2 else VerseCounts.verses(cross.bookIdx, c)
                (from..to).map { c to it }
            }.take(12)
            return spots.mapNotNull { (c, v) -> vAt(cross.bookIdx, c, v) }
        }
        return B3.findRefs(q).flatMap { f -> (f.v1..f.v2).mapNotNull { vAt(f.b, f.c, it) } }
    }
    private suspend fun passage(ref: String): List<B3Verse> = B3.findRefs(ref).firstOrNull()?.let { f ->
        val m = Regex("(\\d+):(\\d+)-(\\d+)").find(ref)
        val to = m?.groupValues?.get(3)?.toIntOrNull() ?: f.v2
        (f.v1..to).mapNotNull { vAt(f.b, f.c, it) }
    }.orEmpty()

    private suspend fun routerModel(): B3.Router? = router ?: runCatching { B3.router(data.json("question-router.json")) }.getOrNull()?.also { router = it }
    private suspend fun trans(): JsonElement? = trx ?: runCatching { data.json("strongs-transliterations.json") }.getOrNull()?.also { trx = it }
    internal suspend fun peopleData(): People? = people ?: runCatching { People.parse(data.json("bible-people.json")) }.getOrNull()?.also { people = it }

    internal suspend fun lex(p: String, n: Int): LexEntry? {
        val max = B3.LEX_MAX[p] ?: return null
        if (n <= 0 || n > max) return null
        val e = runCatching { data.lex(p, n) }.getOrNull() ?: return null
        return e.takeIf { Regex(if (p == "H") "[\u0590-\u05FF]" else "[\u0370-\u03FF\u1F00-\u1FFF]").containsMatchIn(it.lemma) }
    }
    private suspend fun lexId(id: String): LexEntry? = B3.parseStrongs(id)?.let { lex(it.first, it.second) }
    private suspend fun webster(w: String): String? {
        val k = w.lowercase()
        var f = B3.WEB_FILES[0].second
        B3.WEB_FILES.forEach { (from, file) -> if (k >= from) f = file }
        return runCatching { data.json(f).o()[k].s() }.getOrNull()?.ifEmpty { null }
    }
    private suspend fun origLine(b: Int, c: Int, v: Int): String? {
        val list = if (b < 39) B3.HEB_FILES else B3.GRK_FILES
        val e = list.firstOrNull { b >= it.first && b <= it.second } ?: return null
        return data.json(e.third).o()["$b"].a().getOrNull(c - 1).a().getOrNull(v - 1).s().ifEmpty { null }
    }
    private suspend fun taggedLine(b: Int, c: Int, v: Int): String? = runCatching {
        val wd = data.json("study-data-index.json").o()["wd"].a().firstOrNull { val x = it.a(); b >= x[0].i() && b <= x[1].i() } ?: return null
        data.json(wd.a()[2].s()).o()["$b"].a().getOrNull(c - 1).a().getOrNull(v - 1).s()
    }.getOrNull()

    /** The KJV keyword search, ranked (the web's searchKJV through answerSearch). */
    internal suspend fun searchKjv(qs: String, k: Int): List<B3Verse> = rankSearch(qs, k).first

    private suspend fun rankSearch(qs: String, k: Int): Pair<List<B3Verse>, Boolean> {
        val s = qs.lowercase().replace(SEARCH_STRIP, " ")
        val words = Regex("[a-z']+").findAll(s).map { it.value.trim('\'') }.filter { it.length >= 3 && it !in STOP }.toList()
        val extra = words.mapNotNull { SYN[it] }.flatMap { it.split(' ') }
        val terms = (words + extra).distinct().take(8)
        if (terms.isEmpty()) return emptyList<B3Verse>() to true
        val score = HashMap<String, Pair<B3Verse, Double>>()
        var matched = 0
        for (t in terms) {
            val hits = runCatching { data.search(t) }.getOrDefault(emptyList())
            if (hits.isEmpty()) continue
            if (t !in extra) matched++
            val w = if (t in extra && t !in words) 0.6 else 1.0 + 1.0 / kotlin.math.ln(hits.size + 2.0)
            hits.forEach { v -> val key = v.ref; val cur = score[key]; score[key] = v to ((cur?.second ?: 0.0) + w) }
        }
        val ranked = score.values.sortedWith(compareByDescending<Pair<B3Verse, Double>> { it.second }.thenBy { it.first.text.length }).map { it.first }
        val weak = ranked.isEmpty() || (words.size >= 2 && matched <= 1 && (score[ranked[0].ref]?.second ?: 0.0) < 1.5)
        return ranked.take(k) to weak
    }

    // ---------------- the conversation ----------------

    /** One question, no conversation (tests, Call Bibley). */
    suspend fun answer(question: String): Bibley3Answer = answer(question, "", emptyList(), null)

    /**
     * generate(): answers [question] in conversation [convo]. [history] is the conversation so far as (role, text),
     * oldest first; [onScreen] the verse the reader is on ("John 3:16"), for "what's the Greek here".
     */
    suspend fun answer(question: String, convo: String, history: List<Pair<String, String>>, onScreen: String?): Bibley3Answer {
        val qs = question.trim()
        val st = convState(convo, history)
        val r = try { understand(qs, st, onScreen) } catch (e: CancellationException) { throw e } catch (e: Throwable) { B3Route("ask", q = qs, orig = qs) }
        val k = st.turns + qs.length
        var out: B3Out? = null
        var needModel: String? = null
        try {
            out = when (r.intent) {
                "ref" -> answerRef(r, k)
                "original" -> if (r.needRef) B3Out("Which verse would you like to see in the original language? Give me a reference like ${q("Genesis 1:1")} or ${q("John 1:1")}, or open the verse and ask ${q("what's the Greek here")}.")
                    else answerOriginal(r).let { it.copy(focus = B3Focus(kind = "verse", ref = r.ref?.ref, lang = r.lang)) }
                "define" -> answerDefine(r).let { o -> val f = o.focus; o.copy(focus = B3Focus(kind = "word", word = f?.word ?: if (r.strongs.isNotEmpty()) r.strongs[0] else r.term, lang = f?.lang ?: r.lang, cites = f?.cites)) }
                "search" -> answerSearch(qs, "")
                "chat" -> when {
                    r.text.isNotEmpty() -> B3Out(r.text)
                    r.chat == "declined" -> B3Out(B3.pick(listOf("No problem! What would you like to look at next?", "Okay! Ask me anything else whenever you like.", "Sure thing. What's on your mind?"), k))
                    r.chat != null -> chatTemplate(r.chat, r.m1, r.name, r.q ?: qs)?.let { B3Out(it) }
                    else -> null
                }
                "clarify" -> B3Out(r.text, pending = r.pending, suggest = r.suggest)
                "book" -> answerBook(r.b)
                "person" -> peopleData()?.let { answerPerson(it, r, st) }
                "fact" -> r.pre ?: factAnswer(r.q ?: qs, r)
                "compare" -> { needModel = "compare"; null }
                "explain" -> { needModel = "explain"; null }
                "simple" -> { needModel = "simple"; null }
                "more" -> answerMore(r, st) ?: run { needModel = "more"; null }
                "where" -> answerWhere(st)
                else -> null
            }
        } catch (e: CancellationException) { throw e } catch (e: FileUnavailable) {
            out = B3Out("I couldn't open Bibley 3.0's dictionary files. Please check your connection and ask again; once they've opened I keep them on this phone.")
        } catch (e: Throwable) { out = null }
        var lite = false
        if (out == null) {
            lite = true
            out = try { liteAnswer(r, st, needModel, qs) } catch (e: CancellationException) { throw e } catch (e: Throwable) { B3Out("I couldn't look that up on this phone just now. " + CAN) }
            if (history.none { it.first != "user" && it.second.contains("Lite mode") }) out = out.copy(text = out.text + "\n\n" + LITE_NOTE)
        }
        val o = out!!
        val refs = o.refs
        val state = nextState(r, o, st, refs)
        synchronized(states) { states[convo] = state }
        val src = mapOf("define" to "Strong's & Webster's dictionaries", "original" to if ((r.ref?.b ?: 40) < 39) "Hebrew text (WLC) + Strong's" else "Greek text (Byzantine) + Strong's",
            "search" to "KJV verse search", "ref" to "KJV", "chat" to if (lite) "Lite mode" else "conversation", "ask" to "KJV verse search (Lite mode)", "person" to "people notes + KJV",
            "fact" to "KJV", "compare" to "Webster's 1913 + KJV", "explain" to "KJV (Lite mode)", "simple" to "KJV (Lite mode)", "more" to "KJV", "where" to "KJV", "clarify" to "conversation", "book" to "KJV")[r.intent].orEmpty()
        return Bibley3Answer(o.text, refs, o.suggest.take(3), lite = lite, intent = r.intent, source = src)
    }

    private suspend fun convState(convo: String, h: List<Pair<String, String>>): B3State {
        // Dropped when the chat has moved on without Bibley 3.0 (another engine answered in between).
        val kept = if (h.isEmpty()) null else synchronized(states) { states[convo] }?.takeIf { h.size <= it.turns + 2 }
        return (kept ?: stateFromText(h)).copy(turns = h.size)
    }

    private suspend fun stateFromText(h: List<Pair<String, String>>): B3State {
        var ref: String? = null; var kind: String? = null; var person: String? = null; var q: String? = null
        val P = people
        for (i in h.indices.reversed()) {
            if (i < h.size - 4) break
            val c = h[i].second.replace(Regex("<[^>]+>"), " ")
            if (ref == null) {
                val found = Regex("\\b([1-3]?\\s?[A-Z][a-z]+)\\s(\\d{1,3}):(\\d{1,3})\\b").findAll(c).mapNotNull { findOne(it.value) }.lastOrNull()
                if (found != null) { ref = B3.bookName(found.b) + " ${found.c}:${found.v1}"; kind = kind ?: "verse" }
            }
            if (P != null && person == null) P.namesIn(c).lastOrNull { it.ids.size == 1 }?.let { person = it.ids[0]; kind = kind ?: "person" }
            if (h[i].first == "user" && q == null) q = c.take(200)
        }
        return lastShown(h, B3State(kind = kind, ref = ref, person = person, q = q))
    }

    /** What the last answer with a verse in it showed, so the chips carry on from there after a restart. */
    private suspend fun lastShown(h: List<Pair<String, String>>, st: B3State): B3State {
        for (i in h.indices.reversed()) {
            val (role, text) = h[i]
            if (role == "user") continue
            val intro = CHAPTER_INTRO.find(text)
            val b = intro?.let { Books.indexOf(it.groupValues[1].trim()) } ?: -1
            val last = NUMBERED.findAll(text).map { it.groupValues[1].toInt() }.maxOrNull()
            if (intro != null && b >= 0 && last != null) {
                val chap = bookName(b) + " " + intro.groupValues[2]
                return st.copy(kind = "chapter", chap = chap, ref = "$chap:1", refStart = "$chap:1", refEnd = "$chap:$last")
            }
            val r = Refs.find(text).firstOrNull { it.first.from > 0 }?.first ?: continue
            val start = bookName(r.bookIdx) + " ${r.chapter}:${r.from}"
            val end = bookName(r.bookIdx) + if (r.chapter2 > 0) " ${r.chapter2}:${r.to2}" else " ${r.chapter}:${maxOf(r.from, r.to)}"
            var out = st.copy(kind = if (start == end) "verse" else "chapter", ref = start, refStart = start, refEnd = end)
            // "Is that the one?" can still be answered "Not that one": the same search gives the other matches.
            if ("Is that the one" in text) {
                val asked = h.take(i).lastOrNull { it.first == "user" && !NO_RE.matches(it.second.trim()) }?.second
                if (asked != null) {
                    val matches = searchKjv(asked, 4).map { it.ref }
                    val at = matches.indexOf(start)
                    if (at >= 0) out = out.copy(alt = matches.drop(at + 1), offer = B3Offer("explain $start"))
                }
            }
            return out
        }
        return st
    }

    private suspend fun understand(qs: String, st: B3State, onScreen: String?): B3Route {
        val why = ArrayList<String>()
        var P: People? = if (people != null || People.hint(qs, st)) peopleData() else null
        val hard = Regex("\\b[HhGg]\\s?\\d{1,4}\\b|[\u0590-\u05ff\u0370-\u03ff\u1f00-\u1fff]").containsMatchIn(qs) ||
            (B3.findRefs(qs).isNotEmpty() && !Regex("^(?:and |what about |how about )?(?:verse|vs\\.?|v\\.?)\\s*\\d", RegexOption.IGNORE_CASE).containsMatchIn(qs))
        var fu = if (hard) null else followUp(qs, st, onScreen, P)
        var res = qs
        var r: B3Route? = null
        if (fu != null && fu.intent == "rewrite") { res = fu.text; why += fu.why; fu = null }
        if (fu != null) r = fu
        if (r == null && P != null) {
            val rp = P.resolvePronouns(res, st); if (rp != res) { why += "pronoun"; res = rp }
        }
        if (r == null && P == null && res != qs && People.hint(res, st)) P = peopleData()
        if (r == null) ambiguity(res, st, P)?.let { r = it }
        if (r == null && !hard && P != null) {
            val resA = res.replace(Regex("[\u2018\u2019]"), "'")
            val rq = People.relQuestion(res); val wm = People.WHO_RE.find(res); val dq = People.DEATH_Q.find(resA); val cq = People.COUNT_Q.find(resA)
            var nm: List<People.NameHit>
            if (dq != null) {
                val who = dq.groupValues[1].ifEmpty { dq.groupValues[2] }.ifEmpty { dq.groupValues[3] }
                nm = P.namesIn(who, true)
                if (nm.isNotEmpty()) { val drq = People.relQuestion(who); r = B3Route("person", why = "death", key = nm[0].key, ids = nm[0].ids, mode = "death", relOf = drq?.second.orEmpty(), rel = drq?.second.orEmpty()) }
            }
            if (r == null && cq != null) { nm = P.namesIn(cq.groupValues[2], true); if (nm.isNotEmpty()) r = B3Route("person", why = "count-relation", key = nm[0].key, ids = nm[0].ids, mode = "rel", rel = People.RELW[cq.groupValues[1].lowercase()] ?: "children", count = true) }
            if (r == null && rq != null) { nm = P.namesIn(rq.first, true); if (nm.isNotEmpty()) r = B3Route("person", why = "relation", key = nm[0].key, ids = nm[0].ids, mode = "rel", rel = rq.second) }
            if (r == null && wm != null) { nm = P.namesIn(wm.groupValues[1], true); if (nm.isNotEmpty() && nm[0].key.length >= wm.groupValues[1].replace(Regex("'s$"), "").trim().length - 2) r = B3Route("person", why = "who", key = nm[0].key, ids = nm[0].ids, mode = "who") }
        }
        if (r == null) {
            val xr = refsOf(res)
            if (xr.isNotEmpty() && !B3.LANG_RE.containsMatchIn(res) && EXPLAIN_REF_RE.containsMatchIn(res) && B3.targetWord(res).isEmpty() &&
                !Regex("\\bmean\\s+in\\s+(?:the\\s+)?(?:greek|hebrew|aramaic|original)\\b", RegexOption.IGNORE_CASE).containsMatchIn(res))
                r = B3Route("explain", why = "explain-ref", ref = xr[0], end = if (xr.last().c == xr[0].c) xr.last().v else xr[0].v)
        }
        if (r == null && !hard) compareTerms(res)?.let { r = B3Route("compare", why = "compare", terms = it) }
        if (r == null && !hard && Regex("^(?:how (?:many|old|long|often)|list|name|what are|who (?:are|were) the|what is the lord'?s prayer|say the lord'?s prayer|tell me the)\\b", RegexOption.IGNORE_CASE).containsMatchIn(res)) {
            factAnswer(res, null)?.let { r = B3Route("fact", why = "fact", pre = it) }
        }
        if (r == null) {
            val ctxRef = onScreen ?: if (st.kind == "verse") st.ref else null
            var rr = route(res, ctxRef)
            if (rr.intent == "follow" && (res != qs || res.split(Regex("\\s+")).size > 5 || (P != null && P.namesIn(res).isNotEmpty()))) rr.intent = "ask"
            if (rr.intent == "follow") {
                val fk = st.kind.orEmpty()
                rr = if (fk == "verse" && st.ref != null) B3Route("explain", why = "classifier-follow", ref = verseObj(st.ref)) else if (fk.isNotEmpty()) B3Route("more", why = "classifier-follow", kind = fk) else B3Route("ask", why = "classifier-follow")
            }
            if (rr.intent == "define" && Regex("^(it|that|this|those|these|him|her|them)(?:\\s+(?:verse|passage|part|one|chapter))?$", RegexOption.IGNORE_CASE).matches(rr.term)) {
                val sr = st.ref ?: onScreen
                rr = if (st.kind == "word" && st.word != null) B3Route("simple", why = "it-word")
                    else if (sr != null) B3Route("explain", why = "it-verse", ref = verseObj(sr))
                    else B3Route("clarify", why = "it-unknown", text = "What would you like me to explain? Tap a verse in the reader, or tell me the word or reference.")
            }
            r = rr
        }
        val rt = r!!
        val PP = P
        if (PP != null && rt.persons.isEmpty()) {
            val pn = PP.namesIn(res).mapNotNull { x -> PP.pickPerson(x.ids, null, res, st, x.key)?.id }
            if (pn.isNotEmpty()) rt.persons = pn.take(2) else if (st.person != null && rt.intent == "ask" && (rt.fu || "pronoun" in why)) rt.persons = listOf(st.person)
        }
        rt.q = res; rt.orig = qs; rt.qtype = qType(res)
        return rt
    }

    /** route(): hard rules first, then the classifier. */
    private suspend fun route(q0: String, ctxRef: String?): B3Route {
        val q = q0.trim()
        val S = B3.STRONGS_RE.findAll(q).mapNotNull { B3.parseStrongs(it.groupValues[1] + it.groupValues[2]) }.map { it.first + it.second }.distinct().toList()
        if (S.isNotEmpty()) return B3Route("define", why = "strongs", strongs = S.take(4))
        B3.BARE_STRONGS_RE.find(q)?.let { bare ->
            val bl = B3.langOf(q)
            val bs = (if (bl.isNotEmpty()) listOf(bl) else listOf("H", "G")).mapNotNull { B3.parseStrongs(it + bare.groupValues[1]) }.map { it.first + it.second }
            if (bs.isNotEmpty()) return B3Route("define", why = "strongs", strongs = bs, ambiguous = bl.isEmpty() && bs.size > 1)
        }
        val refs = refsOf(q)
        if (refs.isEmpty()) B3.findRefs(q).firstOrNull { !it.chapterOnly }?.let {
            return B3Route("chat", why = "no-such-verse", chat = "novs", text = "I couldn't find " + bookName(it.b) + " ${it.c}:${it.v1} in the King James Bible.")
        }
        val hasHeb = B3.HEB_RE.containsMatchIn(q); val hasGrk = B3.GRK_RE.containsMatchIn(q)
        if (hasHeb || hasGrk) {
            return if (refs.isNotEmpty()) B3Route("original", why = "script+ref", ref = refs[0], lang = if (hasHeb) "H" else "G")
                else B3Route("define", why = "script", script = q, lang = if (hasHeb) "H" else "G")
        }
        greetKind(q)?.let { (kind, m) -> return B3Route("chat", why = if (kind == "feel") "feeling" else "greeting", chat = kind, name = if (kind == "name") m.groupValues[1] else "", m1 = m.groupValues.getOrNull(1).orEmpty()) }
        val target = B3.targetWord(q)
        fun lang0(b: Int) = B3.langOf(q).ifEmpty { if (b < 39) "H" else "G" }
        if (refs.isNotEmpty() && B3.LANG_RE.containsMatchIn(q)) return B3Route("original", why = "ref+lang", ref = refs[0], lang = lang0(refs[0].b), target = target, verseGiven = B3.hasVerseNum(q))
        if (refs.isNotEmpty() && target.isNotEmpty()) return B3Route("original", why = "word-in-verse", ref = refs[0], lang = lang0(refs[0].b), target = target, verseGiven = B3.hasVerseNum(q))
        if (refs.isNotEmpty() && B3.refRest(q).isEmpty()) return B3Route("ref", why = "reference", refs = refs, chapterOnly = !B3.hasVerseNum(q))
        if (B3.LANG_RE.containsMatchIn(q) && B3.THIS_RE.containsMatchIn(q) && ctxRef != null) {
            val cr = refsOf(ctxRef); if (cr.isNotEmpty()) return B3Route("original", why = "lang+on-screen verse", ref = cr[0], lang = lang0(cr[0].b), target = target, verseGiven = true)
        }
        val rt = routerModel()
        val c = if (rt != null) B3.classify(rt, q) else B3Class(fallbackLabel(q, refs.isNotEmpty()), 0.5)
        val r = B3Route(c.label, why = "classifier")
        if (r.intent == "ref") { if (refs.isNotEmpty()) { r.refs = refs; r.chapterOnly = !B3.hasVerseNum(q) } else r.intent = "search" }
        if (r.intent == "original") {
            if (refs.isNotEmpty()) { r.ref = refs[0]; r.lang = lang0(refs[0].b); r.target = target; r.verseGiven = B3.hasVerseNum(q) }
            else if (ctxRef != null && B3.THIS_RE.containsMatchIn(q)) { refsOf(ctxRef).firstOrNull()?.let { r.ref = it; r.lang = lang0(it.b); r.target = target; r.verseGiven = true } }
            if (r.ref == null) { if (target.isNotEmpty()) { r.intent = "define"; r.term = target; r.lang = B3.langOf(q) } else r.needRef = true }
        }
        if (r.intent == "define") { r.term = r.term.ifEmpty { target.ifEmpty { B3.defineTerm(q) } }; r.lang = r.lang.ifEmpty { B3.langOf(q) }; if (r.term.isEmpty()) r.intent = "ask" }
        if (r.intent == "define" && Regex("^(it|that|this)$", RegexOption.IGNORE_CASE).matches(r.term) && Regex("\\bmeans?\\s+to\\s+\\w", RegexOption.IGNORE_CASE).containsMatchIn(q)) { r.intent = "ask"; r.term = "" }
        if (r.intent == "search" && refs.isNotEmpty() && !B3.LANG_RE.containsMatchIn(q)) r.refs = refs
        if (r.intent == "ask" || r.intent == "chat") { r.cls = c.label; r.qkind = if (B3.isBibleQ(q, ctxRef, refs.isNotEmpty(), rt?.books ?: emptySet())) "bible" else "general" }
        return r
    }

    /** Without the router file (first use offline): a few plain rules in its place. */
    private fun fallbackLabel(q: String, hasRefs: Boolean): String = when {
        hasRefs -> "ref"
        Regex("\\b(mean|means|meaning|define|definition)\\b", RegexOption.IGNORE_CASE).containsMatchIn(q) -> "define"
        Regex("\\b(find|verses?|scriptures?|passages?|where does)\\b", RegexOption.IGNORE_CASE).containsMatchIn(q) -> "search"
        else -> "ask"
    }

    fun greetKind(q: String): Pair<String, MatchResult>? = GREET.firstNotNullOfOrNull { (re, k) -> re.find(q.trim())?.let { k to it } }

    private fun feelReply(w: String) = FEEL.firstOrNull { it.first.containsMatchIn(w.lowercase()) }?.second ?: "Thanks for telling me how you're doing. Do you want to talk about it?"

    fun chatTemplate(kind: String, m: MatchResult, q: String): String = chatTemplate(kind, m.groupValues.getOrNull(1).orEmpty(), if (kind == "name") m.groupValues[1] else "", q) ?: CAN

    private fun chatTemplate(kind: String, m1: String, name: String, q: String): String? = when (kind) {
        "greet" -> if (Regex("how", RegexOption.IGNORE_CASE).containsMatchIn(q)) "Hi! I'm doing well, thank you for asking. How are you? " + CAN.replace(Regex("^I can"), "Whenever you're ready, I can") else "Hi there! I'm Bibley 3.0. $CAN"
        "howareyou" -> "I'm doing well, thanks for asking! How are you doing today? If something's on your mind, I'm happy to find a verse for it."
        "thanks" -> "You're welcome! Ask me anything else whenever you like."
        "bye" -> "Goodbye, and God bless! I'll be here when you come back."
        "who" -> "I'm Bibley 3.0, the AI built into Bibley. I run right on this device, so I work offline once my files are downloaded. $CAN I only quote real verses, and if something isn't in my dictionaries I'll tell you instead of guessing."
        "ack" -> if (q.trim().startsWith("amen", true)) "Amen! Is there a verse or a word you'd like to look at next?" else "Okay! What would you like to look at next?"
        "feel" -> feelReply(m1)
        "name" -> "Nice to meet you, $name! What would you like to read or study today?"
        else -> null
    }

    // ---------------- follow-ups ----------------

    private suspend fun refBase(st: B3State, onScreen: String?): Triple<Int, Int, Int>? {
        val r = st.ref ?: onScreen
        r?.let { findOne(it) }?.let { return Triple(it.b, it.c, it.v1) }
        st.chap?.let { ch -> findOne("$ch:1")?.let { return Triple(it.b, it.c, st.last ?: 1) } }
        return null
    }

    private fun pendingPick(q: String, pend: B3Pending): B3Opt? {
        val s = q.lowercase(); val opts = pend.opts
        val ord = if (Regex("\\b(first|1st|one|1)\\b").containsMatchIn(s) && !Regex("\\bjohn\\b").containsMatchIn(s)) 0
            else if (Regex("\\b(second|2nd|two|2|middle)\\b").containsMatchIn(s)) 1 else if (Regex("\\b(third|3rd|three|3|last)\\b").containsMatchIn(s)) opts.size - 1 else -1
        if (Regex("^(the )?(first|second|third|last)( one)?[\\s.!?]*$|^[123][\\s.!?]*$").matches(s) && ord >= 0 && ord < opts.size) return opts[ord]
        var best: B3Opt? = null; var bs = 0
        opts.forEach { o -> var sc = 0; if (s.contains(o.label.lowercase())) sc += 3; o.keys.forEach { k -> if (Regex("\\b" + Regex.escape(k) + "\\b").containsMatchIn(s)) sc += 2 }; if (sc > bs) { bs = sc; best = o } }
        return best
    }

    private fun verseParts(ref: String?) = ref?.let { findOne(it) }

    /** followUp(): a short reply that only makes sense after the last answer. A "rewrite" route carries the question to ask instead. */
    private suspend fun followUp(msg: String, st: B3State, onScreen: String?, P: People?): B3Route? {
        val s = msg.trim(); val low = s.lowercase()
        st.pending?.let { pend ->
            pendingPick(s, pend)?.let { o ->
                val a = o.value.split(":")
                if (a[0] == "book") return B3Route("book", why = "clarified", b = a.getOrNull(1)?.toIntOrNull() ?: 0)
                if (a[0] == "person") return B3Route("person", why = "clarified", id = a.getOrNull(1), mode = pend.mode.ifEmpty { if (pend.rel.isNotEmpty()) "rel" else "who" }, rel = pend.rel, count = pend.count)
            }
        }
        if (YES_RE.matches(s) && st.offer != null) return B3Route("rewrite", why = "yes", text = st.offer.q)
        if (NO_RE.matches(s)) {
            if (!st.alt.isNullOrEmpty()) return B3Route("ref", why = "not-that-one", refs = listOfNotNull(verseObj(st.alt[0])), alt = st.alt.drop(1), lead = "nextmatch")
            if (st.alt != null && st.alt.isEmpty() && NOT_THAT_RE.containsMatchIn(s)) return B3Route("chat", why = "no-more", chat = "end", text = "That was my closest match. Try a few more words from the verse, or tell me the topic.")
            if (st.offer != null) return B3Route("chat", why = "declined", chat = "declined")
        }
        NAV_VERSE_RE.find(s)?.let { m ->
            val p = refBase(st, onScreen)
            if (p != null) {
                val v1 = m.groupValues[1].toInt(); val v2 = m.groupValues[2].toIntOrNull() ?: v1
                val out = (v1..minOf(v2, v1 + 11)).mapNotNull { vAt(p.first, p.second, it) }
                if (out.isNotEmpty()) return B3Route("ref", why = "verse-in-chapter", refs = out)
                return B3Route("chat", why = "verse-in-chapter", chat = "novs", text = bookName(p.first).replace(Regex("^Psalms$"), "Psalm") + " ${p.second} only has ${chapLen(p.first, p.second)} verses, so there's no verse $v1 there.")
            }
        }
        if (NEXT_RE.matches(s) || PREV_RE.matches(s)) {
            val pb = refBase(st, onScreen)
            if (pb != null) {
                val back = PREV_RE.matches(s)
                val anchor = verseParts(if (back) st.refStart else st.refEnd)?.takeIf { it.b == pb.first }
                var from = if (back) (anchor?.v1 ?: pb.third) - 1 else (anchor?.v1 ?: st.last ?: pb.third) + 1
                // "Next verse" is one verse; "Keep reading" is the next few.
                val n = if (!back && !ONE_MORE_RE.containsMatchIn(low)) 5 else 1
                var c = anchor?.c ?: pb.second
                if (from < 1 && c > 1) { c--; from = chapLen(pb.first, c) }
                if (!back && from > chapLen(pb.first, c)) {
                    if (vAt(pb.first, c + 1, 1) != null) { c++; from = 1 }
                    else return B3Route("chat", why = "next", chat = "end", text = "That's the last verse of " + bookName(pb.first).replace(Regex("^Psalms$"), "Psalm") + ". Want to start another book?")
                }
                val list = (0 until n).mapNotNull { vAt(pb.first, c, from + it) }
                if (list.isNotEmpty()) return B3Route("ref", why = if (back) "previous" else "next", refs = list)
            }
        }
        val cm = CHAPN_RE.find(s)
        if (cm != null || CHAP_RE.matches(s)) {
            val pc = refBase(st, onScreen)
            if (pc != null) { val cn = cm?.groupValues?.get(1)?.toInt() ?: pc.second; vAt(pc.first, cn, 1)?.let { return B3Route("ref", why = "chapter", refs = listOf(it), chapterOnly = true) } }
        }
        if (AGAIN_RE.matches(s) && st.q != null) return B3Route("rewrite", why = "again", text = st.q)
        LANG_FU_RE.find(s)?.let { m ->
            val lw = (1..4).map { m.groupValues.getOrNull(it).orEmpty() }.firstOrNull { it.isNotEmpty() }.orEmpty().lowercase()
            val lang = if (lw.contains("greek")) "G" else if (Regex("hebrew|aramaic").containsMatchIn(lw)) "H" else ""
            if (st.kind == "word" && st.word != null) return B3Route("define", why = "lang-of-word", term = st.word, lang = lang.ifEmpty { st.lang.orEmpty().ifEmpty { "G" } })
            val pl = refBase(st, onScreen)
            if (pl != null) vAt(pl.first, pl.second, pl.third)?.let { vv -> return B3Route("original", why = "lang-of-verse", ref = vv, lang = lang.ifEmpty { if (vv.b < 39) "H" else "G" }, verseGiven = true) }
            return B3Route("original", why = "lang-no-verse", needRef = true)
        }
        if (COUNT_IT_RE.matches(s) && st.word != null) return B3Route("fact", why = "count-it", fact = "count", word = st.word)
        if (EXAMPLE_RE.matches(s) && st.word != null) return B3Route("more", why = "example", kind = "word")
        if (SIMPLE_RE.containsMatchIn(s) && s.split(Regex("\\s+")).size <= 9 && (st.q != null || st.ref != null)) return B3Route("simple", why = "simpler")
        if (EXPLAIN_RE.matches(s)) {
            if (Regex("\\bchapter\\b", RegexOption.IGNORE_CASE).containsMatchIn(s)) { val chq = st.chap.orEmpty(); if (chq.isNotEmpty()) return B3Route("rewrite", why = "explain-chapter", text = "explain $chq") }
            if (st.kind == "word" && st.word != null) return B3Route("simple", why = "explain-word")
            if (st.kind == "person" && st.person != null) return B3Route("person", why = "explain-person", id = st.person, mode = "more")
            if (st.kind == "topic" && st.q != null) return B3Route("simple", why = "explain-topic")
            val pe = refBase(st, onScreen)
            if (pe != null) {
                val ve = vAt(pe.first, pe.second, verseParts(st.refStart)?.v1 ?: pe.third); val vend = verseParts(st.refEnd)
                if (ve != null) return B3Route("explain", why = "explain-verse", ref = ve, end = if (vend != null && vend.c == ve.c) vend.v1 else ve.v)
            }
            return B3Route("clarify", why = "explain-what", text = "Happy to explain! Which verse or word do you mean? You can tap a verse in the reader, or tell me a reference like ${q("Romans 8:28")}.")
        }
        if (MORE_RE.matches(s)) return B3Route("more", why = "more", kind = st.kind.orEmpty())
        if (WHERE_RE.matches(s) && (st.kind != null || st.q != null)) return B3Route("where", why = "where")
        if (WHY_RE.matches(s) && (st.q != null || st.ref != null || st.person != null)) return B3Route("ask", why = "short-followup", fu = true)
        val wm = WHATABOUT_RE.find(s)
        if (wm != null && st.q != null && B3.findRefs(s).isEmpty()) {
            val x = wm.groupValues[1].replace(Regex("^(the |a )", RegexOption.IGNORE_CASE), "").trim()
            val nm = P?.namesIn(x).orEmpty()
            if ((st.intent == "define" || st.kind == "word") && x.split(Regex("\\s+")).size <= 3 && nm.isEmpty()) return B3Route("define", why = "what-about-word", term = x, lang = if (st.intent == "define") st.lang.orEmpty() else "")
            if (nm.isNotEmpty() && st.rel != null && st.person != null) return B3Route("person", why = "what-about-person", key = nm[0].key, ids = nm[0].ids, mode = "rel", rel = st.rel)
            if (nm.isNotEmpty()) return B3Route("person", why = "what-about-person", key = nm[0].key, ids = nm[0].ids, mode = "who")
            if (st.qtype == "compare") return null
            return B3Route("rewrite", why = "what-about", text = if (st.intent == "search") "verses about $x" else "tell me about $x")
        }
        return null
    }

    // ---------------- answers ----------------

    private fun chapterRead(refs: List<B3Verse>): B3Focus { val v0 = refs[0]; return B3Focus(kind = "chapter", chap = bookName(v0.b) + " " + v0.c, ref = v0.ref, refStart = v0.ref, refEnd = refs.last().ref, last = refs.last().v) }
    private fun rangeLabel(vs: List<B3Verse>): String = if (vs.isEmpty()) "this verse" else niceRef(vs[0].ref) + if (vs.last().ref != vs[0].ref) "\u2013" + (if (vs.last().c != vs[0].c) "${vs.last().c}:" else "") + vs.last().v else ""

    /** answerRef(): a verse, a range, or the start of a chapter. */
    private suspend fun answerRef(r: B3Route, k: Int): B3Out {
        val vs = r.refs.take(12)
        if (vs.isEmpty()) return B3Out("I couldn't find that in the King James Bible.")
        if (r.chapterOnly) {
            val b0 = vs[0].b; val c0 = vs[0].c; val n = chapLen(b0, c0)
            val head = (1..minOf(5, n)).mapNotNull { vAt(b0, c0, it) }
            if (head.isEmpty()) return B3Out("I couldn't open ${bookName(b0)} $c0 on this phone right now.")
            val nm = bookName(b0).replace(Regex("^Psalms$"), "Psalm") + " " + c0
            return B3Out(B3.pick(listOf("$nm has $n verses. Here's how it begins:", "Here's the start of $nm ($n verses):"), k) + "\n\n" + head.joinToString("\n") { "${it.v} ${it.text}" } + (if (n > 5) "\n\nWant me to keep reading?" else ""),
                head.take(1), listOf("Keep reading", "Explain it"), offer = if (n > 5) B3Offer("keep reading") else null, focus = chapterRead(head), shown = head)
        }
        if (vs.size == 1) {
            val v1 = vs[0]; val R = niceRef(v1.ref); val alt = r.alt
            if (r.lead == "nextmatch") return B3Out("How about this one? $R: " + q(v1.text) + (if (alt.isNotEmpty()) "\n\nIs that the one?" else ""), vs,
                if (alt.isNotEmpty()) listOf("Yes, explain it", "Not that one") else listOf("Explain it"), offer = B3Offer("explain " + v1.ref), alt = alt)
            val lead = when (r.why) { "next" -> "Next is $R:"; "previous" -> "Just before it, $R says:"; "verse-in-chapter" -> "$R says:"
                else -> B3.pick(listOf("Here's $R:", "$R says:", "Sure! $R (KJV):", "Here it is, $R:"), k) }
            val offer = if (k % 3 == 0) B3Offer("explain " + v1.ref, B3.pick(listOf("Want me to explain what it means?", "Would you like me to explain it, or keep reading?"), k)) else null
            return B3Out(lead + "\n\n" + q(v1.text) + (if (offer != null) "\n\n" + offer.text else ""), vs, listOf("Explain it", "Next verse", "Show the " + langLabel(v1.b)), offer = offer, focus = B3Focus(kind = "verse", ref = v1.ref))
        }
        return B3Out(rangeLabel(vs) + " (KJV):\n\n" + vs.joinToString("\n") { "${it.v} ${it.text}" }, vs.take(1), listOf("Explain it", "Keep reading"), focus = chapterRead(vs), shown = vs)
    }

    /** answerSearch() + searchReply(). [framing] "ask" for a question only a model could answer. */
    private suspend fun answerSearch(qs: String, framing: String): B3Out {
        val (ranked, weak) = rankSearch(qs, 5)
        if (ranked.isEmpty()) return B3Out((if (framing == "ask") "In Lite mode I answer with verses rather than my own words. " else "") +
            "I searched all 31,102 verses of the King James Bible and didn't find one that matches that. Try a few key words from the verse, or a topic like ${q("peace")} or ${q("forgiveness")}.", weak = true)
        val top = ranked[0]; val rest = ranked.drop(1).take(3); val vs = ranked.take(4)
        val find = framing != "ask" && framing != "askq" && Regex("\\b(find|which|where|the verse|that says|half|remember|forgot|goes like|how does it go|something like)\\b", RegexOption.IGNORE_CASE).containsMatchIn(qs)
        var t = if (framing == "ask") "In Lite mode I answer with verses rather than my own words. " else ""
        var offer: B3Offer? = null; var sug = emptyList<String>()
        when {
            weak -> t += (if (framing == "ask") "" else "Hmm, I couldn't find a verse that clearly matches. ") + "The closest one I found is " + niceRef(top.ref) + ": " + q(top.text)
            framing == "ask" || framing == "askq" -> t += "Here's what I found: " + niceRef(top.ref) + " says, " + q(top.text)
            find -> { t += "That sounds like " + niceRef(top.ref) + ": " + q(top.text) + "\n\nIs that the one you were thinking of?"; offer = B3Offer("explain " + top.ref); sug = listOf("Yes, explain it", "Not that one") }
            else -> t += "Here's a verse on that, " + niceRef(top.ref) + ": " + q(top.text)
        }
        if (rest.isNotEmpty() && !find) t += "\n\nA few more:\n" + rest.joinToString("\n") { "- " + niceRef(it.ref) + ": " + q(it.text) }
        if (sug.isEmpty()) sug = listOf("Explain it", "Tell me more")
        return B3Out(t, vs, sug, offer = offer, alt = if (find) rest.map { it.ref } else null, weak = weak, focus = B3Focus(kind = "verse", ref = top.ref, cites = vs.map { it.ref }))
    }

    /** strongCard(): a Strong's entry with an example verse. */
    suspend fun strongCard(p: String, n: Int): Pair<String, List<B3Verse>> = strongCard(p + n, false).let { it.first to it.second }

    private suspend fun strongCard(id0: String, noExample: Boolean): Triple<String, List<B3Verse>, String> {
        val sid = B3.parseStrongs(id0) ?: return Triple("I couldn't read $id0 as a Strong's number, so I won't guess at it.", emptyList(), "")
        val (p, n) = sid; val id = p + n
        val lang = if (p == "H") "Hebrew" else "Greek"
        trans()
        val e = lex(p, n) ?: return Triple("I couldn't find $id in Strong's $lang dictionary, so I won't guess at it.", emptyList(), "")
        val def = B3.cleanDef(e)
        var t = "**$id ${B3.lemmaShown(p, e)}** (${e.translit}" + (if (e.pron.isNotEmpty()) ", said ${e.pron}" else "") + ") is a $lang word" + (if (def.isNotEmpty()) " meaning " + def.removeSuffix(".") else "") + "."
        if (e.kjv.isNotEmpty()) t += " The King James Version translates it as " + e.kjv.replace(Regex("\\s+"), " ").removeSuffix(".") + "."
        if (e.der.isNotEmpty()) t += " Strong's notes: " + e.der.removeSuffix(";").trimStart() + "."
        val refs = ArrayList<B3Verse>()
        if (!noExample) exampleVerse(p, n)?.let { (count, verses, v) ->
            t += " In the KJV it stands behind $count word${if (count == 1) "" else "s"} in $verses verse${if (verses == 1) "" else "s"}, for example ${niceRef(v.ref)}: ${q(v.text)}"; refs += v
        }
        return Triple(t.replace("..", "."), refs, e.lemma)
    }

    private suspend fun exampleVerse(p: String, n: Int): Triple<Int, Int, B3Verse>? {
        val c = runCatching { data.conc(p, n) }.getOrNull() ?: return null
        val refs = c.verseIds.map { StudyText.vidRef(it) }
        val pick = refs.firstOrNull { (b, ch, v) -> (bookName(b) + " $ch:$v") in B3.FAMOUS } ?: refs.firstOrNull() ?: return null
        val v = vAt(pick.first, pick.second, pick.third) ?: return null
        return Triple(c.count, c.verseIds.size, v)
    }

    /** answerOriginal(): a verse's Hebrew or Greek words, or the word behind one English word in it. */
    private suspend fun answerOriginal(r: B3Route): B3Out {
        val v = r.ref ?: return B3Out("Which verse would you like to see in the original language?")
        val b = v.b; val c = v.c; val vn = v.v; val P = if (b < 39) "H" else "G"; val lang = if (P == "H") "Hebrew" else "Greek"
        val line = origLine(b, c, vn)
        val kv = vAt(b, c, vn)
        val R0 = niceRef(bookName(b) + " $c:$vn")
        if (line == null) return B3Out("I don't have the $lang text for $R0 (it may be numbered differently in the " + (if (P == "H") "Hebrew Bible" else "Greek New Testament") + "), so I can't show its original words.", listOfNotNull(kv))
        val words = line.split(" ").map { t -> val i = t.lastIndexOf('|'); if (i > 0) t.substring(0, i) to (t.substring(i + 1).toIntOrNull() ?: 0) else t to 0 }
        val tags = B3.tagsOf(taggedLine(b, c, vn))
        val enFor = { n: Int -> tags.filter { n in it.second }.map { it.first }.distinct() }
        val nums = words.map { it.second }.filter { it > 0 }.distinct()
        val L2 = nums.associateWith { lex(P, it) }
        val R = niceRef(kv?.ref ?: (bookName(b) + " $c:$vn"))
        val src = if (P == "H") "the Hebrew Bible (Westminster Leningrad Codex)" else "the Greek New Testament (Byzantine text)"
        val other = if (r.lang.isNotEmpty() && r.lang != P) "That verse is in the " + (if (P == "H") "Old Testament, so its original language is Hebrew, not Greek" else "New Testament, so its original language is Greek, not Hebrew") + ". " else ""
        val refs = listOfNotNull(kv)
        val shown = { s: String -> if (P == "H") B3.heb(s) else s }
        if (r.target.isNotEmpty()) {
            val tw = r.target.lowercase(); val ts = B3.enStem(tw)
            val hit = tags.firstOrNull { (en, _) -> val e = en.lowercase(); e == tw || e.split(Regex("\\s+")).any { y -> y == tw || B3.enStem(y) == ts } }
            if (hit != null) {
                val parts = hit.second.mapNotNull { n -> val e = L2[n] ?: return@mapNotNull null; Triple(n, e, words.firstOrNull { it.second == n }?.let { B3.stripPunct(it.first) }) }
                val main = parts.firstOrNull { it.third != null } ?: parts.firstOrNull()
                if (main != null) {
                    val (mn, me, mw) = main
                    val form = if (mw != null && B3.hcons(mw) != B3.hcons(me.lemma) && B3.gnorm(mw) != B3.gnorm(me.lemma)) " (a form of " + shown(me.lemma) + ")" else ""
                    val cd = B3.cleanDef(me)
                    var t = other + "In $R, " + q(hit.first) + " translates the $lang " + shown(mw ?: me.lemma) + form + " (" + me.translit + ", " + P + mn + ")" + (if (cd.isNotEmpty()) ", which means " + cd.removeSuffix(".") else "") + "."
                    if (me.kjv.isNotEmpty()) t += " Elsewhere the KJV renders it " + me.kjv.removeSuffix(".") + "."
                    if (mw == null) t += " (The $lang text I have doesn't show that word in this exact spot; the KJV follows a slightly different " + (if (P == "H") "reading" else "Greek text, the Textus Receptus") + ".)"
                    t += "\n\nThe whole verse in $lang: " + shown(words.joinToString(" ") { it.first })
                    if (kv != null) t += "\n\nKJV: " + q(kv.text)
                    return B3Out(t, refs)
                }
            }
            val notFound = other + "I couldn't find the word " + q(r.target) + " in the King James text of $R" + (if (kv != null) " (" + q(kv.text) + ")" else "") + ", so here is the whole verse word by word instead.\n\n"
            return B3Out(notFound + wordList(words, L2, P, enFor, src, R).second, refs)
        }
        val wl = wordList(words, L2, P, enFor, src, R)
        return B3Out(other + wl.first + "\n\n" + wl.second + (if (kv != null) "\n\nKJV: " + q(kv.text) else ""), refs)
    }

    private fun wordList(words: List<Pair<String, Int>>, L2: Map<Int, LexEntry?>, P: String, enFor: (Int) -> List<String>, src: String, R: String): Pair<String, String> {
        val lang = if (P == "H") "Hebrew" else "Greek"
        val full = words.joinToString(" ") { it.first }
        val sh = { s: String -> if (P == "H") B3.heb(s) else s }
        val head = "$R in $src" + (if (P == "H") ", read right to left" else "") + ":\n" + sh(full)
        val max = 18
        val rows = words.take(max).map { (w0, n) ->
            val e = if (n > 0) L2[n] else null; val w = B3.stripPunct(w0)
            if (e == null) "- " + sh(w) + (if (n > 0) " ($P$n)" else "")
            else { val en = enFor(n); "- " + sh(w) + " \u2014 " + e.translit + ", " + P + n + ": " + (if (en.isNotEmpty()) q(en.joinToString("/")) else B3.shortGloss(e)) }
        }
        val body = "Word by word ($lang word \u2014 transliteration, Strong's number: meaning):\n" + rows.joinToString("\n") + (if (words.size > max) "\n- \u2026and ${words.size - max} more words." else "")
        return head to body
    }

    /** answerScript(): Hebrew or Greek letters: a whole verse, one word, or a word-by-word look-up. */
    private suspend fun answerScript(text: String, P: String): B3Out? {
        val raw = Regex(if (P == "H") "[\u05D0-\u05EA\u0591-\u05C7\u05F0-\u05F4]+" else "[\u0370-\u03FF\u1F00-\u1FFF]+").findAll(text).map { it.value }.toList()
        if (raw.isEmpty()) return null
        val map = data.json(if (P == "H") "hebrew-word-forms.json" else "greek-word-forms.json").o()[if (P == "H") "h" else "g"].o()
        fun nums(k: String) = map[k]?.a()?.map { it.i() }?.takeIf { it.isNotEmpty() }
        fun lookup(w: String): List<Int>? {
            if (P == "G") return nums(B3.gnorm(w))
            val k = B3.hcons(w); nums(k)?.let { return it }
            var pre = k
            for (i in 0 until 3) { if (pre.length <= 2 || "\u05D5\u05D4\u05D1\u05DC\u05DE\u05DB\u05E9".indexOf(pre[0]) < 0) break; pre = pre.substring(1); nums(pre)?.let { return it } }
            return null
        }
        val sh = { s: String -> if (P == "H") B3.heb(s) else s }
        val lang = if (P == "H") "Hebrew" else "Greek"
        if (raw.size >= 3) {
            findVerseByOriginal(raw, P)?.let { found ->
                val a = answerOriginal(B3Route("original", ref = found, lang = P))
                return a.copy(text = "That's " + niceRef(found.ref) + " in $lang. " + a.text)
            }
        }
        if (raw.size == 1) {
            val ns = lookup(raw[0]) ?: return B3Out("I couldn't find " + sh(raw[0]) + " in Strong's $lang dictionary or in the forms that occur in the " + (if (P == "H") "Hebrew Old Testament" else "Greek New Testament") + ", so I won't guess at its meaning. Check the spelling, or try the dictionary form of the word.")
            val card = strongCard(P + ns[0], false)
            val e0 = lex(P, ns[0])
            val same = e0 != null && (if (P == "H") B3.hcons(e0.lemma) == B3.hcons(raw[0]) else B3.gnorm(e0.lemma) == B3.gnorm(raw[0]))
            val lead = if (same || e0 == null) "" else sh(raw[0]) + " is a form of " + sh(e0.lemma) + ". "
            var t = card.first
            val alt = ns.drop(1).take(2).map { P + it }
            if (alt.isNotEmpty()) t += "\n\nThe same letters can also be " + alt.map { id -> val ae = lexId(id); id + " " + (if (ae != null) sh(ae.lemma) + " (" + B3.shortGloss(ae) + ")" else "") }.joinToString(" or ") + "."
            return B3Out(lead + t, card.second)
        }
        val rows = raw.take(10).map { w -> val n = lookup(w); val e = n?.let { lex(P, it[0]) }; "- " + sh(w) + (if (e != null) " \u2014 " + e.translit + ", " + P + n[0] + ": " + B3.shortGloss(e) else ": not found in the dictionary") }
        return B3Out("I didn't recognise that as a verse, so here it is word by word from Strong's $lang dictionary:\n" + rows.joinToString("\n") + (if (raw.size > 10) "\n- \u2026and ${raw.size - 10} more words." else "") +
            "\n\nThis is a dictionary look-up, not a translation: word order and grammar change the meaning.")
    }

    private suspend fun findVerseByOriginal(raw: List<String>, P: String): B3Verse? {
        val norm = { w: String -> if (P == "H") B3.hcons(w) else B3.gnorm(w) }
        val key = raw.map(norm).filter { it.isNotEmpty() }
        if (key.size < 3) return null
        for ((_, _, file) in if (P == "H") B3.HEB_FILES else B3.GRK_FILES) {
            val d = runCatching { data.json(file).o() }.getOrNull() ?: continue
            for ((bk, chs) in d) {
                chs.a().forEachIndexed { c, vs -> vs.a().forEachIndexed { v, lineEl ->
                    val line = lineEl.s(); if (line.isEmpty()) return@forEachIndexed
                    val ws = line.split(Regex("[ \u05BE]")).map { norm(it.split("|")[0]) }.filter { it.isNotEmpty() }
                    for (s in 0..ws.size - key.size) if (key.indices.all { ws[s + it] == key[it] }) {
                        val b = bk.toInt()
                        return vAt(b, c + 1, v + 1) ?: B3Verse(b, c + 1, v + 1, "")
                    }
                } }
            }
        }
        return null
    }

    /** answerDefine(): Strong's numbers, script, transliterations and English words. */
    private suspend fun answerDefine(r: B3Route): B3Out {
        if (r.strongs.isNotEmpty()) {
            val cards = r.strongs.mapIndexed { i, id -> strongCard(id, i > 0) }
            val lead = if (r.ambiguous) "Strong's " + r.strongs[0].drop(1) + " is two different words: " + r.strongs.joinToString(" and ") { it + " in " + (if (it[0] == 'H') "Hebrew" else "Greek") } + ". Add H (Hebrew) or G (Greek) to pick one.\n\n" else ""
            return B3Out(lead + cards.joinToString("\n\n") { it.first }, cards.flatMap { it.second },
                focus = if (r.strongs.size == 1) B3Focus(kind = "word", word = r.strongs[0], lang = r.strongs[0].take(1)) else B3Focus(kind = "word", word = "", lang = ""))
        }
        if (r.script.isNotEmpty()) return answerScript(r.script, r.lang) ?: B3Out(CAN)
        val term = r.term.trim(); val low = term.lowercase()
        if (B3.HEB_RE.containsMatchIn(term)) return answerScript(term, "H") ?: B3Out(CAN)
        if (B3.GRK_RE.containsMatchIn(term)) return answerScript(term, "G") ?: B3Out(CAN)
        val T = trans().o()
        val lem = B3.lemmas(low)
        val enHit = lem.firstNotNullOfOrNull { l -> T["en"].o()[l]?.let { x -> l to x.a().map { it.a()[0].s() to it.a()[1].i() } } }
        val en: List<Pair<String, Int>>? = enHit?.second; val enKey: String? = enHit?.first
        val tr = T["tr"].o()[B3.tnorm(low)]?.a()?.map { it.s() }
        val enTotal = en?.sumOf { it.second } ?: 0
        val sh = { id: String, e: LexEntry -> if (id.startsWith("H")) B3.heb(e.lemma) else e.lemma }
        if (tr != null && tr.isNotEmpty() && (en == null || enTotal <= 3) && !low.contains(' ')) {
            val main = tr[0]; val card = strongCard(main, false); val e = lexId(main)
            var t = if (e != null) q(term) + " is the " + (if (main[0] == 'H') "Hebrew" else "Greek") + " word " + sh(main, e) + " written in English letters.\n\n" + card.first else card.first
            val alts = tr.drop(1).take(2).filter { it[0] == main[0] }
            if (alts.isNotEmpty()) t += "\n\nRelated words spelled much the same: " + alts.map { id -> val ae = lexId(id); id + " " + (if (ae != null) sh(id, ae) + " (" + B3.shortGloss(ae) + ")" else "") }.joinToString(", ") + "."
            return B3Out(t, card.second)
        }
        var wdef: String? = null; var wkey: String? = null
        for (l in lem) { wdef = webster(l); if (wdef != null) { wkey = l; break } }
        if (r.lang.isNotEmpty()) {
            var ids = en.orEmpty().map { it.first }.filter { it.startsWith(r.lang) }
            if (ids.isEmpty() && tr != null) ids = tr.filter { it.startsWith(r.lang) }
            val L = if (r.lang == "H") "Hebrew" else "Greek"
            if (ids.isEmpty()) return B3Out("I couldn't find a $L word that the King James Version translates as " + q(term) + ", so I won't guess at one." +
                (if (wdef != null) "\n\nIn English, Webster's 1913 dictionary defines " + q(wkey!!) + " as: " + B3.firstSense(wdef).take(400) else ""))
            val c1 = strongCard(ids[0], false); val e1 = lexId(ids[0]); val cnt = en.orEmpty().firstOrNull { it.first == ids[0] }
            var t2 = if (e1 != null) "The $L word the King James Version most often translates as " + q(enKey ?: low) + " is " + sh(ids[0], e1) + " (" + e1.translit + ", " + ids[0] + ")" + (if (cnt != null) ", ${cnt.second} times" else "") + ". " + c1.first else c1.first
            if (ids.size > 1) lexId(ids[1])?.let { e2 -> t2 += "\n\nIt also translates " + sh(ids[1], e2) + " (" + e2.translit + ", " + ids[1] + "): " + B3.shortGloss(e2) + "." }
            return B3Out(t2, c1.second)
        }
        if (wdef == null && en == null) {
            if (tr != null && tr.isNotEmpty()) { val cc = strongCard(tr[0], false); return B3Out("I couldn't find " + q(term) + " in Webster's 1913 dictionary, but it matches the " + (if (tr[0][0] == 'H') "Hebrew" else "Greek") + " word " + tr[0] + ". " + cc.first, cc.second) }
            return B3Out("I couldn't find " + q(term) + " in Bibley's dictionaries (Webster's 1913 English dictionary and Strong's Hebrew and Greek), so I won't guess at a definition. Check the spelling, or ask me about a verse it appears in.")
        }
        var out = ""
        if (wdef != null) {
            var senses = B3.firstSense(wdef).split(Regex("(?=\\b\\d{1,2}\\. )")).filter { it.isNotEmpty() }.take(2).joinToString(" ").replace(Regex("\\s+"), " ").trim()
            if (senses.length > 360) senses = senses.take(360).replace(Regex("[,;:]?\\s+\\S*$"), "") + "\u2026"
            out += q(cap(wkey!!)) + " means: " + senses + " (Webster's 1913)"
        }
        val refs2 = ArrayList<B3Verse>()
        if (!en.isNullOrEmpty()) {
            val top = en.filter { it.second >= 2 || en.size == 1 }.take(3)
            val bits = top.mapNotNull { x -> val e3 = lexId(x.first) ?: return@mapNotNull null; (if (x.first.startsWith("H")) "Hebrew " + B3.heb(e3.lemma) else "Greek " + e3.lemma) + " (" + e3.translit + ", " + x.first + ", " + B3.shortGloss(e3) + ")" }
            if (bits.isNotEmpty()) {
                out += (if (out.isNotEmpty()) "\n\n" else "") + "In the King James Bible, " + q(enKey!!) + " usually translates " + joinAnd(bits) + "."
                val id0 = top[0].first
                exampleVerse(id0.take(1), id0.drop(1).toInt())?.let { (_, _, v) -> out += " For example, " + niceRef(v.ref) + ": " + q(v.text); refs2 += v }
            }
        } else if (wdef != null) out += "\n\nThat word doesn't appear in the King James Bible."
        val langs = en.orEmpty().take(3).map { it.first.take(1) }
        val L1 = if ("G" in langs && "H" in langs) "" else langs.firstOrNull().orEmpty()
        val sug = ArrayList<String>(); var offer: B3Offer? = null
        if (!en.isNullOrEmpty()) { sug += if (L1 == "H") "In Hebrew" else "In Greek"; if ("H" in langs && "G" in langs) sug += "In Hebrew" }
        sug += if (!en.isNullOrEmpty()) "Example verse" else "Explain it simpler"
        if (!en.isNullOrEmpty() && term.split(" ").size == 1) {
            offer = B3Offer("what is the " + (if (L1 == "H") "Hebrew" else "Greek") + " word for " + (enKey ?: low))
            out += "\n\nWant to see the " + (if (L1 == "H") "Hebrew" else if (L1 == "G") "Greek" else "Hebrew and Greek") + " word" + (if (L1.isNotEmpty()) "" else "s") + " behind it?"
        }
        return B3Out(out, refs2, sug.take(3), offer = offer, focus = B3Focus(kind = "word", word = enKey ?: wkey ?: low, cites = refs2.map { it.ref }))
    }

    private suspend fun scanWord(word: String, max: Int): Pair<Int, List<B3Verse>> {
        val clean = word.replace(Regex("[^a-z' -]", RegexOption.IGNORE_CASE), "")
        if (clean.isBlank()) return 0 to emptyList()
        val re = Regex("\\b" + Regex.escape(clean) + "\\b", RegexOption.IGNORE_CASE)
        var n = 0; val verses = ArrayList<B3Verse>()
        runCatching { data.scan(clean) }.getOrDefault(emptyList()).sortedWith(compareBy({ it.b }, { it.c }, { it.v })).forEach { v ->
            val c = re.findAll(v.text).count(); if (c > 0) { n += c; if (verses.size < max) verses += v }
        }
        return n to verses
    }

    private fun bookIndexOf(name: String): Int {
        val s = name.lowercase().replace(Regex("^the (?:book of |gospel of )?"), "").replace(Regex("^psalm$"), "psalms").trim()
        val i = Books.all.indexOfFirst { it.key.lowercase() == s }
        return if (i >= 0) i else Books.indexOf(s)
    }

    /** factAnswer(): counts, famous lists and the numbers people ask about. */
    private suspend fun factAnswer(qs: String, r: B3Route?): B3Out? {
        val s = qs.lowercase().replace(Regex("[?!.]+$"), "")
        val word = if (r?.fact == "count") r.word else Regex("how (?:many times|often) (?:is|does|do|was) (?:the word |the name )?[\"'\u201c]?([a-z]+(?: [a-z]+)?)[\"'\u201d]? (?:in|appear|mentioned|used|show up|said|found|written)").find(s)?.groupValues?.get(1)
        if (!word.isNullOrEmpty()) {
            val (count, verses) = scanWord(word, 400)
            if (count == 0) return B3Out("I couldn't find the word " + q(word) + " anywhere in the King James Bible.", focus = B3Focus(kind = "word", word = word))
            val fv = verses[0]
            return B3Out(q(cap(word)) + " appears " + String.format(java.util.Locale.US, "%,d", count) + " time" + (if (count == 1) "" else "s") + " in the King James Bible, in " + (if (verses.size >= 400) "more than 400" else "${verses.size}") +
                " verse" + (if (verses.size == 1) "" else "s") + ". The first is " + niceRef(fv.ref) + ": " + quoteShort(fv, 200), listOf(fv), listOf("Example verse", "What does it mean?"), focus = B3Focus(kind = "word", word = word))
        }
        Regex("how many chapters (?:are )?(?:there )?in (?:the )?(?:book of |gospel of )?([1-3]?\\s?[a-z]+(?: of [a-z]+)?)").find(s)?.let { m ->
            val b = bookIndexOf(m.groupValues[1])
            if (b >= 0) { val n = chapCount(b); return B3Out(bookName(b).replace(Regex("^Psalms$"), "The book of Psalms") + " has $n chapter" + (if (n == 1) "" else "s") + ".", suggest = listOf("Read chapter 1"),
                focus = B3Focus(kind = "chapter", chap = bookName(b) + " 1", ref = bookName(b) + " 1:1")) }
        }
        Regex("how many verses (?:are )?(?:there )?in (?:the )?([1-3]?\\s?[a-z]+(?: of [a-z]+)?) (\\d{1,3})\\b").find(s)?.let { m ->
            val b = bookIndexOf(m.groupValues[1])
            if (b >= 0) { val n = chapLen(b, m.groupValues[2].toInt()); if (n > 0) return B3Out(bookName(b).replace(Regex("^Psalms$"), "Psalm") + " " + m.groupValues[2] + " has $n verses.",
                focus = B3Focus(kind = "chapter", chap = bookName(b) + " " + m.groupValues[2], ref = bookName(b) + " " + m.groupValues[2] + ":1")) }
        }
        FACTS.firstOrNull { it.first.containsMatchIn(s) }?.let { f -> val rf = f.third.mapNotNull { verseObj(it) }; return B3Out(f.second, rf, focus = if (rf.isNotEmpty()) B3Focus(kind = "verse", ref = rf[0].ref) else B3Focus()) }
        LISTS.firstOrNull { it.first.containsMatchIn(s) }?.let { l ->
            if (l.second.isEmpty()) return B3Out("The Bible's 66 books:\n\nOld Testament (39): " + Books.all.take(39).joinToString(", ") { it.key } + ".\n\nNew Testament (27): " + Books.all.drop(39).joinToString(", ") { it.key } + ".", focus = B3Focus())
            val vs = passage(l.second)
            if (vs.isNotEmpty()) return B3Out(l.third + "\n\n" + vs.joinToString("\n") { "${it.v} ${it.text}" }, vs.take(1), listOf("Explain it", "Keep reading"), focus = B3Focus(kind = "verse", ref = vs[0].ref, refStart = vs[0].ref, refEnd = vs.last().ref))
        }
        return null
    }

    private fun compareTerms(qs: String): Pair<String, String>? {
        val s = qs.lowercase().replace(Regex("[?!.]+$"), "").trim()
        val m = listOf("difference between (?:the |a |an )?(?:word |words )?(.+?) and (?:the |a |an )?(.+)$", "^(?:what(?:'s| is) )?(.+?) (?:vs\\.?|versus) (.+)$",
            "compare (?:the |a )?(.+?) (?:and|with|to) (?:the |a )?(.+)$", "^is (.+?) the same (?:thing )?as (.+)$", "how (?:is|are|does|do) (.+?) differ(?:ent)? from (.+)$",
            "^(?:what(?:'s| is) the difference,? )?(.+?) or (.+?)\\b.*\\bdifference\\b").firstNotNullOfOrNull { Regex(it).find(s) } ?: return null
        val a = m.groupValues[1].replace(Regex("^(the|a|an) "), "").trim(); val b = m.groupValues[2].replace(Regex("^(the|a|an) "), "").replace(Regex(" in the bible$"), "").trim()
        return if (a.isNotEmpty() && b.isNotEmpty() && a.split(" ").size <= 3 && b.split(" ").size <= 3) a to b else null
    }

    private suspend fun compareFacts(a: String, b: String): Pair<List<Pair<String, String>>, B3Verse?> {
        val defs = listOf(a, b).map { w ->
            var d: String? = null
            for (l in B3.lemmas(w)) { d = runCatching { webster(l) }.getOrNull(); if (d != null) break }
            w to (d?.let { B3.firstSense(it).split(Regex("(?=\\b\\d{1,2}\\. )")).firstOrNull { it.isNotEmpty() }.orEmpty().replace(Regex("^\\d+\\.\\s*"), "").replace(Regex("\\s+"), " ").split(Regex("[;:]|\\.\\s"))[0].take(160).replace(Regex("[.;,]+$"), "").trim() } ?: "")
        }
        val ra = Regex("\\b" + Regex.escape(a) + "\\b", RegexOption.IGNORE_CASE); val rb = Regex("\\b" + Regex.escape(b) + "\\b", RegexOption.IGNORE_CASE)
        var best: B3Verse? = null
        for (v in runCatching { data.scan(a) }.getOrDefault(emptyList()).sortedWith(compareBy({ it.b }, { it.c }, { it.v }))) {
            if (ra.containsMatchIn(v.text) && rb.containsMatchIn(v.text)) { val fam = v.ref in B3.FAMOUS; if (best == null || fam || v.text.length < best.text.length) best = v; if (fam) break }
        }
        return defs to best
    }

    private fun compareTemplate(a: String, b: String, defs: List<Pair<String, String>>, verse: B3Verse?): String {
        var t = "Good question. Here's how they differ"
        if (defs.any { it.second.isNotEmpty() }) t += ", going by Webster's 1913 dictionary:\n\n" + defs.joinToString("\n") { "- **" + cap(it.first) + "**: " + (if (it.second.isNotEmpty()) it.second + "." else "not in my dictionary.") }
        else t = "I don't have dictionary entries for " + q(a) + " and " + q(b) + ", so I can't compare them well."
        if (verse != null) t += "\n\nThey appear together in " + niceRef(verse.ref) + ": " + quoteShort(verse, 220)
        return t
    }

    private suspend fun answerBook(b: Int): B3Out {
        val n = chapCount(b); val f = vAt(b, 1, 1)
        return B3Out("The book of " + bookName(b) + " has $n chapter" + (if (n == 1) "" else "s") + ". It begins: " + (if (f != null) q(f.text) else "") + "\n\nWant me to read chapter 1 with you?",
            listOfNotNull(f), listOf("Read chapter 1", "What is it about?"), offer = B3Offer(bookName(b) + " 1"), focus = B3Focus(kind = "chapter", chap = bookName(b) + " 1", ref = f?.ref, last = 1))
    }

    private suspend fun focusVerses(r: B3Route, st: B3State): List<B3Verse> {
        r.ref?.let { v0 ->
            val out = ArrayList<B3Verse>()
            var v = v0.v
            while (v <= maxOf(r.end, v0.v) && out.size < 6) { vAt(v0.b, v0.c, v)?.let { out += it }; v++ }
            return out.ifEmpty { listOf(v0) }
        }
        val p = verseParts(st.refStart ?: st.ref) ?: return emptyList()
        val e = verseParts(st.refEnd ?: st.ref)
        val o = ArrayList<B3Verse>()
        var i = p.v1
        while (i <= (if (e != null && e.c == p.c) e.v1 else p.v1) && o.size < 6) { vAt(p.b, p.c, i)?.let { o += it }; i++ }
        return o
    }

    private suspend fun answerMore(r: B3Route, st: B3State): B3Out? {
        val kind = r.kind.ifEmpty { st.kind.orEmpty() }
        if ((kind == "verse" || kind == "chapter") && (st.ref != null || st.chap != null)) {
            val p = verseParts(st.refEnd ?: st.ref)?.let { Triple(it.b, it.c, it.v1) } ?: refBase(st, null) ?: return null
            var list = (p.third + 1..p.third + (if (kind == "chapter") 5 else 3)).mapNotNull { vAt(p.first, p.second, it) }
            if (list.isEmpty()) list = listOfNotNull(vAt(p.first, p.second + 1, 1))
            if (list.isEmpty()) return B3Out("That's the end of " + bookName(p.first) + ". Want to pick another book?")
            return B3Out("Here's what comes next, " + rangeLabel(list) + ":\n\n" + list.joinToString("\n") { "${it.v} ${it.text}" } + "\n\nWant me to keep going, or explain it?",
                list.take(1), listOf("Keep reading", "Explain it"), offer = B3Offer("keep reading"), focus = chapterRead(list), shown = list)
        }
        if (kind == "person" && st.person != null) return peopleData()?.let { answerPerson(it, B3Route("person", id = st.person, mode = "more"), st) }
        if (kind == "word" && st.word != null && !Regex("^[HG]\\d+$").matches(st.word)) {
            val (count, verses) = scanWord(st.word, 400)
            val have = st.cites.orEmpty()
            val ex = verses.filter { it.ref !in have }
            val pickv = listOfNotNull(ex.firstOrNull(), ex.getOrNull(ex.size / 2), ex.lastOrNull()).distinct()
            if (pickv.isEmpty()) return null
            return B3Out(q(cap(st.word)) + " shows up $count times in the King James Bible. A few examples:\n\n" + pickv.joinToString("\n\n") { niceRef(it.ref) + ": " + quoteShort(it, 200) },
                pickv, listOf("Show the Greek", "Show the Hebrew"), focus = B3Focus(kind = "word", word = st.word, cites = pickv.map { it.ref }))
        }
        return null
    }

    private suspend fun answerWhere(st: B3State): B3Out {
        if (st.kind == "person" && st.person != null && !(!st.cites.isNullOrEmpty() && st.rel != null)) peopleData()?.let { P -> answerPerson(P, B3Route("person", id = st.person, mode = "where"), st)?.let { return it } }
        if (!st.cites.isNullOrEmpty()) {
            val vs = st.cites.mapNotNull { verseObj(it) }
            if (vs.isNotEmpty()) return B3Out(if (vs.size == 1) "That's in " + niceRef(vs[0].ref) + ", in the book of " + bookName(vs[0].b) + ": " + quoteShort(vs[0], 240)
                else "Those come from " + joinAnd(vs.map { niceRef(it.ref) }) + ". The first one, " + niceRef(vs[0].ref) + ", says: " + quoteShort(vs[0], 240), vs, listOf("Explain it", "Read the chapter"), focus = B3Focus(kind = "verse", ref = vs[0].ref))
        }
        st.ref?.let { r -> verseObj(r)?.let { v -> return B3Out("That's " + niceRef(v.ref) + ", in the book of " + bookName(v.b) + ", chapter " + v.c + ".", listOf(v), listOf("Read the chapter")) } }
        st.word?.let { w -> factAnswer("", B3Route("fact", fact = "count", word = w))?.let { return it } }
        st.q?.let { return answerSearch(it, "") }
        return B3Out("Where is what? Tell me the verse, word or story you mean and I'll find it.")
    }

    private suspend fun adviceVerses(q0: String): List<B3Verse> {
        val s = q0.lowercase(); val out = ArrayList<B3Verse>()
        ADVICE.forEach { (re, refs) -> if (re.containsMatchIn(s)) refs.forEach { r -> verseObj(r)?.let { v -> if (out.none { it.ref == v.ref }) out += v } } }
        return out.take(4)
    }

    /** liteAnswer(): what Bibley 3.0 says without a language model. */
    private suspend fun liteAnswer(r: B3Route, st: B3State, needModel: String?, qs: String): B3Out {
        if (r.intent == "chat") return B3Out(if (r.chat == "feel") feelReply(r.m1) else "I'm happy to talk! In Lite mode I'm best at Bible look-ups. $CAN")
        if (needModel == "compare" && r.terms != null) {
            val (defs, verse) = compareFacts(r.terms.first, r.terms.second)
            return B3Out(compareTemplate(r.terms.first, r.terms.second, defs, verse) + "\n\nWant to see the Hebrew or Greek words behind them?", listOfNotNull(verse),
                listOf("The Greek word for " + r.terms.first, "Example verses"), offer = B3Offer("what is the greek word for " + r.terms.first), focus = B3Focus(kind = "word", word = r.terms.first))
        }
        if (needModel == "explain" || (needModel == "simple" && (st.kind == "verse" || st.kind == "chapter"))) {
            val vs = focusVerses(r, st)
            if (vs.isNotEmpty()) {
                val plain = vs.joinToString("\n") { (if (vs.size > 1) "${it.v} " else "") + modernize(it.text) }
                return B3Out("Here's " + rangeLabel(vs) + " in plainer words (my rough modern wording, not a translation):\n\n" + plain + "\n\nIn Lite mode I can't explain it in my own words, but I can show the " + langLabel(vs[0].b) + " behind it or read on. Which would help?",
                    vs.take(1), listOf("Show the " + langLabel(vs[0].b), "Next verse"), focus = B3Focus(kind = "verse", ref = vs[0].ref, refStart = vs[0].ref, refEnd = vs.last().ref))
            }
        }
        if (needModel == "simple" && st.kind == "word" && st.word != null) {
            val d = runCatching { webster(st.word) }.getOrNull()
            val s1 = d?.let { B3.firstSense(it).split(Regex("(?=\\b\\d{1,2}\\. )")).firstOrNull { it.isNotEmpty() }.orEmpty().replace(Regex("^\\d+\\.\\s*"), "").split(Regex("[;:]"))[0].trim() }.orEmpty()
            if (s1.isNotEmpty()) return B3Out("In simple words, " + q(st.word) + " means " + s1.substring(0, 1).lowercase() + s1.substring(1).removeSuffix(".") + ".", suggest = listOf("Example verse"), focus = B3Focus(kind = "word", word = st.word))
        }
        if (needModel == "simple" && st.kind == "person" && st.person != null) peopleData()?.let { P -> answerPerson(P, B3Route("person", id = st.person, mode = "who"), st)?.let { return it } }
        if (r.persons.isNotEmpty()) {
            val P = peopleData(); val p = P?.byId?.get(r.persons[0])
            if (P != null && p != null) answerPerson(P, B3Route("person", id = p.id, mode = "who"), st)?.let { a -> return a.copy(text = "I can't reason that out in Lite mode, but here's what I know about " + People.shortName(p) + ". " + a.text) }
        }
        val sq = if (needModel == "more" || r.fu) (st.q.orEmpty() + " " + qs) else (r.q ?: qs)
        val av = adviceVerses(r.q ?: qs)
        if (av.isNotEmpty() && (r.qtype == "advice" || r.qtype == "how")) return B3Out("Here's what the Bible says that can help:\n\n" + av.take(3).joinToString("\n\n") { niceRef(it.ref) + ": " + quoteShort(it, 240) },
            av, listOf("Tell me more", "Explain it simpler"), focus = B3Focus(kind = "topic", topic = r.q, cites = av.map { it.ref }))
        val out = answerSearch(sq, "ask")
        return out.copy(focus = B3Focus(kind = "topic", topic = r.q, cites = out.refs.map { it.ref }), offer = null, alt = null)
    }

    /** nextState(): what the next message can refer back to. */
    private fun nextState(r: B3Route, out: B3Out, prev: B3State, refs: List<B3Verse>): B3State {
        val conversational = r.intent == "chat" || r.intent == "clarify"
        var n = prev.copy(offer = null, pending = null, alt = null, offerAsked = false, cites = prev.cites)
        if (!conversational) n = n.copy(q = r.q, qtype = r.qtype, intent = if (r.intent == "simple" || r.intent == "more" || r.intent == "where") (prev.intent ?: r.intent) else r.intent, rel = if (r.intent != "person") null else n.rel)
        var f = out.focus
        if (f == null && (r.intent == "ref" || r.intent == "search") && refs.isNotEmpty()) f = if (r.chapterOnly || refs.size > 1 || (out.shown?.size ?: 0) > 1) chapterRead(out.shown ?: refs) else B3Focus(kind = "verse", ref = refs[0].ref)
        if (f == null && r.intent == "ask") f = if (r.persons.isNotEmpty()) B3Focus(kind = "person", person = r.persons[0]) else B3Focus(kind = "topic", topic = r.q)
        if (f != null) {
            if ((f.kind != null && f.kind != n.kind) || f.ref != null) n = n.copy(refStart = null, refEnd = null, last = null, chap = null)
            if (f.kind == "person" && f.person != null && f.person != prev.person && f.person2 == null && prev.person != null) n = n.copy(person2 = prev.person)
            n = n.copy(kind = f.kind ?: n.kind, ref = f.ref ?: n.ref, refStart = f.refStart ?: n.refStart, refEnd = f.refEnd ?: n.refEnd, chap = f.chap ?: n.chap, last = f.last ?: n.last,
                person = f.person ?: n.person, person2 = f.person2 ?: n.person2, word = f.word?.ifEmpty { null } ?: n.word, lang = f.lang?.ifEmpty { null } ?: n.lang,
                topic = if (f.kind == "topic") (f.topic ?: r.q) else (f.topic ?: n.topic), rel = f.rel ?: n.rel)
        }
        val cites = f?.cites ?: if (refs.isNotEmpty() && !conversational) refs.take(4).map { it.ref } else prev.cites
        return n.copy(offer = out.offer, pending = out.pending, alt = out.alt ?: r.alt.ifEmpty { null },
            offerAsked = out.offer != null && Regex("\\?\\s*$").containsMatchIn(out.text.replace(Regex("\\n\\n\\(.*\\)$"), "")), cites = cites)
    }

    /** Every reference in [q] and bare chapters ("Psalm 23"), as [VerseRef]s (from = 0 for a chapter). */
    fun refsIn(q: String): List<VerseRef> = B3.findRefs(q).map { VerseRef(it.b, it.c, if (it.chapterOnly) 0 else it.v1, if (it.chapterOnly) 0 else it.v2) }
}
