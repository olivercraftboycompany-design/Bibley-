package com.bibley.feature.fellowship

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** The web's K_PREF (bibley_fs_prefs_v1) and its defaults, plus voiceclean's own switch (bibley_voiceclean_v1). */
object FsPrefs {
    const val KEY = "bibley_fs_prefs_v1"
    const val VOICECLEAN = "bibley_voiceclean_v1"
    val DEFAULTS: Map<String, Any> = mapOf("ring" to true, "popup" to true, "echo" to true, "agc" to true, "noise" to true, "muteJoin" to false, "mic" to "", "spk" to "", "cam" to "", "nbMode" to "side")
}

/**
 * Round 2 of native Fellowship: Friends, Shared Notes (with live co-editing), Discover, new chats, adding / creating /
 * joining servers, invites, server settings (overview, roles, bans, channels, invites), members, and account setup,
 * on the same Worker endpoints and cache keys as bibley-fellowship.js.
 */
class FsSocial(private val c: FellowshipController) {
    private val api get() = c.api
    private val ui get() = c.ui
    private val scope get() = c.scope

    private fun err(e: Throwable): String = (e as? FsError)?.message ?: "Something went wrong."
    private fun run(k: String? = null, block: suspend () -> Unit) {
        scope.launch {
            try { block() } catch (e: FsError) {
                if (e.signedOut) { c.failed(e); return@launch }
                if (k != null) ui.flash(k, err(e), true) else ui.toast(err(e))
            }
        }
    }

    // ---- friends (listFriends / usersearch / sendreq / acceptreq / declinereq / cancelreq / fremove / fblock / funblock) ----

    var friends by mutableStateOf<FriendsData?>(null); private set
    var friendsFilter by mutableStateOf("all")
    var friendMenu by mutableStateOf<String?>(null)
    var searchQ by mutableStateOf("")
    var search by mutableStateOf<List<FoundUser>?>(null); private set
    var busy by mutableStateOf<Set<String>>(emptySet()); private set

    internal fun fromCache() { friends = FriendsData.of(c.cache["friends"]); notes = c.cache["notes"]?.let(NoteRow::list); pub = c.cache["pub"]?.arr()?.let(PublicServer::list) }

    fun loadFriends() { fromCache(); run("friends") { c.refreshFriends().getOrThrow(); friends = FriendsData.of(c.cache["friends"]) } }

    private suspend fun afterFriends() { c.refreshFriends(); friends = FriendsData.of(c.cache["friends"]) }

    fun searchUsers() {
        val q = searchQ.trim()
        if (q.isEmpty()) { search = null; return }
        run("friends") { search = FoundUser.list(api.searchUsers(q)); ui.flash("friends", null) }
    }

    private fun friendOp(key: String, msg: String?, block: suspend () -> JsonObject?) {
        if (key in busy) return
        busy = busy + key
        scope.launch {
            try {
                val r = block()
                if (searchQ.isNotBlank() && search != null) search = runCatching { FoundUser.list(api.searchUsers(searchQ.trim())) }.getOrNull() ?: search
                friendMenu = null
                if (msg != null) ui.flash("friends", if (r?.s("status") == "accepted" && key.startsWith("send:")) "You and @${key.removePrefix("send:")} are now friends." else msg)
                afterFriends()
            } catch (e: FsError) { if (e.signedOut) c.failed(e) else ui.flash("friends", err(e), true) }
            finally { busy = busy - key }
        }
    }

