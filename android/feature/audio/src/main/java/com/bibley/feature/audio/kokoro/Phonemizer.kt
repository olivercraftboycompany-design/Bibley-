package com.bibley.feature.audio.kokoro

/**
 * Text to Kokoro phonemes on the device, without espeak: the misaki pronouncing dictionaries Kokoro v1.0 was trained
 * with (gold, then silver; American for "a" voices, British for "b"), English suffix rules for inflected words, numbers
 * read out, and a letter-to-sound fallback for the few names no dictionary has. The phoneme alphabet is the one the
 * model's tokenizer takes ([KokoroVocab]).
 */
class Phonemizer(private val lexicon: Map<String, String>, private val british: Boolean) {

    /** The phoneme string for one piece of text (a sentence or so). */
    fun phonemize(text: String): String {
        val t = normalize(text)
        val sb = StringBuilder()
        var glue = true // no space before the next word (start, or just after an opening quote / bracket)
        var inQuote = false
        TOKEN.findAll(t).forEach { m ->
            val w = m.value
            when {
                w.isBlank() -> Unit
                w[0].isLetterOrDigit() || w[0] == '\'' -> {
                    val p = word(w)
                    if (p.isNotEmpty()) { if (!glue && sb.isNotEmpty()) sb.append(' '); sb.append(p); glue = false }
                }
                else -> w.forEach { ch ->
                    val c = when (ch) { '\u201c', '\u201d', '"' -> '"'; '\u00ab' -> '('; '\u00bb' -> ')'; else -> ch }
                    if (c !in KEEP) return@forEach
                    val opening = c == '(' || (c == '"' && !inQuote)
                    if (c == '"') inQuote = !inQuote
                    if (opening) { if (sb.isNotEmpty() && !sb.endsWith(" ")) sb.append(' '); sb.append(c); glue = true }
                    else { while (sb.endsWith(" ")) sb.setLength(sb.length - 1); sb.append(c); glue = false }
                }
            }
        }
        return sb.toString().replace(Regex(" +"), " ").trim()
    }

    /** One word (letters, digits, inner apostrophes or hyphens). */
    fun word(w0: String): String {
        val w = w0.trim('\'', '-')
        if (w.isEmpty()) return ""
        if (w.any { it.isDigit() }) return if (w.all { it.isDigit() }) phonemize(Numbers.words(w)) else w.split(Regex("(?<=\\d)(?=\\D)|(?<=\\D)(?=\\d)")).joinToString(" ") { word(it) }
        if ('-' in w) return w.split('-').filter { it.isNotEmpty() }.joinToString(" ") { word(it) }
        lookup(w)?.let { return it }
        // possessive / plural, past tense, -ing (misaki's _s / _ed / _ing)
        val l = w.lowercase()
        if (l.endsWith("'s") || l.endsWith("\u2019s")) lookup(w.dropLast(2))?.let { return s(it) }
        if (l.endsWith("s'")) lookup(w.dropLast(1))?.let { return it }
        if (l.endsWith("s") && l.length > 3) {
            lookup(w.dropLast(1))?.let { return s(it) }
            if (l.endsWith("es")) lookup(w.dropLast(2))?.let { return s(it) }
        }
        if (l.endsWith("ed") && l.length > 4) {
            lookup(w.dropLast(2))?.let { return ed(it) }
            lookup(w.dropLast(1))?.let { return ed(it) }
        }
        if (l.endsWith("eth") && l.length > 5) { // KJV: "loveth", "saith" is in the dictionary
            (lookup(w.dropLast(3)) ?: lookup(w.dropLast(2)))?.let { return it + "ᵻθ" }
        }
        if (l.endsWith("est") && l.length > 5) (lookup(w.dropLast(3)) ?: lookup(w.dropLast(2)))?.let { return it + "ᵻst" }
        if (l.endsWith("ing") && l.length > 5) {
            (lookup(w.dropLast(3)) ?: lookup(w.dropLast(3) + "e"))?.let { return it + "ɪŋ" }
        }
        if (l.endsWith("ly") && l.length > 4) lookup(w.dropLast(2))?.let { return it + "li" }
        return LetterToSound.convert(l, british)
    }

    private fun lookup(w: String): String? {
        if (w.isEmpty()) return null
        lexicon[w]?.let { return it }
        val lower = w.lowercase()
        lexicon[lower]?.let { return it }
        val cap = lower.replaceFirstChar { it.uppercaseChar() }
        return lexicon[cap]
    }

