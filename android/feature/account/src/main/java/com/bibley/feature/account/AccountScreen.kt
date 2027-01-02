package com.bibley.feature.account

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.BibleyDialog
import com.bibley.core.ui.nav.Navigator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class Ask { SIGN_OUT, DELETE, DELETE_PASSWORD }

/** Settings > Account & Cloud Sync, native. Same rows, words and order as the web page. */
@Composable
fun AccountScreen(c: AccountController, nav: Navigator) {
    val ctx = LocalContext.current
    var ask by remember { mutableStateOf<Ask?>(null) }
    var deletePw by remember { mutableStateOf("") }

    val saver = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        val b = c.pendingBackup ?: return@rememberLauncherForActivityResult
        if (uri == null) { c.backupFailed(null); return@rememberLauncherForActivityResult }
        runCatching { ctx.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(b.text.toByteArray(Charsets.UTF_8)) } }
            .onSuccess { c.backupSaved(b) }.onFailure { c.backupFailed(it.message ?: "couldn't write the file") }
    }
    val scope = rememberCoroutineScope()
    val opener = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val text = withContext(Dispatchers.IO) {
                runCatching { ctx.contentResolver.openInputStream(uri)!!.use { String(it.readBytes(), Charsets.UTF_8).removePrefix("\uFEFF") } }.getOrNull()
            }
            c.restoreChosen(text)
        }
    }
    // Any type: some file apps don't label a .json file as JSON.
    val pickRestore = { if (c.canRestore()) runCatching { opener.launch(arrayOf("*/*")) }.onFailure { c.restoreChosen(null) }; Unit }
    val pending = c.pendingBackup
    LaunchedEffect(pending) { if (pending != null) runCatching { saver.launch(pending.fileName) }.onFailure { c.backupFailed(it.message) } }

    Page("Account & Cloud Sync", onBack = { nav.back() }, notice = c.notice, onNoticeShown = { c.notice = null }) {
        if (!c.loaded) return@Page
        val a = c.account
        if (a == null) SignedOut(c, nav) else SignedIn(c, a, nav, pickRestore, onSignOut = { ask = Ask.SIGN_OUT }, onDelete = { ask = Ask.DELETE })
        Extras(c, a, nav, pickRestore)
    }

    c.pendingRestore?.let { r ->
        BibleyDialog("Restore this backup?", r.question, confirmLabel = "Restore", onConfirm = { c.restore() }, onDismiss = { c.pendingRestore = null })
    }
    c.restoreAlert?.let { r ->
        BibleyDialog(r.title, r.message, confirmLabel = "OK", onConfirm = { c.restoreAlert = null }, onDismiss = { c.restoreAlert = null })
    }

    val a = c.account
    when (ask) {
        Ask.SIGN_OUT -> if (a != null) BibleyDialog("Sign out?", "Sign out of @${a.user.username}? Everything stays on this device.", confirmLabel = "Sign out",
            onConfirm = { ask = null; c.signOut() }, onDismiss = { ask = null })
        Ask.DELETE -> if (a != null) BibleyDialog("Delete account?", "Delete the account @${a.user.username} and all of its cloud data? Your data on this device stays.",
            confirmLabel = "Delete account", danger = true, onConfirm = { deletePw = ""; ask = Ask.DELETE_PASSWORD }, onDismiss = { ask = null })
        Ask.DELETE_PASSWORD -> if (a != null) PasswordDialog("Confirm with password", "Type your password to delete @${a.user.username}:", "Delete account",
            deletePw, { deletePw = it }, onConfirm = { val pw = deletePw; deletePw = ""; ask = null; c.deleteAccount(pw) }, onDismiss = { deletePw = ""; ask = null })
        null -> {}
    }
}

@Composable
private fun SignedOut(c: AccountController, nav: Navigator) {
    var user by rememberSaveable { mutableStateOf("") }
    var pw by remember { mutableStateOf("") }
    var dn by rememberSaveable { mutableStateOf("") }
    val up = c.tab == "up"
    Segmented(listOf("in" to "Sign In", "up" to "Create Account"), c.tab, { c.tab = it; c.formError = null }, modifier = Modifier.padding(bottom = 16.dp))
    InputField("Username", user, { user = it.take(24) }, placeholder = "e.g. oliver_reads", username = true, enabled = !c.busy)
    InputField("Password", pw, { pw = it.take(200) }, placeholder = if (up) "At least 6 characters" else "Your password", password = true, enabled = !c.busy)
    if (up) InputField("Display name", dn, { dn = it.take(40) }, placeholder = "How your name shows", optional = true, enabled = !c.busy)
    c.formError?.let { ErrorText(it) }
    Spacer(Modifier.height(4.dp))
    Button(if (c.busy) (if (up) "Creating account\u2026" else "Signing in\u2026") else if (up) "Create Account" else "Sign In",
        primary = true, block = true, enabled = !c.busy) { c.submit(user, pw, dn) }
    c.webStatus?.takeIf { !it.signedIn && it.error.isNotBlank() }?.let { Note(it.error) }
    if (!up) Note("Had a Bibley account before? Sign in with the same username and password: Bibley moves it to its new server for you.")
    Spacer(Modifier.height(14.dp))
}

