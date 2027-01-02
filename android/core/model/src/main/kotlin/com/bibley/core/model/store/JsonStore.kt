package com.bibley.core.model.store

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** Shared JSON settings: lenient like JSON.parse, and nothing is dropped (we keep JsonObjects, not DTOs). */
val BibleyJson: Json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

internal fun parseObject(raw: String?): JsonObject =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonObject }.getOrNull() ?: JsonObject(emptyMap())

internal fun parseArray(raw: String?): JsonArray =
    runCatching { BibleyJson.parseToJsonElement(raw ?: "") as? JsonArray }.getOrNull() ?: JsonArray(emptyList())

internal fun JsonElement.text(): String = BibleyJson.encodeToString(JsonElement.serializer(), this)
