package com.bibley.feature.notebook.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.bibley.core.ui.Bibley
import com.bibley.feature.notebook.writings.PostStep
import com.bibley.feature.notebook.writings.WritingsClient
import com.bibley.feature.notebook.writings.WritingsController

/** Post to Writings / Update your post (bibley-writings.js postFromNote's sheets). */
@Composable
fun PostSheet(w: WritingsController, onOpenWriting: (String) -> Unit, onSignIn: () -> Unit, platform: NotebookPlatform) {
    val c = Bibley.colors
    val step = w.post ?: return
    val close = { w.closePost() }
    when (step) {
        PostStep.SignIn -> BibleySheet("Post to Writings", close) {
            StateBox("Sign in to post", "Writings are shared through your Bibley account. Sign in, then tap Post again.") {
                PillButton("Sign in", onSignIn, primary = true, small = false, modifier = Modifier.fillMaxWidth())
            }
        }
        is PostStep.Invalid -> BibleySheet("Post to Writings", close) { Text(step.message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) }
        PostStep.Checking -> BibleySheet("Update your post", close) { Text("Checking your post\u2026", style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(20.dp)) }
        PostStep.AlmostReady -> BibleySheet("Writings is almost ready", close) {
            StateBox("Writings is almost ready", "Bibley's server is getting its Writings update. Your note is saved; tap Post again soon.")
        }
        is PostStep.Failed -> BibleySheet("Update your post", close) { Text(step.message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(20.dp)) }
        is PostStep.Ask -> {
            val upd = step.existing != null
            BibleySheet(if (upd) "Update your post" else "Post to Writings", close) {
                Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    w.postPreview()?.let { (t, ex) ->
                        BCard(Modifier.padding(0.dp)) {
                            Text(t, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
                            Text(ex.take(260) + if (ex.length > 260) "\u2026" else "", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(NotesIcons.Globe, null, tint = c.inkSoft, modifier = Modifier.size(16.dp)); Spacer(Modifier.width(8.dp))
                        Text("Anyone with Bibley can read this" + if (upd) ". Your post will be replaced with this note." else " and leave comments.", style = MaterialTheme.typography.bodySmall)
                    }
                    step.warn?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.gold) }
                    step.error?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = c.danger) }
                    PillButton(if (step.busy) (if (upd) "Updating\u2026" else "Posting\u2026") else if (upd) "Update post" else "Post", { if (!step.busy) w.confirmPost() }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
                    if (upd) {
                        PillButton("Open post in Writings", { onOpenWriting(step.existing!!.id) }, small = false, modifier = Modifier.fillMaxWidth())
                        PillButton("Post as a new writing instead", { w.postAsNew() })
                    } else PillButton("Cancel", close, small = false, modifier = Modifier.fillMaxWidth())
                }
            }
        }
        is PostStep.Done -> BibleySheet(if (step.updated) "Post updated" else "Posted", close) {
            StateBox(if (step.updated) "Your post is updated \u2713" else "Your note is posted \u2713",
                "\u201c${step.w.title}\u201d is in Writings, where anyone with Bibley can read and comment. Tap Post again later to update it.") {
                PillButton("Open in Writings", { onOpenWriting(step.w.id) }, primary = true, small = false, modifier = Modifier.fillMaxWidth())
                PillButton("Done", close, small = false, modifier = Modifier.fillMaxWidth())
            }
        }
    }
    Spacer(Modifier.height(0.dp))
}

/** Title and excerpt of the note being posted, as the preview card shows them. */
private fun WritingsController.postPreview(): Pair<String, String>? = pendingNote()?.let { n ->
    WritingsClient.noteTitle(n.title, n.body) to WritingsClient.plain(n.body).replace(Regex("\\s+"), " ").trim()
}

@Composable
private fun StateBox(title: String, body: String, content: @Composable () -> Unit = {}) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
        Text(body, style = MaterialTheme.typography.bodySmall)
        content()
    }
}
