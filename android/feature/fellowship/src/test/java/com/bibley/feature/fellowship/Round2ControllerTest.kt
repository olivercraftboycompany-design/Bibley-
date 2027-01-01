package com.bibley.feature.fellowship

import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Round 2 against a fake Worker on virtual time: message actions (react, reply, edit, delete, report), friends,
 * new chats, servers (create, join by invite, invites, settings, members, roles, kick, ban), shared notes and account
 * setup, each checked against the exact endpoint and body bibley-api.js sends. No real account is touched.
 */
@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class Round2ControllerTest {
    private val t0 = 1_767_200_900_000L
    private val live = FakeLive()

    private fun TestScope.controller(kv: InMemoryKvStore = signedInKv(), http: FakeHttp) =
        FellowshipController(backgroundScope, FsApi(http, kv, base = "https://api.test"), kv, live, clock = { t0 + testScheduler.currentTime }, jitter = { 0 })

    private suspend fun TestScope.inChat(c: FellowshipController) { c.start(); c.resume(); runCurrent(); c.openChat("c-ruth"); runCurrent() }

    @Test fun reactIsOptimisticThenSettlesOnTheWorker() = runTest {
        val http = FakeHttp(workerRoutes { m, p, _ -> if (m == "PUT" && p.contains("/reactions/")) """{"ok":true,"reactions":[{"e":"🙏","n":3,"users":["oliver","sam","ana"]}]}""" else null })
        val c = controller(http = http); inChat(c)
        c.toggleReaction("m3", "🙏") // I already reacted with 🙏: this takes it back at once
        assertEquals(1, c.findMsg("m3")!!.reactions.first { it.emoji == "🙏" }.count)
        runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/chats/c-ruth/message/m3/reactions/%F0%9F%99%8F" })
        c.toggleReaction("m1", "❤️"); runCurrent()
        assertTrue("a new reaction is a PUT", http.requests.any { it.method == "PUT" && it.path == "/chats/c-ruth/message/m1/reactions/%E2%9D%A4%EF%B8%8F" })
        assertEquals("the Worker's answer wins", 3, c.findMsg("m1")!!.reactions.single().count)
    }

    @Test fun replyCarriesReplyToAndThePingSwitch() = runTest {
        val http = FakeHttp(workerRoutes()); val c = controller(http = http); inChat(c)
        c.startReply("m3")
        assertEquals("m3", c.compose!!.reply!!.id); assertTrue(c.compose!!.ping)
        c.togglePing()
        c.updateDraft("Amen to that"); c.send(); runCurrent()
        assertEquals("""{"text":"Amen to that","verse":null,"replyTo":"m3","replyPing":false}""", http.paths("/chats/c-ruth/messages").single().body)
        assertNull(c.compose)
    }

    @Test fun editSavesWithPatchAndEmptyEditAsksToDelete() = runTest {
        val http = FakeHttp(workerRoutes { m, p, b -> if (m == "PATCH" && p == "/chats/c-ruth/message/m2") """{"ok":true,"message":${msg(2, "oliver", "Oliver", "Yes, finished John 3 and 4.", extra = ""","edited":1767200999000""")}}""" else null })
        val c = controller(http = http); inChat(c)
        c.updateDraft("half typed")
        c.startEdit("m2")
        assertEquals("Yes, just finished John 3.", c.draft)
        c.updateDraft("Yes, finished John 3 and 4."); c.send(); runCurrent()
        assertEquals("""{"text":"Yes, finished John 3 and 4."}""", http.requests.single { it.method == "PATCH" }.body)
        assertEquals("Yes, finished John 3 and 4.", c.findMsg("m2")!!.text)
        assertEquals("the draft I had comes back", "half typed", c.draft)
        c.startEdit("m2"); c.updateDraft(""); c.send()
        assertEquals("Delete message?", c.ui.dialog!!.title)
        c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/chats/c-ruth/message/m2" && it.body == null })
        assertTrue(c.findMsg("m2")!!.deleted)
    }

    @Test fun deleteOthersNeedsTheDelPermissionAndRank() = runTest {
        val kv = signedInKv(webCache(""","com:k-grace":{"id":"k-grace","name":"Grace","joined":true,"channels":[],"me":{"role":"mod","perms":["del"],"rank":500}},"mem:k-grace":{"members":[{"username":"ana","name":"Ana","rank":0},{"username":"pastor","name":"Pastor","rank":900}],"me":{"perms":["del"],"rank":500}}"""))
        val http = FakeHttp(workerRoutes { m, p, _ -> if (m == "GET" && p == "/communities/k-grace") COMMUNITY.replace("\"isOwner\":false", "\"isOwner\":false,\"me\":{\"role\":\"mod\",\"perms\":[\"del\"],\"rank\":500}") else null })
        val c = controller(kv, http)
        c.start(); c.resume(); runCurrent()
        c.selectServer("k-grace"); runCurrent(); c.openChannel("k-grace", "ch-general"); runCurrent()
        val ana = c.findMsg("m30")!!
        assertTrue(c.canModDelete(ana))
        assertFalse("a higher rank can't be moderated", c.canModDelete(ana.copy(sender = FsUser(null, "pastor", "Pastor", false))))
        c.deleteMessage("m30"); assertTrue(c.ui.dialog!!.message.contains("logged for Bibley")); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/communities/k-grace/channels/ch-general/message/m30" })
    }

    @Test fun reportSendsReasonNoteAndMessage() = runTest {
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p == "/reports") """{"ok":true,"already":false}""" else null }); val c = controller(http = http); inChat(c)
        assertFalse(c.report("spam", "  links  ", "m1", "ruth", null))
        assertEquals("""{"reason":"spam","note":"links","message":"m1"}""", http.paths("/reports").single().body)
        c.report("harassment", "", null, "ruth", "k-grace")
        assertEquals("""{"reason":"harassment","note":"","username":"ruth","community":"k-grace"}""", http.paths("/reports").last().body)
    }

    @Test fun mentionAutocompleteInAChannel() = runTest {
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p == "/communities/k-grace/members") """{"ok":true,"members":[{"username":"ana","name":"Ana Lopez","role":"Moderator","roleKey":"mod","rank":500},{"username":"oliver","name":"Oliver"}],"me":{"perms":["everyone"],"rank":0}}""" else null })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.selectServer("k-grace"); runCurrent(); c.openChannel("k-grace", "ch-general"); runCurrent()
        c.updateDraft("hi @an"); runCurrent()
        assertEquals(listOf("ana"), c.acItems.map { it.username })
        c.pickMention(c.acItems.single()); assertEquals("hi @ana ", c.draft)
        c.updateDraft("@"); runCurrent()
        assertTrue(c.acItems.any { it.username == "everyone" && it.special })
    }

    @Test fun friendsRequestsAndSearch() = runTest {
        val http = FakeHttp(workerRoutes { m, p, _ ->
            when {
                p.startsWith("/users/search") -> """{"ok":true,"users":[{"username":"eli","name":"Eli","relation":"incoming","requestId":"r1"},{"username":"zed","name":"Zed","relation":"none"}]}"""
                m == "POST" && p == "/friends/requests" -> """{"ok":true,"status":"pending"}"""
                else -> null
            }
        })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.selectSection(Section.Friends); runCurrent()
        assertEquals(3, c.social.friends!!.friends.size)
        c.social.searchQ = "e"; c.social.searchUsers(); runCurrent()
        assertTrue(http.requests.any { it.path == "/users/search?q=e" })
        c.social.sendRequest("zed"); runCurrent()
        assertEquals("""{"username":"zed"}""", http.requests.single { it.method == "POST" && it.path == "/friends/requests" }.body)
        assertEquals("Friend request sent to @zed.", c.ui.flashes["friends"]!!.msg)
        c.social.acceptRequest("r1"); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/friends/requests/r1/accept" })
        c.social.removeFriend("sam"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/friends/sam" })
        c.social.block("ana"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/friends/ana/block" })
    }

    @Test fun messageAFriendWithoutAChatOpensOne() = runTest {
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p == "/chats/direct") """{"ok":true,"id":"c-ruth"}""" else null })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.messageFriend("ana"); runCurrent()
        assertEquals("""{"username":"ana"}""", http.paths("/chats/direct").single().body)
        assertEquals("chat:c-ruth", c.room!!.key)
    }

    @Test fun createAServerAndInvite() = runTest {
        val http = FakeHttp(workerRoutes { m, p, _ ->
            when {
                m == "POST" && p == "/communities" -> """{"ok":true,"id":"k-new"}"""
                m == "POST" && p == "/communities/k-new/invites" -> """{"ok":true,"code":"abc12345","maxUses":0,"expires":null}"""
                p.startsWith("/communities/k-new") -> """{"ok":true,"id":"k-new","name":"Home Group","visibility":"invite","members":1,"joined":true,"isOwner":true,"channels":[{"id":"ch-1","name":"general"}]}"""
                else -> null
            }
        })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.social.createServer("", "", "invite"); assertTrue(c.ui.flashes["newcom"]!!.err)
        c.social.createServer(" Home Group ", "Tuesdays", "invite"); runCurrent()
        assertEquals("""{"name":"Home Group","about":"Tuesdays","visibility":"invite"}""", http.requests.single { it.method == "POST" && it.path == "/communities" }.body)
        assertEquals(Page.Invite("k-new"), c.ui.page)
        assertEquals("abc12345", c.social.invite!!.code)
        c.social.newInvite("k-new", 24, 0); runCurrent()
        assertEquals("""{"fresh":true,"expiresHours":24,"maxUses":0}""", http.requests.last { it.path == "/communities/k-new/invites" }.body)
    }

    @Test fun joinByInviteLinkOrCode() = runTest {
        val http = FakeHttp(workerRoutes { m, p, _ ->
            when {
                m == "GET" && p == "/invites/htkzmak2" -> """{"ok":true,"invite":{"code":"htkzmak2"},"community":{"id":"k-plan","name":"Bible in a Year","visibility":"invite","members":12,"joined":false}}"""
                m == "POST" && p == "/invites/htkzmak2/join" -> """{"ok":true,"id":"k-plan","already":false}"""
                else -> null
            }
        })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        assertEquals("htkzmak2", FsApi.inviteCode("https://olivercraftboycompany-design.github.io/Bibley-/?invite=hTKzmak2"))
        c.social.joinCode("https://x.test/?invite=hTKzmak2"); runCurrent()
        assertEquals(Page.JoinInvite("htkzmak2"), c.ui.page)
        assertEquals("Bible in a Year", c.social.invitePreview!!["community"]!!.jsonObject["name"]!!.jsonPrimitive.content)
        c.social.acceptInvite("htkzmak2"); runCurrent()
        assertEquals(Section.Server("k-plan"), c.section); assertNull(c.ui.page)
    }

    @Test fun serverSettingsRolesBansInvites() = runTest {
        val com = """{"ok":true,"id":"k-grace","name":"Grace Church Youth","about":"Reading","visibility":"public","members":41,"joined":true,"isOwner":true,"me":{"role":"owner","perms":["roles","kick","ban","del","chans","everyone","invites"],"rank":1000},"channels":[{"id":"ch-general","name":"general"}]}"""
        val http = FakeHttp(workerRoutes { m, p, _ ->
            when {
                p == "/communities/k-grace/invites" && m == "GET" -> """{"ok":true,"invites":[{"code":"aaa11111","by":{"username":"oliver"},"uses":2,"maxUses":0}]}"""
                p == "/communities/k-grace/roles" && m == "GET" -> """{"ok":true,"me":{"role":"owner","rank":1000,"perms":["roles"]},"builtin":[{"key":"owner","label":"Owner"},{"key":"admin","label":"Admin","perms":["kick"]},{"key":"member","label":"Member"}],"roles":[{"id":"r1","name":"Prayer Team","color":"sage","perms":[],"rank":100,"members":3}],"memberPerms":["invites"]}"""
                p == "/communities/k-grace/bans" -> """{"ok":true,"bans":[{"user":{"username":"troll","name":"Troll"},"by":"oliver","at":1767000000000,"reason":"spam"}]}"""
                p == "/communities/k-grace" && m == "GET" -> com
                else -> null
            }
        })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.social.openSettings("k-grace"); runCurrent()
        assertEquals(1, c.social.srvInvites!!.size); assertEquals("Prayer Team", c.social.srvRoles!!.roles.single().name); assertEquals("troll", c.social.srvBans!!.single().username)
        c.social.saveServer("k-grace", "Grace Youth", "", "invite"); runCurrent()
        assertEquals("""{"name":"Grace Youth","about":"","visibility":"invite"}""", http.requests.single { it.method == "PATCH" && it.path == "/communities/k-grace" }.body)
        c.social.revokeInvite("k-grace", "aaa11111"); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/invites/aaa11111" })
        c.social.setMemberPerm("k-grace", "everyone", true); runCurrent()
        assertEquals("""{"perms":["invites","everyone"]}""", http.requests.single { it.path == "/communities/k-grace/roles/member" }.body)
        c.social.moveRole("k-grace", "r1", true); runCurrent()
        assertEquals("""{"move":"up"}""", http.requests.single { it.path == "/communities/k-grace/roles/r1" }.body)
        var done = false
        c.social.saveRole("k-grace", null, "Readers", "teal", listOf("invites"), { done = true }); runCurrent()
        assertEquals("""{"name":"Readers","color":"teal","perms":["invites"]}""", http.requests.single { it.method == "POST" && it.path == "/communities/k-grace/roles" }.body)
        assertTrue(done)
        c.social.unban("k-grace", "troll"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/communities/k-grace/bans/troll" })
        c.social.deleteServer("k-grace"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "DELETE" && it.path == "/communities/k-grace" })
        assertEquals(Section.Home, c.section)
    }

    @Test fun membersGroupsAndModeration() = runTest {
        val mem = """{"ok":true,"members":[{"username":"oliver","name":"Oliver","role":"Owner","roleKey":"owner","rank":1000,"online":true},
            {"username":"ana","name":"Ana","role":"Moderator","roleKey":"mod","rank":500,"online":false},{"username":"ben","name":"Ben","role":"Member","roleKey":"member","rank":0,"online":true},
            {"username":"cy","name":"Cy","role":"Member","roleKey":"member","rank":100,"top":{"id":"r1","name":"Prayer Team"},"roles":[{"id":"r1","name":"Prayer Team","color":"sage"}]},
            {"username":"al","name":"Al","role":"Member","roleKey":"member","rank":0,"online":false}],"me":{"role":"owner","perms":["roles","kick","ban"],"rank":1000}}"""
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p == "/communities/k-grace/members") mem else null })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.social.openMembers("k-grace"); runCurrent()
        val g = c.social.members!!.second!!.groups()
        assertEquals(listOf("Owner", "Moderators", "Prayer Team", "Members"), g.map { it.label })
        assertEquals("online first, then by name", listOf("ben", "al"), g.last().list.map { it.username })
        c.social.setRole("k-grace", "ben", "mod"); runCurrent()
        assertEquals("""{"role":"mod"}""", http.requests.single { it.path == "/communities/k-grace/members/ben" }.body)
        c.social.toggleRole("k-grace", "ben", "r1", true); runCurrent()
        assertTrue(http.requests.any { it.method == "PUT" && it.path == "/communities/k-grace/members/ben/roles/r1" })
        c.social.kick("k-grace", "al"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/communities/k-grace/members/al/kick" })
        c.social.ban("k-grace", "cy"); assertTrue(c.ui.dialog!!.prompt); c.ui.dialog!!.onOk(" spam "); runCurrent()
        assertEquals("""{"reason":"spam"}""", http.requests.single { it.path == "/communities/k-grace/members/cy/ban" }.body)
    }

    @Test fun discoverJoinAndLeave() = runTest {
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p.startsWith("/communities/public")) """{"ok":true,"communities":[{"id":"k-open","name":"Open Bible","members":200,"channelCount":4,"joined":false}]}""" else null })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.selectSection(Section.Discover); runCurrent()
        assertEquals("Open Bible", c.social.pub!!.single().name)
        c.social.pubQ = "open"; c.social.searchPublic(); runCurrent()
        assertTrue(http.requests.any { it.path == "/communities/public?q=open" })
        c.social.joinServer("k-grace"); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/communities/k-grace/join" })
        c.social.leaveServer("k-grace"); c.ui.dialog!!.onOk(""); runCurrent()
        assertTrue(http.requests.any { it.method == "POST" && it.path == "/communities/k-grace/leave" })
    }

    @Test fun sharedNoteLiveEditingMergesAndSaves() = runTest {
        val liveBodies = mutableListOf<String?>()
        val http = FakeHttp(workerRoutes { m, p, b ->
            when {
                p == "/notes/n1" -> """{"ok":true,"id":"n1","title":"Romans 8","body":"No condemnation.","version":3,"kind":"direct","collaborators":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth"}],"isOwner":true,"updated":1767200000000,"updatedByUser":{"name":"Ruth"}}"""
                p == "/notes/n1/live" -> { liveBodies += b; if (b?.contains("\"body\"") == true) """{"ok":true,"saved":true,"version":4,"peers":[{"username":"ruth","name":"Ruth","typing":true,"caret":[3,3]}]}""" else """{"ok":true,"peers":[]}""" }
                else -> null
            }
        })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.social.openNote("n1"); runCurrent()
        assertEquals("No condemnation.", c.social.noteBody.text)
        c.social.editNote(body = androidx.compose.ui.text.input.TextFieldValue("No condemnation. Verse 1.")); advanceTimeBy(400); runCurrent()
        assertTrue(liveBodies.any { it?.contains("\"base\":3") == true && it.contains("Verse 1.") })
        assertEquals(listOf("Ruth"), c.social.notePeers.map { it.name })
        c.social.closeNote(); runCurrent()
        assertTrue("leaving tells the others", liveBodies.last()!!.contains("\"leave\":true"))
    }

    @Test fun createNoteNeedsAFriend() = runTest {
        val http = FakeHttp(workerRoutes { m, p, _ -> if (m == "POST" && p == "/notes") """{"ok":true,"id":"n9"}""" else if (p == "/notes/n9") """{"ok":true,"id":"n9","title":"T","body":"","version":1,"collaborators":[]}""" else null })
        val c = controller(http = http); c.start(); c.resume(); runCurrent()
        c.social.createNote("T", emptyList(), null); assertTrue(c.ui.flashes["newnote"]!!.err)
        c.social.createNote("T", listOf("ruth"), "c-ruth"); runCurrent()
        assertEquals("""{"title":"T","members":["ruth"],"chatId":"c-ruth"}""", http.requests.single { it.method == "POST" && it.path == "/notes" }.body)
        assertEquals(Page.Note("n9"), c.ui.page)
        c.social.closeNote()
    }

    @Test fun accountSetupMakesTheAccountWhereTheWebKeepsIt() = runTest {
        val kv = InMemoryKvStore()
        val http = FakeHttp(workerRoutes { m, p, _ -> if (m == "POST" && p == "/account") """{"ok":true,"token":"$TOKEN","user":{"id":"$ME_ID","username":"oliver","display_name":"Oliver"}}""" else null })
        val c = controller(kv, http); c.start()
        assertEquals(Gate.NO_ACCOUNT, c.gate)
        val ran = mutableListOf<String>()
        c.platform = object : FsPlatform { override fun runWeb(script: String) { ran += script } }
        c.social.claim(" Oliver ", "@oliver"); runCurrent()
        val req = http.requests.first { it.path == "/account" }
        assertEquals("""{"username":"oliver","display_name":"Oliver"}""", req.body)
        assertNull("no token before there is an account", req.headers["Authorization"])
        val a = BibleyJson.parseToJsonElement(kv.get(WebKeys.ACCOUNT)!!).jsonObject
        assertEquals("cf", a["srv"]!!.jsonPrimitive.content); assertEquals(TOKEN, a["token"]!!.jsonPrimitive.content)
        assertTrue(ran.single().contains("BibleySync.adopt"))
        assertNull(c.gate); assertEquals(Section.Friends, c.section)
        assertTrue(http.paths("/bootstrap").isNotEmpty())
    }

    @Test fun workerErrorTextReachesThePerson() = runTest {
        val kv = InMemoryKvStore()
        val raw = object : com.bibley.core.network.Http, FsRawHttp {
            override suspend fun exchange(method: String, url: String, body: String?, headers: Map<String, String>) = FsResponse(409, """{"ok":false,"error":"That username is taken."}""")
            override suspend fun get(url: String, headers: Map<String, String>, timeoutMs: Int) = ByteArray(0)
            override suspend fun send(method: String, url: String, body: String?, headers: Map<String, String>, timeoutMs: Int) = ""
        }
        val c = FellowshipController(backgroundScope, FsApi(raw, kv, base = "https://api.test"), kv, live, clock = { t0 })
        c.start(); c.social.claim("Oliver", "oliver"); runCurrent()
        assertEquals("That username is taken.", c.ui.flashes["auth"]!!.msg)
    }

    @Test fun pauseKeepsPollingDuringACall() = runTest {
        val call = """{"id":"call1","kind":"friend","title":"Ruth","myState":"joined","people":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth"}]}"""
        val http = FakeHttp(workerRoutes { _, p, _ -> if (p.startsWith("/poll")) """{"ok":true,"s":1,"signals":[],"call":$call,"unread":0,"requests":0,"stamp":1}""" else null }); val c = controller(http = http)
        c.start(); c.resume(); runCurrent()
        c.calls.setCall(BibleyJson.parseToJsonElement("""{"id":"call1","kind":"friend","title":"Ruth","myState":"joined","people":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth"}]}""").jsonObject, "active")
        c.pause(); val before = http.paths("/poll").size
        advanceTimeBy(5000); runCurrent()
        assertTrue("the call's poll keeps going off screen", http.paths("/poll").size > before)
        assertNotNull(c.calls.id)
        c.calls.end(); advanceUntilIdle()
    }
}
