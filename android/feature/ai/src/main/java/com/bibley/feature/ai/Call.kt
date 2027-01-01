package com.bibley.feature.ai

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.intOrNull

/*
 * Call Bibley (bibley-call.js): a voice conversation. The phone's speech recognition hears a turn, Bibley answers in
 * 2-4 spoken sentences with the call's own prompt, the device voice says it, and listening starts again. Bibley can also
 * run app commands on the call (the ACT line). Platform-free: voice and the app come in through seams.
 */

/** One line in the captions (the web keeps the last 8). */
data class Caption(val key: Long, val who: String, val text: String, val live: Boolean = false)

/** The app a call can act on (the reader, the web app for what isn't native, memory). */
interface CallApp {
    /** The open chapter: (bookIdx, chapter, version). */
    suspend fun position(): Triple<Int, Int, String>
    /** The chapter's verses (number to text) in [version]; empty when it can't be loaded. */
    suspend fun verses(version: String, b: Int, c: Int): List<Pair<Int, String>>
    /** Opens a chapter (verse 0 = top) in the reader. */
    fun openChapter(b: Int, c: Int, v: Int)
    /** Runs a script in the web app without showing it (bookmarks, notes, theme, memory…). */
    fun runWeb(script: String)
    /** Shows a web screen. */
    fun openWeb(script: String)
    fun back()
    suspend fun setHighlight(b: Int, c: Int, v: Int, color: String?, text: String)
    /** BibleyMemory.block(): what Bibley remembers about this person ("" when off). */
    suspend fun memoryBlock(): String
    /** BibleyMemory.noteCall(log, started). */
    fun saveCall(logJson: String, started: Long)
}

/** Answers one call turn: the cloud, then a model on this phone, then Bibley 3.0's look-ups. */
fun interface CallBrain {
    suspend fun answer(system: String, history: List<Turn>, text: String): String
}

data class ActResult(val say: String = "", val after: String = "", val page: Boolean = false, val stop: Boolean = false)

object CallText {
    const val SYSTEM = "You are Bibley, a warm and friendly Bible study companion talking with someone on a live voice call. " +
        "Talk like a friendly person on the phone, not like a text: use contractions, short sentences and a warm, casual tone, and now and then a natural yeah, hmm or so. " +
        "Reply in 2 to 4 short spoken sentences in plain everyday words. No lists, no markdown, no emojis, no symbols, no headings. " +
        "Say Bible references the way people speak them, like John chapter 3 verse 16. Quote scripture only briefly. " +
        "Stay focused on the Bible, God and faith, from a neutral traditional Christian view, respectful of all churches. " +
        "Say the Lord or God, never Yahweh. If asked about something unrelated, answer kindly in one sentence and steer back to the Bible. " +
        "If the person sounds hurt, unsafe or talks about harming themselves, gently tell them to talk to a parent, pastor or trusted adult today, and that in the US they can call or text 988 any time. " +
        "You may end with a short question to keep the conversation going."
    const val GREETING = "Hi, I'm Bibley. Ask me anything about the Bible, or tell me what to do, like open Psalm 23."

    val YES = Regex("^\\s*(yes|yeah|yep|yup|ya|sure|ok|okay|do it|go ahead|confirm|please do|correct|right|delete it|remove it)\\b", RegexOption.IGNORE_CASE)
    val NO = Regex("^\\s*(no|nope|nah|cancel|don't|do not|stop|never ?mind|keep it|leave it)\\b", RegexOption.IGNORE_CASE)
    val FORGET = Regex("^\\W*(?:(?:okay|ok|hey|bibley|please|can you|could you|and)[\\s,]+)*forget\\s+(everything|all of it|all|that|about|this)\\b[\\s,]*(.*)$", RegexOption.IGNORE_CASE)

    /** bibley-call.js junk(): what speech recognition hears in silence. */
    fun junk(text: String, speechMs: Long): Boolean {
        val t = text.replace(Regex("[^a-z ]", RegexOption.IGNORE_CASE), "").trim().lowercase()
        if (t.isEmpty()) return true
        return speechMs < 900 && Regex("^(thank you|thanks|thanks for watching|you|bye|okay|so|uh|um|hmm)$").matches(t)
    }

    fun tidy(t: String): String = t.replace(Regex("[\\u0590-\\u05FF\\u0370-\\u03FF\\u1F00-\\u1FFF]+"), "").replace(Regex("\\*\\*?|__|#+ |`"), "")
        .replace(Regex("(?m)^\\s*[-*\\u2022]\\s+"), "").replace(Regex("\\(\\s*\\)"), "").replace(Regex("\\bYahweh\\b"), "the Lord").replace(Regex("\\s+"), " ").trim()

