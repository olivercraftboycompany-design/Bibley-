package com.bibley.core.model.store

import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/** Reapply a native delta to the actual WebView value, never a potentially stale snapshot. */
object PendingMerge {
    data class Write(val value: String?)

    /** Null result means a conflict we cannot combine safely. Keep that key pending rather than overwrite it. */
    fun plan(key: String, baselineKnown: Boolean, baseline: String?, native: String?, web: String?): Write? {
        if (native == web) return Write(web)
        if (baselineKnown && web == baseline) return Write(native)
        if (baselineKnown && native == baseline) return Write(web)
        // Single records with coupled fields and control/identity records aren't mergeable field by field.
        if (key in atomic || native == null || web == null) return null
        val original = baseline?.let { parse(it) ?: return null }
        val local = parse(native) ?: return null
        val page = parse(web) ?: return null
        val merged = try { combine(original, local, page, baselineKnown, root = true) } catch (_: Conflict) { return null }
        return Write(merged?.text())
    }

    private class Conflict : Exception()

    private val atomic = setOf(WebKeys.ACCOUNT, WebKeys.LAST_POSITION, "bibley_sync_meta_v1")
    private fun parse(s: String) = runCatching { BibleyJson.parseToJsonElement(s) }.getOrNull()

    private fun combine(base: JsonElement?, native: JsonElement?, web: JsonElement?, known: Boolean, root: Boolean = false): JsonElement? {
        if (native == web || known && web == base) return native
        if (known && native == base) return web
        if (!known && native == null) return web
        if (!known && web == null) return native
        if (native is JsonObject && web is JsonObject && (base == null || base is JsonObject)) {
            return JsonObject(combineEntries(base as? JsonObject, native, web, known))
        }
        if (native is JsonArray && web is JsonArray && (base == null || base is JsonArray)) {
            val a = indexed(native)
            val b = indexed(web)
            val ancestor = (base as? JsonArray)?.let(::indexed)
            if (a != null && b != null && (base == null || ancestor != null)) {
                return JsonArray(combineEntries(ancestor, a, b, known).values.toList())
            }
        }
        // A matching field changed on both sides. Prefer an explicit native change inside a collection;
        // never erase the page's new value on an ambiguous deletion, or replace a whole unmergeable key.
        if (root || native is JsonArray || web is JsonArray || native is JsonObject || web is JsonObject) {
            // Keep a remotely changed record on a conflicting deletion rather than erase it.
            if (!root && native == null) return web
            throw Conflict()
        }
        return native ?: web
    }

    private fun combineEntries(
        base: Map<String, JsonElement>?, native: Map<String, JsonElement>, web: Map<String, JsonElement>, known: Boolean,
    ): Map<String, JsonElement> = buildMap {
        for (id in web.keys + native.keys) combine(base?.get(id), native[id], web[id], known)?.let { put(id, it) }
    }

    private fun indexed(a: JsonArray): Map<String, JsonElement>? {
        val result = linkedMapOf<String, JsonElement>()
        for (item in a) {
            val o = item as? JsonObject ?: return null
            val identity = when {
                o["id"] is JsonPrimitive -> "id:${o["id"]}"
                o["key"] is JsonPrimitive -> "key:${o["key"]}"
                o["bookIdx"] is JsonPrimitive && o["chapter"] is JsonPrimitive -> "verse:${o["bookIdx"]}/${o["chapter"]}/${o["verseNum"]}"
                else -> return null
            }
            if (result.put(identity, item) != null) return null
        }
        return result
    }
}
