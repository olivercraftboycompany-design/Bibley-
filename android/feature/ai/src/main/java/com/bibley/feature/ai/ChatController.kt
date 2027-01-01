package com.bibley.feature.ai

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.DateFormat
import java.util.Date

/** What a message's button does (Try again, open the Phone AI models, ask in the web chat). */
sealed interface MsgAction {
    val label: String
    data class Retry(val q: String) : MsgAction { override val label = "Try again" }
    data object PhoneModels : MsgAction { override val label = "Phone AI models" }
    data class AskWeb(val q: String) : MsgAction { override val label = "Ask in the web chat" }
    data object OnDeviceModels : MsgAction { override val label = "On-device models" }
}

/** One message on screen. [saved] = in the chat history (error notes are not, like the web's addMsg(..., false)). */
data class UiMessage(val key: Long, val role: String, val content: Rendered, val actions: List<MsgAction> = emptyList(), val saved: Boolean = true)

/** What the screen asks of the outside world (reader, web chat, Phone AI manager). */
interface ChatEffects {
    fun openRef(ref: VerseRef)
    /** On-device (in-browser) answers and Bibley 3.0 stay in the web chat this round: asks [q] there in [convoId]. */
    fun askOnWeb(q: String, convoId: String?)
    fun openPhoneManager()
    fun openWebModels()
    /** The native On-device model manager (round 2); defaults to the old web one. */
    fun openOnDeviceModels() { openWebModels() }
}

/**
 * The Study Assistant chat: conversations (the web's ChatDB), the Cloud / On-device / Phone switch (the web's
 * bibley_gemma_v1), and each answer streamed in as it is written. Mirrors runChatQuestion() in bibley-app.js.
 */