    /** bibley-call.js speakable(): "John 3:16" is said "John chapter 3 verse 16". */
    fun speakable(text: String): String = text
        .replace(Regex("\\b(\\d?\\s?[A-Z][a-z]+)\\s(\\d+):(\\d+)(?:-(\\d+))?")) { m ->
            m.groupValues[1] + " chapter " + m.groupValues[2] + " verse " + m.groupValues[3] + (m.groupValues[4].takeIf { it.isNotEmpty() }?.let { " to $it" } ?: "")
        }
        .replace("&", " and ").replace(Regex("[\\u2014\\u2013]"), ", ").replace(Regex("[\\u201c\\u201d\"]"), "").replace(Regex("[*_#`~<>\\[\\]{}|\\\\^=+@$%]"), " ")
        .replace(Regex("\\s+([,.!?])"), "$1").replace(Regex("\\s+"), " ").trim()

    /** bibley-call.js sentences(): chunks of at most ~180 characters, cut at sentence ends. */
    fun sentences(t: String): List<String> {
        val parts = Regex("[^.!?]+[.!?]+[\"')\\]]*\\s*|[^.!?]+$").findAll(t).map { it.value }.toList().ifEmpty { listOf(t) }
        val out = mutableListOf<String>(); var cur = ""
        parts.forEach { p -> if ((cur + p).length > 180 && cur.isNotEmpty()) { out += cur.trim(); cur = p } else cur += p }
        if (cur.isNotBlank()) out += cur.trim()
        return out
    }

    /** bibley-call.js parseActs(): the ACT [...] line and the words around it. */
    fun parseActs(raw: String): Pair<List<JsonObject>, String> {
        val k = Regex("\\bACT\\b\\s*:?\\s*[\\[{]").find(raw)?.range?.first ?: return emptyList<JsonObject>() to raw
        val st = k + raw.substring(k).indexOfFirst { it == '[' || it == '{' }
        var depth = 0; var inStr = false; var esc = false; var end = -1
        for (i in st until raw.length) {
            val ch = raw[i]
            if (inStr) { if (esc) esc = false else if (ch == '\\') esc = true else if (ch == '"') inStr = false; continue }
            when (ch) { '"' -> inStr = true; '[', '{' -> depth++; ']', '}' -> { depth--; if (depth == 0) { end = i; break } } }
        }
        if (end < 0) return emptyList<JsonObject>() to raw.substring(0, k)
        val acts = runCatching {
            when (val j = BibleyJson.parseToJsonElement(raw.substring(st, end + 1))) {
                is JsonArray -> j.mapNotNull { it as? JsonObject }
                is JsonObject -> listOf(j)
                else -> emptyList()
            }
        }.getOrDefault(emptyList()).filter { (it["a"] as? JsonPrimitive)?.isString == true }
        val rest = (raw.substring(0, k) + " " + raw.substring(end + 1)).replace(Regex("^[\\s:.-]+"), "")
        return acts to rest
    }

    /** The actions Bibley may use on the native call (the web's VC.prompt(), same fields). */
    fun actPrompt(state: String): String = "You can also control the Bibley app on this call. When the person asks you to DO something in the app, start your reply with one line: ACT followed by a JSON array of actions. " +
        "The app runs them and says out loud what it did, so for a plain app command write ONLY the ACT line: no description, no follow-up question, nothing else. Add words after the line only if they also asked a question. Never claim you did something without an ACT line.\n" +
        "Actions (use exactly these fields):\n" +
        "{\"a\":\"open\",\"book\":\"Psalms\",\"ch\":23,\"v\":4} open a chapter, v optional\n" +
        "{\"a\":\"next\"} {\"a\":\"prev\"} next or previous chapter\n" +
        "{\"a\":\"read\",\"book\":\"Psalms\",\"ch\":23,\"v\":1,\"to\":6} read aloud, every field optional (default: the whole open chapter)\n" +
        "{\"a\":\"search\",\"q\":\"shepherd\"}\n" +
        "{\"a\":\"bookmark\",\"v\":1} {\"a\":\"unbookmark\",\"v\":1}\n" +
        "{\"a\":\"highlight\",\"v\":1,\"color\":\"yellow\"} colors yellow green blue pink purple; {\"a\":\"unhighlight\",\"v\":1}\n" +
        "{\"a\":\"note\",\"v\":1,\"text\":\"the note\"} {\"a\":\"delete_note\",\"v\":1}\n" +
        "{\"a\":\"theme\",\"t\":\"dark\"} t is dark, light, sepia, black, system, sunset, aurora, ocean, forest, rose, midnight, sand, crimson or custom\n" +
        "{\"a\":\"text_size\",\"step\":2} bigger (use -2 for smaller) or {\"a\":\"text_size\",\"size\":20}\n" +
        "{\"a\":\"screen\",\"s\":\"settings\"} s is settings, appearance, reading, notifications, audio, today, mybible, plans, notes, search, chat\n" +
        "{\"a\":\"translation\",\"code\":\"kjv\"}\n" +
        "{\"a\":\"back\"} {\"a\":\"home\"} {\"a\":\"hangup\"}\n" +
        "{\"a\":\"forget\",\"what\":\"that\",\"about\":\"my name\"} or {\"a\":\"forget\",\"what\":\"all\"} when they ask you to forget something or everything you remember (the app asks them to confirm)\n" +
        "bookmark, highlight, note, unbookmark, unhighlight and delete_note may also take book and ch; without them they mean the open chapter. " +
        "Use the full book name (Psalms, 1 Corinthians, Song of Songs). Example: user says open Psalm 23 and bookmark verse 1 -> ACT [{\"a\":\"open\",\"book\":\"Psalms\",\"ch\":23},{\"a\":\"bookmark\",\"v\":1}]. " +
        "If they ask for something the app cannot do, say so kindly. For questions about the Bible, just answer, no ACT line.\n" + state

