# Credits for Bibley's data files

This file lists openly licensed data that Bibley ships as files in this repository. The app's own credit lines are in
Settings > About.

## Bible people data: `bible-people.json`

- Source: **Theographic Bible Metadata** (viz.bible) by Robert Rouse, https://github.com/robertrouse/theographic-bible-metadata,
  files `json/people.json`, `json/verses.json`, `json/events.json`, `json/places.json` and `data-quality/issues.yaml`
  at commit `4886c5adb73e2237463cc35d3e97cb4a8614fabd` (2026-11-28).
- Licence: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**, https://creativecommons.org/licenses/by-sa/4.0/
- Includes short excerpts of Easton's Bible Dictionary (1897, public domain) that come with the Theographic data.
- Changes: reduced to a compact file (names, family ties with a KJV verse, key verses, first and last mention, recorded
  deaths), merged with Bibley's own 91 hand-checked people notes, and corrected where the Theographic data-quality ledger lists
  open problems (DQ-0014, DQ-0103, DQ-0104, DQ-0105, DQ-0106; details in the file's `note`). Built by `tools/bible-people-build.py`.
- **`bible-people.json` is a derived work and is shared under CC BY-SA 4.0 too.** You may reuse it under the same licence,
  crediting Theographic (viz.bible).

## Recorded narration (read-aloud for the BSB and WEB): `bibley-narration.js`

Bibley does not ship these recordings; it streams one chapter at a time while you listen, from the public GitHub releases of
https://github.com/cubancorona/bibletext-audio (tags `bsb-hays-ot-v1`, `bsb-hays-nt-v1`, `web-williams-ot-v1`, `web-williams-nt-v1`).

- **Berean Standard Bible** audio read by **Barry Hays**, via openbible.com (https://openbible.com/audio/). Dedicated to the
  public domain (**CC0**).
- **World English Bible** audio read by **David Williams**, via audiotreasure.com (https://www.audiotreasure.com/). **Public domain**.

Thank you to both readers for giving their recordings away freely.

## Hebrew and Greek words in each verse: `data/words/*.json` (Bibley 10.10, "In this verse")

- Source: **STEPBible Data** by Tyndale House, Cambridge (STEPBible.org), https://github.com/STEPBible/STEPBible-Data, at commit
  `5de0a47f35f0fc13dfe1430d104e5db8a4285f9c`: TAHOT (Translators Amalgamated Hebrew OT), TAGNT (Translators Amalgamated Greek
  NT), TBESH and TBESG (Translators Brief lexicons of Extended Strongs for Hebrew and Greek).
- Licence: **Creative Commons Attribution 4.0 International (CC BY 4.0)**, https://creativecommons.org/licenses/by/4.0/
- Credit line shown in the app (In this verse, the word screen, Settings > About and Study tools > Sources):
  "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0".
- Changes: reduced to one compact file per book (word, transliteration, English gloss, Strong's number, short meaning), cantillation
  marks removed, put in KJV verse numbers, Greek limited to the words of the Greek text behind the KJV (Scrivener 1894) and
  the closing notes after the letters left out. Built by `tools/build-words.py`. **The derived files are CC BY 4.0 too.**
- 10.10.7: also from the same commit, TVTMS (Translators Versification Traditions with Methodology for Standardisation) for
  `data/words/versemap.json` (other translations' verse numbers -> KJV verses, built by `tools/build-versemap.py`) and TEHMC /
  TEGMC (Translators Expansion of Hebrew / Greek Morphology Codes) for `data/words/morph.json` (each word's grammar in English).
  Changes made to the STEPBible data (noted here as the licence asks): Greek words use the Textus Receptus spelling where TAGNT
  gives it; G1722 written with a smooth breathing (TAGNT has a rough breathing on a few TR-only words); finite Hebrew verbs whose
  STEP sense is a participle noun ("lover") get the verb meaning; one TVTMS test corrected (Psa.19 "Psa.18:15=NotExist" ->
  "=Last").

## voiceclean (microphone cleanup)
- Source: https://github.com/olivercraftboycompany-design/voiceclean, tag v0.1.0 (commit 368f954), the prebuilt WebAssembly in `pkg/`.
- Licence: **MIT** (full text in `vendor/voiceclean/LICENSE`).
- Used for: cleaning the microphone (hum, steady noise, clicks) in Call Bibley, notebook dictation and Fellowship calls, when
  Settings > Audio > "Clean up my microphone (voiceclean)" is on. Files are vendored unmodified in `vendor/voiceclean/`.

## Bible translations in other languages: `bibles/*.json.gz` (added 2026-12-24)
- Reina-Valera 1909, Louis Segond 1910, Lutherbibel 1912, Riveduta 1927, Diodati 1885, Russian Synodal 1876, Chinese Union Version
  (Simplified / Traditional), Korean Bible 1910, Smith-Van Dyck Arabic 1865, Clementine Vulgate 1598, Vietnamese Bible 1925/1934:
  **public domain**, from eBible.org (https://ebible.org) via the Free Use Bible API (https://bible.helloao.org).
- Tagalog Unlocked Literal Bible © 2018 Door43 World Missions Community and Hindi Indian Revised Version © 2017-2019 Bridge
  Connectivity Solutions: **CC BY-SA 4.0**; the converted files are shared under CC BY-SA 4.0.
- Almeida 1911 (Portuguese): public-domain text; electronic edition CrossWire `PorAlmeida1911` (**GNU GPL**); the converted file is GPL.
- Built by `tools/bible-languages-build.py`, which re-numbers verses to the KJV numbering (details in `bibles/CREDITS.txt`).
<!-- lang-bibles:start -->
## Bibles in other languages that download when picked (added 2026-12-27)
- 79 Bibles, one per language (51 CC BY-SA 4.0, 25 public domain, 1 CC BY-NC-SA 4.0, 1 CC BY 4.0, 1 CC BY-NC 4.0), from the Free Use Bible API (https://bible.helloao.org): eBible.org, app.library.bible, Wordproject
  and the open-bibles project. Every licence and copyright line: `docs/TRANSLATIONS.md` section 1b and
  https://bibley-bibles.bibley.workers.dev/CREDITS.txt. Not stored in this repository; served by the `bibley-bibles` Worker (`cloudflare/bibles/`).
- Built by `tools/bible-languages-build.py --catalog` (KJV verse numbering, verse bridges marked) and `tools/bible-languages-publish.py`.

<!-- lang-bibles:end -->