class ChatController(
    private val scope: CoroutineScope,
    store: ChatStore,
    private val config: AiConfig,
    private val cloud: CloudAi,
    private val phone: PhoneEngine?,
    private val reading: suspend () -> ReadingContext,
    var effects: ChatEffects,
    private val clock: () -> Long = System::currentTimeMillis,
    /** The native engine for the On-device models (null: not on this device). */
    private val onDevice: OnDeviceEngine? = null,
    private val onDeviceConfig: OnDeviceConfig? = null,
    /** Bibley 3.0's look-ups, used by On-device when no model is downloaded. */
    private val bibley3: Bibley3? = null,
    /** KJV text of the verses a question names, for the small models (reference, text). */
    private val namedVerses: suspend (String) -> List<Pair<String, String>> = { emptyList() },
) {
    var conversations by mutableStateOf<List<Conversation>>(emptyList()); private set
    var activeId by mutableStateOf<String?>(null); private set
    val messages = mutableStateListOf<UiMessage>()
    /** The answer being written right now (null when none), and the status line before its first words. */
    var live by mutableStateOf<String?>(null); private set
    var status by mutableStateOf<String?>(null); private set
    var busy by mutableStateOf(false); private set
    var mode by mutableStateOf(ChatMode.CLOUD); private set
    var badge by mutableStateOf(""); private set
    var ready by mutableStateOf(false); private set
    var loadError by mutableStateOf<String?>(null); private set
    val phoneAvailable: Boolean get() = phone?.available() == true

    private var store: ChatStore = store
    private var keySeq = 0L
    private var job: Job? = null
    private var phoneStop: (() -> Unit)? = null
    /** The On-device model the chat answers with: the picked one when downloaded, else any downloaded one. */
    suspend fun onDeviceModel(): OnDeviceModel? {
        val e = onDevice ?: return null
        val picked = OnDeviceCatalog.byId(onDeviceConfig?.model())
        if (picked != null && e.state(picked.id).ready) return picked
        return OnDeviceCatalog.models.firstOrNull { e.state(it.id).ready }
    }
    private var stopped = false

    fun start() = scope.launch {
        mode = config.mode(phoneAvailable)
        refreshBadge()
        try {
            var list = store.list()
            if (list.isEmpty()) list = listOf(store.create(ChatStore.DEFAULT_TITLE))
            conversations = list
            open(list.first().id)
            loadError = null
        } catch (e: Exception) {
            // The page isn't there (yet): keep the chat usable for this visit, without saving it.
            loadError = "Your saved conversations couldn't be opened just now, so this chat won't be saved."
            store = MemoryChatStore(clock)
            val c = store.create(ChatStore.DEFAULT_TITLE)
            conversations = listOf(c); open(c.id)
        }
        ready = true
    }

    private suspend fun open(id: String) {
        activeId = id
        messages.clear()
        store.messages(id).forEach { messages += render(it) }
    }

    private fun render(m: StoredMessage) = UiMessage(++keySeq, if (m.role == "user") "user" else "ai",
        if (m.role == "user") HtmlView.user(m.text) else HtmlView.parse(m.text, m.sources))

    fun switchTo(id: String) = history { if (!busy && id != activeId) open(id) }

    /** A chat-history action: a failing store shows a line on screen instead of closing the app. */
    private fun history(block: suspend () -> Unit) = scope.launch {
        try { block(); if (loadError == HISTORY_ERROR) loadError = null }
        catch (e: kotlinx.coroutines.CancellationException) { throw e }
        catch (e: Exception) { loadError = HISTORY_ERROR }
    }

    fun newChat() = history {
        if (busy) return@history
        val c = store.create(ChatStore.NEW_TITLE)
        conversations = store.list()
        open(c.id)
    }

    fun rename(id: String, title: String) = history {
        val t = title.trim().ifEmpty { return@history }
        store.rename(id, t); conversations = store.list()
    }

    /** As the web: deleting the last conversation leaves a fresh "Study Chat". */
    fun delete(id: String) = history {
        if (busy) return@history
        store.delete(id)
        var list = store.list()
        if (list.isEmpty()) list = listOf(store.create(ChatStore.DEFAULT_TITLE))
        conversations = list
        if (id == activeId) open(list.first().id)
    }

    fun setMode(m: ChatMode) = scope.launch {
        if (m == ChatMode.PHONE && !phoneAvailable) return@launch
        mode = m
        config.setMode(m)
        refreshBadge()
        if (m == ChatMode.PHONE && phone?.readyModels().isNullOrEmpty()) effects.openPhoneManager()
    }

    suspend fun refreshBadge() {
        badge = when (mode) {
            ChatMode.PHONE -> (phone?.readyModels()?.let { r -> (r.firstOrNull { it.recommended } ?: r.firstOrNull())?.name } ?: "Phone AI") + " \u2014 on this phone"
            ChatMode.ON_DEVICE -> (onDeviceModel()?.name ?: Bibley3.NAME) + " \u2014 on this phone"
            ChatMode.CLOUD -> if (config.tier() == CloudTier.BIBLEY_CLOUD) config.engine().bcName + " \u2014 Bibley's server"
                else config.engine().apiName + " \u2014 Bibley API"
        }
    }

    /** A tapped reference in an answer. */
    fun openRefFromChat(ref: VerseRef) = effects.openRef(ref)


    fun stop() {
        stopped = true
        // The phone engine finishes with what it has written (or gives up a model still loading); a cloud stream is
        // cancelled and its words so far kept.
        phoneStop?.let { it(); return }
        job?.cancel()
    }

    /** Returns when the answer being written (if any) is saved. */
    suspend fun awaitIdle() { job?.join() }

    fun act(a: MsgAction, key: Long) {
        when (a) {
            is MsgAction.Retry -> { messages.removeAll { it.key == key }; ask(a.q, retry = true) }
            MsgAction.PhoneModels -> effects.openPhoneManager()
            MsgAction.OnDeviceModels -> effects.openOnDeviceModels()
            is MsgAction.AskWeb -> { messages.removeAll { it.key == key }; effects.askOnWeb(a.q, activeId) }
        }
    }

    /** The send button. */
    fun send(text: String) { if (!busy && text.isNotBlank()) ask(text.trim(), retry = false) }

    private fun ask(q: String, retry: Boolean) {
        val convo = activeId ?: return
        // Safety first, before any mode, command or model: a crisis or abuse message only ever gets the help card.
        val safety = Safety.check(q)
        if (safety?.level == "crisis") { showHelp(convo, q, safety.kind, retry); return }
        val topic = if (safety != null) Safety.TOPIC_NOTE else ""
        if (mode == ChatMode.ON_DEVICE && onDevice == null && bibley3 == null) { effects.askOnWeb(q, convo); return }
        busy = true; stopped = false
        job = scope.launch {
            try {
                if (!retry) addSaved(convo, "user", q)
                Refs.navTarget(q)?.let { nav ->
                    val name = nav.label.substringBefore(":") + if (nav.from > 0) ":${nav.from}" else ""
                    addSaved(convo, "ai", "Opened ${AnswerFormat.esc(name)}.")
                    effects.openRef(nav)
                    return@launch
                }
                // Earlier crisis turns and their help cards are never sent on to a model (bibley-app.js aiHist()).
                val stored = try { store.messages(convo) }
                    catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { loadError = HISTORY_ERROR; emptyList() }
                val history = stored.let { if (it.lastOrNull()?.role == "user") it.dropLast(1) else it }
                    .filterNot { Safety.isSafetyTurn(it.role, it.text) }
                when (mode) {
                    ChatMode.PHONE -> askPhone(convo, q, history, topic)
                    ChatMode.ON_DEVICE -> askOnDevice(convo, q, history, topic)
                    else -> askCloud(convo, q, history, topic)
                }
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) { note("Bibley couldn't answer that just now (${e.message}).", MsgAction.Retry(q)) }
            finally {
                live = null; status = null; busy = false; job = null; phoneStop = null
            }
        }
    }

    private fun showHelp(convo: String, q: String, kind: String, retry: Boolean) {
        busy = true
        job = scope.launch {
            try {
                if (!retry) addSaved(convo, "user", q)
                addSaved(convo, "ai", Safety.cardHtml(kind))
            } finally { busy = false; job = null }
        }
    }

    /** On screen first, saved second: a history error must never lose an answer or keep the help card from showing. */
    private suspend fun addSaved(convo: String, role: String, text: String, sources: List<Source> = emptyList()) {
        if (activeId == convo) messages += UiMessage(++keySeq, role, if (role == "user") HtmlView.user(text) else HtmlView.parse(text, sources))
        try {
            store.add(convo, role, text, sources)
            if (role == "user") autoTitle(convo, text)
        } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) { loadError = HISTORY_ERROR }
    }

    /** bibley-app.js addMsg: the first question names a "New conversation" / "Study Chat". */
    private suspend fun autoTitle(convo: String, text: String) {
        val c = conversations.firstOrNull { it.id == convo } ?: return
        if (c.title != ChatStore.NEW_TITLE && c.title != ChatStore.DEFAULT_TITLE) return
        if (messages.count { it.role == "user" } != 1) return
        val t = text.replace(Regex("\\s+"), " ").take(42).trim().ifEmpty { return }
        store.rename(convo, t); conversations = store.list()
    }

    private fun note(text: String, vararg actions: MsgAction) {
        messages += UiMessage(++keySeq, "ai", HtmlView.parse(AnswerFormat.toHtml(text)), actions.toList(), saved = false)
    }

    private fun thinkingTicker(): Job = scope.launch {
        val t0 = clock(); status = "Thinking"
        while (true) { delay(1000); val s = ((clock() - t0) / 1000).toInt(); if (live == null && s >= 6) status = "Thinking (${s}s)" }
    }

    private suspend fun askCloud(convo: String, q: String, history: List<StoredMessage>, topic: String) {
        val r = reading(); val depth = config.depth(); val eng = config.engine()
        val tick = thinkingTicker()
        var extra = ""
        try {
            // Bibley Cloud refuses a blocked account itself; Bibley API can't, so ask first.
            if (config.cloudBlockedRemembered() || (config.tier() == CloudTier.BIBLEY_API && cloud.blocked(config))) {
                tick.cancel(); askBlocked(convo, q, history, topic); return
            }
            val token = config.cloudToken()
            if (config.tier() == CloudTier.BIBLEY_CLOUD && token != null) {
                try {
                    val rep = cloud.askCloud(token, eng.bc, Prompts.cloudContext(r, depth), Prompts.cloudMessages(history, q))
                    tick.cancel()
                    // The server runs the same safety check; when it answers with help options, show the card.
                    rep.safety?.let { addSaved(convo, "ai", Safety.cardHtml(it)); return }
                    addSaved(convo, "ai", topic + AnswerFormat.toHtml(AnswerFormat.displayText(rep.text)) + AnswerFormat.note(rep.note) + AnswerFormat.chips(rep.suggest))
                    return
                } catch (e: CloudError) {
                    if (e.fallbackLocal) {
                        config.pauseCloud(e.resetAt, e.code)
                        if (e.code == "blocked") { tick.cancel(); refreshBadge(); askBlocked(convo, q, history, topic); return }
                        extra = CloudAi.capNote(e, resetText(e.resetAt)) + " ${eng.apiName} answered instead."
                        refreshBadge()
                    } else if (!e.offline) extra = "Bibley Cloud couldn't answer just now, so ${eng.apiName} answered."
                    else throw e
                }
            }
            val text = cloud.streamApi(eng.cloud, Prompts.apiSystem(r, depth), Prompts.cloudMessages(history, q, 12)) { t ->
                live = AnswerFormat.displayText(t)
            }
            tick.cancel()
            val shown = AnswerFormat.displayText(text)
            addSaved(convo, "ai", topic + AnswerFormat.toHtml(shown) + AnswerFormat.note("${eng.apiName} \u00b7 Bibley API") +
                (if (extra.isNotEmpty()) AnswerFormat.note(extra) else "") + (if (stopped) AnswerFormat.note("Stopped.") else ""))
        } catch (e: kotlinx.coroutines.CancellationException) {
            tick.cancel()
            val partial = live
            if (stopped && !partial.isNullOrBlank()) scope.launch { addSaved(convo, "ai", topic + AnswerFormat.toHtml(partial) + AnswerFormat.note("Stopped.")) }
            throw e
        } catch (e: CloudError) {
            tick.cancel()
            if (e.offline) note("You're offline, so Bibley's cloud AI can't answer right now. Bibley 3.0 in the web chat can answer on this phone.", MsgAction.Retry(q), MsgAction.AskWeb(q))
            else note("Bibley couldn't answer that just now (${e.message}).", MsgAction.Retry(q), MsgAction.AskWeb(q))
        } finally { tick.cancel() }
    }

    private suspend fun askPhone(convo: String, q: String, history: List<StoredMessage>, topic: String) {
        val ph = phone ?: return note("Phone AI is only in the Bibley Android app.")
        val ready = ph.readyModels()
        if (ready.isEmpty()) {
            effects.openPhoneManager()
            note("Download a Phone AI model first. It runs Bibley's biggest models right on this phone.", MsgAction.PhoneModels, MsgAction.Retry(q))
            return
        }
        val pm = ready.firstOrNull { it.recommended } ?: ready.first()
        config.markPrivate(convo)
        val verses = runCatching { namedVerses(q) }.getOrDefault(emptyList())
        val msgs = Prompts.phoneMessages(q, history, reading(), config.depth(), verses)
        val rid = "bq${++keySeq}-${clock()}"
        status = "Starting ${pm.name} on this phone\u2026"
        val text = StringBuilder()
        val done = CompletableDeferred<PhoneEvent>()
        val gate = LoadGate(done) { ph.stop() }
        phoneStop = gate::stop
        ph.generate(rid, Prompts.toJson(msgs).toString(), "{\"model\":\"${pm.id}\",\"maxTokens\":768,\"temperature\":0.3}") { ev ->
            if (gate.pass(ev)) when (ev) {
                is PhoneEvent.Loading -> status = "Loading ${pm.name}\u2026"
                is PhoneEvent.Token -> { text.append(ev.text); live = AnswerFormat.stripThink(text.toString()) }
                is PhoneEvent.Done, is PhoneEvent.Failed -> done.complete(ev)
            }
        }
        val end = try { done.await() } catch (e: kotlinx.coroutines.CancellationException) { ph.stop(); throw e }
        val answer = AnswerFormat.stripThink(text.toString()).trim()
        if (stopped && answer.isEmpty()) { addSaved(convo, "ai", "(stopped)" + AnswerFormat.note("Stopped.")); return }
        if (end is PhoneEvent.Failed && answer.isEmpty()) {
            note("${pm.name} couldn't answer on this phone (${end.message.take(160)}).", MsgAction.Retry(q), MsgAction.PhoneModels)
            return
        }
        val engine = (end as? PhoneEvent.Done)?.let { d ->
            "${pm.name} \u00b7 on this phone (" + when (d.backend) { "npu" -> "NPU"; "gpu" -> "graphics chip"; else -> "CPU" } + ")" +
                (if (d.tokensPerSec > 0) " \u00b7 " + String.format(java.util.Locale.US, "%.1f", d.tokensPerSec) + " tokens/s" else "") +
                " \u00b7 nothing was sent to a server"
        } ?: "${pm.name} \u00b7 on this phone \u00b7 nothing was sent to a server"
        addSaved(convo, "ai", topic + AnswerFormat.toHtml(answer.ifEmpty { "(stopped)" }) + (if (stopped) AnswerFormat.note("Stopped.") else "") + AnswerFormat.note(engine))
    }

    /** bibley-gemma.js ask(): the picked On-device model, natively; with none downloaded, Bibley 3.0's look-ups. */
    /** Cloud AI is off for this account: Bibley on this phone answers, as on the web. */
    private suspend fun askBlocked(convo: String, q: String, history: List<StoredMessage>, topic: String) =
        askOnDevice(convo, q, history, topic, CloudAi.capNote(CloudError("blocked", "blocked"), ""))

    private suspend fun askOnDevice(convo: String, q: String, history: List<StoredMessage>, topic: String, cloudOff: String = "") {
        val offNote = if (cloudOff.isEmpty()) "" else AnswerFormat.note(cloudOff)
        val m = onDeviceModel()
        val e = onDevice
        if (m == null || e == null) {
            val b3 = bibley3
            val web = if (cloudOff.isEmpty()) arrayOf<MsgAction>(MsgAction.AskWeb(q)) else emptyArray()
            if (b3 == null) { note("$cloudOff Download an On-device model first.".trim(), MsgAction.OnDeviceModels, *web); return }
            config.markPrivate(convo)
            status = "Looking it up on this phone\u2026"
            val hist = history.map { it.role to AnswerFormat.displayText(it.text).replace(Regex("<[^>]+>"), " ") }
            val a = try { b3.answer(q, convo, hist, reading().chapterRef) } catch (x: kotlinx.coroutines.CancellationException) { throw x } catch (x: Exception) { Bibley3Answer("", needsWeb = true) }
            if (a.needsWeb) {
                note("$cloudOff ${Bibley3.NAME} on this phone answers with verse and word look-ups. This question needs its full language model: download an On-device model".trim() +
                    (if (cloudOff.isEmpty()) ", or ask it in the web chat." else "."), MsgAction.OnDeviceModels, *web)
                return
            }
            val sources = a.refs.take(3).map { Source(it.nice, it.text) }
            addSaved(convo, "ai", topic + AnswerFormat.toHtml(a.text) + AnswerFormat.note("${Bibley3.NAME} \u00b7 on this phone \u00b7 " + a.source.ifEmpty { "look-ups" } + " \u00b7 nothing was sent to a server") + offNote + AnswerFormat.chips(a.suggest), sources)
            // A question only a language model answers fully: the same ways on as the web (an On-device model, or the web chat's full Bibley 3.0).
            if (a.lite && a.text.contains(Bibley3.LITE_NOTE)) note("$cloudOff For a full answer in ${Bibley3.NAME}'s own words, download an On-device model".trim() +
                (if (cloudOff.isEmpty()) " or ask it in the web chat." else "."), MsgAction.OnDeviceModels, *web)
            return
        }
        config.markPrivate(convo)
        val turns = history.map(Prompts::turn).filter { it.content.isNotBlank() }
        val verses = runCatching { namedVerses(q) }.getOrDefault(emptyList())
        val depth = config.depth(); val r = reading()
        var text = ""
        var end: PhoneEvent? = null
        for (attempt in 0..1) {
            if (attempt == 1 && (text.isNotBlank() || stopped)) break
            val msgs = OnDeviceCatalog.buildMessages(q, turns, r, verses, m, depth, retry = attempt > 0)
            val rid = "od${++keySeq}-${clock()}"
            status = "Starting ${m.name} on this phone\u2026"
            val sb = StringBuilder()
            val done = CompletableDeferred<PhoneEvent>()
            val gate = LoadGate(done) { e.stop() }
            phoneStop = gate::stop
            e.generate(rid, m.id, Prompts.toJson(msgs).toString(),
                "{\"maxTokens\":${m.maxNew},\"temperature\":0.3,\"topK\":40,\"topP\":0.9,\"nCtx\":${m.nCtx}}") { ev ->
                if (gate.pass(ev)) when (ev) {
                    is PhoneEvent.Loading -> status = "Loading ${m.name}\u2026"
                    is PhoneEvent.Token -> { sb.append(ev.text); live = AnswerFormat.stripThink(sb.toString()) }
                    is PhoneEvent.Done, is PhoneEvent.Failed -> done.complete(ev)
                }
            }
            end = try { done.await() } catch (x: kotlinx.coroutines.CancellationException) { e.stop(); throw x }
            text = AnswerFormat.stripThink(sb.toString()).replace(Regex("</?(?:end_of_turn|start_of_turn)>"), "").trim()
        }
        if (stopped && text.isEmpty()) { addSaved(convo, "ai", "(stopped)" + AnswerFormat.note("Stopped.")); return }
        if (end is PhoneEvent.Failed && text.isEmpty()) {
            note("${m.name} couldn't answer on this phone (${(end as PhoneEvent.Failed).message.take(160)}).", MsgAction.Retry(q), MsgAction.OnDeviceModels)
            return
        }
        val d = end as? PhoneEvent.Done
        val engine = "${m.name} \u00b7 on this phone (processor)" +
            (if (d != null && d.tokensPerSec > 0) " \u00b7 " + String.format(java.util.Locale.US, "%.1f", d.tokensPerSec) + " tokens/s" else "") + " \u00b7 nothing was sent to a server"
        addSaved(convo, "ai", topic + AnswerFormat.toHtml(text.ifEmpty { "(stopped)" }) + (if (stopped) AnswerFormat.note("Stopped.") else "") + AnswerFormat.note(engine) + offNote)
    }

    /**
     * Stop while a model is still loading: the load can't be interrupted, so stop waiting for it at once and stop the
     * engine again as soon as this request starts writing.
     */
    private class LoadGate(private val done: CompletableDeferred<PhoneEvent>, private val stopEngine: () -> Unit) {
        private var writing = false
        private var gaveUp = false
        private var stoppedLate = false

        fun stop() {
            stopEngine()
            if (!writing) { gaveUp = true; done.complete(PhoneEvent.Failed("stopped")) }
        }

        /** False for events of a request that was given up. */
        fun pass(ev: PhoneEvent): Boolean {
            // Once only: a late second stop could hit the next request.
            if (gaveUp) { if (ev is PhoneEvent.Token && !stoppedLate) { stoppedLate = true; stopEngine() }; return false }
            if (ev is PhoneEvent.Token) writing = true
            return true
        }
    }

    private companion object {
        const val HISTORY_ERROR = "Your chat history couldn't be read or saved just now."
    }

    private fun resetText(t: Long?): String =
        if (t == null) "midnight UTC" else runCatching { DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(t)) }.getOrDefault("midnight UTC")
}