    fun sendRequest(u: String) = friendOp("send:$u", "Friend request sent to @$u.") { api.sendFriendRequest(u) }
    fun acceptRequest(id: String) = friendOp("acc:$id", "Friend request accepted.") { api.acceptFriendRequest(id) }
    fun declineRequest(id: String) = friendOp("dec:$id", "Request declined.") { api.declineFriendRequest(id) }
    fun cancelRequest(id: String) = friendOp("can:$id", "Request cancelled.") { api.cancelFriendRequest(id) }
    fun unblock(u: String) = friendOp("unb:$u", "@$u is unblocked.") { api.unblockUser(u) }
    fun removeFriend(u: String) = ui.confirm("Remove friend?", "Remove @$u from your friends?", "Remove", danger = true) {
        friendOp("rem:$u", "@$u was removed from your friends.") { api.removeFriend(u) }
    }
    fun block(u: String) = ui.confirm("Block @$u?", "@$u won't be able to message or call you.", "Block", danger = true) {
        friendOp("blk:$u", "@$u is blocked.") { api.blockUser(u).also { c.refreshChats() } }
    }

    // ---- shared notes (listNotes / viewNote / viewNewNote / noteadd / noteremove / notedelete / fnote / chatnote) ----

    var notes by mutableStateOf<List<NoteRow>?>(null); private set
    var note by mutableStateOf<SharedNote?>(null); private set
    var noteErr by mutableStateOf<String?>(null); private set
    var noteTitle by mutableStateOf("")
    var noteBody by mutableStateOf(TextFieldValue(""))
    var notePeers by mutableStateOf<List<NotePeer>>(emptyList()); private set
    var noteStatus by mutableStateOf("Connecting\u2026"); private set
    var noteInfo by mutableStateOf(false)
    private var live: LiveDoc? = null
    private var noteJob: Job? = null // the note being loaded
    private var noteVisible = true

    init {
        // The note page can be removed without its back button (another screen takes over): stop syncing then too.
        ui.onPagesChanged = { if (ui.pages.none { it is Page.Note }) closeNote() }
    }

    /** Off screen the note syncs every 5 s instead of 1.2 s, as bibley-collab.js does in a hidden tab. */
    internal fun setNoteVisible(on: Boolean) {
        noteVisible = on
        live?.let { it.visible = on; if (on) it.now() }
    }

    fun loadNotes() { fromCache(); run("notes") { val n = api.notes(); if (c.cache.set("notes", n)) c.saveSoon(); notes = NoteRow.list(n) } }

    fun openNote(id: String) {
        if (!ID_RE.matches(id)) return
        closeNote()
        noteInfo = false; noteErr = null; note = null
        ui.push(Page.Note(id))
        noteJob = scope.launch {
            try {
                val j = api.note(id)
                ensureActive() // closed, or another note opened, while loading
                val n = SharedNote.of(j) ?: throw FsError("This note is no longer shared with you.", 404)
                note = n; noteTitle = n.title; noteBody = TextFieldValue(n.body)
                live = LiveDoc(scope, api, n.id, object : LiveDocHost {
                    override fun get() = NoteText(noteTitle, noteBody.text)
                    override fun caret() = noteBody.selection.start to noteBody.selection.end
                    override fun set(v: NoteText, map: (Int) -> Int) {
                        noteTitle = v.title
                        val s = noteBody.selection
                        noteBody = TextFieldValue(v.body, TextRange(map(s.start).coerceIn(0, v.body.length), map(s.end).coerceIn(0, v.body.length)))
                    }
                    override fun onPeers(peers: List<NotePeer>) { notePeers = peers }
                    override fun onStatus(text: String) { noteStatus = text }
                    override fun onRemote(n: JsonObject) { note = note?.copy(updated = n.l("updated") ?: note!!.updated, updatedBy = n["updatedByUser"].obj()?.s("name") ?: note!!.updatedBy, version = n.l("version") ?: note!!.version) }
                    override fun onGone() { ui.toast("This note is no longer shared with you.") }
                }, c.now).also { it.visible = noteVisible }.start(n.version, n.title, n.body)
            } catch (e: FsError) { ensureActive(); if (e.signedOut) c.failed(e) else noteErr = err(e) }
        }
    }