@Composable
private fun SignedIn(c: AccountController, a: Account, nav: Navigator, pickRestore: () -> Unit, onSignOut: () -> Unit, onDelete: () -> Unit) {
    val s = c.sync
    Group {
        RowBody(AIcons.User, a.user.name, "@" + a.user.username) { Tag(s.badge, on = true) }
        RowDivider()
        RowBody(AIcons.Sync, "Cloud Sync", s.line)
        Row(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, bottom = 12.dp)) {
            Button(if (s.state == "syncing") "Syncing\u2026" else "Sync Now", primary = true, small = true, enabled = s.state != "syncing") { c.syncNow() }
        }
    }
    Group { SwitchRow(null, "Auto-sync", "Sync when Bibley opens and as you study", a.auto) { c.setAuto(it) } }
    if (!a.onNewServer) Group {
        ActionRow(AIcons.Sync, "Move my account", "Copy everything to Bibley's new server") { nav.openWeb(AccountWeb.MOVE) }
    }
    BackupGroup(c, nav, pickRestore)
    if (a.onNewServer) Group("Bibley Cloud") {
        ActionRow(AIcons.Chip, "Request unlimited", "100 Bibley Cloud replies a day") { nav.openWeb(AccountWeb.UNLIMITED) }
        if (c.isAdmin) { RowDivider(); ActionRow(AIcons.Shield, "Admin dashboard", "Users, sign-ups, activity, AI use, requests") { nav.openWeb(AccountWeb.ADMIN) } }
    }
    Group("Account") {
        ActionRow(AIcons.Lock, "Change Password", "Signs out your other devices", enabled = !c.busy) {
            if (a.onNewServer) { c.pwOpen = !c.pwOpen; c.pwError = null } else nav.openWeb(AccountWeb.OPEN_WEB_ACCOUNT)
        }
        if (c.pwOpen) PasswordForm(c)
        RowDivider()
        ActionRow(AIcons.Back, "Sign Out", "Your data stays on this device", enabled = !c.busy, onClick = onSignOut)
        RowDivider()
        ActionRow(AIcons.Trash, "Delete Account", "Removes your account and its cloud data", enabled = !c.busy) {
            if (a.onNewServer) onDelete() else nav.openWeb(AccountWeb.OPEN_WEB_ACCOUNT)
        }
    }
}

@Composable
private fun PasswordForm(c: AccountController) {
    var cur by remember { mutableStateOf("") }
    var nw by remember { mutableStateOf("") }
    Column(Modifier.fillMaxWidth().padding(start = 14.dp, end = 14.dp, bottom = 12.dp)) {
        InputField("Current password", cur, { cur = it.take(200) }, password = true)
        InputField("New password", nw, { nw = it.take(200) }, placeholder = "At least 6 characters", password = true)
        c.pwError?.let { ErrorText(it) }
        Row(horizontalArrangement = Arrangement.Start) {
            Button(if (c.pwBusy) "Saving\u2026" else "Save new password", primary = true, small = true, enabled = !c.pwBusy) { c.changePassword(cur, nw) }
        }
    }
}

@Composable
private fun BackupGroup(c: AccountController, nav: Navigator, pickRestore: () -> Unit) = Group("Backup") {
    ActionRow(AIcons.Data, if (c.backupBusy) "Preparing your backup\u2026" else "Download my backup", "A file with your synced data and Writings", enabled = !c.backupBusy) {
        c.prepareBackup(onWebFallback = { nav.openWeb(AccountWeb.DEVICE_BACKUP) })
    }
    RowDivider()
    ActionRow(AIcons.Refresh, if (c.restoreBusy) "Restoring\u2026" else "Restore from a backup", "Put a backup file into your account on the new server",
        enabled = !c.restoreBusy, onClick = pickRestore)
}

@Composable
private fun Extras(c: AccountController, a: Account?, nav: Navigator, pickRestore: () -> Unit) {
    if (a == null) BackupGroup(c, nav, pickRestore)
}

