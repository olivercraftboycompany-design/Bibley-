package com.bibley.feature.reader

import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import com.bibley.core.model.store.InMemoryKvStore
import com.bibley.core.model.store.WebKeys
import com.bibley.core.ui.BibleyLook
import com.bibley.core.ui.BibleyTheme
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** The native reader at phone width (411 dp), light and dark, on the real bundled KJV and the web's data files. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xxhdpi")
class ReaderScreenshotTest {
    @get:Rule val compose = createComposeRule()

    private fun controller(position: String, version: String): ReaderController {
        val kv = InMemoryKvStore(mapOf(
            WebKeys.LAST_POSITION to position,
            WebKeys.VERSION_A to version,
            WebKeys.HIGHLIGHTS to """{"John-3-16":{"color":"yellow","bookIdx":42,"chapter":3,"verseNum":16},"John-3-17":{"color":"blue","bookIdx":42,"chapter":3,"verseNum":17}}""",
            WebKeys.BOOKMARKS to """[{"bookIdx":42,"chapter":3}]""",
        ))
        return testController(CoroutineScope(SupervisorJob() + Dispatchers.Main), kv)
    }

    private fun shot(name: String, look: BibleyLook, position: String, version: String) {
        val rc = controller(position, version)
        compose.setContent { BibleyTheme(look) { ReaderScreen(rc, RecordingNav()) } }
        rc.start()
        compose.waitUntil(20_000) { rc.paneA !is Pane.Loading }
        compose.waitForIdle()
        compose.onRoot().captureRoboImage(File(repoRoot, "android/build/shots/$name.png").path)
    }

    @Test fun johnLight() = shot("reader-john3-kjv-light", BibleyLook.LIGHT, """{"bookIdx":42,"chapter":3,"version":"kjv"}""", "kjv")
    @Test fun johnDark() = shot("reader-john3-kjv-dark", BibleyLook.DARK, """{"bookIdx":42,"chapter":3,"version":"kjv"}""", "kjv")
    @Test fun psalmSepiaBsb() = shot("reader-psalm23-bsb-sepia", BibleyLook.SEPIA, """{"bookIdx":18,"chapter":23,"version":"bsb"}""", "bsb")
    @Test fun matthewRedLetterDark() = shot("reader-matthew5-web-dark", BibleyLook.DARK, """{"bookIdx":39,"chapter":5,"version":"web"}""", "web")
}