    val THEMES = mapOf("dark" to "dark mode", "light" to "light mode", "sepia" to "sepia mode", "black" to "black mode", "system" to "your phone's theme",
        "sunset" to "the Sunset theme", "aurora" to "the Aurora theme", "ocean" to "the Ocean theme", "forest" to "the Forest theme", "rose" to "the Rose theme",
        "midnight" to "the Midnight theme", "sand" to "the Sand theme", "crimson" to "the Crimson theme", "custom" to "your custom theme")
    val COLORS = listOf("yellow", "green", "blue", "pink", "purple")

    fun q(s: String) = BibleyJson.encodeToString(JsonElement.serializer(), JsonPrimitive(s))

    /** bibley-call.js SCREENS, as web scripts (the routes that are native open natively through [CallApp.openWeb]'s shell). */
    val SCREENS = mapOf(
        "settings" to ("(function(){window.BibleySettings.open()})()" to "Opened Settings."),
        "appearance" to ("(function(){window.BibleySettings.open('potter')})()" to "Opened The Potter's Wheel."),
        "potter" to ("(function(){window.BibleySettings.open('potter')})()" to "Opened The Potter's Wheel."),
        "reading" to ("(function(){window.BibleySettings.open('reading')})()" to "Opened Reading settings."),
        "modes" to ("(function(){window.BibleySettings.open('modes')})()" to "Opened Modes."),
        "notifications" to ("(function(){window.BibleySettings.open('device')})()" to "Opened Notifications."),
        "audio" to ("(function(){window.BibleySettings.open('audio')})()" to "Opened Audio settings."),
        "data" to ("(function(){window.BibleySettings.open('data')})()" to "Opened Data and backup."),
        "today" to ("(function(){window.BibleyFX.open.today()})()" to "Opened Today."),
        "mybible" to ("(function(){window.BibleyFX.open.myBible()})()" to "Opened My Bible."),
        "highlights" to ("(function(){window.BibleyFX.open.myBible()})()" to "Opened My Bible, where your highlights are."),
        "plans" to ("(function(){window.BibleyFX.open.plans()})()" to "Opened Reading plans."),
        "notes" to ("(function(){if(window.BibleyStudyNB)window.BibleyStudyNB.open();else window.BibleyNotes.open()})()" to "Opened Notes."),
        "scroll" to ("(function(){window.BibleyScroll.open()})()" to "Opened Scroll."),
        "search" to ("(function(){window.BibleyNav.openSearch()})()" to "Opened Search."),
        "chat" to ("(function(){window.BibleyCore.openAi('chat')})()" to "Opened the Chatbot."),
        "marks" to ("(function(){window.BibleyCore.openAi('marks')})()" to "Opened your Marks."),
        "outline" to ("(function(){window.BibleyCore.openAi('outline')})()" to "Opened the chapter Outline."),
        "summary" to ("(function(){window.BibleyCore.openAi('chapter')})()" to "Opened the chapter summary."),
    )

    fun bookName(b: Int, c: Int) = Books[b].displayName.let { if (it == "Psalms" && c > 0) "Psalm" else it }
    fun refName(b: Int, c: Int, v: Int = 0, v2: Int = 0) = bookName(b, c) + " " + c + if (v > 0) ":" + v + (if (v2 > v) "-$v2" else "") else ""

