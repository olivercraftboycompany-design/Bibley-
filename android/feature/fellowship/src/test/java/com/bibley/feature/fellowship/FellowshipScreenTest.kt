package com.bibley.feature.fellowship

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyBottomBar
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Routes
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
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
 * Native Fellowship driven like a person uses it, on mocked Worker data (no real chats): the list with unread and
 * @mention badges (and the tab badge), a chat with live-style messages and sending, a server's channels, the
 * sign-in gate, and the web hand-offs. Light + dark screenshots at 411 dp.
 */
@OptIn(ExperimentalTestApi::class)
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class FellowshipScreenTest {
    @get:Rule val compose = createComposeRule()

    private val t0 = 1_767_200_900_000L
    private val nav = RecordingNav()
    private val live = FakeLive()
    private lateinit var http: FakeHttp
    private lateinit var kv: InMemoryKvStore
    private lateinit var c: FellowshipController
    private val passages = mutableListOf<FsVerse>()

    private fun open(look: BibleyLook, kvs: InMemoryKvStore = signedInKv(), resume: Boolean = true, withBar: Boolean = false) {
        kv = kvs
        http = FakeHttp(workerRoutes())
        c = FellowshipController(CoroutineScope(SupervisorJob() + Dispatchers.Main), FsApi(http, kv, base = "https://api.test"), kv, live, clock = { t0 })
        runBlocking { c.start() }
        compose.setContent {
            BibleyTheme(look) {
                Column(Modifier.fillMaxSize()) {
                    Box(Modifier.weight(1f)) { FellowshipScreen(c, nav, onOpenPassage = { passages += it }, now = { t0 }) }
                    if (withBar) BibleyBottomBar(Routes.FELLOWSHIP, {}, badges = mapOf(Routes.FELLOWSHIP to runBlocking { tabBadge(kv.get(FsKeys.CACHE), kv.get(com.bibley.core.model.store.WebKeys.ACCOUNT), c.mentions) }))
                }
            }
        }
        if (resume) { c.resume(); compose.await { http.paths("/bootstrap").isNotEmpty() && c.mentions.total > 0 } }
        compose.waitForIdle()
    }

    private fun shot(name: String) {
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }

    private fun pauseAfter() { c.pause(); compose.waitForIdle() }

    // ---- screenshots ----

    @Test fun chatsLight() { open(BibleyLook.LIGHT, withBar = true); compose.onNodeWithText("Ruth Abara").assertExists(); shot("fellowship-chats-light"); pauseAfter() }
    @Test fun chatsDark() { open(BibleyLook.DARK, withBar = true); shot("fellowship-chats-dark"); pauseAfter() }

    @Test fun chatLight() { open(BibleyLook.LIGHT); c.openChat("c-ruth"); compose.await { c.room?.messages?.size == 5 }; shot("fellowship-chat-light"); pauseAfter() }
    @Test fun chatDark() { open(BibleyLook.DARK); c.openChat("c-ruth"); compose.await { c.room?.messages?.size == 5 }; shot("fellowship-chat-dark"); pauseAfter() }

    @Test fun serverLight() { open(BibleyLook.LIGHT); c.selectServer("k-grace"); compose.await { c.community != null }; shot("fellowship-server-light"); pauseAfter() }
    @Test fun serverDark() { open(BibleyLook.DARK); c.selectServer("k-grace"); compose.await { c.community != null }; shot("fellowship-server-dark"); pauseAfter() }

    @Test fun channelDark() {
        open(BibleyLook.DARK); c.selectServer("k-grace"); compose.await { c.community != null }
        c.openChannel("k-grace", "ch-general"); compose.await { c.room?.messages?.isNotEmpty() == true }
        shot("fellowship-channel-dark"); pauseAfter()
    }
    @Test fun channelLight() {
        open(BibleyLook.LIGHT); c.selectServer("k-grace"); compose.await { c.community != null }
        c.openChannel("k-grace", "ch-general"); compose.await { c.room?.messages?.isNotEmpty() == true }
        shot("fellowship-channel-light"); pauseAfter()
    }

    @Test fun gateLight() {
        open(BibleyLook.LIGHT, InMemoryKvStore(), resume = false)
        compose.onNodeWithText("Start Fellowship").assertExists() // the web's account form, native
        shot("fellowship-gate-light")
        compose.onNodeWithText("I already have a Bibley account").performClick()
        assertEquals(Routes.web("account"), nav.opened.single())
    }
    @Test fun gateDark() { open(BibleyLook.DARK, InMemoryKvStore(), resume = false); shot("fellowship-gate-dark") }

    // ---- interactions ----

    @Test fun badgesShowUnreadMentionsAndRequests() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("1 mention").assertExists() // Ruth's chat has an @mention: shown instead of the unread count
        compose.onNodeWithContentDescription("Direct Messages, 2 unread").assertExists()
        compose.onNodeWithContentDescription("Friends, 1 request").assertExists()
        compose.onNodeWithContentDescription("Grace Church Youth, 2 mentions").assertExists()
        assertEquals(5, tabBadge(runBlocking { kv.get(FsKeys.CACHE) }, ACCOUNT, c.mentions))
        pauseAfter()
    }

    @Test fun openAChatSendAndGoBack() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithTag("chat-c-ruth").performClick()
        compose.await { c.room?.messages?.size == 5 }
        compose.onNodeWithText("Did you finish Psalm 23?").assertExists()
        compose.onNodeWithText("Message deleted").assertExists()
        assertTrue("the room socket is open", live.opened.any { it.room == "chat:c-ruth" })
        compose.onNodeWithTag("composer").performTextInput("Yes! Reading it now.")
        compose.onNodeWithTag("send").performClick()
        compose.await { http.paths("/chats/c-ruth/messages").isNotEmpty() && c.room?.messages?.size == 6 }
        assertEquals("""{"text":"Yes! Reading it now.","verse":null}""", http.paths("/chats/c-ruth/messages").single().body)
        compose.onNodeWithText("Yes! Reading it now.").assertExists()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.await { c.room == null }
        compose.onNodeWithTag("chat-list").assertExists()
        pauseAfter()
    }

    @Test fun verseOpensTheReaderAndLongPressOpensMessageActions() {
        open(BibleyLook.DARK)
        c.openChat("c-ruth"); compose.await { c.room?.messages?.size == 5 }
        compose.onNodeWithText("Open passage").performClick()
        assertEquals(42, passages.single().b); assertEquals(3, passages.single().c)
        compose.onNodeWithTag("msg-5").performTouchInput { longClick() }
        compose.onNodeWithTag("msg-sheet").assertExists()
        compose.onNodeWithTag("x-reply").performClick()
        compose.onNodeWithTag("compose-bar").assertExists()
        assertEquals("m5", c.compose!!.reply!!.id)
        assertTrue("nothing went to the web", nav.scripts.isEmpty())
        pauseAfter()
    }

    @Test fun railAndHeaderOpenNativeSections() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Friends, 1 request").performClick()
        compose.onNodeWithTag("friends").assertExists()
        compose.onNodeWithContentDescription("Shared Notes").performClick()
        compose.onNodeWithTag("notes").assertExists()
        compose.onNodeWithContentDescription("Discover Public Servers").performClick()
        compose.onNodeWithTag("discover").assertExists()
        compose.onNodeWithContentDescription("Settings").performClick()
        compose.onNodeWithTag("settings").assertExists()
        compose.onNodeWithContentDescription("Add a Server").performClick()
        compose.onNodeWithTag("create-own").assertExists()
        compose.onNodeWithContentDescription("Back").performClick()
        compose.onNodeWithContentDescription("Direct Messages, 2 unread").performClick()
        compose.onNodeWithContentDescription("New Message").performClick()
        compose.await { c.ui.page == Page.NewChat }
        assertTrue("nothing went to the web", nav.scripts.isEmpty())
        pauseAfter()
    }

    @Test fun pillTabsOpenTheWebFeedAndGroupsAndNativeNotes() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithTag("fs-tab-notes").performClick()
        compose.onNodeWithTag("notes").assertExists()
        assertTrue(nav.scripts.isEmpty())
        compose.onNodeWithTag("fs-tab-feed").performClick()
        compose.onNodeWithTag("fs-tab-groups").performClick()
        assertTrue(nav.scripts[0].contains("BibleyFriends") && nav.scripts[0].contains("tab:\"feed\""))
        assertTrue(nav.scripts[1].contains("tab:\"groups\""))
        pauseAfter()
    }

    @Test fun railHasTheWebsitesDiscordAndBackToBibleButtons() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Join the Bibley Discord").assertExists()
        compose.onNodeWithContentDescription("Back to Bible").performClick()
        assertTrue(nav.scripts.isEmpty())
        pauseAfter()
    }

    @Test fun serverChannelsOpenNatively() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithTag("rail-server-k-grace").performClick()
        compose.await { c.community?.id == "k-grace" }
        compose.onNodeWithText("prayer-requests").assertExists()
        compose.onNodeWithContentDescription("prayer-requests, 2 mentions").assertExists()
        compose.onNodeWithTag("channel-ch-general").performClick()
        compose.await { c.room?.key == "channel:ch-general" && c.room?.messages?.isNotEmpty() == true }
        compose.onAllNodesWithText("Welcome, everyone! @oliver glad you're here.", substring = true).fetchSemanticsNodes().isNotEmpty().let(::assertTrue)
        assertTrue(live.opened.any { it.room == "channel:ch-general" })
        compose.onNodeWithContentDescription("Direct Messages, 2 unread").assertDoesNotExist() // the room is full screen
        compose.onNodeWithContentDescription("Members").performClick()
        compose.await { c.ui.page == Page.Members("k-grace") }
        pauseAfter()
    }

    @Test fun dmFilter() {
        open(BibleyLook.LIGHT)
        compose.onNodeWithContentDescription("Search messages").performClick()
        compose.onNodeWithTag("dm-filter").performTextInput("sam")
        compose.onNodeWithText("Samuel Kim").assertExists()
        compose.onNodeWithTag("chat-c-ruth").assertDoesNotExist()
        compose.onNode(hasText("Ruth Abara")).assertDoesNotExist() // the online strip hides while filtering, like the web
        pauseAfter()
    }
}
