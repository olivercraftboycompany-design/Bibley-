package com.bibley.feature.notebook.data

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.longOrNull

// Pure Kotlin (no Android): this package can move to core:model / KMP commonMain later.
// Like the web's JSON.parse + `load(k, d)`: a value of the wrong shape counts as missing.

internal fun obj(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

internal fun arr(raw: String?): JsonArray =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonArray }.getOrNull() ?: JsonArray(emptyList())

internal fun JsonElement.enc(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)

internal fun JsonObject.str(name: String): String? = (this[name] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun JsonObject.int(name: String): Int? = (this[name] as? JsonPrimitive)?.let { it.intOrNull ?: it.doubleOrNull?.toInt() }
internal fun JsonObject.double(name: String): Double? = (this[name] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
internal fun JsonObject.long(name: String): Long? = (this[name] as? JsonPrimitive)?.let { it.longOrNull ?: it.doubleOrNull?.toLong() }

/** JavaScript truthiness for a field: `!!o[name]`. */
internal fun JsonObject.truthy(name: String): Boolean {
    val v = this[name] ?: return false
    if (v is JsonPrimitive) {
        if (v.isString) return v.content.isNotEmpty()
        v.booleanOrNull?.let { return it }
        v.doubleOrNull?.let { return it != 0.0 && !it.isNaN() }
        return false // null
    }
    return true
}

internal fun JsonObject.with(vararg pairs: Pair<String, JsonElement?>): JsonObject {
    val m = LinkedHashMap(this)
    for ((k, v) in pairs) if (v == null) m.remove(k) else m[k] = v
    return JsonObject(m)
}

internal fun p(s: String) = JsonPrimitive(s)
internal fun p(n: Number) = JsonPrimitive(n)
internal fun p(b: Boolean) = JsonPrimitive(b)