    fun findBook(name: String): Int {
        val s = name.trim().replace(".", "")
        var i = Books.indexOf(s)
        if (i < 0) i = Books.indexOf(s.replace(Regex("^psalm\\b", RegexOption.IGNORE_CASE), "Psalms"))
        if (i < 0) i = Books.indexOf(s.replace(Regex("^(first|1st|one)\\s+", RegexOption.IGNORE_CASE), "1 ").replace(Regex("^(second|2nd|two)\\s+", RegexOption.IGNORE_CASE), "2 ").replace(Regex("^(third|3rd|three)\\s+", RegexOption.IGNORE_CASE), "3 "))
        if (i < 0) i = Books.indexOf(s.replace(Regex("s$", RegexOption.IGNORE_CASE), ""))
        if (i < 0) i = Books.indexOf(s.replace(Regex("^the\\s+", RegexOption.IGNORE_CASE), "").replace(Regex("^(gospel of|book of)\\s+", RegexOption.IGNORE_CASE), ""))
        if (i < 0 && s.length >= 3) i = Books.all.indexOfFirst { it.displayName.lowercase().startsWith(s.lowercase()) }
        return i
    }
}

/** The web's VC.run(): one app action from the ACT line. */
class CallActions(private val app: CallApp) {
    private data class Target(val b: Int, val c: Int, val v: Int, val v2: Int, val ver: String, val err: String? = null)

    private suspend fun target(a: JsonObject, needVerse: Boolean): Target {
        val (pb, pc, ver) = app.position()
        fun s(k: String) = (a[k] as? JsonPrimitive)?.content
        fun n(k: String) = (a[k] as? JsonPrimitive)?.let { it.intOrNull ?: it.content.toIntOrNull() }
        var b = pb; var c = pc; var v = 0
        val book = s("book")
        if (!book.isNullOrBlank()) { b = CallText.findBook(book); if (b < 0) return Target(0, 0, 0, 0, ver, "I couldn't find the book $book."); c = n("ch") ?: 1 }
        else if (n("ch") != null) c = n("ch")!!
        n("v")?.let { v = it }
        val maxC = Books[b].chapters
        if (c < 1 || c > maxC) return Target(b, c, v, 0, ver, CallText.bookName(b, 0) + " only has $maxC chapter" + (if (maxC > 1) "s." else "."))
        if (needVerse && v == 0) return Target(b, c, v, 0, ver, "Which verse? Say the verse number, like verse 1.")
        return Target(b, c, v, n("to") ?: 0, ver)
    }

    private fun verseJs(t: Target, text: String) = "var F=window.BibleyFX,o={key:F.voice.vKey(${t.b},${t.c},${t.v}),bookIdx:${t.b},chapter:${t.c},verseNum:${t.v},text:${CallText.q(text)},version:${CallText.q(t.ver)},ref:F.voice.refOf(${t.b},${t.c},${t.v})};"

    private suspend fun verseText(t: Target): String? = app.verses(t.ver, t.b, t.c).firstOrNull { it.first == t.v }?.second

    val destructive = setOf("unbookmark", "unhighlight", "delete_note")

