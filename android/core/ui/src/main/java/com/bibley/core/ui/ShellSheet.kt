package com.bibley.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** The website's bottom sheet: the reader dimmed above it, a grab bar, and the screen with its own X. */
@Composable
fun ShellSheet(onClose: () -> Unit, short: Boolean = false, content: @Composable () -> Unit) {
    val c = Bibley.colors
    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.5f)).clickable(interactionSource = null, indication = null, onClick = onClose),
        contentAlignment = Alignment.BottomCenter) {
        Surface(Modifier.widthIn(max = 720.dp).fillMaxWidth().then(if (short) Modifier else Modifier.fillMaxHeight(0.88f)).clickable(interactionSource = null, indication = null) {},
            shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp), color = c.surface, border = BorderStroke(1.dp, c.pillLine)) {
            Column {
                Box(Modifier.padding(top = 7.dp).align(Alignment.CenterHorizontally).size(width = 36.dp, height = 4.dp).clip(CircleShape)
                    .background(c.inkSoft.copy(alpha = 0.35f)))
                CompositionLocalProvider(LocalSheetClose provides onClose) { Box(if (short) Modifier else Modifier.weight(1f)) { content() } }
            }
        }
    }
}
