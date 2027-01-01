package com.bibley.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.nav.Routes
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The shared look in one picture, light, dark and sepia at 411 dp (build/reports/tests/roborazzi).
 * Uses only APIs that existed before Ember, so running it on the older commit gives the "before" pictures.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi", sdk = [34])
class ThemeGalleryTest {
    @get:Rule val compose = createComposeRule()

    private fun gallery(look: BibleyLook, name: String) {
        compose.setContent {
            BibleyTheme(look) {
                Column(Modifier.fillMaxSize().background(Bibley.colors.background)) {
                    Column(Modifier.weight(1f).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("John 3", style = MaterialTheme.typography.displaySmall)
                        Text("For God so loved the world, that he gave his only Son.", style = MaterialTheme.typography.bodyLarge)
                        Text("WORLD ENGLISH BIBLE", style = MaterialTheme.typography.labelMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = {}) { Text("Listen") }
                            FilledTonalButton(onClick = {}) { Text("Compare") }
                            TextButton(onClick = {}) { Text("Share") }
                        }
                        Card(Modifier.fillMaxWidth()) {
                            Column(Modifier.padding(18.dp)) {
                                Text("Verse of the day", style = MaterialTheme.typography.titleMedium)
                                Text("The Lord is my shepherd.", style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                        OutlinedTextField("", {}, Modifier.fillMaxWidth(), placeholder = { Text("Search Scripture") })
                        Row {
                            Switch(true, {})
                            Spacer(Modifier.padding(8.dp))
                            Checkbox(true, {})
                        }
                        Slider(0.4f, {})
                    }
                    BibleyBottomBar(selected = Routes.TODAY, onSelect = {}, badges = mapOf(Routes.FELLOWSHIP to 3))
                }
            }
        }
        compose.onRoot().captureRoboImage("build/reports/tests/roborazzi/$name.png")
    }

    private fun dialog(look: BibleyLook, name: String) {
        compose.setContent {
            BibleyTheme(look) {
                BibleyDialog("Delete this note?", "This cannot be undone.", confirmLabel = "Delete", danger = true, onConfirm = {}, onDismiss = {})
            }
        }
        compose.onNode(isDialog()).captureRoboImage("build/reports/tests/roborazzi/$name.png")
    }

    private fun buttons(look: BibleyLook, name: String) {
        compose.setContent {
            BibleyTheme(look) {
                Row(Modifier.fillMaxWidth().background(Bibley.colors.background).padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    BibleyPrimaryButton("Listen", {})
                    BibleySecondaryButton("Compare", {})
                    BibleyPrimaryButton("Delete", {}, danger = true)
                }
            }
        }
        compose.onRoot().captureRoboImage("build/reports/tests/roborazzi/$name.png")
    }

    @Test fun buttonsLight() = buttons(BibleyLook.LIGHT, "theme_buttons_light")
    @Test fun buttonsDark() = buttons(BibleyLook.DARK, "theme_buttons_dark")
    @Test fun galleryLight() = gallery(BibleyLook.LIGHT, "theme_gallery_light")
    @Test fun galleryDark() = gallery(BibleyLook.DARK, "theme_gallery_dark")
    @Test fun gallerySepia() = gallery(BibleyLook.SEPIA, "theme_gallery_sepia")
    @Test fun dialogLight() = dialog(BibleyLook.LIGHT, "theme_dialog_light")
    @Test fun dialogDark() = dialog(BibleyLook.DARK, "theme_dialog_dark")
}
