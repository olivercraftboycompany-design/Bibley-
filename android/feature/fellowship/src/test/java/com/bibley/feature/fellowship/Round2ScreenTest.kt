package com.bibley.feature.fellowship

import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Round 2 screens driven like a person uses them, on mocked Worker data (no real account): friends, shared notes (live),
 * Discover, the message sheet and emoji picker, replies, server settings, members, invites, new chat / add server, and
 * the call room and incoming-call card (with a fake WebRTC). Light + dark screenshots at 411 dp.
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class Round2ScreenTest {
    @get:Rule val compose = createComposeRule()

    private val t0 = 1_767_200_900_000L
    private val nav = RecordingNav()
    private val media = FakeMedia()
    private lateinit var http: FakeHttp
    private lateinit var c: FellowshipController

    private val notes = """[{"id":"n1","title":"Romans 8 study","kind":"direct","collaborators":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth Abara"}],"preview":"There is therefore now no condemnation...","updated":1767200500000},
        {"id":"n2","title":"Youth group prayer list","kind":"group","collaborators":[{"username":"oliver","name":"Oliver"},{"username":"ana","name":"Ana"},{"username":"sam","name":"Sam"}],"preview":"","updated":1767000000000}]"""
    private val friendsFull = """{"ok":true,"friends":[{"username":"ruth","name":"Ruth Abara","online":true,"status":"Reading Psalms","reading":{"b":18,"chapter":23,"verse":1,"version":"kjv","at":1767200600000}},
        {"username":"ana","name":"Ana Lopez","online":true},{"username":"sam","name":"Samuel Kim","online":false}],
        "requests":[{"id":"r1","dir":"in","user":{"username":"eli","name":"Eli Brooks"}},{"id":"r2","dir":"out","user":{"username":"zoe","name":"Zoe Park"}}],"blocked":[]}"""
    private val ownerCom = COMMUNITY.replace("\"isOwner\":false", "\"isOwner\":true,\"me\":{\"role\":\"owner\",\"label\":\"Owner\",\"perms\":[\"roles\",\"kick\",\"ban\",\"del\",\"chans\",\"everyone\",\"invites\"],\"rank\":1000}")
    private val members = """{"ok":true,"members":[{"username":"oliver","name":"Oliver","role":"Owner","roleKey":"owner","rank":1000,"online":true,"color":"gold"},
        {"username":"ana","name":"Ana Lopez","role":"Moderator","roleKey":"mod","rank":500,"online":true,"color":"teal"},
        {"username":"ruth","name":"Ruth Abara","role":"Member","roleKey":"member","rank":100,"online":true,"top":{"id":"r1","name":"Prayer Team"},"roles":[{"id":"r1","name":"Prayer Team","color":"sage"}],"color":"sage","reading":{"b":42,"chapter":3,"verse":16,"at":1767200600000}},
        {"username":"sam","name":"Samuel Kim","role":"Member","roleKey":"member","rank":0,"online":false}],"me":{"role":"owner","perms":["roles","kick","ban","del","chans","everyone","invites"],"rank":1000}}"""

    private fun routes() = workerRoutes { m, p, _ ->
        when {
            p.contains("/reactions/") -> """{"ok":true,"reactions":[{"e":"\uD83D\uDE4F","n":2,"users":["oliver","sam"]},{"e":"\u2764\uFE0F","n":1,"users":["oliver"]}]}"""
            p == "/notes" -> """{"ok":true,"notes":$notes}"""
            p == "/notes/n1" -> """{"ok":true,"id":"n1","title":"Romans 8 study","body":"There is therefore now no condemnation to them which are in Christ Jesus.\n\nv.28: all things work together for good.","version":3,"kind":"direct","collaborators":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth Abara"}],"isOwner":true,"chatId":"c-ruth","updated":1767200500000,"updatedByUser":{"name":"Ruth Abara"}}"""
            p == "/notes/n1/live" -> """{"ok":true,"peers":[{"username":"ruth","name":"Ruth Abara","typing":true,"caret":[10,10]}]}"""
            p.startsWith("/friends") && m == "GET" -> friendsFull
            p.startsWith("/communities/public") -> """{"ok":true,"communities":[{"id":"k-open","name":"Open Bible Readers","about":"A chapter a day, together","members":1240,"channelCount":5,"joined":false},{"id":"k-grace","name":"Grace Church Youth","about":"Reading together","members":41,"channelCount":3,"joined":true}]}"""
            p == "/communities/k-grace" && m == "GET" -> ownerCom
            p == "/communities/k-grace/members" -> members
            p == "/communities/k-grace/invites" && m == "POST" -> """{"ok":true,"code":"htkzmak2","maxUses":0,"expires":null}"""
            p == "/communities/k-grace/invites" -> """{"ok":true,"invites":[{"code":"htkzmak2","by":{"username":"oliver"},"uses":4,"maxUses":0},{"code":"q1w2e3r4","by":{"username":"ana"},"uses":1,"maxUses":1,"expires":1767300000000}]}"""
            p == "/communities/k-grace/roles" -> """{"ok":true,"me":{"role":"owner","rank":1000,"perms":["roles","kick","ban","del","chans","everyone","invites"]},"builtin":[{"key":"owner","label":"Owner","color":"gold"},{"key":"admin","label":"Admin","perms":["roles","kick","ban","del","chans"]},{"key":"mod","label":"Moderator","color":"teal","perms":["kick","del"]},{"key":"member","label":"Member"}],"roles":[{"id":"r1","name":"Prayer Team","color":"sage","perms":["everyone"],"rank":100,"members":6}],"memberPerms":["invites"]}"""
            p == "/communities/k-grace/bans" -> """{"ok":true,"bans":[{"user":{"username":"spammer","name":"Spam Account"},"by":"ana","at":1767100000000,"reason":"links"}]}"""
            else -> null
        }
    }

    private fun open(look: BibleyLook, kv: InMemoryKvStore = signedInKv()) {
        http = FakeHttp(routes())
        c = FellowshipController(CoroutineScope(SupervisorJob() + Dispatchers.Main), FsApi(http, kv, base = "https://api.test"), kv, FakeLive(), clock = { t0 }, media = media)
        runBlocking { c.start() }
        compose.setContent { BibleyTheme(look) { FellowshipScreen(c, nav, now = { t0 }) } }
        c.resume(); compose.await { http.paths("/bootstrap").isNotEmpty() && c.chats != null }
        compose.waitForIdle()
    }

    private fun shot(name: String) {
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }

    private fun done() { c.social.closeNote(); c.calls.end(); c.pause(); compose.waitForIdle() }

    // ---- scenes ----

    private fun friends() { c.selectSection(Section.Friends); compose.await { c.social.friends?.friends?.any { it.reading != null } == true } }
    private fun notesList() { c.selectSection(Section.Notes); compose.await { c.social.notes?.size == 2 } }
    private fun discover() { c.selectSection(Section.Discover); compose.await { c.social.pub?.size == 2 } }
    private fun msgSheet() { c.openChat("c-ruth"); compose.await { c.room?.messages?.size == 5 }; compose.onNodeWithTag("msg-3").performTouchInput { longClick() }; compose.onNodeWithTag("msg-sheet").assertExists() }
    private fun picker() { msgSheet(); compose.onNodeWithContentDescription("More reactions").performClick(); compose.onNodeWithTag("picker").assertExists() }
    private fun reply() { c.openChat("c-ruth"); compose.await { c.room?.messages?.size == 5 }; c.startReply("m3"); c.updateDraft("Amen, that verse") }
    private fun srvSettings() { c.selectServer("k-grace"); compose.await { c.community?.isOwner == true }; c.social.openSettings("k-grace"); compose.await { c.social.srvBans != null && c.social.srvRoles != null } }
    private fun membersPage() { c.selectServer("k-grace"); compose.await { c.community != null }; c.social.openMembers("k-grace"); compose.await { c.social.members?.second != null } }
    private fun invitePage() { c.selectServer("k-grace"); compose.await { c.community != null }; c.social.openInvite("k-grace"); compose.await { c.social.invite != null && c.social.friends != null } }
    private fun note() { c.social.openNote("n1"); compose.await { c.social.note != null && c.social.notePeers.isNotEmpty() } }
    private fun call() {
        val call = BibleyJson.parseToJsonElement("""{"id":"call1","kind":"friend","title":"Ruth Abara","myState":"joined","people":[{"username":"oliver","name":"Oliver","role":"Caller"},{"username":"ruth","name":"Ruth Abara","role":"Joined","muted":true}]}""").jsonObject
        c.calls.setCall(call, "active"); c.calls.expand()
        c.calls.syncPassage("John 3:16")
        compose.await { c.calls.micState == "on" }
    }
    private fun incoming() {
        c.calls.setCall(BibleyJson.parseToJsonElement("""{"id":"call9","kind":"friend","title":"Ana","myState":"ringing","callerUser":{"username":"ana","name":"Ana Lopez"},"people":[{"username":"ana","name":"Ana Lopez"}]}""").jsonObject, "incoming")
        compose.await { c.calls.incoming }
    }

    @Test fun friendsLight() { open(BibleyLook.LIGHT); friends(); shot("fellowship-friends-light"); done() }
    @Test fun friendsDark() { open(BibleyLook.DARK); friends(); shot("fellowship-friends-dark"); done() }
    @Test fun notesLight() { open(BibleyLook.LIGHT); notesList(); shot("fellowship-notes-light"); done() }
    @Test fun notesDark() { open(BibleyLook.DARK); notesList(); shot("fellowship-notes-dark"); done() }
    @Test fun noteLight() { open(BibleyLook.LIGHT); note(); shot("fellowship-note-live-light"); done() }
    @Test fun noteDark() { open(BibleyLook.DARK); note(); shot("fellowship-note-live-dark"); done() }
    @Test fun discoverLight() { open(BibleyLook.LIGHT); discover(); shot("fellowship-discover-light"); done() }
    @Test fun discoverDark() { open(BibleyLook.DARK); discover(); shot("fellowship-discover-dark"); done() }
    @Test fun msgSheetLight() { open(BibleyLook.LIGHT); msgSheet(); shot("fellowship-message-actions-light"); done() }
    @Test fun msgSheetDark() { open(BibleyLook.DARK); msgSheet(); shot("fellowship-message-actions-dark"); done() }
    @Test fun pickerLight() { open(BibleyLook.LIGHT); picker(); shot("fellowship-emoji-picker-light"); done() }
    @Test fun pickerDark() { open(BibleyLook.DARK); picker(); shot("fellowship-emoji-picker-dark"); done() }
    @Test fun replyLight() { open(BibleyLook.LIGHT); reply(); shot("fellowship-reply-light"); done() }
    @Test fun replyDark() { open(BibleyLook.DARK); reply(); shot("fellowship-reply-dark"); done() }
    @Test fun settingsLight() { open(BibleyLook.LIGHT); srvSettings(); shot("fellowship-server-settings-light"); done() }
    @Test fun settingsDark() { open(BibleyLook.DARK); srvSettings(); shot("fellowship-server-settings-dark"); done() }
    @Test fun membersLight() { open(BibleyLook.LIGHT); membersPage(); shot("fellowship-members-light"); done() }
    @Test fun membersDark() { open(BibleyLook.DARK); membersPage(); shot("fellowship-members-dark"); done() }
    @Test fun inviteLight() { open(BibleyLook.LIGHT); invitePage(); shot("fellowship-invite-light"); done() }
    @Test fun inviteDark() { open(BibleyLook.DARK); invitePage(); shot("fellowship-invite-dark"); done() }
    @Test fun callLight() { open(BibleyLook.LIGHT); call(); shot("fellowship-call-light"); done() }
    @Test fun callDark() { open(BibleyLook.DARK); call(); shot("fellowship-call-dark"); done() }
    @Test fun incomingLight() { open(BibleyLook.LIGHT); incoming(); shot("fellowship-incoming-call-light"); done() }
    @Test fun incomingDark() { open(BibleyLook.DARK); incoming(); shot("fellowship-incoming-call-dark"); done() }
    @Test fun addServerLight() { open(BibleyLook.LIGHT); c.ui.push(Page.AddServer); shot("fellowship-add-server-light"); done() }
    @Test fun addServerDark() { open(BibleyLook.DARK); c.ui.push(Page.AddServer); shot("fellowship-add-server-dark"); done() }

    // ---- interactions ----

    @Test fun reactFromTheSheetAndChipToggles() {
        open(BibleyLook.LIGHT); msgSheet()
        compose.onNodeWithTag("quick-\u2764\uFE0F").performClick()
        compose.await { http.requests.any { it.method == "PUT" && it.path.startsWith("/chats/c-ruth/message/m3/reactions/") } }
        compose.onNodeWithTag("rx-3-\uD83D\uDE4F").performClick() // my 🙏: taking it back
        compose.await { http.requests.any { it.method == "DELETE" && it.path.startsWith("/chats/c-ruth/message/m3/reactions/") } }
        done()
    }

    @Test fun reportFromTheSheet() {
        open(BibleyLook.LIGHT); msgSheet()
        compose.onNodeWithTag("x-report").performClick()
        compose.onNodeWithTag("report-send").performScrollTo().performClick()
        compose.onNodeWithText("Choose a reason.").assertExists()
        compose.onNodeWithTag("reason-spam").performScrollTo().performClick()
        compose.onNodeWithTag("report-send").performScrollTo().performClick()
        compose.await { http.paths("/reports").isNotEmpty() }
        assertEquals("""{"reason":"spam","note":"","message":"m3"}""", http.paths("/reports").single().body)
        done()
    }

    @Test fun friendRowsMessageCallAndNote() {
        open(BibleyLook.LIGHT); friends()
        compose.onNodeWithContentDescription("More for Ruth Abara").performClick()
        compose.onNodeWithText("Remove Friend").assertExists()
        compose.onNodeWithContentDescription("Ruth Abara is on Psalm 23:1, 5m ago. Open in the Bible").assertExists()
        compose.onNodeWithContentDescription("Message Ruth Abara").performClick()
        compose.await { c.room?.key == "chat:c-ruth" }
        done()
    }

    @Test fun createAServerFromTheRail() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Add a Server").performClick()
        compose.onNodeWithTag("create-own").performClick()
        compose.onNodeWithTag("srv-name").performTextInput("Tuesday Group")
        compose.onNodeWithTag("srv-create").performClick()
        compose.await { http.requests.any { it.method == "POST" && it.path == "/communities" } }
        assertTrue(http.requests.first { it.method == "POST" && it.path == "/communities" }.body!!.contains("Tuesday Group"))
        done()
    }

    @Test fun serverMenuAndMemberSheet() {
        open(BibleyLook.LIGHT); c.selectServer("k-grace"); compose.await { c.community?.isOwner == true }
        compose.onNodeWithTag("server-menu-open").performClick()
        compose.onNodeWithTag("m-members").performClick()
        compose.await { c.social.members?.second != null }
        compose.onNodeWithTag("member-sam").performClick()
        compose.onNodeWithTag("member-sheet").assertExists()
        compose.onNodeWithTag("x-kick").performClick()
        compose.onNodeWithTag("dialog-ok").performClick()
        compose.await { http.requests.any { it.path == "/communities/k-grace/members/sam/kick" } }
        done()
    }

    @Test fun incomingCardAnswers() {
        open(BibleyLook.LIGHT); incoming()
        compose.onNodeWithTag("call-accept").performClick()
        compose.await { http.requests.any { it.path == "/calls/call9/accept" } }
        done()
    }
}
