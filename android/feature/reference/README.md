# feature:reference — native reference tools

Ports of the web's reference tools to Compose. Same data files as the web (loaded from the live site, kept on disk,
small indexes bundled), same localStorage keys for anything the user saves.

| Tool (web source) | Route(s) | Native | Data |
|---|---|---|---|
| Study tools list (More menu) | `web:reference` | ✅ | — |
| Bible dictionary (bibley-dictionary.js, tools worker) | `web:reference-dictionary`, `-dictionary-entry` (term) | ✅ Easton search, A–Z, full text, entries with verse links; Webster tab | `eastons-dictionary-*.json` (index bundled), `webster-dictionary-*.json` |
| Hebrew & Greek (bibley-lexicon.js) | `web:reference-lexicon` (tab), `-lexicon-word` (id) | ✅ Strong's search, word card with KJV count and verses, alphabets + letter sheet. Quiz → web (memory-verse scheduler) | `strongs-lexicon-*.json`, `strongs-concordance-*.json`; `bibley_alpha_v1` (read) |
| In this verse (bibley-words.js) | `web:reference-words` (b, c, v, version) | ✅ | `data/words/*.json` |
| Family tree (bibley-family.js) | `web:reference-family` (focus) | ✅ pan/pinch/zoom, find, person sheet | `family-tree.json` (bundled, generated) |
| Church Fathers & Summa (bibley-fathers.js) | `web:reference-fathers`, `-fathers-{father,work,read,part,question,article,credits}` | ✅ library, search (incl. "I q2 a3"), readers, continue reading, text size | indexes bundled; `cf-*.json`, `summa-theologica-*.json`; `bibley_fathers_v1/_last/_size` |
| Lost Books (lostbooks.js) | `web:reference-lostbooks`, `-lostbooks-{book,read,about}` | ✅ warning, shelves, search, reader, continue reading, text size | `lost-books-catalog.json` (bundled, generated), `lost-books-*.json`; `bibley_lostbooks_last/_size` |
| Daily dose of wisdom (bibley-wisdom.js) | `web:reference-wisdom` (tab) | ✅ today + streak, past 7 days, saved, share | `wisdom.json`; `bibley_wisdom_days_v1`, `bibley_wisdom_saved_v1` |
| Bible maps (bibley-maps.js) | `web:reference-maps` | web fallback | — |

Top-level routes have web scripts in `RefRoutes.webScripts` (added to the app's WebFallbacks), so they still open on
the web when the native shell is off.

**Entry points.** Nothing in the shell opens these routes yet: there is no native More screen on `feature/bibley-native`
(the settings module, PR #67, had not merged when this landed), and the web More menu and verse sheet still open the web
tools. To wire them, whoever owns the native More screen adds one row per tool calling `nav.open(RefRoutes.HUB)` (the
study tools list) or a tool route such as `RefRoutes.DICTIONARY`; the reader's verse sheet can open "In this verse" with
the `web:reference-words` route and `b`, `c`, `v`, `version` params.
Verse links save the verse as the reading position (`bible_last_pos_v1`, which the native reader follows) and open `Routes.READER`.

**Bundled files** are regenerated from the web with `node android/feature/reference/tools/gen-reference-assets.mjs`
(`--check` to verify); `LostBooksTest` also checks the catalog against lostbooks.js. ~0.8 MB in the APK.

**Kotlin Multiplatform.** All Android-only calls live in `RefPlatform.kt` (`RefPlatform` interface + `AndroidRefPlatform`):
building the process-wide `RefGraph` from `Context`/`BibleyData`/assets, decoding portrait images (`BitmapFactory`), and
the share sheet (`Intent.ACTION_SEND`). Screens get it through `refPlatform()` / `LocalRefPlatform`, so a desktop target only
provides its own implementation. The rest of the module (data, stores, screens) has no `android.*` imports and uses
Compose APIs that exist in Compose Multiplatform; `FileCache` is plain `java.io.File`.
