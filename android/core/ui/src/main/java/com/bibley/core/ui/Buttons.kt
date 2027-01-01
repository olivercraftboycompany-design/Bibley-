package com.bibley.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp

/** Ember's primary button: black pill, white text; Dark adds a hairline so it shows on the page. */
@Composable
fun BibleyPrimaryButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, danger: Boolean = false) {
    val c = Bibley.colors
    Button(
        onClick, modifier.heightIn(min = 44.dp), enabled = enabled,
        colors = ButtonDefaults.buttonColors(containerColor = if (danger) c.danger else c.action, contentColor = if (danger) c.background else c.onAction),
        border = if (danger || c.actionRing.alpha == 0f) null else BorderStroke(1.dp, c.actionRing),
    ) { Text(label, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold) }
}

/** Ember's secondary button: a light pill. */
@Composable
fun BibleySecondaryButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val c = Bibley.colors
    Button(
        onClick, modifier.heightIn(min = 44.dp), enabled = enabled,
        colors = ButtonDefaults.buttonColors(containerColor = c.pill, contentColor = c.ink),
    ) { Text(label, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold) }
}
