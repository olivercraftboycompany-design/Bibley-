package com.bibley.feature.ai

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bibley.core.model.Books
import com.bibley.core.ui.Bibley
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Deep study (bibley-deepstudy.js): the Hebrew Old Testament and Greek New Testament manuscripts (versions "hebmss" /
 * "grkmss"), each word tappable for its full dictionary entry. Same files as the web (hebrew-ot-strongs-N.json…).
 */
object DeepStudy {
    private val IDX = mapOf(
        "hebmss" to listOf(Triple(0, 5, "hebrew-ot-strongs-1.json"), Triple(6, 14, "hebrew-ot-strongs-2.json"), Triple(15, 24, "hebrew-ot-strongs-3.json"), Triple(25, 38, "hebrew-ot-strongs-4.json")),
        "grkmss" to listOf(Triple(39, 50, "greek-nt-strongs-1.json"), Triple(51, 65, "greek-nt-strongs-2.json")),
    )
    fun isMss(version: String?) = version in IDX
    fun prefix(version: String) = if (version == "hebmss") "H" else "G"
    fun rtl(version: String) = version == "hebmss"
    fun label(version: String) = if (version == "hebmss") "Hebrew Old Testament" else "Greek New Testament"
    /** The manuscript that has [bookIdx]: Hebrew for the Old Testament, Greek for the New. */
    fun versionFor(bookIdx: Int) = if (bookIdx < 39) "hebmss" else "grkmss"
    fun file(version: String, b: Int): String? = IDX[version]?.firstOrNull { b in it.first..it.second }?.third

    data class MssVerse(val verse: Int, val words: List<TaggedPiece>)

    /** bibley-deepstudy.js chapter(): throws [NotInManuscript] like the web's "not-in-this-translation". */
    suspend fun chapter(files: JsonFiles, version: String, b: Int, c: Int): List<MssVerse> {
        val f = file(version, b) ?: throw NotInManuscript()
        val bk = (files.get(f) as? JsonObject)?.get("$b") as? JsonArray ?: throw NotInManuscript()
        val arr = bk.getOrNull(c - 1) as? JsonArray ?: throw NotInManuscript()
        val out = arr.mapIndexedNotNull { i, line -> (line as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }?.let { MssVerse(i + 1, StudyText.mssWords(it)) } }
        if (out.isEmpty()) throw NotInManuscript()
        return out
    }
}

class NotInManuscript : Exception("not-in-this-translation")

/** Route [AiRoutes.DEEP_STUDY]: the manuscript chapter with tappable words; a tapped word opens its card below. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DeepStudyScreen(version0: String?, bookIdx: Int, chapter0: Int, files: JsonFiles, host: StudyHost, onBack: () -> Unit) {
    val col = Bibley.colors
    var b by remember { mutableIntStateOf(bookIdx.coerceIn(0, Books.all.size - 1)) }
    var c by remember { mutableIntStateOf(chapter0.coerceAtLeast(1)) }
    val version: String = version0?.takeIf { DeepStudy.isMss(it) && DeepStudy.file(it, b) != null } ?: DeepStudy.versionFor(b)
    var state by remember(version, b, c) { mutableStateOf<Result<List<DeepStudy.MssVerse>>?>(null) }
    var tick by remember { mutableIntStateOf(0) }
    var picked by remember(version, b, c) { mutableStateOf<Pair<TaggedPiece, Int>?>(null) }
    LaunchedEffect(version, b, c, tick) { state = null; state = runCatching { DeepStudy.chapter(files, version, b, c) } }
    Column(Modifier.fillMaxSize().background(col.background)) {
        ScreenHeader("Deep study \u00b7 " + refOf(b, c), onBack, subtitle = DeepStudy.label(version))
        Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            SmallButton("\u2039 Previous", { if (c > 1) c-- else if (b > 0) { b--; c = Books[b].chapters } }, enabled = !(b == 0 && c == 1))
            SmallButton("Next \u203a", { if (c < Books[b].chapters) c++ else if (b < Books.all.size - 1) { b++; c = 1 } }, enabled = !(b == Books.all.size - 1 && c == Books[b].chapters))
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            val s = state
            when {
                s == null -> item { Loading() }
                s.isFailure -> item {
                    if (s.exceptionOrNull() is NotInManuscript) AiCard { Muted("${refOf(b, c)} isn't in the ${DeepStudy.label(version)}.") }
                    else FailCard("Couldn't load this. Check your connection and try again.") { tick++ }
                }
                else -> {
                    item { Muted("Tap a word for its full dictionary entry.") }
                    val p = picked
                    if (p != null) item { WordCard(DeepStudy.prefix(version), p.first.nums.first(), StudyText.stripPunct(p.first.text), null, host) }
                    items(s.getOrThrow()) { vs ->
                        CompositionLocalProvider(LocalLayoutDirection provides if (DeepStudy.rtl(version)) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                            FlowRow(Modifier.fillMaxWidth().testTag("mss-verse"), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("${vs.verse}", style = MaterialTheme.typography.labelSmall, color = col.gold, modifier = Modifier.padding(top = 4.dp))
                                vs.words.forEach { w ->
                                    val on = p?.first === w
                                    Text(w.text, style = MaterialTheme.typography.bodyLarge.copy(fontSize = 21.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Normal),
                                        color = if (on) col.gold else if (w.nums.isEmpty()) col.inkSoft else col.ink,
                                        modifier = if (w.nums.isEmpty()) Modifier else Modifier.clickable { picked = w to vs.verse }.testTag("mss-word"))
                                }
                            }
                        }
                    }
                    item { Credit("Hebrew and Greek texts with Strong's numbers, as in Bibley's reader. Dictionaries: Strong's Exhaustive Concordance (1890, public domain), JSON by Open Scriptures (CC BY-SA).") }
                }
            }
        }
    }
}
