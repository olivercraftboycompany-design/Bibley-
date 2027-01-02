package com.bibley.feature.plans.data

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * JSON helpers with the web's `load(k, d)` rules (bibley-features.js): a value of the wrong shape counts as missing,
 * so one damaged key can't break a screen. Objects are edited in place (JsonObject keeps key order and every field),
 * so fields this code does not know survive a native write.
 */
internal val PlansJson: Json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

internal fun parseJson(raw: String?): JsonElement? =
    if (raw.isNullOrEmpty()) null else runCatching { PlansJson.parseToJsonElement(raw) }.getOrNull()

internal fun objOf(raw: String?): JsonObject = parseJson(raw) as? JsonObject ?: JsonObject(emptyMap())
internal fun arrOf(raw: String?): JsonArray =
    (parseJson(raw) as? JsonArray)?.let { a -> JsonArray(a.filter { it !is JsonNull }) } ?: JsonArray(emptyList())

internal fun JsonElement.encode(): String = PlansJson.encodeToString(JsonElement.serializer(), this)

internal fun JsonElement?.asObj(): JsonObject? = this as? JsonObject
internal fun JsonElement?.prim(): JsonPrimitive? = this as? JsonPrimitive
internal fun JsonObject.str(k: String): String? = (this[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
internal fun JsonObject.num(k: String): Double? = (this[k] as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
internal fun JsonObject.long(k: String): Long? = num(k)?.let { if (it.isNaN()) null else it.toLong() }
internal fun JsonObject.int(k: String): Int? = num(k)?.let { if (it.isNaN()) null else it.toInt() }

/** JavaScript truthiness of a JSON value (`if (done[i])`). */
internal fun JsonElement?.truthy(): Boolean = when (this) {
    null, JsonNull -> false
    is JsonPrimitive -> if (isString) content.isNotEmpty() else booleanOrNull ?: (doubleOrNull?.let { it != 0.0 && !it.isNaN() } ?: true)
    else -> true
}

/** A JS-style number: whole values are written without ".0", the way JSON.stringify writes them. */
internal fun jsNum(d: Double): JsonPrimitive =
    if (d == Math.floor(d) && !d.isInfinite() && Math.abs(d) < 9.0e15) JsonPrimitive(d.toLong()) else JsonPrimitive(d)

internal fun jsNum(n: Long): JsonPrimitive = JsonPrimitive(n)
internal fun jsNum(n: Int): JsonPrimitive = JsonPrimitive(n)

internal fun JsonPrimitive.numberOrNull(): Double? = if (isString) null else (longOrNull?.toDouble() ?: doubleOrNull)

internal inline fun JsonObject.edit(block: MutableMap<String, JsonElement>.() -> Unit): JsonObject =
    JsonObject(LinkedHashMap(this).apply(block))
