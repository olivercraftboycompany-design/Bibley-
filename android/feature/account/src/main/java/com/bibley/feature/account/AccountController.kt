package com.bibley.feature.account

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** A backup ready to be saved: the file name the web would use and the file's text. */
data class PendingBackup(val fileName: String, val text: String, val items: Int, val writings: Int)

/** A backup file read and checked, waiting for "Restore this backup?". */
data class PendingRestore(val sync: JsonObject, val writings: List<JsonElement>, val username: String) {
    val items: Int get() = sync.count { (_, v) -> v is JsonObject && v["value"] != null && v["value"] !is JsonNull }
    val question: String get() = "Add $items synced items" + (if (writings.isNotEmpty()) " and ${writings.size} writings" else "") +
        " from this backup to @$username? Newer copies already in your account are kept."
}

/** A restore problem to show: dialog title and text, worded like bibley-move.js. */
data class RestoreAlert(val title: String, val message: String)

/** The Cloud Sync line and badge, worded exactly like the web's Account page (bibley-settings.js paint / syncWord). */
data class SyncView(val state: String, val line: String, val badge: String)

/**
 * The native Account & Cloud Sync page (bibley-settings.js PAGES.account + bibley-sync.js). Account calls go to the
 * Worker from here; the data sync itself is run by the web's engine, which this hands the session to ([runWeb]).
 */
