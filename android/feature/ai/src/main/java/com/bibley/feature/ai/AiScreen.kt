package com.bibley.feature.ai

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.bibley.core.data.BibleyData
import com.bibley.core.model.Books
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.BibleyIcons
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive

/** Outlives the screen: the web chat is told which conversation is open after the native screen closes. */
private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

@Composable
fun AiRoute(nav: Navigator) {
    val ctx = LocalContext.current
    val data = remember { BibleyData.get(ctx) }
    val host = AiFeature.host
    val scope = rememberCoroutineScope()
    val leaving = remember { java.util.concurrent.atomic.AtomicBoolean(false) }
    val store: ChatStore = remember { WebChatStore { js -> host.runInPage(ctx, js) } }
    val phone = remember { host.phone(ctx) }
    val controller = remember {
        ChatController(
            scope = scope, store = store, config = AiConfig(data.kv), cloud = CloudAi(JvmAiHttp("BibleyAndroid")), phone = phone,
            reading = {
                val p = data.position.get()
                if (p == null) ReadingContext(null, null) else ReadingContext("${Books[p.bookIdx].name} ${p.chapter}", p.version ?: data.position.versionA())
            },
            effects = object : ChatEffects {
                override fun openRef(ref: VerseRef) {
                    scope.launch {
                        if (host.hasNativeScreen(Routes.READER)) {
                            val version = data.position.get()?.version ?: data.position.versionA() ?: "kjv"
                            data.position.save(ref.bookIdx, ref.chapter, version, ref.from.takeIf { it > 0 }, System.currentTimeMillis())
                            nav.open(Routes.READER, mapOf("bookIdx" to "${ref.bookIdx}", "chapter" to "${ref.chapter}", "verse" to "${ref.from}"))
                        } else {
                            leaving.set(true)
                            nav.openWeb(WebScripts.goTo(ref))
                        }
                    }
                }
                override fun askOnWeb(q: String, convoId: String?) { leaving.set(true); nav.openWeb(WebScripts.askInWebChat(q, convoId)) }
                override fun openPhoneManager() { phone?.openManager() }
                override fun openWebModels() { leaving.set(true); nav.openWeb(WebScripts.OPEN_MODELS) }
            },
        )
    }
    LaunchedEffect(controller) {
        // Existing users' settings arrive with the one-time web import; don't wait long for it.
        withTimeoutOrNull(3000) { data.settings.webImportedAt.first { it > 0L } }
        controller.start()
    }
    DisposableEffect(controller) {
        onDispose { if (!leaving.get()) appScope.launch { store.syncWeb(controller.activeId) } }
    }
    AiScreen(controller, onBack = { nav.back() }, onModels = {
        if (controller.mode == ChatMode.PHONE) phone?.openManager() else { leaving.set(true); nav.openWeb(WebScripts.OPEN_MODELS) }
    })
}

/** Scripts for the parts that stay in the web app this round. */
object WebScripts {
    private fun q(s: String) = BibleyJson.encodeToString(JsonElement.serializer(), JsonPrimitive(s))

    fun goTo(ref: VerseRef) = "(function(){var C=window.BibleyCore,F=window.BibleyFX;try{if(C&&C.closeAi)C.closeAi()}catch(e){}" +
        "if(F&&typeof F.jumpToVerse==='function'){F.jumpToVerse(${ref.bookIdx},${ref.chapter},${ref.from});return true}" +
        "if(C&&C.goTo){C.goTo(${ref.bookIdx},${ref.chapter});return true}return false})()"

    fun askInWebChat(text: String, convoId: String?) = "(async function(){var C=window.BibleyCore;if(!C)return false;" +
        "try{if(${convoId != null}&&C.openConvo)await C.openConvo(${q(convoId ?: "")});else C.openAi('chat')}catch(e){try{C.openAi('chat')}catch(x){}}" +
        "var i=document.getElementById('aiChatInput'),f=document.getElementById('aiChatForm');if(!i||!f)return false;" +
        "i.value=${q(text)};if(f.requestSubmit)f.requestSubmit();else f.dispatchEvent(new Event('submit',{cancelable:true}));return true})()"