    suspend fun run(a: JsonObject, confirmed: Boolean, onPending: (JsonObject?) -> Unit, onHangUp: () -> Unit, onForgetAll: () -> Unit): ActResult {
        val kind = (a["a"] as? JsonPrimitive)?.content.orEmpty().lowercase()
        fun s(k: String) = (a[k] as? JsonPrimitive)?.content.orEmpty()
        if (kind == "forget") {
            val all = s("what").lowercase() == "all"
            if (!confirmed) {
                onPending(JsonObject(mapOf("a" to JsonPrimitive("forget"), "what" to JsonPrimitive(if (all) "all" else "that"), "about" to JsonPrimitive(s("about")))))
                return ActResult(if (all) "Do you want me to forget everything? That clears what I remember about you and deletes your saved chats and calls. Say yes or no." else "Do you want me to forget that? Say yes or no.", stop = true)
            }
            if (all) { app.runWeb("(function(){var M=window.BibleyMemory;if(M&&M.forgetAll)M.forgetAll()})()"); onForgetAll(); return ActResult("Done. I've forgotten everything, and this call won't be saved.") }
            app.runWeb("(function(){var M=window.BibleyMemory;if(M&&M.forget)M.forget(${CallText.q(s("about"))})})()")
            return ActResult("Okay, I've forgotten that.")
        }
        if (kind in destructive && !confirmed) {
            val t = target(a, true); if (t.err != null) return ActResult(t.err, stop = true)
            val what = when (kind) { "unbookmark" -> "bookmark"; "unhighlight" -> "highlight"; else -> "note" }
            onPending(JsonObject(mapOf("a" to JsonPrimitive(kind), "book" to JsonPrimitive(Books[t.b].displayName), "ch" to JsonPrimitive(t.c), "v" to JsonPrimitive(t.v))))
            return ActResult("Do you want me to remove your $what on ${CallText.refName(t.b, t.c, t.v)}? Say yes or no.", stop = true)
        }
        when (kind) {
            "open" -> {
                if (a["book"] == null && a["ch"] == null) return ActResult("Which book and chapter should I open?")
                val t = target(a, false); if (t.err != null) return ActResult(t.err, stop = true)
                app.openChapter(t.b, t.c, t.v)
                return ActResult("Opened ${CallText.refName(t.b, t.c, t.v)}.", page = true)
            }
            "next", "prev" -> {
                val (b0, c0, _) = app.position()
                var b = b0; var c = c0 + if (kind == "next") 1 else -1
                if (c < 1) { b = (b - 1).coerceAtLeast(0); c = if (b0 == 0) 1 else Books[b].chapters }
                else if (c > Books[b].chapters) { if (b < Books.all.size - 1) { b++; c = 1 } else c = Books[b].chapters }
                app.openChapter(b, c, 0)
                return ActResult("Opened ${CallText.refName(b, c)}.", page = true)
            }
            "read" -> {
                val t = target(a, false); if (t.err != null) return ActResult(t.err, stop = true)
                val vs = app.verses(t.ver, t.b, t.c); if (vs.isEmpty()) return ActResult("I couldn't load ${CallText.refName(t.b, t.c)} right now.", stop = true)
                val from = if (t.v > 0) t.v else 1
                val to = if (t.v > 0) (if (t.v2 > 0) t.v2 else t.v) else vs.last().first
                var part = vs.filter { it.first in from..to }
                val more = part.size > 40; if (more) part = part.take(40)
                if (part.isEmpty()) return ActResult("I couldn't find that verse.", stop = true)
                val (pb, pc, _) = app.position()
                var page = false
                if (pb != t.b || pc != t.c || t.v > 0) { app.openChapter(t.b, t.c, t.v); page = true }
                val body = part.joinToString(" ") { it.second.replace(Regex("\\s+"), " ").trim() }
                return ActResult("", CallText.refName(t.b, t.c, if (t.v > 0) from else 0, if (t.v > 0) part.last().first else 0) + ". " + body + if (more) " That's the first 40 verses." else "", page)
            }
            "search" -> {
                val q = s("q").trim().take(80); if (q.isEmpty()) return ActResult("What should I search for?")
                app.openWeb("(function(){window.BibleyNav.openSearch();setTimeout(function(){var i=document.getElementById('scriptureSearch');if(i){i.value=${CallText.q(q)};i.dispatchEvent(new Event('input',{bubbles:true}));try{i.blur()}catch(e){}}},200)})()")
                return ActResult("Searching for $q.", page = true)
            }
            "bookmark", "unbookmark" -> {
                val t = target(a, true); if (t.err != null) return ActResult(t.err, stop = true)
                val text = verseText(t) ?: return ActResult("I couldn't find ${CallText.refName(t.b, t.c, t.v)}.", stop = true)
                val on = kind == "bookmark"
                app.runWeb("(function(){${verseJs(t, text)}var has=!!F.voice.vbms()[o.key];if(has!==$on)F.voice.toggleVbm(o)})()")
                app.openChapter(t.b, t.c, t.v)
                return ActResult((if (on) "Bookmarked " else "Removed the bookmark on ") + CallText.refName(t.b, t.c, t.v) + ".", page = true)
            }
            "highlight", "unhighlight" -> {
                val t = target(a, true); if (t.err != null) return ActResult(t.err, stop = true)
                val text = verseText(t) ?: return ActResult("I couldn't find ${CallText.refName(t.b, t.c, t.v)}.", stop = true)
                val col = s("color").lowercase().takeIf { it in CallText.COLORS } ?: "yellow"
                app.setHighlight(t.b, t.c, t.v, if (kind == "highlight") col else null, text)
                app.openChapter(t.b, t.c, t.v)
                return ActResult(if (kind == "highlight") "Highlighted ${CallText.refName(t.b, t.c, t.v)} in $col." else "Removed the highlight on ${CallText.refName(t.b, t.c, t.v)}.", page = true)
            }
            "note", "delete_note" -> {
                val t = target(a, true); if (t.err != null) return ActResult(t.err, stop = true)
                val txt = s("text").trim().take(1000)
                if (kind == "note" && txt.isEmpty()) return ActResult("What should the note say?")
                val text = verseText(t) ?: return ActResult("I couldn't find ${CallText.refName(t.b, t.c, t.v)}.", stop = true)
                val js = if (kind == "note") "var old=F.voice.notes()[o.key];F.voice.setNote(o,old&&old.text?old.text+'\\n'+${CallText.q(txt)}:${CallText.q(txt)})" else "F.voice.setNote(o,'')"
                app.runWeb("(function(){${verseJs(t, text)}$js})()")
                app.openChapter(t.b, t.c, t.v)
                return ActResult(if (kind == "note") "Saved a note on ${CallText.refName(t.b, t.c, t.v)}." else "Deleted the note on ${CallText.refName(t.b, t.c, t.v)}.", page = true)
            }
            "theme" -> {
                var th = (s("t").ifEmpty { s("theme") }).lowercase(); if (th == "night") th = "dark"; if (th == "day") th = "light"
                val name = CallText.THEMES[th] ?: return ActResult("I can switch to dark, light, sepia, black, or a colour theme like Sunset, Aurora, Ocean, Forest, Rose, Midnight, Sand or Crimson.")
                app.runWeb("(function(){window.BibleySettings.setTheme(${CallText.q(th)})})()")
                return ActResult("Switched to $name.", page = true)
            }
            "text_size" -> {
                val size = (a["size"] as? JsonPrimitive)?.intOrNull; val step = (a["step"] as? JsonPrimitive)?.intOrNull ?: 2
                app.runWeb("(function(){var V=window.BibleyFX.voice,p=V.prefs(),n=${size ?: "p.size+($step)"};n=Math.max(14,Math.min(30,n||p.size));V.setPref('size',n)})()")
                return ActResult(if (size != null) "Text size is now ${size.coerceIn(14, 30)}." else if (step > 0) "Made the text bigger." else "Made the text smaller.", page = true)
            }
            "screen" -> {
                var sc = (s("s").ifEmpty { s("screen") }).lowercase().replace(Regex("[^a-z]"), "")
                if (sc == "home") return ActResult("Back to your Bible.", page = true).also { app.back() }
                if (sc == "dailyverse" || sc == "reminder" || sc == "device") sc = "notifications"
                val (js, said) = CallText.SCREENS[sc] ?: return ActResult("I can't open that screen yet.")
                app.openWeb(js)
                return ActResult(said, page = true)
            }
            "translation" -> {
                val code = s("code").ifEmpty { s("name") }.lowercase().trim()
                if (code.isEmpty()) return ActResult("Which translation?")
                app.openWeb("(function(){var s=document.getElementById('versionSelect');if(s&&s.querySelector('option[value=\"'+${CallText.q(code)}+'\"]')){s.value=${CallText.q(code)};s.dispatchEvent(new Event('change',{bubbles:true}))}})()")
                return ActResult("Switched to ${code.uppercase()}.", page = true)
            }
            "back" -> { app.back(); return ActResult("Went back.", page = true) }
            "home" -> { val (b, c, _) = app.position(); app.openChapter(b, c, 0); return ActResult("Back to your Bible.", page = true) }
            "hangup" -> { onHangUp(); return ActResult("Okay, talk soon. Bye!", stop = true) }
        }
        return ActResult("I can't do that in the app yet.")
    }
}