    fun editNote(title: String? = null, body: TextFieldValue? = null) {
        if (title != null) noteTitle = title.take(140)
        if (body != null) {
            val changed = body.text != noteBody.text
            noteBody = if (body.text.length > 50_000) body.copy(text = body.text.take(50_000)) else body
            if (!changed) return
        }
        live?.input()
    }

    fun closeNote() {
        noteJob?.cancel(); noteJob = null
        live?.stop(); live = null // stop() reads the editor first, so its last edits are sent to the right note
        note = null; noteTitle = ""; noteBody = TextFieldValue("")
        notePeers = emptyList(); noteStatus = "Connecting\u2026"
    }

    fun noteForChat(chatId: String) = run { val r = api.noteForChat(chatId); r.s("id")?.let { c.ui.closeAll(); c.closeRoom(); c.selectSection(Section.Notes); openNote(it) } }
    fun noteForFriend(u: String) = run { val r = api.noteForFriend(u); r.s("id")?.let { c.ui.closeAll(); c.selectSection(Section.Notes); openNote(it) } }

    fun createNote(title: String, members: List<String>, chatId: String?) {
        if (members.isEmpty()) { ui.flash("newnote", "Choose at least one friend to share with.", true); return }
        run("newnote") {
            val n = api.createNote(title.trim(), members, chatId)
            ui.flash("newnote", null); loadNotes()
            ui.pages.removeAll { it is Page.NewNote }
            n.s("id")?.let(::openNote)
        }
    }

    fun addCollaborator(u: String) = note?.id?.let { id -> run { api.addNoteCollaborator(id, u); reloadNoteMeta(id); loadNotes() } }
    fun removeCollaborator(u: String) = note?.id?.let { id -> run { api.removeNoteCollaborator(id, u); reloadNoteMeta(id); loadNotes() } }
    private suspend fun reloadNoteMeta(id: String) { SharedNote.of(api.note(id))?.let { n -> if (note?.id == id) note = note?.copy(collaborators = n.collaborators, isOwner = n.isOwner) } }

    fun deleteNote() {
        val n = note ?: return
        ui.confirm(if (n.isOwner) "Delete note?" else "Leave note?", if (n.isOwner) "Delete this shared note for everyone?" else "Leave this shared note? It stays with the others.",
            if (n.isOwner) "Delete" else "Leave", danger = true) {
            run {
                val r = api.deleteNote(n.id)
                if (note?.id == n.id) { closeNote(); ui.remove { it is Page.Note } }
                ui.flash("notes", if (r.b("left")) "You left the note." else "Note deleted.")
                loadNotes()
            }
        }
    }

    // ---- Discover (listDiscover / pubsearch / community preview / joincom) ----

    var pubQ by mutableStateOf("")
    var pub by mutableStateOf<List<PublicServer>?>(null); private set

    fun loadDiscover() {
        fromCache()
        run("discover") { val a = api.publicCommunities(pubQ.trim().ifEmpty { null }); if (pubQ.isBlank()) { c.cache.set("pub", a); c.saveSoon() }; pub = PublicServer.list(a) }
    }

    fun searchPublic() { pub = null; loadDiscover() }

    /** Opens a public server: mine on the rail, else a preview with its channels (the web's "community" act). */
    fun previewServer(id: String) { c.openServer(id) }

    fun joinServer(id: String) = run("community") {
        api.joinCommunity(id)
        ui.toast("You joined this server.")
        c.refreshComs(); c.cache.set("com:$id", api.community(id)); c.saveSoon()
        if (c.section == Section.Server(id)) c.selectServer(id)
        c.room?.takeIf { it.serverId == id }?.let { c.openChannel(id, it.id) }
    }

    // ---- new chat, add / create / join a server ----

    fun createServer(name: String, about: String, visibility: String) {
        if (name.isBlank()) { ui.flash("newcom", "Give your server a name.", true); return }
        run("newcom") {
            val r = api.createCommunity(name.trim(), about.trim(), visibility)
            ui.flash("newcom", null)
            c.refreshComs()
            val id = r.s("id") ?: return@run
            ui.closeAll(); c.openServer(id)
            ui.flash("invite", "Your server is ready. Invite people to join it.")
            openInvite(id)
        }
    }

