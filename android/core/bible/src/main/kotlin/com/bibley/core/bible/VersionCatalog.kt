package com.bibley.core.bible

import com.bibley.core.model.BibleVersion
import com.bibley.core.model.TextSource
import com.bibley.core.model.store.BibleyJson
import kotlinx.serialization.Serializable

@Serializable
internal data class VersionEntry(
    val id: String, val label: String, val lang: String = "en", val source: String, val rtl: Boolean = false,
    val license: String? = null, val hao: String? = null, val live: Boolean = false, val bytes: Long = 0, val sha: String? = null,
    val bolls: String? = null, val books: List<Int>? = null, val haoLive: String? = null, val bibleApi: String? = null,
    val licenseNote: String? = null,
)

@Serializable internal data class VersionGroupEntry(val name: String, val versions: List<VersionEntry>)
@Serializable internal data class CatalogFile(val groups: List<VersionGroupEntry>)

data class VersionGroup(val name: String, val versions: List<BibleVersion>)

/**
 * Every version the web offers, in the web's groups and order. Generated from the web's tables by
 * android/tools/gen-versions.mjs into resources/bibley/versions.json.
 */
class VersionCatalog internal constructor(private val file: CatalogFile) {
    private val byId: Map<String, VersionEntry> = file.groups.flatMap { it.versions }.associateBy { it.id }

    val groups: List<VersionGroup> = file.groups.map { g -> VersionGroup(g.name, g.versions.map { it.toModel(g.name) }) }
    val all: List<BibleVersion> = groups.flatMap { it.versions }

    operator fun get(id: String): BibleVersion? = byId[id]?.let { e -> all.firstOrNull { it.id == e.id } }
    internal fun entry(id: String): VersionEntry? = byId[id]

    /** The notice printed under the text, as the web shows it (publisher, licence or NET copyright); null = none. */
    fun notice(id: String): String? {
        Manuscripts.credit(id)?.let { return it }
        val e = byId[id] ?: return null
        val full = e.label.substringAfter(" \u2014 ")
        val license = e.licenseNote ?: e.license
        return when {
            e.source == "NET" -> NET_NOTICE
            e.source == "BOLLS" && id !in PUBLIC_DOMAIN_BOLLS -> "$full \u2014 text \u00a9 its publisher; all rights reserved. Read online via bolls.life."
            license != null && license != "public domain" -> "$full \u2014 $license"
            else -> null
        }
    }

    /** Short name for headers ("KJV" from "KJV — King James Version (classic)"). */
    fun shortName(id: String): String = byId[id]?.label?.substringBefore(" \u2014 ")?.trim() ?: id.uppercase()

    companion object {
        private val PUBLIC_DOMAIN_BOLLS = setOf("ylt", "gnv", "lxxe")
        private const val NET_NOTICE = "(NET) Scripture quoted by permission. Quotations designated (NET) are from the NET Bible\u00ae copyright " +
            "\u00a91996, 2019 by Biblical Studies Press, L.L.C. http://netbible.com All rights reserved."

        fun load(): VersionCatalog {
            val text = VersionCatalog::class.java.getResourceAsStream("/bibley/versions.json")!!.bufferedReader().use { it.readText() }
            return VersionCatalog(BibleyJson.decodeFromString(CatalogFile.serializer(), text))
        }
    }
}

private fun VersionEntry.toModel(group: String) = BibleVersion(
    id = id, label = label, group = group, lang = lang, rtl = rtl,
    source = runCatching { TextSource.valueOf(source) }.getOrDefault(TextSource.BIBLE_API),
    license = licenseNote ?: license,
)
