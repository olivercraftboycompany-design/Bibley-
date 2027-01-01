package com.bibley.feature.audio.kokoro

import java.io.File
import java.io.Reader

/**
 * Reads a misaki dictionary (`{"word": "phonemes", "read": {"DEFAULT": "…", "VBD": "…"}, "AA": {"NOUN": null}}`) into
 * word -> phonemes, taking DEFAULT for words that are said differently by part of speech. A small streaming parser, so
 * a 3 MB file does not become a JSON tree first.
 */
object Lexicon {
    fun load(files: List<File>): Map<String, String> {
        val out = HashMap<String, String>(200_000)
        // silver first, gold over it (gold is the better pronunciation)
        files.forEach { f -> f.bufferedReader(Charsets.UTF_8).use { parse(it, out) } }
        return out
    }

    fun parse(text: String): Map<String, String> = HashMap<String, String>().also { parse(text.reader(), it) }

    fun parse(r: Reader, out: MutableMap<String, String>) {
        val p = P(r)
        p.ws(); p.expect('{')
        while (true) {
            p.ws()
            if (p.peek() == '}') { p.next(); return }
            val key = p.str(); p.ws(); p.expect(':'); p.ws()
            when (p.peek()) {
                '"' -> out[key] = p.str()
                '{' -> {
                    p.next()
                    var def: String? = null
                    while (true) {
                        p.ws(); if (p.peek() == '}') { p.next(); break }
                        val k = p.str(); p.ws(); p.expect(':'); p.ws()
                        val v = if (p.peek() == '"') p.str() else { p.lit(); null }
                        if (k == "DEFAULT" && v != null) def = v
                        p.ws(); if (p.peek() == ',') p.next()
                    }
                    if (def != null) out[key] = def
                }
                else -> p.lit()
            }
            p.ws(); if (p.peek() == ',') p.next()
        }
    }

    private class P(private val r: Reader) {
        private var c: Int = r.read()
        fun peek(): Char = if (c < 0) throw IllegalStateException("end of dictionary") else c.toChar()
        fun next(): Char { val ch = peek(); c = r.read(); return ch }
        fun ws() { while (c >= 0 && c.toChar().isWhitespace()) c = r.read() }
        fun expect(ch: Char) { val n = next(); check(n == ch) { "expected $ch, got $n" } }
        fun lit() { while (c >= 0 && (c.toChar().isLetterOrDigit() || c.toChar() == '.' || c.toChar() == '-')) c = r.read() }
        fun str(): String {
            expect('"')
            val sb = StringBuilder()
            while (true) {
                val ch = next()
                when (ch) {
                    '"' -> return sb.toString()
                    '\\' -> when (val e = next()) {
                        'u' -> sb.append(String(CharArray(4) { next() }).toInt(16).toChar())
                        'n' -> sb.append('\n'); 't' -> sb.append('\t'); 'r' -> sb.append('\r'); 'b' -> sb.append('\b'); 'f' -> sb.append('\u000c')
                        else -> sb.append(e)
                    }
                    else -> sb.append(ch)
                }
            }
        }
    }
}