    fun joinCode(code: String) {
        val cd = FsApi.inviteCode(code)
        if (cd.isEmpty()) { ui.flash("joincode", "Paste an invite link or code.", true); return }
        ui.flash("joincode", null); ui.push(Page.JoinInvite(cd)); loadInvitePreview(cd)
    }

    var invitePreview by mutableStateOf<JsonObject?>(null); private set
    var invitePreviewErr by mutableStateOf<String?>(null); private set

    fun loadInvitePreview(code: String) {
        invitePreview = null; invitePreviewErr = null
        scope.launch { try { invitePreview = api.invite(code) } catch (e: FsError) { if (e.signedOut) c.failed(e) else invitePreviewErr = err(e) } }
    }

    fun acceptInvite(code: String) = run("joininvite") {
        val r = api.joinByInvite(code)
        ui.toast(if (r.b("already")) "You're already in this server." else "Welcome! You joined the server.")
        c.refreshComs()
        r.s("id")?.let { c.openServer(it) }
    }

    // ---- invites (viewInvite / newinvite / copyinvite / shareinvite / invitefriend) ----

    var invite by mutableStateOf<InviteLink?>(null); private set
    var inviteFor by mutableStateOf<String?>(null); private set
    var inviteErr by mutableStateOf<String?>(null); private set
    var invSent by mutableStateOf<Set<String>>(emptySet()); private set

    fun openInvite(serverId: String) {
        invite = null; inviteErr = null; invSent = emptySet(); inviteFor = serverId
        ui.push(Page.Invite(serverId))
        if (friends == null) loadFriends()
        scope.launch {
            try { val r = api.createInvite(serverId); if (inviteFor == serverId) invite = r.s("code")?.let { InviteLink(it, (r.l("maxUses") ?: 0).toInt(), r.l("expires")?.takeIf { e -> e > 0 }) } }
            catch (e: FsError) { if (e.signedOut) c.failed(e) else inviteErr = err(e) }
            ensureCommunity(serverId)
        }
    }

    fun newInvite(serverId: String, hours: Int, maxUses: Int) = run("invite") {
        val r = api.createInvite(serverId, fresh = true, expiresHours = hours, maxUses = maxUses)
        invite = r.s("code")?.let { InviteLink(it, (r.l("maxUses") ?: 0).toInt(), r.l("expires")?.takeIf { e -> e > 0 }) }
        invSent = emptySet(); ui.flash("invite", "New link ready.")
    }

    fun copyInvite() { val i = invite ?: return; ui.toast(if (c.platform.copy(inviteUrl(i.code))) "Invite link copied" else "Select the link and copy it") }

    fun shareInvite(serverName: String) { val i = invite ?: return; c.platform.share("Join $serverName on Bibley", "Join $serverName on Bibley Fellowship", inviteUrl(i.code)) }

    fun inviteFriend(u: String, serverName: String) {
        val i = invite ?: return
        run("invite") {
            val ch = api.openDirectChat(u)
            api.sendMessage(ch.s("id").orEmpty(), "Join me in $serverName on Bibley: ${inviteUrl(i.code)}")
            invSent = invSent + u
            c.refreshChats()
        }
    }

    private suspend fun ensureCommunity(id: String): Community? {
        val k = runCatching { api.community(id) }.getOrNull()
        if (k != null) { c.cache.set("com:$id", k); c.saveSoon(); if (c.community?.id == id) c.showCommunity(Community.of(k)) }
        return Community.of(k ?: c.cache["com:$id"])
    }

    fun community(id: String): Community? = c.community?.takeIf { it.id == id } ?: Community.of(c.cache["com:$id"])

