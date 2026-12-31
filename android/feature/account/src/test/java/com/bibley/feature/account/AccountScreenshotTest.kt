package com.bibley.feature.account

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Account & Cloud Sync and Friends at phone width (411 dp), light and dark, plus the sign-in form driven end to end. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class AccountScreenshotTest {
    @get:Rule val compose = createComposeRule()
    private val now = 1_767_225_600_000L
    private val http = FakeHttp()
    private val nav = RecordingNav()
    private fun scope() = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val signedIn = mapOf(
        WebKeys.ACCOUNT to """{"token":"tok","user":{"id":"u1","username":"oliver_reads","display_name":"Oliver"},"auto":true,"since":1,"srv":"cf"}""",
        AccountStore.SYNC_META_KEY to """{"keys":{"a":{"h":"1"},"b":{"h":"2"}},"lt":{},"user":"u1","last":${now - 300_000}}""",
        AccountStore.SYNC_STATUS_KEY to """{"state":"ok","error":"","signedIn":true,"t":${now - 300_000}}""",
    )

    private fun account(kv: InMemoryKvStore, look: BibleyLook): AccountController {
        val c = AccountController(scope(), AccountStore(kv), AccountClient(http, keyOf = fakeKey), nav::runWeb) { now }
        compose.setContent { BibleyTheme(look) { AccountScreen(c, nav) } }
        c.start()
        compose.waitUntil(5_000) { c.loaded }
        compose.waitForIdle()
        return c
    }

    private fun shot(name: String) = compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)

    @Test fun signedOutLight() { account(InMemoryKvStore(), BibleyLook.LIGHT); shot("account-signed-out-light") }
    @Test fun signedOutDark() { account(InMemoryKvStore(), BibleyLook.DARK); shot("account-signed-out-dark") }

    private fun signedInShot(name: String, look: BibleyLook) {
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"u1","username":"oliver_reads","display_name":"Oliver"},"synced_keys":128,"is_admin":false}""")
        val c = account(InMemoryKvStore(signedIn), look)
        compose.waitUntil(5_000) { c.syncedKeys == 128 }
        compose.onNodeWithText("128 items synced \u00b7 last synced 5 min ago").assertIsDisplayed()
        shot(name)
    }
    @Test fun signedInLight() = signedInShot("account-signed-in-light", BibleyLook.LIGHT)
    @Test fun signedInDark() = signedInShot("account-signed-in-dark", BibleyLook.DARK)

    @Test fun createAccountFormSignsInAndHandsOffToTheWeb() {
        http.on("POST /api/auth/register", 200, """{"ok":true,"token":"t9","user":{"id":"u9","username":"new_reader","display_name":"New Reader"}}""")
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"u9","username":"new_reader","display_name":"New Reader"},"synced_keys":0}""")
        val kv = InMemoryKvStore()
        val c = account(kv, BibleyLook.SEPIA)
        compose.onAllNodesWithContentDescription("Create Account")[0].performClick()
        compose.onNodeWithContentDescription("Username").performTextInput("new_reader")
        compose.onNodeWithContentDescription("Password").performTextInput("secret123")
        compose.onNodeWithContentDescription("Display name").performTextInput("New Reader")
        shot("account-create-form-sepia")
        c.submit("new_reader", "secret123", "New Reader")
        compose.waitUntil(5_000) { c.account != null }
        compose.waitForIdle()
        assertEquals("new_reader", c.account!!.user.username)
        assertTrue(nav.ran.contains(AccountWeb.ADOPT))
        assertEquals("New Reader", http.seen.first { it.url.endsWith("/register") }.body!!["display_name"]!!.toString().trim('"'))
        compose.onNodeWithText("@new_reader").assertIsDisplayed()
    }

    @Test fun webOnlyRowsOpenTheWeb() {
        http.on("GET /api/auth/me", 200, """{"ok":true,"user":{"id":"u1","username":"oliver_reads"},"synced_keys":1,"is_admin":true}""")
        val c = account(InMemoryKvStore(signedIn), BibleyLook.LIGHT)
        compose.waitUntil(5_000) { c.isAdmin }
        compose.onNodeWithContentDescription("Restore from a backup").performClick()
        compose.onNodeWithContentDescription("Request unlimited").performClick()
        compose.onNodeWithContentDescription("Admin dashboard").performClick()
        assertEquals(listOf(AccountWeb.RESTORE, AccountWeb.UNLIMITED, AccountWeb.ADMIN), nav.shown)
    }

    private fun friends(look: BibleyLook, name: String) {
        http.on("GET /api/social/friends", 200, """{"ok":true,
          "incoming":[{"id":11,"user":{"username":"ruth","display_name":"Ruth"},"created_at":${now - 7_200_000}}],
          "outgoing":[{"id":12,"user":{"username":"boaz","display_name":"Boaz"},"created_at":${now - 86_400_000}}],
          "friends":[{"username":"naomi","display_name":"Naomi"},{"username":"obed"},{"username":"jesse","display_name":"Jesse"}]}""")
        http.on("GET /api/social/me", 200, """{"ok":true,"counts":{"requests":1,"invites":1,"encouragements":2}}""")
        val c = FriendsController(scope(), AccountStore(InMemoryKvStore(signedIn)), AccountClient(http, keyOf = fakeKey)) { now }
        compose.setContent { BibleyTheme(look) { FriendsScreen(c, nav) } }
        c.start()
        compose.waitUntil(5_000) { c.list != null && c.counts.isNotEmpty() }
        compose.waitForIdle()
        shot(name)
    }
    @Test fun friendsLight() = friends(BibleyLook.LIGHT, "friends-light")
    @Test fun friendsDark() = friends(BibleyLook.DARK, "friends-dark")

    @Test fun friendsSignedOut() {
        val c = FriendsController(scope(), AccountStore(InMemoryKvStore()), AccountClient(http, keyOf = fakeKey)) { now }
        compose.setContent { BibleyTheme(BibleyLook.LIGHT) { FriendsScreen(c, nav) } }
        c.start()
        compose.waitUntil(5_000) { c.loaded }
        compose.onNodeWithContentDescription("Sign in").performClick()
        assertEquals(listOf(AccountFeature.ACCOUNT), nav.opened)
        shot("friends-signed-out-light")
    }
}
