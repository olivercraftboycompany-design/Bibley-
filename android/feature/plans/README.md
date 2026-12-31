# feature:plans — Today, Plans, Memory verses (native)

Routes: `today`, `plans` (tabs), `memverses` (list), `memverse` (`id`), `memreview` (`ids`, `practice`), `wisdom`.

## Native
- **Today** (todaySheet): greeting, streak pill, verse of the day (same list/pick as the web, cached in
  `bibley_votd_v1`, reader's version → WEB → KJV), daily dose of wisdom (same 141 passages and pick, opened-days
  streak, Save / Past 7 days / Saved), Continue reading, streak card, today's plan reading with chapter chips and
  "Mark today's reading done", reading-progress card, links, memory-verse card. Sets `bibley_today_seen_v1`.
- **Plans** (plansSheet): streak, progress, memory card, active plan card, Pick / Switch plan, my plans, built-in
  plans (Advent with catch-up, Gospels 30, Psalms & Proverbs 31, NT 90, Bible in a year), Start / Switch / Restart
  with the web's confirms, Resume of paused plans (`bibley_plan_stash_v1`), rest days of custom weekday plans.
- **Memory verses** (bibley-memory-verse.js): list with stat tiles and goal line, card view (facts, Start over,
  Remove), add by reference, review in Flashcard / First letters / Fill in / Type it, Again-Hard-Good-Easy with the
  web's SM-2 intervals, Undo, done view; imports the older Memorize verses once.

Data: the web's keys and JSON only (`PlanKeys`), edited in place so unknown fields survive.

## Still on the web (Navigator.openWeb → `WebScripts`)
Plan maker and its quiz / Edit, recaps and recap stories ("Your recap"), the Reading progress screen (the card is
native), image maker ("Make image"), Settings, the older Memorize list when Memory verses are off. Calendar and
fasting are untouched (web only).

Reader jumps (chapter chips, Continue reading, Read chapter, verse references, Open in reader) open the native reader:
the place is saved in `bible_last_pos_v1` the way the web saves it (the reader follows that key), then `Routes.READER`.
The web dock's streak badge is hidden by the native bar; the pill sits in the Today / Plans headers instead.

## Tests
- `GoldenTest`: scheduler, text tools, built-in plans, Advent dates, summaries and VOTD picks against goldens made by
  running the web's own code in Node (`tools/`); wisdom list and verse counts against the web files.
- `RepositoryTest`: native writes give the web's JSON; unknown fields survive; streaks, stash, rest days, VOTD cache.
- `ScreenshotTest`: Roborazzi, light + dark at 411 dp, into `build/test-results/roborazzi`.
