package com.bibley.feature.ai

import com.bibley.feature.ai.B3.cap
import com.bibley.feature.ai.B3.joinAnd
import com.bibley.feature.ai.B3.joinOr
import com.bibley.feature.ai.B3.niceRef
import com.bibley.feature.ai.B3.numWord
import com.bibley.feature.ai.B3.quoteShort
import kotlinx.serialization.json.JsonElement

/*
 * Bibley 3.0's people facts (bibley-offline-assistant.js people(), namesIn(), pickPerson(), relItems(), answerPerson(),
 * ambiguity(), relQuestion()), read from the web's bible-people.json. Platform-free.
 */

/** One relative: [name] with the verse that says so and, when the file knows them, their own [id]. */
internal data class Kin(val name: String, val ref: String, val id: String)

internal data class Person(
    val id: String, val n: String, val t: String, val g: String, val who: String, val e: String, val book: String,
    val refs: List<String>, val rel: LinkedHashMap<String, List<Kin>>, val d: String, val dn: String, val l: String, val vc: Int,
    val aka: List<String>, val kjv: List<String>,
)

/** An option of a clarifying question: its label, "person:<id>" or "book:<n>", and the words that pick it. */
internal data class B3Opt(val label: String, val value: String, val keys: List<String>)
internal data class Amb(val q: String, val opts: List<B3Opt>)