    // ---- server settings (viewSrvSettings / srvsettings / revokeinvite / leavecom / delcom / unban / roles) ----

    var srvInvites by mutableStateOf<List<InviteRow>?>(null); private set
    var srvRoles by mutableStateOf<Roles?>(null); private set
    var srvBans by mutableStateOf<List<Ban>?>(null); private set
    var srvLoading by mutableStateOf(false); private set

    fun openSettings(serverId: String) { ui.flash("srvset", null); ui.push(Page.ServerSettings(serverId)); loadSettings(serverId) }

    fun loadSettings(id: String) {
        srvLoading = true
        scope.launch {
            try {
                val k = ensureCommunity(id) ?: return@launch
                val me = k.me
                srvInvites = if (me.boss) runCatching { InviteRow.list(api.invites(id)) }.getOrNull() ?: emptyList() else null
                srvRoles = if (me.can("roles")) runCatching { Roles.of(api.roles(id).also { c.cache.set("roles:$id", it) }) }.getOrNull() else null
                srvBans = if (me.can("ban")) runCatching { Ban.list(api.bans(id)) }.getOrNull() ?: emptyList() else null
            } finally { srvLoading = false }
        }
    }

    fun saveServer(id: String, name: String, about: String, visibility: String) = run("srvset") {
        api.updateCommunity(id, buildJsonObject { put("name", name.trim()); put("about", about.trim()); put("visibility", visibility) })
        ui.flash("srvset", "Changes saved.")
        ensureCommunity(id); c.refreshComs()
    }

    fun revokeInvite(id: String, code: String) = run("srvset") {
        api.revokeInvite(code)
        if (invite?.code == code) invite = null
        ui.flash("srvset", "Invite revoked.")
        loadSettings(id)
    }

    fun leaveServer(id: String) {
        val k = community(id)
        ui.confirm("Leave server?", "Leave this server? You can rejoin later" + (if (k?.inviteOnly == true) " with a new invite." else "."), "Leave", danger = true) {
            run("srvset") { api.leaveCommunity(id); c.cache.set("com:$id", JsonNull); c.refreshComs(); ui.closeAll(); c.dropServer(id); ui.toast("You left the server.") }
        }
    }

    fun deleteServer(id: String) = ui.confirm("Delete server?", "Delete this server and every post in it? This cannot be undone.", "Delete", danger = true) {
        run("srvset") { api.deleteCommunity(id); c.cache.set("com:$id", JsonNull); c.refreshComs(); ui.closeAll(); c.dropServer(id); ui.toast("Server deleted.") }
    }

    fun unban(id: String, u: String) {
        val k = community(id)
        ui.confirm("Unban @$u?", "Unban @$u? They can join again with an invite" + (if (k?.inviteOnly == true) "." else " or from Discover."), "Unban") {
            run("srvset") { api.unban(id, u); ui.flash("srvset", "@$u was unbanned."); loadSettings(id) }
        }
    }

    fun addChannel(id: String, name: String, topic: String) {
        if (name.isBlank()) { ui.flash("newchan", "Give the channel a name.", true); return }
        run("newchan") {
            val r = api.addChannel(id, name.trim(), topic.trim())
            ui.flash("newchan", null)
            ensureCommunity(id)
            ui.pages.removeAll { it is Page.NewChannel }
            r.s("id")?.let { ch -> if (ui.page is Page.ServerSettings) loadSettings(id) else c.openServer(id, ch) }
        }
    }

    fun moveRole(id: String, roleId: String, up: Boolean) = run("srvset") { api.updateRole(id, roleId, buildJsonObject { put("move", if (up) "up" else "down") }); afterRoles(id) }

    fun setMemberPerm(id: String, perm: String, on: Boolean) = run("srvset") {
        val cur = srvRoles?.memberPerms.orEmpty()
        api.setMemberPerms(id, if (on) (cur + perm).distinct() else cur - perm)
        afterRoles(id)
    }

