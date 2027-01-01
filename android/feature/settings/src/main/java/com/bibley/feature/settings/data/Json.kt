package com.bibley.feature.settings.data

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull

/** The web's load(k, {}) / JSON.stringify for this module (pure Kotlin, no Android). */
internal fun obj(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

internal fun arr(raw: String?): JsonArray? = runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonArray }.getOrNull()

internal fun JsonElement.text(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)

internal fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun JsonObject.num(k: String): Double? = (this[k] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
internal fun JsonObject.bool(k: String): Boolean? = (this[k] as? JsonPrimitive)?.takeIf { !it.isString }?.booleanOrNull
internal fun JsonObject.o(k: String): JsonObject? = this[k] as? JsonObject
internal fun JsonObject.strings(k: String): List<String>? = (this[k] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }

/** JS truthiness of a JSON value (for mode options that may be true/false/"med"/25). */
internal fun JsonElement?.truthy(): Boolean = when (val p = this) {
    null, JsonNull -> false
    is JsonPrimitive -> if (p.isString) p.content.isNotEmpty() else (p.booleanOrNull ?: ((p.doubleOrNull ?: 0.0) != 0.0))
    else -> true
}

internal fun jsonOf(v: Any?): JsonElement = when (v) {
    null -> JsonNull
    is JsonElement -> v
    is Boolean -> JsonPrimitive(v)
    is Int -> JsonPrimitive(v)
    is Long -> JsonPrimitive(v)
    is Double -> JsonPrimitive(v)
    is String -> JsonPrimitive(v)
    is Map<*, *> -> JsonObject(v.entries.associate { (k, x) -> k.toString() to jsonOf(x) })
    is List<*> -> JsonArray(v.map(::jsonOf))
    else -> error("unsupported JSON value: $v")
}

/** A whole number as the web writes it (JSON numbers without ".0" when whole). */
internal fun numJson(d: Double): JsonPrimitive = if (d == Math.floor(d) && Math.abs(d) < 1e15) JsonPrimitive(d.toLong()) else JsonPrimitive(d)