internal class People(val byId: Map<String, Person>, val names: Map<String, List<String>>, val core: Set<String>, val keys: List<String>,
                      val amb: Map<String, Amb>, val bp: Map<String, Pair<Int, String>>) {
    companion object {
        fun parse(j: JsonElement): People {
            val o = j.o()
            val byId = LinkedHashMap<String, Person>(); val names = HashMap<String, MutableList<String>>(); val core = HashSet<String>()
            fun add(k0: String, id: String, isCore: Boolean) { val k = k0.lowercase().trim(); if (k.isEmpty()) return; val l = names.getOrPut(k) { mutableListOf() }; if (id !in l) l += id; if (isCore) core += k }
            o["people"].a().forEach { pe ->
                val x = pe.o()
                val rel = LinkedHashMap<String, List<Kin>>()
                x["rel"].o().forEach { (k, v) -> rel[k] = v.a().map { r -> val ra = r.a(); Kin(ra.getOrNull(0).s(), ra.getOrNull(1).s(), ra.getOrNull(2).s()) } }
                val p = Person(x["id"].s(), x["n"].s(), x["t"].s(), x["g"].s(), x["who"].s(), x["e"].s(), x["book"].s(), x["refs"].a().map { it.s() }, rel,
                    x["d"].s(), x["dn"].s(), x["l"].s(), x["vc"].i(), x["aka"].a().map { it.s() }, x["kjv"].a().map { it.s() })
                val isCore = !Regex("_\\d+$").containsMatchIn(p.id)
                byId[p.id] = p; add(p.n, p.id, isCore)
                if (p.n.contains(' ') && isCore && !p.n.contains(" the ")) add(p.n.split(" ").last(), p.id, true)
                if (p.t.isNotEmpty() && p.t != p.n && !Regex("[()]").containsMatchIn(p.t) && !Regex(" the (son|daughter|wife|husband|father|mother) of ").containsMatchIn(p.t)) add(p.t, p.id, isCore)
                (p.aka + p.kjv).forEach { add(it, p.id, isCore) }
            }
            val amb = o["amb"].o().mapValues { (_, v) -> val a = v.o(); Amb(a["q"].s(), a["opts"].a().map { op -> val oa = op.a(); B3Opt(oa.getOrNull(0).s(), oa.getOrNull(1).s(), oa.getOrNull(2).a().map { it.s() }) }) }
            val bp = o["bookperson"].o().mapValues { (_, v) -> v.a().getOrNull(0).i() to v.a().getOrNull(1).s() }
            return People(byId, names, core, names.keys.sortedByDescending { it.length }, amb, bp)
        }

        val CORE_NAMES = Regex("\\b(adam|eve|cain|abel|seth|enoch|methuselah|noah|abraham|abram|sarah|sarai|hagar|ishmael|lot|melchizedek|isaac|rebekah|rebecca|esau|jacob|israel|rachel|leah|joseph|moses|aaron|miriam|joshua|caleb|rahab|deborah|gideon|samson|delilah|ruth|naomi|boaz|obed|hannah|samuel|eli|saul|jonathan|david|goliath|bathsheba|absalom|solomon|elijah|elisha|ahab|jezebel|isaiah|jeremiah|daniel|nebuchadnezzar|esther|mordecai|job|jonah|nehemiah|ezra|jesus|christ|mary|elisabeth|elizabeth|zacharias|peter|simon|andrew|james|john|matthew|thomas|judas|magdalene|martha|lazarus|nicodemus|zacchaeus|pilate|paul|barnabas|timothy|stephen|luke|mark|herod|lydia|cornelius|gabriel|elimelech|mahlon|chilion|orpah|jesse|laban|judah|benjamin|reuben|levi|dinah|cephas)\\b", RegexOption.IGNORE_CASE)
        val PEOPLE_HINT = Regex("\\b(who|whom|whose|wife|wives|husband|married|marry|father|mother|dad|mom|mum|sons?|daughters?|brothers?|sisters?|siblings|parents|children|kids|family|grand\\w*|uncle|aunt|nephew|niece|cousin|in[- ]law|die|died|dead|death|killed|born|tribe|descendants?|ancestors?|lineage|genealogy)\\b", RegexOption.IGNORE_CASE)
        private val NOT_NAMES = Regex("^(?:I|God|Lord|LORD|Bible|Holy|Spirit|Ghost|Christian|Christians|Jews?|Gentiles?|Old|New|Testament|Gospel|KJV|Greek|Hebrew|English|Amen|OK|Okay|Hi|Hello|Thanks|Please|Yes|No|What|Who|How|Why|When|Where|Which|Is|Was|Are|Did|Do|Does|Can|Tell|Explain|Show|Read|Give|The|A|An|And|But|So|In|On|Of|My|Me)$")
        private val RISKY_CAP = setOf("job", "mark", "lot", "eve", "luke", "will", "israel", "god", "christ", "edom", "levi")
        private val COMMON = ("so on er ono hur ham ram dan gad asa uz pul lud iru ard ner hod rose hope amen bani put tola shua base nob rei reu ira eden pua ulla ammi mesha ezer eder beri ebed mash gog cush arab anath hen ebal sheba love joy grace faith peace mercy").split(" ").toSet()

        /** peopleHint(): is this question likely about people (worth loading the file)? */
        fun hint(q: String, st: B3State?): Boolean {
            if (st != null && (st.person != null || st.person2 != null || st.pending != null)) return true
            val s = q.replace(Regex("\\b(?:[1-3]\\s?)?[A-Za-z]+\\.?\\s+\\d{1,3}(?:\\s*:\\s*\\d{1,3}(?:\\s*[-\u2013]\\s*\\d{1,3})?)?\\b"), " ")
            if (PEOPLE_HINT.containsMatchIn(s) || CORE_NAMES.containsMatchIn(s)) return true
            val caps = Regex("\\b[A-Z][a-z]{2,}\\b").findAll(s.replace(Regex("^\\W*\\w+"), "")).map { it.value }
            return caps.any { w -> !NOT_NAMES.matches(w) && com.bibley.core.model.Books.all.none { it.key.split(" ").last() == w } }
        }

        val RELW = mapOf("husband" to "husband", "hubby" to "husband", "wife" to "wife", "wives" to "wife", "spouse" to "spouse", "married" to "spouse", "marry" to "spouse",
            "father" to "father", "dad" to "father", "daddy" to "father", "mother" to "mother", "mom" to "mother", "mum" to "mother", "parents" to "parents", "parent" to "parents",
            "son" to "son", "sons" to "son", "daughter" to "daughter", "daughters" to "daughter", "children" to "children", "kids" to "children", "child" to "children",
            "brother" to "brother", "brothers" to "brother", "brethren" to "brother", "sister" to "sister", "sisters" to "sister", "siblings" to "siblings",
            "grandfather" to "grandfather", "grandmother" to "grandmother", "grandson" to "grandson", "cousin" to "cousin", "uncle" to "uncle", "nephew" to "nephew", "family" to "family",
            "mother-in-law" to "mother-in-law", "father-in-law" to "father-in-law", "daughter-in-law" to "daughter-in-law", "sister-in-law" to "sister-in-law",
            "great-grandson" to "great-grandson", "great-grandmother" to "great-grandmother", "great-grandfather" to "great-grandfather", "granddaughter" to "granddaughter",
            "grandsons" to "grandson", "granddaughters" to "granddaughter", "grandchildren" to "grandchildren", "grandkids" to "grandchildren", "grandparents" to "grandparents",
            "aunt" to "aunt", "niece" to "niece", "nephews" to "nephew", "nieces" to "niece", "uncles" to "uncle", "aunts" to "aunt", "son-in-law" to "son-in-law",
            "brother-in-law" to "brother-in-law", "in-laws" to "in-laws", "husbands" to "husband")
        private const val REL_ALT = "great-grandmother|great-grandfather|daughter-in-law|great-grandson|granddaughters?|brother-in-law|mother-in-law|father-in-law|sister-in-law|grandchildren|grandparents|grandfather|grandmother|son-in-law|daughters?|grandsons|grandkids|children|brothers?|brethren|siblings|grandson|husbands|husband|parents?|sisters?|nephews|in-laws|spouse|father|mother|cousin|nephew|family|nieces?|uncles|hubby|wives|daddy|child|uncle|aunts?|wife|sons?|kids|dad|mom|mum"

        /** relQuestion(): "who was Ruth's husband" → (ruth, husband). */
        fun relQuestion(q: String): Pair<String, String>? {
            val s = " " + q.lowercase().replace(Regex("[?!.]+"), " ").replace(Regex("\\b(mother|father|daughter|sister|son|brother) in law\\b"), "$1-in-law")
                .replace(Regex("\\bgreat grand"), "great-grand").replace('\u2019', '\'') + " "
            Regex("\\b([a-z][a-z -]*?)'s?\\s+($REL_ALT)\\b").find(s)?.let { m ->
                return m.groupValues[1].replace(Regex("^.*\\b(?:was|is|were|are|who|what|did|does|named|called|of|about)\\s+"), "").trim() to RELW.getValue(m.groupValues[2])
            }
            Regex("\\b($REL_ALT)\\s+of\\s+([a-z][a-z -]*?)\\s*$").find(s)?.let { m -> return m.groupValues[2].replace(Regex("^(the|king|queen|prophet)\\s+"), "").trim() to RELW.getValue(m.groupValues[1]) }
            (Regex("\\bwho did ([a-z][a-z -]*?) marry\\b").find(s) ?: Regex("\\bwho (?:was|is) ([a-z][a-z -]*?) married to\\b").find(s)
                ?: Regex("\\bwho married ([a-z][a-z -]*?)\\s*$").find(s) ?: Regex("\\b(?:was|is) ([a-z][a-z -]*?) (?:ever )?married\\b").find(s))?.let { return it.groupValues[1].trim() to "spouse" }
            Regex("\\bdid ([a-z][a-z -]*?) have (?:any )?(kids|children|sons|daughters|brothers|sisters|a wife|a husband)\\b").find(s)?.let { return it.groupValues[1].trim() to RELW.getValue(it.groupValues[2].removePrefix("a ")) }
            return null
        }

        val DEATH_Q = Regex("^(?:(?:and|so|but|ok|okay|wait)[,\\s]+)?(?:did|does|has|had|was|is)\\s+([a-z][a-z' .-]{1,40}?)\\s+(?:ever\\s+|also\\s+|really\\s+|actually\\s+)?(?:die|died|dies|dead|pass away|passed away|get killed|killed)\\b|^(?:(?:and|so|but)[,\\s]+)?(?:how|when|where|why)\\s+(?:did|does)\\s+([a-z][a-z' .-]{1,40}?)\\s+die\\b|^what happened to\\s+([a-z][a-z' .-]{1,30}?)\\s+in the end\\b", RegexOption.IGNORE_CASE)
        val COUNT_Q = Regex("^(?:(?:and|so|ok|okay)[,\\s]+)?how many\\s+(sons|daughters|children|kids|brothers|sisters|wives|husbands|grandsons|grandchildren|siblings)\\s+(?:did|does|had|has|do)\\s+([a-z][a-z' .-]{1,40}?)\\s*(?:have|had|has|got)?(?: in the bible)?[\\s?!.]*$", RegexOption.IGNORE_CASE)
        val WHO_RE = Regex("^(?:(?:and|so|ok|okay)[,\\s]+)?(?:who (?:was|is|were)|tell me (?:about|who)|tell me who (?:was|is)|what do you know about|what can you tell me about|who's|whos|info on|about|teach me about)\\s+(?:the\\s+)?([a-z][a-z' -]{1,40}?)(?:\\s+in the bible)?[\\s?!.]*$", RegexOption.IGNORE_CASE)

        fun poss(n: String) = if (n.endsWith("s")) n + "\u2019" else n + "\u2019s"
        fun pr(p: Person?, kind: String): String { val f = p?.g == "f"; return when (kind) { "sub" -> if (f) "she" else "he"; "obj" -> if (f) "her" else "him"; else -> if (f) "her" else "his" } }
        fun shortName(p: Person) = p.n.replace(Regex(" the (son|brother) of .*$"), "").replace(Regex(" the apostle$"), "").replace(Regex(" of Bethany$"), "")
        fun describe(p: Person) = p.who.ifEmpty { p.e.removeSuffix(".") }.ifEmpty { "a person named in " + if (p.book.isNotEmpty()) "the book of " + p.book else "the Bible" }
    }

    data class NameHit(val key: String, val ids: List<String>, val at: Int)

    /** namesIn(): the people named in [q] (longest names first, risky words only when capitalised). */
    fun namesIn(q: String, loose: Boolean = false): List<NameHit> {
        val out = ArrayList<NameHit>()
        val low = " " + q.lowercase().replace(Regex("[^a-z' -]"), " ").replace(Regex("'s\\b"), "") + " "
        for (k in keys) {
            val i = low.indexOf(" $k ")
            if (i < 0) continue
            if (out.any { it.at <= i && i < it.at + it.key.length + 1 }) continue
            if (k in RISKY_CAP && !k.contains(' ')) { if (!Regex("\\b" + cap(k) + "\\b").containsMatchIn(q)) continue }
            if (k !in core) {
                if (k.length < 3) continue
                val capRe = Regex("(^|[^A-Za-z])" + k.split(" ").joinToString(" ") { w -> Regex.escape(cap(w)) } + "(?![a-z])")
                val m = capRe.find(q)
                val mid = m != null && Regex("[a-z,]\\s*$").containsMatchIn(q.substring(0, m.range.first + m.groupValues[1].length))
                if (if (k in COMMON) !mid else !(m != null || loose)) continue
            }
            out += NameHit(k, names.getValue(k), i)
        }
        return out.sortedBy { it.at }
    }

    /** How many other people share the name pickPerson() chose (the web's PICKED_OTHERS). */
    var pickedOthers = 0

    private val DERIVED = mapOf("grandfather" to (listOf("father", "mother") to listOf("father")), "grandmother" to (listOf("father", "mother") to listOf("mother")),
        "grandparents" to (listOf("father", "mother") to listOf("father", "mother")), "grandson" to (listOf("son", "daughter") to listOf("son")),
        "granddaughter" to (listOf("son", "daughter") to listOf("daughter")), "grandchildren" to (listOf("son", "daughter") to listOf("son", "daughter")),
        "uncle" to (listOf("father", "mother") to listOf("brother")), "aunt" to (listOf("father", "mother") to listOf("sister")),
        "nephew" to (listOf("brother", "sister") to listOf("son")), "niece" to (listOf("brother", "sister") to listOf("daughter")))
    private val REL_KEYS = mapOf("spouse" to listOf("husband", "wife"), "parents" to listOf("father", "earthly father", "mother"), "children" to listOf("son", "daughter"),
        "siblings" to listOf("brother", "sister"), "family" to listOf("husband", "wife", "father", "earthly father", "mother", "son", "daughter", "brother", "sister"),
        "father" to listOf("father", "earthly father"), "in-laws" to listOf("father-in-law", "mother-in-law", "brother-in-law", "sister-in-law", "son-in-law", "daughter-in-law"),
        "grandparents" to listOf("grandfather", "grandmother"), "grandchildren" to listOf("grandson", "granddaughter"))

    data class RelItem(val kind: String, val name: String, val ref: String, val id: String, val via: String = "")

    fun relItems(p: Person, rel: String): List<RelItem> {
        val out = ArrayList<RelItem>(); val seen = HashSet<String>()
        (REL_KEYS[rel] ?: listOf(rel)).forEach { k -> p.rel[k].orEmpty().forEach { x -> if (seen.add(x.name)) out += RelItem(k, x.name, x.ref, x.id) } }
        val dv = DERIVED[rel]
        if (out.isEmpty() && dv != null) {
            dv.first.forEach { k1 -> p.rel[k1].orEmpty().forEach { x -> val mid = byId[x.id] ?: return@forEach
                dv.second.forEach { k2 -> mid.rel[k2].orEmpty().forEach { y -> if (y.id == p.id || !seen.add(y.name)) return@forEach
                    val kind = when (rel) { "grandparents" -> if (k2 == "father") "grandfather" else "grandmother"; "grandchildren" -> if (k2 == "son") "grandson" else "granddaughter"; else -> rel }
                    out += RelItem(kind, y.name, y.ref.ifEmpty { x.ref }, y.id, mid.n) } } } }
        }
        return out
    }

    fun pickPerson(ids: List<String>, rel: String?, ctxq: String?, st: B3State?, key: String?): Person? {
        pickedOthers = 0
        if (ids.isEmpty()) return null
        if (ids.size == 1) return byId[ids[0]]
        var cands = ids.mapNotNull { byId[it] }
        if (cands.isEmpty()) return null
        val isCore = { p: Person -> !Regex("_\\d+$").containsMatchIn(p.id) }
        if (!rel.isNullOrEmpty()) {
            val w = cands.filter { relItems(it, rel).isNotEmpty() }
            if (w.size == 1) return w[0]
            if (w.size > 1) { cands = w; val wc = w.filter(isCore); if (wc.size == 1 && !(st != null && (st.person != null || st.person2 != null) && cands.any { it.id == st.person || it.id == st.person2 })) return wc[0] }
        }
        if (st != null) {
            val cur = listOfNotNull(st.person, st.person2)
            val hit = cands.filter { it.id in cur }; if (hit.size == 1) return hit[0]
            val kin = cands.filter { p -> cur.any { c -> byId[c]?.rel?.values?.any { l -> l.any { it.id == p.id } } == true } }
            if (kin.size == 1) return kin[0]
        }
        if (!ctxq.isNullOrEmpty()) {
            val stop = Regex("^(what|when|where|which|about|tell|there|their|they|this|that|with|from|have|were|does|bible|person|people|many|much|happened|alive|dead|died|born|whose|grandparents|grandchildren)$")
            val words = ctxq.lowercase().replace(Regex("[^a-z ]"), " ").split(Regex("\\s+")).filter { it.length > 3 && it != key && it !in RELW && !stop.matches(it) }
            if (words.isNotEmpty() && cands.size > 1) {
                val scored = cands.map { p ->
                    val hay = (listOf(p.t, p.who, p.e, p.book) + p.rel.values.map { l -> l.joinToString(" ") { it.name } }).joinToString(" ").lowercase()
                    p to words.count { Regex("\\b" + Regex.escape(it)).containsMatchIn(hay) }
                }.sortedByDescending { it.second }
                if (scored[0].second > 0 && scored[0].second > scored[1].second) return scored[0].first
            }
        }
        if (key != null && amb.containsKey(key)) return null
        val core = cands.filter(isCore)
        if (core.size == 1) { pickedOthers = cands.size - 1; return core[0] }
        val byVc = cands.sortedByDescending { it.vc }
        if (byVc[0].vc >= 20 && byVc[0].vc >= 8 * maxOf(1, byVc.getOrNull(1)?.vc ?: 0)) { pickedOthers = cands.size - 1; return byVc[0] }
        return null
    }

    fun deathLine(p: Person, quiet: Boolean): String = when {
        p.dn.isNotEmpty() -> p.dn
        p.d.isNotEmpty() -> "The Bible records " + poss(shortName(p)) + " death (" + niceRef(p.d) + ")."
        quiet -> ""
        else -> "The Bible does not record " + poss(shortName(p)) + " death" + (if (p.l.isNotEmpty()) "; the last verse that names " + pr(p, "obj") + " is " + niceRef(p.l) else "") + "."
    }

    /** resolvePronouns(): "who was her husband" after talking about Ruth → "who was Ruth's husband". */
    fun resolvePronouns(q: String, st: B3State): String {
        if (st.person == null && st.person2 == null) return q
        if (namesIn(q).isNotEmpty()) return q
        val cand = listOfNotNull(st.person, st.person2).mapNotNull { byId[it] }
        val male = cand.firstOrNull { it.g != "f" }; val fem = cand.firstOrNull { it.g == "f" }
        val nounStop = "(?!(?:to|for|and|or|at|in|on|with|from|by|about|so|because|when|that|the|a|an|is|was|go|do|did|say|said)\\b)"
        var s = q
        if (fem != null) s = s.replace(Regex("\\bher\\b(?=\\s+$nounStop[a-z])", RegexOption.IGNORE_CASE), Regex.escapeReplacement(poss(shortName(fem))))
            .replace(Regex("\\b(she|her|hers)\\b", RegexOption.IGNORE_CASE), Regex.escapeReplacement(shortName(fem)))
        if (male != null) s = s.replace(Regex("\\bhis\\b(?=\\s+$nounStop[a-z])", RegexOption.IGNORE_CASE), Regex.escapeReplacement(poss(shortName(male))))
            .replace(Regex("\\b(he|him|his)\\b", RegexOption.IGNORE_CASE), Regex.escapeReplacement(shortName(male)))
        return s
    }
}