class AccountController(
    private val scope: CoroutineScope,
    private val store: AccountStore,
    private val client: AccountClient,
    private val runWeb: (String) -> Unit,
    private val clock: () -> Long = System::currentTimeMillis,
) {
    var account by mutableStateOf<Account?>(null); private set
    var loaded by mutableStateOf(false); private set
    var meta by mutableStateOf(SyncMeta(0, 0, null)); private set
    var webStatus by mutableStateOf<WebSyncStatus?>(null); private set

    var tab by mutableStateOf("in")
    var busy by mutableStateOf(false); private set
    var formError by mutableStateOf<String?>(null)
    var notice by mutableStateOf<String?>(null)

    var isAdmin by mutableStateOf(false); private set
    var syncedKeys by mutableStateOf<Int?>(null); private set
    /** When Sync Now / sign-in asked the page to sync (0 = not waiting). */
    var syncAskedAt by mutableStateOf(0L); private set

    var pwOpen by mutableStateOf(false)
    var pwBusy by mutableStateOf(false); private set
    var pwError by mutableStateOf<String?>(null)

    var backupBusy by mutableStateOf(false); private set
    var pendingBackup by mutableStateOf<PendingBackup?>(null)

    var pendingRestore by mutableStateOf<PendingRestore?>(null)
    var restoreAlert by mutableStateOf<RestoreAlert?>(null)
    var restoreBusy by mutableStateOf(false); private set

    private var timeout: Job? = null

    fun start() {
        scope.launch { store.observeAccount().collect { a -> val was = account; account = a; loaded = true; if (a != null && a.token != was?.token) refreshMe() } }
        scope.launch { store.observeMeta().collect { meta = it } }
        scope.launch { store.observeWebStatus().collect { s -> webStatus = s; onWebStatus(s) } }
        runWeb(AccountWeb.WATCH)
    }

    val sync: SyncView get() = syncView(account, meta, webStatus, syncAskedAt, syncedKeys, clock())

    private fun onWebStatus(s: WebSyncStatus?) {
        if (s == null || syncAskedAt == 0L || s.at < syncAskedAt || s.state == "syncing" || s.state == "idle") return
        val manual = manualSync
        finishWaiting()
        if (manual) notice = when (s.state) { "ok" -> "Synced \u2713"; "signedout" -> null; else -> "Couldn't sync" + (if (s.error.isNotBlank()) ": " + s.error.take(80) else "") }
    }

    private var manualSync = false
    private fun askSync(script: String, manual: Boolean) {
        syncAskedAt = clock(); manualSync = manual
        timeout?.cancel()
        timeout = scope.launch { delay(SYNC_WAIT_MS); if (syncAskedAt != 0L) { if (manualSync) notice = "Couldn't sync: Bibley didn't answer. Try again in a moment."; finishWaiting() } }
        runWeb(script)
    }
    private fun finishWaiting() { syncAskedAt = 0; manualSync = false; timeout?.cancel() }

    fun refreshMe() {
        val a = account ?: return
        if (!a.onNewServer) return
        scope.launch {
            val r = runCatching { client.me(a.token) }.getOrNull() ?: return@launch
            isAdmin = r.bool("is_admin") == true
            syncedKeys = r.num("synced_keys")?.toInt()
            val u = r["user"] as? JsonObject
            if (u != null && account?.token == a.token && u != a.raw["user"]) store.updateUser(u)
        }
    }

    /** The Sign In / Create Account form (same checks and messages as the web form). */
    fun submit(username: String, password: String, displayName: String) {
        if (busy) return
        val up = tab == "up"
        val u = username.trim()
        val bad = if (!USERNAME.matches(u)) "Username must be 3-24 letters, numbers, _ or -" else if (password.length < 6) "Password must be at least 6 characters" else null
        if (bad != null) { formError = bad; return }
        busy = true; formError = null
        scope.launch {
            try {
                val r = if (up) client.register(u, password, displayName.trim()) else client.login(u, password)
                val token = r.str("token") ?: throw AccountError("Server error 200")
                val user = r["user"] as? JsonObject ?: throw AccountError("Server error 200")
                store.signedIn(token, user, clock())
                askSync(AccountWeb.ADOPT, manual = false)
                notice = if (up) "Account created" else "Signed in"
            } catch (e: AccountError) {
                // Had an account on the old server? The web knows how to sign in there and move it.
                if (!up && (e.status == 401 || e.offline || e.status >= 500)) webLogin(u, password, e) else formError = e.message
            } finally { busy = false }
        }
    }

    private suspend fun webLogin(username: String, password: String, first: AccountError) {
        val t = clock()
        runWeb(AccountWeb.login(username, password))
        val started = withTimeoutOrNull(LOGIN_START_MS) { store.observeLogin().first { it != null && it.at >= t } }
        if (started == null) { formError = first.message; return }
        // Moving an account copies everything, so this can take a while.
        val end = withTimeoutOrNull(LOGIN_WAIT_MS) { store.observeLogin().first { it != null && it.at >= t && it.state != "started" } }
        when {
            end?.state == "ok" || store.account() != null -> notice = "Signed in"
            end == null -> formError = "Bibley is still signing you in. Give it a moment, or try again."
            else -> formError = end.error.ifBlank { first.message.orEmpty() }
        }
    }

    /** "Restore from a backup": true when a file can be picked now. Otherwise says why not. */
    fun canRestore(): Boolean {
        if (restoreBusy) return false
        if (account?.onNewServer == true) return true
        restoreAlert = SIGN_IN_FIRST
        return false
    }

    /** The picked file's text (null = it couldn't be read). Same checks as bibley-move.js restoreText. */
    fun restoreChosen(text: String?) {
        if (text == null) { restoreAlert = RestoreAlert("Can't restore", "Bibley couldn't read that file."); return }
        val b = parseObj(text)
        if (b == null) { restoreAlert = RestoreAlert("Can't restore", "That file isn't a Bibley backup."); return }
        val sync = b["sync"] as? JsonObject
        if (b.str("kind") != "bibley-backup" || sync == null) {
            restoreAlert = RestoreAlert("Can't restore", "That file isn't a Bibley account backup. (Settings > Data & backup files are restored there instead.)")
            return
        }
        scope.launch {
            val a = store.account()
            if (a == null || !a.onNewServer) restoreAlert = SIGN_IN_FIRST
            else pendingRestore = PendingRestore(sync, (b["writings"] as? JsonArray).orEmpty(), a.user.username)
        }
    }

    /** Puts the backup into the account on the new server; newer copies already there are kept. */
    fun restore() {
        val r = pendingRestore ?: return
        pendingRestore = null
        if (restoreBusy) return
        restoreBusy = true
        scope.launch {
            try {
                // The account asked about must still be the one signed in.
                val a = store.account()
                if (a == null || !a.onNewServer || a.user.username != r.username) { restoreAlert = SIGN_IN_FIRST; return@launch }
                val cur = client.syncPull(a.token)["items"] as? JsonObject ?: JsonObject(emptyMap())
                val push = restoreItems(r.sync, cur)
                push.entries.chunked(40).forEach { part -> client.syncPush(a.token, JsonObject(part.associate { it.key to it.value })) }
                r.writings.chunked(25).forEach { client.restoreWritings(a.token, it) }
                store.forgetSyncUser()
                askSync(AccountWeb.AFTER_RESTORE, manual = false)
                refreshMe()
                notice = "Restored ${push.size} items" + (if (r.writings.isNotEmpty()) " and ${r.writings.size} writings" else "") + " \u2713"
            } catch (e: AccountError) {
                restoreAlert = RestoreAlert("Couldn't restore",
                    if (e.offline) "You're offline. Connect to the internet and try again." else "The restore stopped: " + e.message.orEmpty().take(140))
            } finally { restoreBusy = false }
        }
    }

    fun syncNow() { if (account != null) askSync(AccountWeb.SYNC, manual = true) }

    fun setAuto(on: Boolean) {
        scope.launch {
            store.setAuto(on)
            runWeb(AccountWeb.setAuto(on))
            notice = if (on) "Auto-sync is on" else "Auto-sync is off"
        }
    }

    /** bibley-sync.js logout(): one last sync, the server forgets the session, this device keeps every note. */
    fun signOut() {
        val a = account ?: return
        if (busy) return
        busy = true
        scope.launch {
            try {
                val request = UUID.randomUUID().toString()
                runWeb(AccountWeb.syncBeforeSignOut(request))
                withTimeoutOrNull(SIGNOUT_SYNC_MS) { store.observeFinalSync().first { it == request } }
                runCatching { client.logout(a.token) }
                store.signedOut()
                runWeb(AccountWeb.NOTICE_SIGNOUT)
                isAdmin = false; syncedKeys = null; pwOpen = false; finishWaiting()
                notice = "Signed out"
            } finally { busy = false }
        }
    }

    fun changePassword(current: String, new: String) {
        val a = account ?: return
        if (pwBusy) return
        if (new.length < 6) { pwError = "New password must be at least 6 characters"; return }
        pwBusy = true; pwError = null
        scope.launch {
            try { client.changePassword(a.token, a.user.username, current, new); pwOpen = false; notice = "Password changed" }
            catch (e: AccountError) { pwError = e.message }
            finally { pwBusy = false }
        }
    }

    fun deleteAccount(password: String) {
        val a = account ?: return
        if (password.isEmpty()) return
        scope.launch {
            busy = true
            notice = "Deleting\u2026"
            try {
                client.deleteAccount(a.token, a.user.username, password)
                store.signedOut()
                runWeb(AccountWeb.NOTICE_SIGNOUT)
                isAdmin = false; syncedKeys = null; finishWaiting()
                notice = "Account deleted"
            } catch (e: AccountError) { notice = "Couldn't delete: " + e.message.orEmpty().take(80) }
            finally { busy = false }
        }
    }

    /**
     * Download my backup (bibley-move.js buildBackup): the server's backup of the account. Calls [onWebFallback] when the web
     * has to make it instead (not signed in, old server, or no server answered: it builds one from this device).
     */
    fun prepareBackup(onWebFallback: () -> Unit) {
        val a = account
        if (a == null || !a.onNewServer) { onWebFallback(); return }
        if (backupBusy) return
        backupBusy = true
        scope.launch {
            try {
                val j = client.backup(a.token)
                pendingBackup = backupFile(j, clock())
            } catch (e: AccountError) {
                if (e.offline || e.status == 0 || e.status >= 500) onWebFallback()
                else notice = "Couldn't make the backup: " + e.message.orEmpty().take(80)
            } finally { backupBusy = false }
        }
    }

    fun backupSaved(b: PendingBackup) {
        pendingBackup = null
        notice = "Saved ${b.fileName} \u00b7 ${b.items} items" + if (b.writings > 0) ", ${b.writings} writings" else ""
    }

    fun backupFailed(message: String?) { pendingBackup = null; if (message != null) notice = "Couldn't make the backup: " + message.take(80) }

    companion object {
        val USERNAME = Regex("^[A-Za-z0-9_-]{3,24}$")
        const val SYNC_WAIT_MS = 30_000L
        const val SIGNOUT_SYNC_MS = 8_000L
        const val LOGIN_START_MS = 8_000L
        const val LOGIN_WAIT_MS = 180_000L

        val SIGN_IN_FIRST = RestoreAlert("Sign in first", "Restoring puts the backup into an account on Bibley's new server. " +
            "Sign in or create your account in Settings > Account & Cloud Sync first, then restore.")

        private val SYNC_KEY = Regex("^bibley?_")

        /** What restoreText pushes: Bibley keys the account lacks or holds an older copy of, values as strings. */
        fun restoreItems(backup: JsonObject, cloud: JsonObject): Map<String, JsonObject> {
            fun at(o: JsonObject?) = (o?.get("updated_at") as? JsonPrimitive)?.doubleOrNull
            val out = LinkedHashMap<String, JsonObject>()
            for ((k, v) in backup) {
                val it = v as? JsonObject ?: continue
                if (!SYNC_KEY.containsMatchIn(k)) continue
                val there = cloud[k] as? JsonObject
                if (there != null && !((at(it) ?: 0.0) > (at(there) ?: Double.MAX_VALUE))) continue
                val value = when (val x = it["value"]) {
                    null, JsonNull -> JsonNull
                    is JsonPrimitive -> if (x.isString) x else JsonPrimitive(x.content)
                    else -> JsonPrimitive(x.toString())
                }
                out[k] = JsonObject(buildMap<String, JsonElement> { put("value", value); it["updated_at"]?.let { t -> put("updated_at", t) } })
            }
            return out
        }

        @OptIn(ExperimentalSerializationApi::class)
        private val pretty = Json { prettyPrint = true; prettyPrintIndent = " " }

        /** The server's backup minus its `ok`, named like the web's saveFile: bibley-backup-<username>-<yyyy-mm-dd>.json (UTC). */
        fun backupFile(j: JsonObject, now: Long): PendingBackup {
            val obj = JsonObject(j.filterKeys { it != "ok" })
            val user = (obj["user"] as? JsonObject)?.str("username")
            val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date(now))
            val name = "bibley-backup" + (if (!user.isNullOrEmpty()) "-$user" else "") + "-" + day + ".json"
            val items = (obj["sync"] as? JsonObject)?.count { (_, v) -> v is JsonObject && v["value"] != null && v["value"] !is JsonNull } ?: 0
            val writings = (obj["writings"] as? JsonArray)?.size ?: 0
            return PendingBackup(name, pretty.encodeToString(JsonElement.serializer(), obj), items, writings)
        }

        /** bibley-settings.js ago(). */
        fun ago(t: Long, now: Long): String {
            if (t <= 0) return "never"
            val d = Math.round((now - t) / 1000.0)
            return when {
                d < 45 -> "just now"
                d < 3600 -> "${Math.round(d / 60.0)} min ago"
                d < 86400 -> "${Math.round(d / 3600.0)} h ago"
                else -> DateFormat.getDateInstance(DateFormat.SHORT).format(Date(t))
            }
        }

        fun syncView(a: Account?, meta: SyncMeta, web: WebSyncStatus?, askedAt: Long, syncedKeys: Int?, now: Long): SyncView {
            val waiting = askedAt > 0 && (web == null || web.at < askedAt || web.state == "syncing" || web.state == "idle")
            val state = when {
                a == null -> "signedout"
                waiting -> "syncing"
                web != null && web.signedIn -> web.state
                else -> "idle"
            }
            val keys = syncedKeys ?: meta.keys
            val line = when (state) {
                "syncing" -> "Syncing\u2026"
                "offline" -> "Offline \u00b7 will sync when you're back online"
                "error" -> "Couldn't sync: " + (web?.error ?: "")
                else -> "$keys items synced \u00b7 last synced ${ago(meta.last, now)}"
            }
            val badge = when {
                a == null -> "Sign in"
                state == "syncing" -> "Syncing\u2026"
                state == "offline" -> "Offline"
                state == "error" -> "Sync paused"
                !a.auto -> "Auto-sync off"
                meta.last > 0 -> "Synced"
                else -> "Signed in"
            }
            return SyncView(state, line, badge)
        }

    }
}