/** The call itself (bibley-call.js S): state, captions, the listen / think / speak loop. */
class CallController(
    private val scope: CoroutineScope,
    private val voiceIn: VoiceIn?,
    private val voiceOut: VoiceOut?,
    private val brain: CallBrain,
    private val app: CallApp,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    var state by mutableStateOf("idle"); private set
    var label by mutableStateOf(""); private set
    var message by mutableStateOf<String?>(null); private set
    var retryLabel by mutableStateOf<String?>(null); private set
    var muted by mutableStateOf(false); private set
    var started by mutableLongStateOf(0L); private set
    var active by mutableStateOf(false); private set
    val captions = mutableStateListOf<Caption>()

    private val actions = CallActions(app)
    private val history = mutableListOf<Turn>()
    /** [safety] marks a crisis turn, so the web's memory never summarises it. */
    private data class Line(val role: String, val text: String, val safety: String? = null)
    private val log = mutableListOf<Line>()
    private var gen = 0
    private var key = 0L
    private var pending: JsonObject? = null
    private var afterSpeak: (() -> Unit)? = null
    private var speaking = false
    private var busy = false
    private var noSave = false
    private var liveKey: Long? = null
    private var heardAt = 0L
    private var job: Job? = null

    private fun set(st: String, l: String) { state = st; label = l }

    private fun cap(who: String, text: String, live: Boolean = false): Long {
        val k = ++key
        captions += Caption(k, who, text, live)
        while (captions.size > 8) captions.removeAt(0)
        return k
    }

    private fun updateCap(k: Long, text: String, live: Boolean) {
        val i = captions.indexOfFirst { it.key == k }
        if (i >= 0) captions[i] = captions[i].copy(text = text, live = live)
    }

    fun open() {
        if (active) return
        active = true; started = clock(); gen++
        if (voiceIn == null || !voiceIn.available()) {
            set("error", "Can't use the mic here")
            show("This phone has no speech recognition, so Bibley can't hear you. Install or turn on a voice input app (Settings > System > Languages & input), then try again.", "Try again")
            return
        }
        set("connecting", "Connecting...")
        cap("bib", CallText.GREETING)
        listen()
    }

    private fun show(text: String?, retry: String? = null) { message = text; retryLabel = retry }

    fun retry() { show(null); listen() }

    fun hangUp() {
        if (!active) return
        active = false; gen++
        job?.cancel()
        voiceIn?.cancel(); voiceOut?.stop()
        speaking = false; busy = false
        set("ended", "Call ended")
        if (!noSave && log.isNotEmpty()) {
            val arr = JsonArray(log.mapIndexed { i, (r, t, s) -> JsonObject(buildMap {
                put("role", JsonPrimitive(r)); put("text", JsonPrimitive(t)); put("ts", JsonPrimitive(started + i))
                if (s != null) put("safety", JsonPrimitive(s))
            }) })
            app.saveCall(BibleyJson.encodeToString(JsonElement.serializer(), arr), started)
        }
    }

    fun release() { hangUp(); voiceIn?.release(); voiceOut?.release() }

    fun toggleMute() {
        if (!active) return
        muted = !muted
        if (muted) { if (state == "listening" || state == "connecting") { voiceIn?.cancel(); set("muted", "Muted") } }
        else if (!speaking && !busy) listen()
    }

    /** bibley-call.js tapStage(): a tap while Bibley speaks interrupts it. */
    fun tapStage() {
        if (!active) return
        if (speaking && afterSpeak != null) { val f = afterSpeak!!; afterSpeak = null; voiceOut?.stop(); speaking = false; f(); return }
        if (speaking) { voiceOut?.stop(); speaking = false; show(null); listen() }
        else if (state == "error" || state == "paused") retry()
    }

    private fun listen() {
        if (!active || muted || speaking || busy) return
        val vi = voiceIn ?: return
        val g = gen
        set("listening", "Listening...")
        liveKey = null
        heardAt = clock()
        vi.listen(
            onPartial = { t -> if (g == gen && active) { val k = liveKey; if (k == null) liveKey = cap("you", t, true) else updateCap(k, t, true) } },
            onResult = { t -> if (g == gen && active) onHeard(t) },
            onError = { e -> if (g == gen && active) onVoiceError(e) },
        )
    }

    private fun onVoiceError(e: VoiceError) {
        liveKey?.let { k -> captions.removeAll { it.key == k } }; liveKey = null
        when (e) {
            VoiceError.NO_SPEECH, VoiceError.ABORTED, VoiceError.BUSY -> job = scope.launch { delay(if (e == VoiceError.BUSY) 600 else 150); listen() }
            VoiceError.NOT_ALLOWED -> { set("error", "Microphone is off"); show("Bibley needs the microphone to hear you. Allow it when your phone asks, or turn it on in Settings > Apps > Bibley > Permissions > Microphone.", "Try again") }
            VoiceError.NETWORK -> { set("paused", "Offline"); show("Your phone's speech recognition needs the internet right now. Connect, then try again.", "Try again") }
            VoiceError.AUDIO -> { set("error", "Microphone is busy"); show("Another app is using the microphone. Close it and try again.", "Try again") }
            VoiceError.UNAVAILABLE -> { set("error", "Can't use the mic here"); show("Speech recognition isn't available on this phone right now.", "Try again") }
        }
    }

    private fun onHeard(text: String?) {
        val t = text?.trim().orEmpty()
        val speechMs = clock() - heardAt
        if (t.isEmpty() || CallText.junk(t, speechMs)) { liveKey?.let { k -> captions.removeAll { it.key == k } }; liveKey = null; listen(); return }
        val k = liveKey ?: cap("you", t); updateCap(k, t, false); liveKey = null
        afterHeard(t)
    }

    /** bibley-call.js afterHeard(). Public for tests (the web's _heard). */
    fun afterHeard(text: String) {
        val g = gen
        busy = true
        set("thinking", "Thinking...")
        job = scope.launch {
            try {
                Safety.crisis(text)?.let { pending = null; safetyReply(text, it, g); return@launch }
                var pre = ""
                pending?.let { pend ->
                    pending = null
                    if (CallText.YES.containsMatchIn(text)) { finishTurn(text, listOf(pend), "", g, true); return@launch }
                    if (CallText.NO.containsMatchIn(text) || text.split(Regex("\\s+")).size <= 3) { reply(text, "Okay, I left it as it is.", g); return@launch }
                    pre = "Okay, I left that alone. "
                }
                CallText.FORGET.find(text)?.let { fg ->
                    val all = Regex("^(everything|all)", RegexOption.IGNORE_CASE).containsMatchIn(fg.groupValues[1])
                    finishTurn(text, listOf(JsonObject(mapOf("a" to JsonPrimitive("forget"), "what" to JsonPrimitive(if (all) "all" else "that"),
                        "about" to JsonPrimitive(fg.groupValues[2].trimEnd('.', '!', '?').trim())))), "", g, false)
                    return@launch
                }
                val (b, c, ver) = app.position()
                val appState = "The app right now: open chapter ${Books[b].displayName} $c (${ver.uppercase()})."
                val sys = CallText.SYSTEM + app.memoryBlock() + "\n\n" + CallText.actPrompt(appState)
                var hist = history.takeLast(10)
                while (hist.isNotEmpty() && sys.length + text.length + hist.sumOf { it.content.length } > 8000) hist = hist.drop(2)
                val raw = try { brain.answer(sys, hist, text) } catch (e: Exception) {
                    if (g != gen) return@launch
                    busy = false
                    if (e is CloudError && e.offline) { set("paused", "Offline"); show("You're offline. The call picks back up when you're connected.", "Try again") }
                    else { set("paused", "One moment..."); show("Bibley couldn't answer just now. Tap to try again.", "Try again") }
                    return@launch
                }
                if (g != gen) return@launch
                val (acts, rest) = CallText.parseActs(raw)
                if (acts.isEmpty()) {
                    val plain = CallText.tidy(rest)
                    if (plain.isEmpty()) { busy = false; set("paused", "One moment..."); show("Bibley didn't catch that. Say it again.", "Try again"); return@launch }
                    reply(text, pre + plain, g)
                } else finishTurn(text, acts, pre + CallText.tidy(rest), g, false)
            } finally { if (g != gen) busy = false }
        }
    }

    private suspend fun finishTurn(userText: String, acts: List<JsonObject>, extra0: String, g: Int, confirmed: Boolean) {
        set("thinking", "Working...")
        val said = mutableListOf<String>(); val after = mutableListOf<String>()
        var extra = extra0
        for (a in acts.take(4)) {
            val r = try {
                actions.run(a, confirmed, onPending = { pending = it }, onHangUp = { afterSpeak = { hangUp() } }, onForgetAll = { history.clear(); log.clear(); noSave = true })
            } catch (e: Exception) { ActResult("Sorry, that didn't work.") }
            if (g != gen) return
            if (r.say.isNotEmpty()) said += r.say
            if (r.after.isNotEmpty()) after += r.after
            if (r.stop) break
        }
        if (pending != null) { extra = ""; after.clear() }
        if (Regex("^[^.!?]*\\?$").matches(extra.trim())) extra = ""
        val spoken = listOf(said.joinToString(" "), extra, after.joinToString(" ")).filter { it.isNotBlank() }.joinToString(" ").replace(Regex("\\s+"), " ").trim().ifEmpty { "Done." }
        val hist = ("ACT " + BibleyJson.encodeToString(JsonElement.serializer(), JsonArray(acts.take(4))) + "\n" + listOf(said.joinToString(" "), extra).filter { it.isNotBlank() }.joinToString(" ")).take(900)
        reply(userText, spoken, g, hist)
    }

    private fun reply(userText: String, spoken: String, g: Int, histText: String? = null) {
        if (g != gen || !active) return
        history += Turn("user", userText); history += Turn("assistant", histText ?: spoken)
        while (history.size > 12) history.removeAt(0)
        log += Line("user", userText); log += Line("ai", spoken)
        while (log.size > 200) log.removeAt(0)
        cap("bib", spoken)
        busy = false
        speak(spoken)
    }

    /** bibley-call.js safetyTurn(): say and show the help options; the turn stays out of what later models are sent. */
    private fun safetyReply(userText: String, kind: String, g: Int) {
        if (g != gen || !active) return
        log += Line("user", userText, kind); log += Line("ai", Safety.plain(kind), kind)
        while (log.size > 200) log.removeAt(0)
        show(Safety.plain(kind))
        val spoken = Safety.speech(kind)
        cap("bib", spoken)
        busy = false
        speak(spoken)
    }

    private fun speak(text: String) {
        val vo = voiceOut
        voiceIn?.cancel()
        speaking = true
        set("speaking", "Speaking... tap to interrupt")
        val g = gen
        val done = {
            if (g == gen && speaking) {
                speaking = false
                val f = afterSpeak
                if (f != null) { afterSpeak = null; f() }
                else if (muted) set("muted", "Muted") else listen()
            }
        }
        if (vo == null) { done(); return }
        vo.speak(CallText.sentences(CallText.speakable(text)).ifEmpty { listOf(text) }) { scope.launch { done() } }
    }
}
