package com.bibley.feature.fellowship

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.bibley.core.model.store.BibleyJson
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.bibley.core.ui.nav.Routes
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Round 3: the profile picture picker (premade pictures, learned by username as on the web), the Bibley account's own
 * settings in feature:account's native screen, and the call notebook opening in the native Study Notebook.
 * Light + dark screenshots at 411 dp on mocked Worker data.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class Round3ScreenTest {
    @get:Rule val compose = createComposeRule()

    private val t0 = 1_767_200_900_000L
    private val nav = RecordingNav()
    private lateinit var http: FakeHttp
    private lateinit var c: FellowshipController
    private lateinit var kv: InMemoryKvStore
    private val opened = mutableListOf<Pair<String, Map<String, String>>>()
    private var avatar = "preset:dove"

    private fun profile() = """{"name":"Oliver","username":"oliver","status":"Reading John","showOnline":true,"hasPassword":true,"avatar":"$avatar"}"""
    private val friendsPics = """{"ok":true,"friends":[{"username":"ruth","name":"Ruth Abara","online":true,"avatar":"preset:lion","status":"Reading Psalms"},
        {"username":"ana","name":"Ana Lopez","online":true,"avatar":"preset:olive-branch"},{"username":"sam","name":"Samuel Kim","online":false,"avatar":""}],"requests":[],"blocked":[]}"""

    private fun routes() = workerRoutes { m, p, b ->
        when {
            p == "/me" && m == "GET" -> """{"ok":true,"user":{"id":"$ME_ID","username":"oliver","name":"Oliver","avatar":"$avatar"},"profile":${profile()}}"""
            p == "/me" && m == "PATCH" -> {
                avatar = Regex("\"avatar\":\"([^\"]*)\"").find(b ?: "")?.groupValues?.get(1) ?: avatar
                """{"ok":true,"profile":${profile()}}"""
            }
            p.startsWith("/friends") && m == "GET" -> friendsPics
            p == "/calls/call1/notebook" -> """{"ok":true,"id":"fn-call1","title":"Call notes","body":"","version":1}"""
            else -> null
        }
    }

    @Before fun clean() { AvatarBook.reset() }

    private fun open(look: BibleyLook) {
        kv = signedInKv()
        http = FakeHttp(routes())
        c = FellowshipController(CoroutineScope(SupervisorJob() + Dispatchers.Main), FsApi(http, kv, base = "https://api.test"), kv, FakeLive(), clock = { t0 }, media = FakeMedia())
        c.platform = object : FsPlatform { override fun open(route: String, args: Map<String, String>) { opened += route to args } }
        runBlocking { c.start() }
        compose.setContent { BibleyTheme(look) { FellowshipScreen(c, nav, now = { t0 }) } }
        c.resume(); compose.await { http.paths("/bootstrap").isNotEmpty() && c.chats != null }
        compose.waitForIdle()
    }

    private fun shot(name: String) { compose.waitForIdle(); compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path) }
    private fun done() { c.calls.end(); c.pause(); compose.waitForIdle() }

    private fun myAccount() {
        c.social.loadProfile(); c.ui.push(Page.SettingsPage("account"))
        compose.await { c.social.profile?.get("avatar") != null }
        compose.onNodeWithTag("avatar-picker").assertExists()
    }

    @Test fun pickerLight() { open(BibleyLook.LIGHT); myAccount(); shot("fellowship-avatar-picker-light"); done() }
    @Test fun pickerDark() { open(BibleyLook.DARK); myAccount(); shot("fellowship-avatar-picker-dark"); done() }

    @Test fun friendsWithPicturesLight() { open(BibleyLook.LIGHT); c.selectSection(Section.Friends); compose.await { AvatarBook.get("ruth") == "preset:lion" }; shot("fellowship-friends-pictures-light"); done() }
    @Test fun friendsWithPicturesDark() { open(BibleyLook.DARK); c.selectSection(Section.Friends); compose.await { AvatarBook.get("ruth") == "preset:lion" }; shot("fellowship-friends-pictures-dark"); done() }

    @Test fun choosingAPictureSavesItAndRemembersIt() {
        open(BibleyLook.LIGHT); myAccount()
        compose.onNodeWithContentDescription("Lamb").performScrollTo().performClick()
        compose.await { http.requests.any { it.method == "PATCH" && it.path == "/me" && it.body!!.contains("preset:lamb") } }
        compose.await { AvatarBook.get("oliver") == "preset:lamb" }
        compose.await { runBlocking { kv.get(AvatarBook.KEY) }?.contains("\"oliver\":\"preset:lamb\"") == true }
        // Remove picture goes back to the initials
        compose.onNodeWithTag("avatar-remove").performClick()
        compose.await { AvatarBook.get("oliver") == "" && avatar == "" }
        done()
    }

    @Test fun learnKeepsOnlyKnownPictures() {
        AvatarBook.learn(BibleyJson.parseToJsonElement("""{"people":[{"username":"Ruth","avatar":"preset:harp"},{"username":"x","avatar":"javascript:1"},{"username":"y"}]}"""))
        assertEquals("preset:harp", AvatarBook.get("ruth"))
        assertEquals("", AvatarBook.get("x"))
        assertNull(AvatarBook.get("y"))
        assertNotNull(AvatarArt.image("preset:harp"))
        assertNull(AvatarArt.image("preset:nope"))
        assertEquals(24, AvatarArt.PRESETS.size)
        // every preset is drawn from the web's SVG file of the same name
        AvatarArt.PRESETS.forEach { p -> assertTrue(p.id, File(repoRoot, "avatars/${p.id}.svg").exists()); assertNotNull(AvatarArt.image(p.value)) }
    }

    @Test fun accountSettingsOpenTheNativeAccountScreen() {
        open(BibleyLook.LIGHT); myAccount()
        compose.onNodeWithTag("open-account").performScrollTo().performClick()
        assertEquals(Routes.web("account"), nav.opened.last())
        c.ui.pop(); c.selectSection(Section.Settings); compose.waitForIdle()
        compose.onNodeWithTag("set-app").performClick()
        assertEquals(Routes.web("account"), nav.opened.last())
        assertTrue(nav.scripts.isEmpty())
        done()
    }

    @Test fun callNotesOpenTheNativeNotebook() {
        open(BibleyLook.LIGHT)
        val call = BibleyJson.parseToJsonElement("""{"id":"call1","kind":"friend","title":"Ruth Abara","myState":"joined","people":[{"username":"oliver","name":"Oliver"},{"username":"ruth","name":"Ruth Abara"}]}""").jsonObject
        c.calls.setCall(call, "active")
        c.calls.callNotebook("Jan 1")
        compose.await { opened.isNotEmpty() }
        assertEquals(Routes.NOTEBOOK to mapOf("shared" to "fn-call1"), opened.last())
        assertTrue(http.requests.single { it.path == "/calls/call1/notebook" }.body!!.contains("Call notes \u00b7 Ruth Abara \u00b7 Jan 1"))
        assertTrue(nav.scripts.isEmpty())
        done()
    }
}