/** answerPerson(): who someone was, their family, their death, where their story is, a bit more. */
internal suspend fun Bibley3.answerPerson(P: People, r: B3Route, st: B3State): B3Out? {
    var p: Person? = if (r.id != null) P.byId[r.id] else P.pickPerson(r.ids, r.rel, r.q ?: r.orig, st, r.key)
    val mode = r.mode ?: "who"
    var others = if (r.id != null) 0 else P.pickedOthers
    if (p == null && r.ids.size > 1) {
        val key = r.key.orEmpty()
        val am = P.amb[key]
        val top = r.ids.mapNotNull { P.byId[it] }.sortedByDescending { it.vc }
        val stopW = Regex("^(the|of|son|daughter|wife|husband|father|mother|and)$")
        var opts = top.take(4).map { x -> val lab = x.t.ifEmpty { x.n }
            B3Opt(lab, "person:" + x.id, lab.lowercase().replace(Regex("[^a-z0-9 ]"), " ").split(Regex("\\s+")).filter { it.isNotEmpty() && it != key && !stopW.matches(it) } + listOfNotNull(x.book.lowercase().ifEmpty { null })) }
        if (am != null) opts = am.opts.filter { it.value.startsWith("person:") }
        val more = if (am == null && top.size > 4) " (There are ${top.size} people named ${cap(key)} in the Bible; these are the best known.)" else ""
        val qq = if (am != null && am.opts.none { it.value.contains("book") }) am.q else "Which ${cap(key)} do you mean: " + joinOr(opts.map { it.label }) + "?"
        return B3Out(qq + more, pending = B3Pending(opts, if (mode == "rel") r.rel.orEmpty() else "", mode, r.count), suggest = opts.take(3).map { it.label }, focus = B3Focus())
    }
    if (p == null) return null
    var n = People.shortName(p)
    val refs = ArrayList<B3Verse>()
    var focus = B3Focus(kind = "person", person = p.id)
    var alsoNote = if (others > 0) " (There " + (if (others == 1) "is one other person" else "are " + numWord(others) + " other people") + " named $n in the Bible, if you meant someone else.)" else ""
    if (mode == "death" && !r.relOf.isNullOrEmpty()) {
        val ri = P.relItems(p, r.relOf); val rp = ri.firstOrNull()?.id?.let { P.byId[it] }
        if (rp != null) { p = rp; n = People.shortName(rp); focus = B3Focus(kind = "person", person = rp.id); others = 0; alsoNote = "" }
    }
    val pp = p!!
    if (mode == "death") {
        val dv = if (pp.d.isNotEmpty()) verseObj(pp.d) else null
        val ask = (r.q ?: "").lowercase()
        val how = ask.startsWith("how"); val whenQ = ask.startsWith("when"); val whereQ = ask.startsWith("where")
        var t: String
        if (pp.d.isNotEmpty() || (pp.dn.isNotEmpty() && !Regex("^(The Bible does not|He did not|She did not|Her death is not|His death is not)").containsMatchIn(pp.dn))) {
            t = (if (how || whenQ || whereQ) "" else "Yes. ") + if (pp.dn.isNotEmpty() && !Regex("^Her death is not|^His death is not").containsMatchIn(pp.dn)) pp.dn else "The Bible records " + People.poss(n) + " death in " + niceRef(pp.d) + "."
            if (dv != null) { t += " " + niceRef(dv.ref) + " says, " + quoteShort(dv, 220); refs += dv }
            if (whenQ && !Regex("year|old|age", RegexOption.IGNORE_CASE).containsMatchIn(t)) t += "\n\nThe Bible doesn't give a calendar date for it."
        } else {
            t = if (pp.dn.isNotEmpty()) (if (Regex("^(He|She) did not").containsMatchIn(pp.dn)) "No. " else "") + pp.dn
                else if (how || whenQ || whereQ) "The Bible doesn't say " + (if (how) "how" else if (whenQ) "when" else "where") + " $n died; it doesn't record " + People.pr(pp, "pos") + " death."
                else "The Bible doesn't record " + People.poss(n) + " death, so it never says " + People.pr(pp, "sub") + " died."
            val gone = ArrayList<Triple<String, String, String>>()
            pp.rel.forEach { (k, l) -> if (!Regex("^(husband|wife|son|daughter|father|mother|brother|sister)$").matches(k)) return@forEach
                l.forEach { x -> val o = P.byId[x.id]; if (o != null && o.d.isNotEmpty() && gone.size < 4) gone += Triple(k, x.name, o.d) } }
            if (gone.isNotEmpty() && pp.dn.isEmpty()) {
                val byRef = LinkedHashMap<String, MutableList<Triple<String, String, String>>>(); gone.forEach { byRef.getOrPut(it.third) { mutableListOf() } += it }
                t += " What it does record: " + byRef.entries.joinToString(", and ") { (d, gs) -> val k = gs[0].first
                    People.pr(pp, "pos") + " " + (if (gs.size > 1) (if (k == "son") "sons" else if (k == "daughter") "daughters" else k + "s") else k) + " " + joinAnd(gs.map { it.second }) + " died (" + niceRef(d) + ")" } + "."
                verseObj(gone[0].third)?.let { refs += it }
            }
            val lv = if (pp.l.isNotEmpty()) verseObj(pp.l) else null
            if (lv != null && pp.dn.isEmpty()) { t += " The last time the Bible mentions " + People.pr(pp, "obj") + " is " + niceRef(lv.ref) + ": " + quoteShort(lv, 200); refs += lv }
            else if (pp.dn.isNotEmpty()) Regex("\\(([1-3]?\\s?[A-Z][a-z]+ \\d+:\\d+)").find(pp.dn)?.let { m -> verseObj(m.groupValues[1])?.let { refs += it } }
        }
        return B3Out(t + alsoNote, refs.take(2), focus = focus.copy(cites = refs.map { it.ref }),
            suggest = listOf("Who was " + People.pr(pp, "sub") + "?", "Where is " + People.pr(pp, "pos") + " story?"))
    }
    if (mode == "rel") {
        val rel = r.rel.orEmpty()
        val items = P.relItems(pp, rel)
        if (items.isEmpty()) {
            val relWord = mapOf("spouse" to "husband or wife", "parents" to "parents", "children" to "children", "siblings" to "brothers or sisters", "family" to "family")[rel] ?: rel
            var t = "I don't have " + People.poss(n) + " $relWord in my notes, and I'd rather not guess."
            val first = n.split(" ")[0]
            val hit = searchKjv("$n $relWord", 8).firstOrNull { Regex("\\b" + Regex.escape(first) + "\\b").containsMatchIn(it.text) }
            if (hit != null) { t += " The closest verse I found is " + niceRef(hit.ref) + ": " + quoteShort(hit); refs += hit }
            return B3Out(t, refs, focus = focus, suggest = listOf("Who was " + People.pr(pp, "sub") + "?"))
        }
        val byKind = LinkedHashMap<String, MutableList<People.RelItem>>(); items.forEach { byKind.getOrPut(it.kind) { mutableListOf() } += it }
        val parts = ArrayList<String>()
        var ki = 0
        for ((k, xs) in byKind) {
            val label = k; val inlaw = k.endsWith("-in-law")
            if (xs.size == 1 || ((k == "husband" || k == "wife") && !r.count) || inlaw) {
                val main = xs[0]; val mv = verseObj(main.ref); val via = if (main.via.isNotEmpty()) " (through ${main.via})" else ""
                if (ki == 0) { parts += People.poss(n) + " $label was " + main.name + via + (if (mv != null) ". " + niceRef(mv.ref) + " says, " + quoteShort(mv, 180) else " (" + niceRef(main.ref) + ")."); if (mv != null) refs += mv }
                else parts += cap(People.pr(pp, "pos")) + " $label was " + main.name + via + " (" + niceRef(main.ref) + ")."
                if (xs.size > 1) parts += if (inlaw) joinAnd(xs.drop(1).map { it.name + " (" + niceRef(it.ref) + ")" }) + (if (xs.size > 2) " were also " else " was also ") + People.pr(pp, "pos") + " " + label + (if (xs.size > 2) "s" else "") + ", through another marriage."
                    else cap(People.pr(pp, "sub")) + " was also married to " + joinAnd(xs.drop(1).map { it.name + " (" + niceRef(it.ref) + ")" }) + "."
            } else {
                val rs = xs.map { it.ref }.distinct()
                val vias = xs.map { it.via }.filter { it.isNotEmpty() }.distinct()
                val plural = if (xs.size == 1) label else if (label == "wife") "wives" else if (label.endsWith("-in-law")) label.replace(Regex("^(\\w+)"), "$1s") else label + "s"
                parts += (if (ki == 0) n else cap(People.pr(pp, "sub"))) + " had " + numWord(xs.size) + " " + plural + (if (r.count) ": " else " named in my notes: ") + joinAnd(xs.map { it.name }) +
                    (if (vias.isNotEmpty()) " (through " + joinAnd(vias) + ")" else "") + " (" + rs.take(4).joinToString("; ") { niceRef(it) } + (if (rs.size > 4) " \u2026" else "") + ")."
                if (ki == 0) verseObj(rs[0])?.let { refs += it }
            }
            ki++
        }
        if (rel == "parents") {
            if (!byKind.containsKey("mother")) parts += "The Bible doesn't name " + People.pr(pp, "pos") + " mother."
            if (!byKind.containsKey("father") && !byKind.containsKey("earthly father")) parts += "The Bible doesn't name " + People.pr(pp, "pos") + " father."
        }
        if (Regex("\\b(die|died|dead|happened|death)\\b", RegexOption.IGNORE_CASE).containsMatchIn(r.q ?: "")) {
            val gone2 = items.filter { P.byId[it.id]?.d?.isNotEmpty() == true }.map { it.name + " died (" + niceRef(P.byId.getValue(it.id).d) + ")" }
            val alive = items.filter { val o = P.byId[it.id]; o != null && o.d.isEmpty() }.map { it.name }
            if (gone2.isNotEmpty()) parts += "What happened to them: " + joinAnd(gone2) + "." + (if (alive.isNotEmpty()) " The Bible doesn't record the death of " + joinAnd(alive) + "." else "")
        }
        val sug = ArrayList<String>(); var offer: B3Offer? = null
        var f = focus.copy(rel = rel)
        val other = P.names[items[0].name.lowercase()]
        if (other != null && other.size == 1 && P.byId[other[0]] != null) {
            val o2 = P.byId.getValue(other[0]); f = f.copy(person = pp.id, person2 = other[0])
            sug += "Who was " + People.shortName(o2) + "?"; offer = B3Offer("who was " + People.shortName(o2), "Want to know more about " + People.shortName(o2) + "?")
        }
        sug += "Where is that in the Bible?"
        return B3Out(parts.joinToString(" "), refs, focus = f.copy(cites = refs.map { it.ref }), offer = offer, suggest = sug)
    }
    if (mode == "where") {
        val bi = com.bibley.core.model.Books.all.indexOfFirst { it.key == pp.book }
        val cc = if (bi >= 0) com.bibley.core.model.Books[bi].chapters else 0
        var t = People.poss(n) + " story is in the book of " + pp.book + (if (cc > 0) ", which has $cc chapter" + (if (cc == 1) "" else "s") else "") + ". Good places to start: " + joinAnd(pp.refs.take(3).map { niceRef(it) }) + "."
        pp.refs.take(2).forEach { x -> verseObj(x)?.let { refs += it } }
        val first = pp.refs.firstOrNull()?.let { findOne(it) }
        val offer = B3Offer(pp.book + " " + (if (first != null && B3.bookName(first.b) == pp.book) first.c else 1), "Want me to read it with you?")
        t += " " + offer.text
        return B3Out(t, refs, focus = focus, offer = offer, suggest = listOf("Read " + niceRef(pp.refs.firstOrNull().orEmpty()), "Tell me more"))
    }
    if (mode == "more") {
        val bits = pp.rel.keys.take(4).map { k -> k + " " + joinAnd(pp.rel.getValue(k).take(4).map { it.name }) }
        var t = "Here's a bit more about $n. " + (if (bits.isNotEmpty()) cap(People.pr(pp, "pos")) + " family in my notes: " + bits.joinToString("; ") + ". " else "")
        val more = pp.refs.drop(1).take(2).mapNotNull { verseObj(it) }
        if (more.isNotEmpty()) { t += "Two verses worth reading:\n\n" + more.joinToString("\n\n") { niceRef(it.ref) + ": " + quoteShort(it, 200) }; refs.addAll(more) }
        return B3Out(t, refs, focus = focus, suggest = listOf("Where is " + People.pr(pp, "pos") + " story?"))
    }
    val kv = pp.refs.firstOrNull()?.let { verseObj(it) }
    var t = n + " was " + People.describe(pp) + "." + (if (pp.book.isNotEmpty()) " " + cap(People.pr(pp, "pos")) + (if ((if (pp.vc == 0) 9 else pp.vc) < 5) " name appears in the book of " else " story is told in the book of ") + pp.book + "." else "")
    if (pp.e.isNotEmpty() && pp.who.isNotEmpty()) t += " Easton's Bible Dictionary (1897) says: " + B3.q(pp.e)
    if (pp.d.isNotEmpty() && pp.vc >= 5) { val dl = verseObj(pp.d); if (dl != null && dl.ref != kv?.ref) t += " The Bible records " + People.pr(pp, "pos") + " death in " + niceRef(dl.ref) + "." }
    t += alsoNote
    if (kv != null) { t += "\n\nA verse to know: " + niceRef(kv.ref) + ", " + quoteShort(kv, 240); refs += kv }
    val firstRel = listOf("husband", "wife", "father", "mother", "son").firstOrNull { pp.rel.containsKey(it) }
    val sug = ArrayList<String>(); var offer: B3Offer? = null
    if (firstRel != null) {
        val text = when (firstRel) { "husband" -> "Want to hear who " + People.pr(pp, "sub") + " married?"; "wife" -> "Want to know who " + People.pr(pp, "sub") + " married?"
            "father" -> "Want to know who " + People.pr(pp, "pos") + " father was?"; "mother" -> "Want to know who " + People.pr(pp, "pos") + " mother was?"; else -> "Want to know about " + People.pr(pp, "pos") + " children?" }
        offer = B3Offer("who was " + People.poss(n) + " " + firstRel, text); sug += "Who was " + People.pr(pp, "pos") + " $firstRel?"
    }
    sug += "Where is " + People.pr(pp, "pos") + " story?"; sug += "Tell me more"
    return B3Out(t + (if (offer != null && st.turns % 4 < 2) "\n\n" + offer.text else ""), refs, focus = focus.copy(cites = listOfNotNull(kv?.ref)), offer = offer, suggest = sug.take(3))
}

