package com.bibley.feature.ai

import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * A model on this phone for the helpers and the call when the cloud can't answer (the web's Bibley 3.0 language model):
 * the picked On-device model, else any downloaded one, else a Phone AI model. Null when none is downloaded.
 */
class LocalLlm(
    private val onDevice: OnDeviceEngine?,
    private val onDeviceConfig: OnDeviceConfig?,
    private val phone: PhoneEngine?,
) {
    private var seq = 0

    private suspend fun pick(): Triple<String, String, Boolean>? {
        val e = onDevice
        if (e != null) {
            val picked = OnDeviceCatalog.byId(onDeviceConfig?.model())?.takeIf { e.state(it.id).ready }
                ?: OnDeviceCatalog.models.firstOrNull { e.state(it.id).ready }
            if (picked != null) return Triple(picked.id, picked.name, true)
        }
        val p = phone?.takeIf { it.available() }?.readyModels().orEmpty()
        val pm = p.firstOrNull { it.recommended } ?: p.firstOrNull() ?: return null
        return Triple(pm.id, pm.name, false)
    }

    suspend fun available(): Boolean = pick() != null

    /** One whole answer; [system] goes first. Returns null when no model is downloaded. */
    suspend fun chat(messages: List<Turn>, maxTokens: Int): AiText? {
        val (id, name, od) = pick() ?: return null
        val rid = "ll${++seq}-${System.currentTimeMillis()}"
        val json = Prompts.toJson(messages).toString()
        val sb = StringBuilder()
        val end: PhoneEvent = suspendCancellableCoroutine { k ->
            val cb: (PhoneEvent) -> Unit = { ev ->
                when (ev) {
                    is PhoneEvent.Token -> sb.append(ev.text)
                    is PhoneEvent.Done, is PhoneEvent.Failed -> if (k.isActive) k.resume(ev)
                    else -> {}
                }
            }
            if (od) {
                val m = OnDeviceCatalog.byId(id)
                onDevice!!.generate(rid, id, json, "{\"maxTokens\":${minOf(maxTokens, m?.maxNew ?: maxTokens)},\"temperature\":0.3,\"nCtx\":${m?.nCtx ?: 2048}}", cb)
                k.invokeOnCancellation { onDevice.stop() }
            } else {
                phone!!.generate(rid, json, "{\"model\":\"$id\",\"maxTokens\":$maxTokens,\"temperature\":0.3}", cb)
                k.invokeOnCancellation { phone.stop() }
            }
        }
        val text = AnswerFormat.stripThink(sb.toString()).replace(Regex("</?(?:end_of_turn|start_of_turn)>"), "").trim()
        if (text.isEmpty()) throw IllegalStateException((end as? PhoneEvent.Failed)?.message ?: "$name didn't write anything")
        return AiText(text, "$name \u00b7 on this phone")
    }
}

/** The call's answers (bibley-call.js answer()): Bibley API streamed, then a model on this phone, then Bibley 3.0. */
class DefaultCallBrain(private val cloud: CloudAi, private val config: AiConfig, private val local: LocalLlm, private val b3: Bibley3?) : CallBrain {
    override suspend fun answer(system: String, history: List<Turn>, text: String): String {
        var last: Exception? = null
        if (!cloud.blocked(config)) try {
            val t = CallText.tidy(cloud.streamApi(config.engine().cloud, system, history + Turn("user", text), 300) {})
            if (t.isNotEmpty()) return t
        } catch (e: Exception) { last = e }
        try {
            local.chat(listOf(Turn("system", system)) + history + Turn("user", text), 300)?.let { return it.text }
        } catch (e: Exception) { if (last == null) last = e }
        b3?.let { b -> runCatching { b.answer(text, "call", history.map { it.role to it.content }, null) }.getOrNull()?.takeIf { !it.needsWeb && it.text.isNotBlank() }
            ?.let { return it.text.replace(Bibley3.LITE_NOTE, "").replace("**", "").replace(Regex("[\u2067\u2069]"), "").trim() } }
        throw last ?: IllegalStateException("ai_failed")
    }
}