    const val OPEN_MODELS = "(function(){var G=window.BibleyGemma;if(G&&G.open){G.open();return true}return false})()"
}

private object AiIcons {
    private fun line(vararg d: String): ImageVector {
        val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        d.forEach { b.addPath(PathParser().parsePathString(it).toNodes(), stroke = SolidColor(Color.Black), strokeLineWidth = 1.8f, strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round) }
        return b.build()
    }
    // Same path data as bibley-gemma.js IC.cloud / IC.chip / IC.dl, plus a phone and send/stop.
    val Cloud = line("M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.34 9.5 4.5 4.5 0 0 0 6.5 19z")
    val Chip = line("M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z", "M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4", "M10 10h4v4h-4z")
    val Phone = line("M8.5 2.5h7a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2z", "M11 18.5h2")
    val Download = line("M12 3v12M7 10l5 5 5-5", "M5 21h14")
    val Send = line("M4.5 12h13", "M12.5 6l6 6-6 6")
    val Stop = line("M8.5 7h7a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 15.5v-7A1.5 1.5 0 0 1 8.5 7z")
    val Plus = line("M12 5v14M5 12h14")
}

@Composable
fun AiScreen(c: ChatController, onBack: () -> Unit, onModels: () -> Unit) {
    val col = Bibley.colors
    var input by remember { mutableStateOf("") }
    var picker by remember { mutableStateOf(false) }
    val list = rememberLazyListState()
    val count = c.messages.size + (if (c.live != null || c.status != null) 1 else 0)
    LaunchedEffect(count, c.live?.length) { if (count > 0) list.animateScrollToItem(count - 1) }

    Column(Modifier.fillMaxSize().background(col.background).imePadding()) {
        // Header: "Study Assistant" and which Bibley model answers (the web's .ai-head + .model-badge).
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 12.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clickable(onClick = onBack).semantics { contentDescription = "Back" }, contentAlignment = Alignment.Center) {
                Icon(BibleyIcons.Back, null, tint = col.ink)
            }
            Column(Modifier.weight(1f)) {
                Text(buildAnnotatedString { withStyle(SpanStyle(color = col.gold)) { append("Study") }; append(" Assistant") }, style = MaterialTheme.typography.titleMedium)
                if (c.badge.isNotEmpty()) Text(c.badge, style = MaterialTheme.typography.labelSmall, modifier = Modifier.testTag("ai-badge"))
            }
        }
        ModeBar(c, onModels)
        c.loadError?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = col.danger, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp)) }
        ConvoBar(c, onPick = { picker = true })
        HorizontalDivider(color = col.border)

        Box(Modifier.weight(1f).fillMaxWidth()) {
            if (c.ready && c.messages.isEmpty() && c.live == null && c.status == null) {
                Text("Ask a question and get answers grounded in scripture with references.",
                    style = MaterialTheme.typography.bodyMedium, color = col.inkSoft, modifier = Modifier.align(Alignment.Center).padding(32.dp))
            }
            LazyColumn(Modifier.fillMaxSize().testTag("ai-log"), state = list, contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)) {
                items(c.messages, key = { it.key }) { m ->
                    Bubble(m, isLast = m.key == c.messages.lastOrNull()?.key && c.live == null && c.status == null, c = c, onChip = { if (!c.busy) c.send(it) })
                }
                if (c.live != null || c.status != null) item(key = "live") { LiveBubble(c.live, c.status) }
            }
        }

        // Ask box (the web's #aiChatForm).
        Row(Modifier.fillMaxWidth().background(col.surface).padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f).border(1.dp, col.border, RoundedCornerShape(10.dp)).background(col.background, RoundedCornerShape(10.dp)).padding(horizontal = 12.dp, vertical = 10.dp)) {
                if (input.isEmpty()) Text("Ask grounded in scripture\u2026", style = MaterialTheme.typography.bodyMedium, color = col.inkSoft)
                BasicTextField(input, { input = it }, enabled = !c.busy, textStyle = MaterialTheme.typography.bodyMedium.copy(color = col.ink),
                    cursorBrush = SolidColor(col.gold), maxLines = 5, modifier = Modifier.fillMaxWidth().testTag("ai-input"),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { if (input.isNotBlank()) { c.send(input); input = "" } }))
            }
            Spacer(Modifier.width(8.dp))
            val canSend = input.isNotBlank() && c.ready
            Surface(shape = RoundedCornerShape(10.dp), color = if (c.busy || canSend) col.gold else col.border,
                modifier = Modifier.size(44.dp).testTag(if (c.busy) "ai-stop" else "ai-send").clickable(enabled = c.busy || canSend) {
                    if (c.busy) c.stop() else { c.send(input); input = "" }
                }.semantics { contentDescription = if (c.busy) "Stop" else "Send" }) {
                Box(contentAlignment = Alignment.Center) { Icon(if (c.busy) AiIcons.Stop else AiIcons.Send, null, tint = col.onGold) }
            }
        }
    }
    if (picker) ConvoPicker(c, onClose = { picker = false })
}

