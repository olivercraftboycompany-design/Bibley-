package com.bibley.feature.plans.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.bibley.core.ui.Bibley
import com.bibley.core.ui.BibleyFonts
import com.bibley.core.ui.nav.Navigator
import com.bibley.core.ui.nav.Routes
import com.bibley.feature.plans.data.PlanKeys
import com.bibley.feature.plans.data.objOf
import kotlinx.serialization.json.JsonPrimitive

/**
 * Today's "Time with God" card (BibleyDevice.renderToday in bibley-device.js), under Continue reading as on the web.
 * It only opens the native Time with God screen; the running session is read from bibley_focus_v1, which that screen writes.
 */
@Composable
internal fun TimeWithGodCard(nav: Navigator, env: PlansEnv) {
    val c = Bibley.colors
    val raw by env.watch(PlanKeys.FOCUS)
    var now by remember { mutableLongStateOf(env.clock.now()) }
    LifecycleResumeEffect(env) {
        now = env.clock.now()
        onPauseOrDispose {}
    }
    val end = (objOf(raw)["endAt"] as? JsonPrimitive)?.content?.toDoubleOrNull()?.toLong() ?: 0L
    val running = end > now
    val shape = RoundedCornerShape(22.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 72.dp).clip(shape).background(c.surface).border(1.dp, if (running) c.gold else c.border, shape)
            .clickable(role = Role.Button) { nav.open(Routes.TIME_WITH_GOD) }.padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(40.dp).clip(CircleShape).background(c.pill), contentAlignment = Alignment.Center) {
            Icon(PlanIcons.Moon, null, tint = c.gold, modifier = Modifier.size(20.dp))
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text("Time with God", color = c.ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, lineHeight = 20.sp, fontFamily = BibleyFonts.SourceSerif)
            Text(if (running) "${maxOf(1L, (end - now + 59_999) / 60_000)} min left · tap to return" else "Do not disturb my relationship with God",
                color = c.inkSoft, fontSize = 12.5.sp, lineHeight = 16.sp, fontFamily = BibleyFonts.SourceSerif)
        }
        Spacer(Modifier.width(10.dp))
        Text(if (running) "Open" else "Start", Modifier.border(1.dp, c.gold, CircleShape).padding(horizontal = 14.dp, vertical = 6.dp),
            color = c.gold, fontSize = 13.sp, fontFamily = BibleyFonts.Sans)
    }
}