    private fun s(p: String): String = when {
        p.isEmpty() -> p
        p.last() in "ptkfθ" -> p + "s"
        p.last() in "szʃʒʧʤ" -> p + if (british) "ɪz" else "ᵻz"
        else -> p + "z"
    }

    private fun ed(p: String): String = when {
        p.isEmpty() -> p
        p.last() in "pkfθʃsʧ" -> p + "t"
        p.last() == 'd' || p.last() == 't' -> p + if (british) "ɪd" else "ᵻd"
        else -> p + "d"
    }

    companion object {
        private const val KEEP = ";:,.!?\u2014\u2026\"()"
        private val TOKEN = Regex("[A-Za-z0-9\u00c0-\u024f]+(?:['\u2019\\-][A-Za-z0-9\u00c0-\u024f]+)*|[^A-Za-z0-9\u00c0-\u024f\\s]+|\\s+")

        /** kokoro.js's text clean-up, the parts that matter for Bible text. */
        fun normalize(t: String): String = t.replace('\u2018', '\'').replace('\u2019', '\'')
            .replace(Regex("[^\\S \\n]"), " ").replace(Regex("  +"), " ")
            .replace(Regex("\\bD[Rr]\\.(?= [A-Z])"), "Doctor").replace(Regex("\\b(?:Mr\\.|MR\\.(?= [A-Z]))"), "Mister")
            .replace(Regex("\\b(?:Mrs\\.|MRS\\.(?= [A-Z]))"), "Mrs").replace(Regex("(?<=\\d),(?=\\d)"), "")
            .replace(Regex("(?<=\\d)-(?=\\d)"), " to ").trim()
    }
}

/** Whole numbers read out ("144000" is "one hundred forty-four thousand"). */
object Numbers {
    private val ONES = listOf("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen")
    private val TENS = listOf("", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")

    fun words(digits: String): String {
        val n = digits.trimStart('0').ifEmpty { "0" }
        if (n.length > 12) return digits.map { ONES[it - '0'] }.joinToString(" ")
        return words(n.toLong())
    }

    fun words(n: Long): String = when {
        n < 20 -> ONES[n.toInt()]
        n < 100 -> TENS[(n / 10).toInt()] + if (n % 10 != 0L) " " + ONES[(n % 10).toInt()] else ""
        n < 1000 -> ONES[(n / 100).toInt()] + " hundred" + if (n % 100 != 0L) " " + words(n % 100) else ""
        n < 1_000_000 -> words(n / 1000) + " thousand" + if (n % 1000 != 0L) " " + words(n % 1000) else ""
        n < 1_000_000_000 -> words(n / 1_000_000) + " million" + if (n % 1_000_000 != 0L) " " + words(n % 1_000_000) else ""
        else -> words(n / 1_000_000_000) + " billion" + if (n % 1_000_000_000 != 0L) " " + words(n % 1_000_000_000) else ""
    }
}

/**
 * The fallback for words no dictionary has (rare Bible names): plain English spelling rules, first syllable stressed.
 * Kokoro reads the result the way a reader meeting the name for the first time would.
 */
object LetterToSound {
    private val MULTI = listOf(
        "tch" to "ʧ", "sch" to "sk", "ch" to "k", "sh" to "ʃ", "th" to "θ", "ph" to "f", "gh" to "ɡ", "ng" to "ŋ", "ck" to "k", "qu" to "kw", "wh" to "w",
        "ee" to "i", "ea" to "i", "oo" to "u", "ou" to "W", "ow" to "O", "ai" to "A", "ay" to "A", "ei" to "A", "ey" to "A", "oi" to "Y", "oy" to "Y",
        "au" to "ɔ", "aw" to "ɔ", "ie" to "i", "ah" to "ɑ", "eh" to "ɛ", "oh" to "O", "uh" to "ʌ",
    )
    private const val VOWELS = "aeiouy"

