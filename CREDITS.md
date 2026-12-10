# Credits for Bibley's data files

This file lists openly licensed data that Bibley ships as files in this repository. The app's own credit lines are in
Settings > About.

## Bible people data: `b3-people.json`

- Source: **Theographic Bible Metadata** (viz.bible) by Robert Rouse, https://github.com/robertrouse/theographic-bible-metadata,
  files `json/people.json`, `json/verses.json`, `json/events.json`, `json/places.json` and `data-quality/issues.yaml`
  at commit `4886c5adb73e2237463cc35d3e97cb4a8614fabd` (2026-11-28).
- Licence: **Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)**, https://creativecommons.org/licenses/by-sa/4.0/
- Includes short excerpts of Easton's Bible Dictionary (1897, public domain) that come with the Theographic data.
- Changes: reduced to a compact file (names, family ties with a KJV verse, key verses, first and last mention, recorded
  deaths), merged with Bibley's own 91 hand-checked people notes, and corrected where the Theographic data-quality ledger lists
  open problems (DQ-0014, DQ-0103, DQ-0104, DQ-0105, DQ-0106; details in the file's `note`). Built by `tools/b3-people-build.py`.
- **`b3-people.json` is a derived work and is shared under CC BY-SA 4.0 too.** You may reuse it under the same licence,
  crediting Theographic (viz.bible).

## Recorded narration (read-aloud for the BSB and WEB): `bibley-narration.js`

Bibley does not ship these recordings; it streams one chapter at a time while you listen, from the public GitHub releases of
https://github.com/cubancorona/bibletext-audio (tags `bsb-hays-ot-v1`, `bsb-hays-nt-v1`, `web-williams-ot-v1`, `web-williams-nt-v1`).

- **Berean Standard Bible** audio read by **Barry Hays**, via openbible.com (https://openbible.com/audio/). Dedicated to the
  public domain (**CC0**).
- **World English Bible** audio read by **David Williams**, via audiotreasure.com (https://www.audiotreasure.com/). **Public domain**.

Thank you to both readers for giving their recordings away freely.
