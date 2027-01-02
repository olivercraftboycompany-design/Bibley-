package com.bibley.feature.fellowship

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

data class ComposeReply(val id: String, val name: String, val username: String, val text: String)
data class ComposeEdit(val id: String, val draft: String)

/** The reply or edit bar over the composer (the web's S.compose). [ping]: the person replied to is notified. */
data class Compose(val key: String, val reply: ComposeReply?, val edit: ComposeEdit?, val ping: Boolean)

/** One @ autocomplete row. */
data class AcItem(val username: String, val name: String, val color: String? = null, val role: String? = null, val special: Boolean = false)

/** A full-screen page over the lists (the web's S.view on a phone). */
sealed interface Page {
    data object NewChat : Page
    data object AddServer : Page
    data object CreateServer : Page
    data class JoinInvite(val code: String) : Page
    data class NewChannel(val serverId: String) : Page
    data class Invite(val serverId: String) : Page
    data class ServerSettings(val serverId: String) : Page
    data class Members(val serverId: String) : Page
    data class Note(val id: String) : Page
    data class NewNote(val with: List<String> = emptyList(), val chatId: String? = null) : Page
    data class SettingsPage(val page: String) : Page
    data object Call : Page
}

/** A bottom sheet (the web's .fx-sheet): message actions, the emoji picker, who reacted, a report, a member, a role. */
sealed interface Sheet {
    data class Message(val id: String, val picker: Boolean = false) : Sheet
    data class Who(val id: String, val first: String?) : Sheet
    data class Report(val messageId: String?, val username: String, val community: String?) : Sheet
    data class MemberSheet(val serverId: String, val username: String) : Sheet
    data class RoleEditor(val serverId: String, val roleId: String?) : Sheet
    data class ServerMenu(val serverId: String) : Sheet
    data object CallMore : Sheet
}

/** The web's BibleyDialog.confirm / .prompt, drawn in Bibley's own style. */
data class Confirm(
    val title: String, val message: String, val okLabel: String, val danger: Boolean, val prompt: Boolean = false, val placeholder: String = "",
    val onOk: (String) -> Unit,
)

/** A status line under a form (the web's flash(k, msg, kind)). */
data class Flash(val msg: String, val err: Boolean)

/** Pages, sheets, dialogs, toasts and flashes. All on the main thread. */
class FsUi(private val scope: CoroutineScope, private val clock: () -> Long = System::currentTimeMillis) {
    val pages = mutableStateListOf<Page>()
    val page: Page? get() = pages.lastOrNull()
    var sheet by mutableStateOf<Sheet?>(null)
    var dialog by mutableStateOf<Confirm?>(null)
    var toastText by mutableStateOf<String?>(null); private set
    val flashes = mutableStateMapOf<String, Flash>()
    private var toastJob: Job? = null
    /** Told after pages are removed (FsSocial closes a note whose page is gone). */
    internal var onPagesChanged: () -> Unit = {}

    fun push(p: Page) { if (page != p) pages.add(p) }
    fun replace(p: Page) { if (pages.isNotEmpty()) pages.removeAt(pages.lastIndex); pages.add(p); onPagesChanged() }
    fun pop(): Boolean { if (sheet != null) { sheet = null; return true }; if (pages.isEmpty()) return false; pages.removeAt(pages.lastIndex); onPagesChanged(); return true }
    fun closeAll() { sheet = null; pages.clear(); onPagesChanged() }
    fun remove(pred: (Page) -> Boolean) { pages.removeAll(pred); onPagesChanged() }

    fun toast(msg: String) {
        toastText = msg
        toastJob?.cancel()
        toastJob = scope.launch { delay(2600); toastText = null }
    }

    fun flash(k: String, msg: String?, err: Boolean = false) { if (msg == null) flashes.remove(k) else flashes[k] = Flash(msg, err) }

    fun confirm(title: String, message: String, okLabel: String, danger: Boolean = false, onOk: () -> Unit) {
        dialog = Confirm(title, message, okLabel, danger) { onOk() }
    }

    fun prompt(title: String, message: String, okLabel: String, placeholder: String, danger: Boolean = false, onOk: (String) -> Unit) {
        dialog = Confirm(title, message, okLabel, danger, prompt = true, placeholder = placeholder, onOk = onOk)
    }
}

/** Platform services the shared code asks for (clipboard, share sheet, haptics, runtime permissions). */
interface FsPlatform {
    fun copy(text: String): Boolean = false
    fun share(title: String, text: String, url: String): Boolean = false
    fun vibrate(ms: Long) {}
    /** Asks for a runtime permission ("mic" or "camera"); true when granted. */
    suspend fun permission(kind: String): Boolean = true
    /** Runs a script in the web app without showing it (e.g. BibleySync.adopt after native account setup). */
    fun runWeb(script: String) {}
    /** A call is running: keep it alive in the background (Android foreground service), or stop that. */
    fun callOngoing(on: Boolean, title: String) {}
    /** The incoming-call ring: a soft chime when [sound] (the Ringtone setting) and a buzz, every 3.2 s until stopped. */
    fun ring(on: Boolean, sound: Boolean) {}
    /** Opens a link outside Bibley (the Bibley Discord). */
    fun openUrl(url: String) {}
    /** Opens a web screen. */
    fun openWeb(script: String) {}
    /** Opens a screen by route (the native Study Notebook for the call notebook). */
    fun open(route: String, args: Map<String, String> = emptyMap()) {}

    object None : FsPlatform
}

internal fun reactionsJson(list: List<FsReaction>): JsonArray = JsonArray(list.map { r ->
    JsonObject(mapOf("e" to JsonPrimitive(r.emoji), "n" to JsonPrimitive(r.count), "users" to JsonArray(r.users.map(::JsonPrimitive))))
})
