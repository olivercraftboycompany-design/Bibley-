package com.bibley.feature.audio

import com.bibley.core.ui.pillOutline
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts

/** Recap's music row (bibley-hymns.js mount(): .bt-music) on the app's one hymn player; music stops when the row goes. */
@Composable
fun HymnsRow(modifier: Modifier = Modifier) {
    val ctx = LocalContext.current
    val player = remember { NativeAudio.hymns(ctx) }
    val s by player.state.collectAsState()
    // the web stops the music when its sheet closes
    DisposableEffect(player) { onDispose { player.stop() } }
    HymnsRowContent(s, player::toggle, player::next, modifier)
}

@Composable
internal fun HymnsRowContent(s: HymnState, onPlay: () -> Unit, onNext: () -> Unit, modifier: Modifier = Modifier) {
    val c = Bibley.colors
    val bc = barColors(c)
    val t = s.track
    Row(modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(bc.bg).pillOutline(RoundedCornerShape(22.dp))
        .border(1.dp, if (s.playing) c.gold else c.border, RoundedCornerShape(22.dp)).padding(horizontal = 12.dp, vertical = 8.dp).testTag("hymns"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Icon(AudioIcons.Music, contentDescription = null, tint = c.gold, modifier = Modifier.size(20.dp))
        Column(Modifier.weight(1f)) {
            Text(t.title, fontFamily = BibleyFonts.SourceSerif, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(t.sub, fontFamily = BibleyFonts.SourceSerif, fontSize = 12.sp, color = c.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(Modifier.size(40.dp).clip(CircleShape).background(bc.btn).clickable(onClick = onPlay).testTag("hymn-play"), contentAlignment = Alignment.Center) {
            Icon(if (s.playing) AudioIcons.Pause else AudioIcons.Play, contentDescription = if (s.playing) "Pause music" else "Play music", tint = c.gold, modifier = Modifier.size(20.dp))
        }
        Box(Modifier.size(40.dp).clip(CircleShape).clickable(onClick = onNext).testTag("hymn-next"), contentAlignment = Alignment.Center) {
            Icon(AudioIcons.Next, contentDescription = "Next hymn", tint = c.gold, modifier = Modifier.size(20.dp))
        }
    }
}