    fun convert(w: String, british: Boolean): String {
        val s = w.lowercase().filter { it in 'a'..'z' }
        if (s.isEmpty()) return ""
        val out = StringBuilder()
        var i = 0
        while (i < s.length) {
            val m = MULTI.firstOrNull { s.startsWith(it.first, i) }
            if (m != null) { out.append(m.second); i += m.first.length; continue }
            val c = s[i]
            val next = s.getOrNull(i + 1)
            if (next == c && c !in VOWELS) { i++; continue } // doubled consonant
            val p = when (c) {
                'a' -> if (british) "a" else "æ"
                'e' -> if (i == s.lastIndex && s.length > 2) "" else "ɛ"
                'i' -> "ɪ"
                'o' -> if (british) "ɒ" else "ɑ"
                'u' -> "ʌ"
                'y' -> if (i == 0) "j" else if (i == s.lastIndex) "i" else "ɪ"
                'c' -> if (next != null && next in "eiy") "s" else "k"
                'g' -> "ɡ"
                'j' -> "ʤ"
                'q' -> "k"
                'r' -> "ɹ"
                'x' -> "ks"
                else -> c.toString()
            }
            out.append(p); i++
        }
        val r = out.toString()
        val v = r.indexOfFirst { it in "æɛɪɑʌaɒiuWOAYɔ" }
        return if (v >= 0) r.substring(0, v) + "ˈ" + r.substring(v) else r
    }
}

/** Kokoro v1.0's tokenizer (tokenizer.json in the model's repo): one id per phoneme character, 0 pads both ends. */
object KokoroVocab {
    private val VOCAB: Map<Char, Long> = mapOf(
        ';' to 1, ':' to 2, ',' to 3, '.' to 4, '!' to 5, '?' to 6, '\u2014' to 9, '\u2026' to 10, '"' to 11, '(' to 12, ')' to 13, '\u201c' to 14, '\u201d' to 15, ' ' to 16,
        '\u0303' to 17, 'ʣ' to 18, 'ʥ' to 19, 'ʦ' to 20, 'ʨ' to 21, 'ᵝ' to 22, 'ꭧ' to 23, 'A' to 24, 'I' to 25, 'O' to 31, 'Q' to 33, 'S' to 35, 'T' to 36, 'W' to 39, 'Y' to 41, 'ᵊ' to 42,
        'a' to 43, 'b' to 44, 'c' to 45, 'd' to 46, 'e' to 47, 'f' to 48, 'h' to 50, 'i' to 51, 'j' to 52, 'k' to 53, 'l' to 54, 'm' to 55, 'n' to 56, 'o' to 57, 'p' to 58, 'q' to 59, 'r' to 60,
        's' to 61, 't' to 62, 'u' to 63, 'v' to 64, 'w' to 65, 'x' to 66, 'y' to 67, 'z' to 68, 'ɑ' to 69, 'ɐ' to 70, 'ɒ' to 71, 'æ' to 72, 'β' to 75, 'ɔ' to 76, 'ɕ' to 77, 'ç' to 78, 'ɖ' to 80,
        'ð' to 81, 'ʤ' to 82, 'ə' to 83, 'ɚ' to 85, 'ɛ' to 86, 'ɜ' to 87, 'ɟ' to 90, 'ɡ' to 92, 'ɥ' to 99, 'ɨ' to 101, 'ɪ' to 102, 'ʝ' to 103, 'ɯ' to 110, 'ɰ' to 111, 'ŋ' to 112, 'ɳ' to 113,
        'ɲ' to 114, 'ɴ' to 115, 'ø' to 116, 'ɸ' to 118, 'θ' to 119, 'œ' to 120, 'ɹ' to 123, 'ɾ' to 125, 'ɻ' to 126, 'ʁ' to 128, 'ɽ' to 129, 'ʂ' to 130, 'ʃ' to 131, 'ʈ' to 132, 'ʧ' to 133,
        'ʊ' to 135, 'ʋ' to 136, 'ʌ' to 138, 'ɣ' to 139, 'ɤ' to 140, 'χ' to 142, 'ʎ' to 143, 'ʒ' to 147, 'ʔ' to 148, 'ˈ' to 156, 'ˌ' to 157, 'ː' to 158, 'ʰ' to 162, 'ʲ' to 164, '↓' to 169,
        '→' to 171, '↗' to 172, '↘' to 173, 'ᵻ' to 177,
    ).mapValues { it.value.toLong() }

    /** The model's input ids: 0, the phonemes it knows (at most 510), 0. */
    fun ids(phonemes: String): LongArray {
        val ids = phonemes.mapNotNull { VOCAB[it] }.take(510)
        return LongArray(ids.size + 2).also { a -> ids.forEachIndexed { i, v -> a[i + 1] = v } }
    }
}