    fun saveRole(id: String, roleId: String?, name: String, color: String, perms: List<String>, done: () -> Unit) {
        if (name.isBlank()) { ui.flash("role", "Give the role a name.", true); return }
        run("role") {
            val body = JsonObject(mapOf("name" to JsonPrimitive(name.trim()), "color" to JsonPrimitive(color), "perms" to JsonArray(perms.map(::JsonPrimitive))))
            if (roleId != null) api.updateRole(id, roleId, body) else api.createRole(id, body)
            ui.flash("role", null); done(); ui.toast(if (roleId != null) "Role saved" else "Role created"); afterRoles(id)
        }
    }

    fun deleteRole(id: String, r: CustomRole, done: () -> Unit) =
        ui.confirm("Delete role?", "Delete the role \u201c${r.name}\u201d? People who have it keep their membership.", "Delete", danger = true) {
            run("role") { api.deleteRole(id, r.id); done(); ui.toast("Role deleted"); afterRoles(id) }
        }

    private suspend fun afterRoles(id: String) {
        c.cache.set("mem:$id", JsonNull)
        ensureCommunity(id)
        if (ui.pages.any { it is Page.ServerSettings }) loadSettings(id)
        if (members?.first == id) loadMembers(id)
    }

    // ---- members (membersPanelHTML / openMember: message, mention, report, role, custom roles, kick, ban) ----

    var members by mutableStateOf<Pair<String, Members?>?>(null); private set

    fun openMembers(id: String) { ui.push(Page.Members(id)); loadMembers(id) }

    fun loadMembers(id: String) {
        val cached = Members.of(c.cache["mem:$id"])
        members = id to cached
        scope.launch {
            try { val j = api.members(id); c.cache.set("mem:$id", j); members = id to Members.of(j) }
            catch (e: FsError) { if (e.signedOut) c.failed(e) else if (cached == null) members = id to null }
            if (srvRoles == null && community(id)?.me?.can("roles") == true) srvRoles = runCatching { Roles.of(api.roles(id)) }.getOrNull()
        }
    }

    fun setRole(id: String, u: String, role: String) = run {
        api.setMemberRole(id, u, role)
        ui.toast("@$u is now " + mapOf("admin" to "an Admin", "mod" to "a Moderator", "member" to "a Member")[role])
        loadMembers(id)
    }

    fun toggleRole(id: String, u: String, roleId: String, on: Boolean) = run { api.giveRole(id, u, roleId, on); loadMembers(id) }

    fun kick(id: String, u: String) {
        val k = community(id)
        ui.confirm("Kick @$u?", "Remove @$u from ${k?.name ?: "this server"}? They can come back with an invite.", "Kick", danger = true) {
            run { api.kickMember(id, u); ui.sheet = null; ui.toast("@$u was removed from the server."); loadMembers(id) }
        }
    }

    fun ban(id: String, u: String) {
        val k = community(id)
        ui.prompt("Ban @$u?", "Ban @$u from ${k?.name ?: "this server"}? They're removed now and can't rejoin until someone unbans them. Add a reason (optional).", "Ban", "Reason (optional)", danger = true) { reason ->
            run { api.banMember(id, u, reason.trim()); ui.sheet = null; ui.toast("@$u is banned."); loadMembers(id) }
        }
    }

    // ---- account setup and my settings (accountFormHTML / claim / profile / privacy / calls prefs) ----

    var claiming by mutableStateOf(false); private set

