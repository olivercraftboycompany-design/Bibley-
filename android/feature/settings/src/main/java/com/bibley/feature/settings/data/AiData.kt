package com.bibley.feature.settings.data

import com.bibley.core.model.store.KvStore
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** bibley-memory.js: {lines, updated, seen} in bibley_memory_v1, the switch in bibley_memory_prefs_v1 {on, at}. */
internal class MemoryRepository(private val kv: KvStore, private val clock: () -> Long = System::currentTimeMillis) {
    companion object {
        const val K = "bibley_memory_v1"
        const val KP = "bibley_memory_prefs_v1"
        private const val MAX_LINES = 15
        private const val MAX_LINE = 140

        /** clean(lines): bullets, bold and blanks removed, long lines cut at a word, no duplicates, at most 15. */
        fun clean(lines: List<String>): List<String> {
            val out = ArrayList<String>()
            for (l0 in lines) {
                var l = l0.replace(Regex("^\\s*(?:[-*\u2022]|\\d+[.)])\\s*"), "").replace("**", "").replace(Regex("\\s+"), " ").trim()
                if (l.isEmpty() || Regex("^(none|n/a|no facts?|nothing)\\.?$", RegexOption.IGNORE_CASE).matches(l) ||
                    Regex("^(memory|facts|updated memory)\\s*:?$", RegexOption.IGNORE_CASE).matches(l)) continue
                if (l.length > MAX_LINE) l = l.substring(0, MAX_LINE - 1).replace(Regex("\\s+\\S*$"), "") + "\u2026"
                if (l !in out) out += l
            }
            return out.take(MAX_LINES)
        }
    }

    fun lines(raw: String?): List<String> = obj(raw).strings("lines") ?: emptyList()

    /** enabled(): the saved choice, otherwise on while signed in. */
    fun enabled(prefsRaw: String?, signedIn: Boolean): Boolean = obj(prefsRaw).bool("on") ?: signedIn

    suspend fun setEnabled(on: Boolean) = kv.put(KP, JsonObject(mapOf("on" to JsonPrimitive(on), "at" to JsonPrimitive(clock()))).text())

    /** set(text): one fact per line. Other fields (seen…) survive. */
    suspend fun set(text: String): List<String> {
        val m = obj(kv.get(K)).toMutableMap()
        val l = clean(text.split(Regex("\n+")))
        m["lines"] = JsonArray(l.map { JsonPrimitive(it) }); m["updated"] = JsonPrimitive(clock())
        if (m["seen"] !is JsonObject) m["seen"] = JsonObject(emptyMap())
        kv.put(K, JsonObject(m).text())
        return l
    }
    suspend fun remove(index: Int) { val cur = lines(kv.get(K)).toMutableList(); if (index in cur.indices) { cur.removeAt(index); set(cur.joinToString("\n")) } }
    suspend fun clear() = set("")
}

/**
 * bibley-local-ai.js getConfig/setConfig on bibley_ai_engine_v1. The Android app is a phone or tablet, so on-device
 * (local) mode is off there (NO_LOCAL) and the page offers the cloud choices, like the web on a phone.
 */
internal object AiEngine {
    const val KEY = "bibley_ai_engine_v1"
    val API_NAMES = linkedMapOf("groq" to "Bibley Pro", "gemini" to "Bibley Flash", "qwen" to "Bibley Plus")
    fun cloudName(c: String) = API_NAMES[c] ?: API_NAMES["groq"]!!
    fun backupName(c: String) = if (c == "groq") API_NAMES["gemini"]!! else API_NAMES["groq"]!!
    fun bcName(id: String) = when (id) { "bc3" -> "Bibley Cloud 3.0"; "bcl" -> "Bibley Xeon"; else -> "Bibley Cloud 4.0" }

    data class Config(val mode: String, val cloud: String, val backend: String, val tier: String, val bc: String)

    /** getConfig() with NO_LOCAL = true. */
    fun config(raw: String?): Config {
        val c = obj(raw)
        return Config("cloud", c.str("cloud").takeIf { it == "gemini" || it == "qwen" } ?: "groq",
            c.str("backend").takeIf { it == "webgpu" || it == "cpu" } ?: "auto",
            c.str("tier").takeIf { it == "bcloud" || it == "api" } ?: "auto", c.str("bc").takeIf { it == "bc3" || it == "bcl" } ?: "bc4")
    }

    /** BibleyCloudAI.status(): signedout / tab (old server) / offline / ok (the daily pause is only known to the page). */
    fun bcStatus(account: JsonObject, online: Boolean): String {
        val user = account["user"] as? JsonObject
        if (account.str("token").isNullOrEmpty() || user == null) return "signedout"
        if (account.str("srv") != "cf") return "tab"
        return if (online) "ok" else "offline"
    }

    /** cloudTier(cfg) */
    fun cloudTier(cfg: Config, available: Boolean): String = when (cfg.tier) { "api" -> "api"; else -> if (available) "bcloud" else "api" }