/** ambiguity(): "John" alone → the Gospel, the Baptist or the apostle? "Ruth" → the book or the person? */
internal fun ambiguity(qs: String, st: B3State, P: People?): B3Route? {
    if (P == null) return null
    val s = qs.lowercase().replace(Regex("[?!.]+$"), "").trim()
    val m = Regex("^(?:who (?:was|is)|tell me about|what about|about)?\\s*([a-z]+)$").find(s) ?: return null
    val name = m.groupValues[1]; val who = Regex("^(who|tell me about)").containsMatchIn(s)
    val ids = P.names[name]
    if (ids != null && ids.size > 1 && (st.person != null || st.person2 != null)) {
        val c = P.pickPerson(ids, null, "", st, "")
        if (c != null && (c.id == st.person || c.id == st.person2 || P.pickedOthers == 0)) return null
    }
    P.amb[name]?.let { am ->
        val opts = if (who) am.opts.filter { it.value.startsWith("person:") } else am.opts
        val qq = if (who && opts.size != am.opts.size) "Which ${cap(name)} do you mean: " + joinOr(opts.map { it.label }) + "?" else am.q
        return B3Route("clarify", why = "ambiguous-name", text = qq, pending = B3Pending(opts), suggest = opts.map { cap(it.label) })
    }
    val bp = P.bp[name]
    if (bp != null && !who && s == name) {
        val p = P.byId[bp.second] ?: return null
        val o2 = listOf(B3Opt("the book of " + B3.bookName(bp.first), "book:" + bp.first, listOf("book", "read", "chapter")),
            B3Opt(People.shortName(p) + " the person", "person:" + p.id, listOf("person", "who", "her", "him", "woman", "man", "story", "she", "he", "people")))
        return B3Route("clarify", why = "book-or-person", text = "Do you mean the book of " + B3.bookName(bp.first) + ", or " + People.shortName(p) + " the person?",
            pending = B3Pending(o2), suggest = listOf("The book", "The person"))
    }
    return null
}
