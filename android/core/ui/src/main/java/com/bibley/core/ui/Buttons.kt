package com.bibley.core.ui

import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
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
    ) { Text(label, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold) }
}

/** Ember's secondary button: a light pill. */
@Composable
fun BibleySecondaryButton(label: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    val c = Bibley.colors
    Button(
        onClick, modifier.heightIn(min = 44.dp), enabled = enabled,
        colors = ButtonDefaults.buttonColors(containerColor = c.pill, contentColor = c.ink),
        border = BorderStroke(1.dp, c.pillLine),
    ) { Text(label, fontFamily = BibleyFonts.Sans, fontWeight = FontWeight.SemiBold) }
}

/** Ember's round soft-grey icon button; [on] fills it like a primary pill. */
@Composable
fun BibleyIconButton(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier, on: Boolean = false, size: Dp = 40.dp) {
    val c = Bibley.colors
    Box(modifier.size(size).clip(CircleShape).background(if (on) c.action else c.pill)
        .then(if (on) Modifier.border(1.dp, c.actionRing, CircleShape) else Modifier)
        .clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = label, tint = if (on) c.onAction else if (c.isDark) c.gold else c.ink, modifier = Modifier.size(size / 2))
    }
}

/** True inside a card, where secondary pills take the page colour so they still stand out (as on the web). */
val LocalInCard = staticCompositionLocalOf { false }

/** The fill for secondary pills, chips and fields. */
@Composable
fun pillFill(): Color = if (LocalInCard.current) Bibley.colors.background else Bibley.colors.pill

/** The thin outline around secondary pills and cards (visible in Dark only). */
@Composable
fun Modifier.pillOutline(shape: Shape = CircleShape): Modifier = border(1.dp, Bibley.colors.pillLine, shape)

/** Set while a screen is shown as a sheet over the reader; the screen's header then shows an X that calls it. */
val LocalSheetClose = staticCompositionLocalOf<(() -> Unit)?> { null }