    /** POST /account, then saves the session where the web keeps it (bibley_account_v1) and tells the web to adopt it. */
    fun claim(name: String, username: String) {
        if (claiming) return
        claiming = true; ui.flash("auth", null)
        scope.launch {
            try {
                val j = api.createAccount(username, name)
                val token = j.s("token") ?: throw FsError("Something went wrong.")
                val acct = JsonObject(mapOf("auto" to JsonPrimitive(true), "since" to JsonPrimitive(c.now()), "token" to JsonPrimitive(token), "user" to (j["user"] ?: JsonNull), "srv" to JsonPrimitive("cf")))
                c.kv.put(WebKeys.ACCOUNT, acct.text())
                c.platform.runWeb("(function(){var a=" + acct.text() + ";try{if(window.BibleySync&&BibleySync.adopt)BibleySync.adopt({token:a.token,user:a.user,srv:'cf'});else localStorage.setItem('bibley_account_v1',JSON.stringify(a))}catch(e){}})()")
                c.restart()
                val un = j["user"].obj()?.s("username") ?: username
                c.selectSection(Section.Friends)
                ui.flash("friends", "Welcome, @$un. Search for friends by their @username.")
            } catch (e: FsError) { ui.flash("auth", err(e), true) } finally { claiming = false }
        }
    }

    var profile by mutableStateOf<JsonObject?>(null); private set

    fun loadProfile() {
        profile = c.cache["me"].obj()?.get("profile").obj()
        scope.launch {
            try { val j = api.me(); profile = j["profile"].obj(); c.cache.set("me", JsonObject(mapOf("user" to (j["user"] ?: JsonNull), "profile" to (j["profile"] ?: JsonNull)))); c.saveSoon(); c.fromCache() }
            catch (e: FsError) { if (e.signedOut) c.failed(e) }
        }
    }

    fun saveProfile(patch: JsonObject, flashKey: String, okMsg: String?) = run(flashKey) {
        val p = api.saveProfile(patch) ?: return@run
        applyProfile(p)
        if (okMsg != null) ui.flash(flashKey, okMsg)
    }

    /** A saved profile from the Worker (Save Changes, a switch, the picture picker) becomes the one every screen shows. */
    suspend fun applyProfile(p: JsonObject) {
        profile = p
        val me = c.cache["me"].obj()
        c.cache.set("me", JsonObject((me ?: JsonObject(emptyMap())) + ("profile" to p))); c.saveSoon(); c.fromCache()
        (p["shareReading"] as? JsonPrimitive)?.content?.let { if (it == "true" || it == "false") c.kv.put(FsKeys.SHARE_READING, if (it == "true") "1" else "0") }
    }

    // ---- the Calls settings (the web's prefs(), kept in bibley_fs_prefs_v1; Clean my voice in bibley_voiceclean_v1) ----

    var prefs by mutableStateOf<JsonObject>(JsonObject(emptyMap())); private set
    var voiceClean by mutableStateOf(true); private set

    suspend fun loadPrefs() {
        prefs = runCatching { BibleyJson.parseToJsonElement(c.kv.get(FsPrefs.KEY) ?: "{}") }.getOrNull().obj() ?: JsonObject(emptyMap())
        voiceClean = (runCatching { BibleyJson.parseToJsonElement(c.kv.get(FsPrefs.VOICECLEAN) ?: "{}") }.getOrNull().obj()?.get("on") as? JsonPrimitive)?.content != "false"
    }

    fun pref(k: String): Boolean = (prefs[k] as? JsonPrimitive)?.content?.let { it == "true" } ?: (FsPrefs.DEFAULTS[k] == true)

    fun setPref(k: String, v: Boolean) {
        prefs = JsonObject(prefs + (k to JsonPrimitive(v)))
        scope.launch { c.kv.put(FsPrefs.KEY, prefs.text()) }
    }

    fun switchVoiceClean(on: Boolean) {
        voiceClean = on
        scope.launch {
            val o = runCatching { BibleyJson.parseToJsonElement(c.kv.get(FsPrefs.VOICECLEAN) ?: "{}") }.getOrNull().obj() ?: JsonObject(emptyMap())
            c.kv.put(FsPrefs.VOICECLEAN, JsonObject(o + ("on" to JsonPrimitive(on))).text())
        }
    }
}

internal fun JsonElement?.isNullJson() = this == null || this is JsonNull
