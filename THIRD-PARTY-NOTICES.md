# Third-party notices

Bibley includes or loads the material below. Each keeps its own licence. Bible translations are listed in full, with
what Bibley may do with each, in `docs/TRANSLATIONS.md`. Data-file details are in `CREDITS.md` and `bibles/CREDITS.txt`.

## Scripture texts
- Berean Standard Bible (BSB) and Majority Standard Bible (MSB): public domain (dedicated). berean.bible, majoritybible.com.
- World English Bible (WEB, WEBBE): public domain. ebible.org.
- KJV, ASV, YLT, Darby, Geneva 1599, Douay-Rheims 1899, Webster 1833, Revised Version, BBE, OEB, Clementine Vulgate,
  Almeida 1911, Chinese Union Version, Bible kralická, Cherokee NT, Hebrew Masoretic text: public domain.
- Free Bible Version © 2018 Dr. Jonathan Gallagher; Translation for Translators © 2008-2017 Ellis W. Deibler, Jr.;
  Unlocked Literal Bible © 2017 Door43 World Missions Community; Literal Standard Version © 2020 Covenant Press:
  Creative Commons Attribution-ShareAlike 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Words unchanged; Bibley changed only spacing and layout (speaker lines, headings and Psalm titles that
  were joined to verse text are kept in a separate field and shown apart from the verses). These changes are Bibley's, not the licensors'.
- Biblica® Open New Arabic Version 2012 © 1988, 1997, 2012 Biblica, Inc.®: CC BY-SA 4.0. Unmodified.
- Hindi and Bengali Indian Revised Version © 2017-2019 Bridge Connectivity Solutions: CC BY-SA 4.0. Unmodified.
- Other-language whole-Bible files (added 2026-12-24), from eBible.org via the Free Use Bible API (bible.helloao.org): Reina-Valera 1909,
  Louis Segond 1910, Lutherbibel 1912, Riveduta 1927, Diodati 1885, Russian Synodal 1876, Chinese Union Version (Simplified and
  Traditional), Korean Bible 1910, Smith-Van Dyck Arabic 1865, Clementine Vulgate 1598, Vietnamese Bible 1925/1934: public domain.
  Tagalog Unlocked Literal Bible © 2018 Door43 World Missions Community: CC BY-SA 4.0. Words unchanged; verses re-numbered to the
  KJV numbering and spacing normalized (Bibley's changes, not the licensors').
- Almeida 1911 (Portuguese): the 1911 text is public domain; the electronic edition used is CrossWire's `PorAlmeida1911` module
  (OCR and proofread, https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=PorAlmeida1911), distributed under the
  GNU General Public License. `bibles/almeida.json.gz` is a converted copy of that edition and is shared under the GPL.
- ESV® Bible © 2001 by Crossway, a publishing ministry of Good News Publishers; all rights reserved; read live one chapter at a time
  from bolls.life, not redistributed as files, never sent to an AI (10.10.11).
- NKJV, NLT, CSB, NASB, LSB, MEV, RSV, CEB, AMP, MSG, GNT, ERV, NLV, CEV, CJB, TLV, NRSV-CE, ISV, NABRE, RSV-CE, NJB,
  GNTD, AUV, WPNT, TS2009, SPE, LBP (10.10.11): © their
  publishers, all rights reserved; read live one chapter at a time from bolls.life (https://bolls.life), not redistributed as files.
- Brenton's English Septuagint (1851, LXXE): public domain; read live from bolls.life (10.10.11).
- NET Bible® © 1996, 2019 Biblical Studies Press, L.L.C.: read live from labs.bible.org under its free-app permission, not redistributed.
- Open Scriptures Hebrew Bible (Westminster Leningrad Codex): CC BY 4.0.
- Robinson-Pierpont Byzantine Textform 2018: public domain.

## Study data
- STEPBible Data (TAHOT, TAGNT, TBESH, TBESG, TVTMS, TEHMC, TEGMC) by Tyndale House, Cambridge: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
  Derived files `data/words/*.json` are CC BY 4.0. Credit line: "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0".
- Theographic Bible Metadata by Robert Rouse (viz.bible): CC BY-SA 4.0. Derived `bible-people.json` is CC BY-SA 4.0.
- Easton's Bible Dictionary (1897): public domain.
- Strong's Hebrew and Greek dictionaries (1890): public domain; JSON edition by Open Scriptures: CC BY-SA.
- Webster's Revised Unabridged Dictionary (1913): public domain (Project Gutenberg).
- OpenBible.info cross-references and Bible geocoding data: CC BY 4.0. Natural Earth map data: public domain.
- BSB section headings: public domain.
- Church Fathers (ANF/NPNF, 1885-1900), Summa Theologica (1920 Dominican translation), Catena Aurea (1841-1845),
  Matthew Henry's Concise Commentary, Jamieson-Fausset-Brown (1871), Lost Books translations, theology corpus works:
  public domain texts, via New Advent, CCEL, isidore.co, CrossWire SWORD modules and Project Gutenberg (Project Gutenberg
  licence text kept with the Gutenberg-sourced works).
- Portraits: public-domain artworks from Wikimedia Commons.

## Audio
- BSB narration by Barry Hays (openbible.com): CC0. WEB narration by David Williams (audiotreasure.com): public domain.
  Streamed, not shipped.
- Recap hymn tunes (Old Hundredth, New Britain, Hymn to Joy): public domain; Bibley's arrangements CC0.

## Software and models (loaded at run time)
- Qwen3 0.6B / 1.7B (Alibaba Qwen): Apache License 2.0.
- wllama / llama.cpp: MIT. WebLLM, Transformers.js: Apache License 2.0.
- Snowflake Arctic Embed XS: Apache License 2.0.
- Kokoro TTS (kokoro.web.js, from kokoro-js) and the Kokoro-82M model: Apache License 2.0 (as published by their authors; re-check when updating).
- Fonts loaded from Google Fonts: each under its own open font licence (SIL Open Font License 1.1 for most).
- voiceclean 0.1.0 (classical DSP voice cleanup, WebAssembly build), https://github.com/olivercraftboycompany-design/voiceclean
  tag v0.1.0 (commit 368f954): MIT License, Copyright (c) 2026 voiceclean contributors. Shipped unmodified in `vendor/voiceclean/`
  (`voiceclean.js`, `voiceclean_bg.wasm`, `package.json`) with its licence text in `vendor/voiceclean/LICENSE`. Loaded only on first
  microphone use.
