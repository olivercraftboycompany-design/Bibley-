package com.bibley.feature.ai

import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

class SafetyRulesTest {
    @Test fun generatedRulesMatchTheWebFile() {
        val src = java.io.File("../../../bibley-safety.js").readText().replace("\r\n", "\n")
        val core = src.substring(src.indexOf("/* BIBLEY-SAFETY-CORE BEGIN"), src.indexOf("/* BIBLEY-SAFETY-CORE END */"))
        val sha = java.security.MessageDigest.getInstance("SHA-256").digest(core.toByteArray()).joinToString("") { "%02x".format(it) }
        assertEquals("bibley-safety.js changed: run node android/tools/gen-safety.mjs", sha, SafetyRules.SOURCE_SHA256)
    }

    @Test fun checkAgreesWithTheWebCases() {
        val cases = BibleyJson.parseToJsonElement(java.io.File("../../../tests/safety-cases.json").readText()) as JsonObject
        cases["crisis"]!!.jsonArray.forEach {
            val t = (it as JsonArray)[0].jsonPrimitive.content
            assertEquals(t, SafetyHit("crisis", it[1].jsonPrimitive.content), Safety.check(t))
        }
        cases["safe"]!!.jsonArray.map { it.jsonPrimitive.content }.forEach { assertEquals(it, null, Safety.crisis(it)) }
        cases["topic"]!!.jsonArray.map { it.jsonPrimitive.content }.forEach { assertEquals(it, "topic", Safety.check(it)?.level) }
    }
}