@Composable
private fun ModeBar(c: ChatController, onModels: () -> Unit) {
    val col = Bibley.colors
    val modes = buildList { add(ChatMode.CLOUD); add(ChatMode.ON_DEVICE); if (c.phoneAvailable) add(ChatMode.PHONE) }
    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).border(1.dp, col.border, RoundedCornerShape(10.dp)).padding(3.dp)) {
            modes.forEach { m ->
                val on = c.mode == m
                Row(Modifier.weight(1f).background(if (on) col.gold else Color.Transparent, RoundedCornerShape(8.dp))
                    .clickable { c.setMode(m) }.padding(vertical = 7.dp).testTag("mode-${m.web}")
                    .semantics { contentDescription = m.label + if (on) ", on" else "" },
                    horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Icon(when (m) { ChatMode.CLOUD -> AiIcons.Cloud; ChatMode.ON_DEVICE -> AiIcons.Chip; ChatMode.PHONE -> AiIcons.Phone }, null,
                        tint = if (on) col.onGold else col.inkSoft, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(m.label, style = MaterialTheme.typography.titleSmall, color = if (on) col.onGold else col.ink)
                }
            }
        }
        Spacer(Modifier.width(8.dp))
        Box(Modifier.size(38.dp).border(1.dp, col.border, RoundedCornerShape(10.dp)).clickable(onClick = onModels)
            .semantics { contentDescription = "Offline AI models" }, contentAlignment = Alignment.Center) {
            Icon(AiIcons.Download, null, tint = col.inkSoft, modifier = Modifier.size(18.dp))
        }
    }
    if (c.mode == ChatMode.ON_DEVICE) {
        Text("On-device keeps every question on this phone. Its answers open in Bibley's web chat for now, in this same conversation.",
            style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 16.dp, vertical = 2.dp))
    }
}

@Composable
private fun ConvoBar(c: ChatController, onPick: () -> Unit) {
    val col = Bibley.colors
    val title = c.conversations.firstOrNull { it.id == c.activeId }?.title ?: "Conversation"
    Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).border(1.dp, col.border, RoundedCornerShape(8.dp)).background(col.surface, RoundedCornerShape(8.dp))
            .clickable(onClick = onPick).padding(horizontal = 10.dp, vertical = 9.dp).testTag("convo-select"), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = MaterialTheme.typography.titleSmall.copy(fontFamily = BibleyFonts.Fraunces), maxLines = 1, modifier = Modifier.weight(1f))
            Text("\u25be", color = col.inkSoft)
        }
        Spacer(Modifier.width(6.dp))
        TextButton(onClick = { c.newChat() }, modifier = Modifier.testTag("convo-new")) {
            Icon(AiIcons.Plus, null, tint = col.gold, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(4.dp))
            Text("New chat", color = col.gold, style = MaterialTheme.typography.titleSmall)
        }
    }
}