    /** setConfig(p): Object.assign(raw, getConfig(), p); localPicked follows an explicit mode. Unknown fields survive. */
    suspend fun set(kv: KvStore, p: Map<String, String>) {
        val raw = obj(kv.get(KEY))
        val cur = config(kv.get(KEY))
        val m = raw.toMutableMap()
        mapOf("mode" to cur.mode, "cloud" to cur.cloud, "backend" to cur.backend, "tier" to cur.tier, "bc" to cur.bc).forEach { (k, v) -> m[k] = JsonPrimitive(v) }
        p.forEach { (k, v) -> m[k] = JsonPrimitive(v) }
        p["mode"]?.let { m["localPicked"] = JsonPrimitive(it == "local") }
        kv.put(KEY, JsonObject(m).text())
    }
}

/**
 * Chat history lives in the web's IndexedDB (bibley-app.js bible_reader_db: conversations + messages). Native screens
 * ask the page for it: a script writes its answer to [KEY] (a short-lived key, mirrored but never synced: it doesn't
 * start with bibley_), the mirror brings it here, and it's removed once read.
 */
internal object ChatQueries {
    const val KEY = "bible-native-settings-q"

    /** [id] is the conversation id as a JSON literal (string or number), passed back to the page as is. */
    data class Row(val id: String, val title: String, val kind: String, val updatedAt: Long, val snip: String)
    data class Msg(val mine: Boolean, val text: String)
    data class View(val title: String, val kind: String, val createdAt: Long, val summary: String, val msgs: List<Msg>)

    private fun q(s: String) = "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"
    /** A JSON literal is valid JS; anything else is quoted as a string. */
    private fun lit(id: String) = if (Regex("^(\"([^\"\\\\]|\\\\.)*\"|-?\\d+(\\.\\d+)?)$").matches(id)) id else q(id)
    private fun wrap(n: String, body: String) = "(function(){var K='$KEY',N=${q(n)},D=window.BibleyCore&&window.BibleyCore.chatDB;" +
        "function put(o){o.n=N;try{localStorage.setItem(K,JSON.stringify(o))}catch(e){}}" +
        "if(!D){put({err:'none'});return true}try{$body}catch(e){put({err:String(e)})}return true})()"

    fun listJs(n: String) = wrap(n, "D.listConversations().then(async function(all){var rows=[];for(var i=0;i<all.length;i++){var c=all[i];" +
        "var m=await D.getMessages(c.id);if(!m.length)continue;var l=m[m.length-1];" +
        "rows.push({id:c.id,title:c.title||'Chat',kind:c.kind||'chat',updatedAt:c.updatedAt||0," +
        "snip:String(l.text||'').replace(/<[^>]+>/g,' ').replace(/\\s+/g,' ').trim().slice(0,70)})}put({rows:rows})})" +
        ".catch(function(e){put({err:String(e)})});")

    fun viewJs(n: String, id: String) = wrap(n, "Promise.all([D.getConversation(${lit(id)}),D.getMessages(${lit(id)})]).then(function(r){var c=r[0];" +
        "if(!c){put({err:'gone'});return}put({title:c.title||'Chat',kind:c.kind||'chat',createdAt:c.createdAt||0,summary:c.summary||''," +
        "msgs:r[1].map(function(m){var t=String(m.text||'');return{me:m.role==='user',t:m.role==='user'?t.trim():" +
        "t.replace(/<br\\s*\\/?>/gi,'\\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<')" +
        ".replace(/&gt;/g,'>').replace(/&quot;/g,'\"').replace(/&#39;/g,\"'\").trim()}})})}).catch(function(e){put({err:String(e)})});")

    fun deleteJs(n: String, id: String) = wrap(n, "D.deleteConversation(${lit(id)}).then(function(){return window.BibleyCore.resetChats&&window.BibleyCore.resetChats()})" +
        ".then(function(){put({ok:true})}).catch(function(e){put({err:String(e)})});")

    /** The answer to query [n], or null when [raw] is someone else's (or nothing yet). */
    fun answer(raw: String?, n: String): JsonObject? = obj(raw).takeIf { it.str("n") == n }

    fun rows(a: JsonObject): List<Row>? = if (a.str("err") != null) null else (a["rows"] as? JsonArray ?: JsonArray(emptyList())).mapNotNull { e ->
        val o = e as? JsonObject ?: return@mapNotNull null
        val id = (o["id"] as? JsonPrimitive)?.text() ?: return@mapNotNull null
        Row(id, o.str("title") ?: "Chat", o.str("kind") ?: "chat", o.num("updatedAt")?.toLong() ?: 0, o.str("snip").orEmpty())
    }

    fun view(a: JsonObject): View? = if (a.str("err") != null) null else View(a.str("title") ?: "Chat", a.str("kind") ?: "chat",
        a.num("createdAt")?.toLong() ?: 0, a.str("summary").orEmpty(),
        (a["msgs"] as? JsonArray ?: JsonArray(emptyList())).mapNotNull { e -> (e as? JsonObject)?.let { Msg(it.bool("me") == true, it.str("t").orEmpty()) } })
}