/** The labels Bibley's answers use, drawn as small headings like the web's .ai-part-h. */
private val PART = Regex("^(Scripture|Interpretation|For your life):\\s*")

@Composable
private fun Bubble(m: UiMessage, isLast: Boolean, c: ChatController, onChip: (String) -> Unit) {
    val col = Bibley.colors
    val user = m.role == "user"
    Column(Modifier.fillMaxWidth(), horizontalAlignment = if (user) Alignment.End else Alignment.Start) {
        Surface(
            shape = RoundedCornerShape(topStart = 12.dp, topEnd = 12.dp, bottomStart = if (user) 12.dp else 4.dp, bottomEnd = if (user) 4.dp else 12.dp),
            color = if (user) col.gold else col.surface, border = if (user) null else BorderStroke(1.dp, col.border),
            modifier = Modifier.widthIn(max = 340.dp).testTag(if (user) "msg-user" else "msg-ai"),
        ) {
            Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                if (user) Text(m.content.plain, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp), color = col.onGold)
                else {
                    Text(answerText(m.content.body, c), style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp, lineHeight = 23.sp))
                    m.content.sources.forEach { s ->
                        Spacer(Modifier.height(8.dp))
                        Column(Modifier.fillMaxWidth().border(1.dp, col.border, RoundedCornerShape(8.dp)).padding(8.dp)) {
                            Text(s.ref, style = MaterialTheme.typography.titleSmall, color = col.gold)
                            Text(s.text, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    m.content.notes.forEach { n -> Spacer(Modifier.height(6.dp)); Text(n, style = MaterialTheme.typography.labelSmall, modifier = Modifier.testTag("ai-note")) }
                    if (m.actions.isNotEmpty()) Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        m.actions.forEach { a ->
                            Surface(shape = RoundedCornerShape(8.dp), border = BorderStroke(1.dp, col.gold), color = Color.Transparent,
                                modifier = Modifier.clickable { c.act(a, m.key) }) {
                                Text(a.label, color = col.gold, style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp))
                            }
                        }
                    }
                }
            }
        }
        if (isLast && !user && m.content.chips.isNotEmpty()) {
            Row(Modifier.padding(top = 8.dp).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                m.content.chips.forEach { q ->
                    Surface(shape = RoundedCornerShape(16.dp), border = BorderStroke(1.dp, col.border), color = col.surface,
                        modifier = Modifier.clickable { onChip(q) }.testTag("ai-chip")) {
                        Text(q, style = MaterialTheme.typography.bodySmall.copy(color = col.ink), modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun answerText(body: List<Seg>, c: ChatController): AnnotatedString {
    val col = Bibley.colors
    val refStyle = TextLinkStyles(SpanStyle(color = col.gold, fontWeight = FontWeight.SemiBold, background = col.gold.copy(alpha = 0.10f)))
    val badStyle = TextLinkStyles(SpanStyle(color = col.danger, fontWeight = FontWeight.SemiBold))
    return buildAnnotatedString {
        var atLineStart = true
        body.forEach { s ->
            when (s) {
                is Seg.Text -> {
                    val style = SpanStyle(fontWeight = if (s.bold) FontWeight.SemiBold else null, fontStyle = if (s.italic) FontStyle.Italic else null)
                    s.text.split("\n").forEachIndexed { i, line ->
                        if (i > 0) { append("\n"); atLineStart = true }
                        var rest = line
                        if (atLineStart) PART.find(rest)?.let { mm ->
                            withStyle(SpanStyle(color = col.gold, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.7.sp)) { append(mm.groupValues[1].uppercase()) }
                            append("\n"); rest = rest.substring(mm.range.last + 1)
                        }
                        withStyle(style) { append(rest) }
                        if (rest.isNotEmpty()) atLineStart = false
                    }
                }
                is Seg.Ref -> {
                    val parsed = if (s.known) Refs.parse(s.ref) else null
                    if (parsed == null) withStyle(badStyle.style ?: SpanStyle()) { append(s.label + if (!s.known) " \u26a0" else "") }
                    else withLink(LinkAnnotation.Clickable("ref:${s.ref}", refStyle) { c.openRefFromChat(parsed) }) { append(s.label) }
                    atLineStart = false
                }
            }
        }
    }
}

@Composable
private fun LiveBubble(text: String?, status: String?) {
    val col = Bibley.colors
    Surface(shape = RoundedCornerShape(topStart = 12.dp, topEnd = 12.dp, bottomEnd = 12.dp, bottomStart = 4.dp), color = col.surface,
        border = BorderStroke(1.dp, col.border), modifier = Modifier.widthIn(max = 340.dp).testTag("ai-live")) {
        Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
            if (!text.isNullOrBlank()) {
                val r = HtmlView.parse(AnswerFormat.toHtml(text))
                Text(r.plain, style = MaterialTheme.typography.bodyMedium.copy(fontSize = 15.sp, lineHeight = 23.sp))
            } else Text((status ?: "Thinking") + "\u2026", style = MaterialTheme.typography.bodyMedium.copy(color = col.inkSoft, fontStyle = FontStyle.Italic))
        }
    }
}

@Composable
private fun ConvoPicker(c: ChatController, onClose: () -> Unit) {
    val col = Bibley.colors
    var renaming by remember { mutableStateOf<Conversation?>(null) }
    var deleting by remember { mutableStateOf<Conversation?>(null) }
    Dialog(onDismissRequest = onClose) {
        Surface(shape = RoundedCornerShape(6.dp), color = col.surface, border = BorderStroke(1.dp, col.border)) {
            Column(Modifier.padding(vertical = 12.dp).heightIn(max = 520.dp)) {
                Text("Conversations", style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    c.conversations.forEach { cv ->
                        val active = cv.id == c.activeId
                        Row(Modifier.fillMaxWidth().background(if (active) col.gold.copy(alpha = 0.12f) else Color.Transparent)
                            .clickable { c.switchTo(cv.id); onClose() }.padding(horizontal = 16.dp, vertical = 8.dp).testTag("convo-item"),
                            verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(cv.title, style = MaterialTheme.typography.titleSmall, maxLines = 1)
                                Text(java.text.DateFormat.getDateInstance(java.text.DateFormat.SHORT).format(java.util.Date(cv.updatedAt)), style = MaterialTheme.typography.labelSmall)
                            }
                            TextButton(onClick = { renaming = cv }) { Text("Rename", color = col.inkSoft, style = MaterialTheme.typography.labelMedium) }
                            if (c.conversations.size > 1) TextButton(onClick = { deleting = cv }) { Text("Delete", color = col.danger, style = MaterialTheme.typography.labelMedium) }
                        }
                    }
                }
            }
        }
    }
    renaming?.let { cv ->
        var t by remember(cv.id) { mutableStateOf(cv.title) }
        Dialog(onDismissRequest = { renaming = null }) {
            Surface(shape = RoundedCornerShape(6.dp), color = col.surface, border = BorderStroke(1.dp, col.border)) {
                Column(Modifier.padding(20.dp).fillMaxWidth()) {
                    Text("Rename chat", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    BasicTextField(t, { t = it }, singleLine = true, textStyle = MaterialTheme.typography.bodyMedium.copy(color = col.ink), cursorBrush = SolidColor(col.gold),
                        modifier = Modifier.fillMaxWidth().border(1.dp, col.border, RoundedCornerShape(8.dp)).padding(10.dp).testTag("rename-input"))
                    Spacer(Modifier.height(12.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { renaming = null }) { Text("Cancel", color = col.inkSoft) }
                        TextButton(onClick = { c.rename(cv.id, t); renaming = null }) { Text("Save", color = col.gold) }
                    }
                }
            }
        }
    }
    deleting?.let { cv ->
        BibleyDialog(title = "Delete chat?", message = "Delete \u201c${cv.title}\u201d? This can't be undone.", confirmLabel = "Delete", danger = true,
            onConfirm = { c.delete(cv.id); deleting = null; onClose() }, onDismiss = { deleting = null })
    }
}
