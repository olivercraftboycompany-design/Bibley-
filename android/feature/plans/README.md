# feature:plans — Today, Plans, Memory verses, Plan maker, Recap, Reading progress, image maker (native)

Routes: `today`, `plans` (tabs), `memverses` (list), `memverse` (`id`), `memreview` (`ids`, `practice`), `wisdom`,
`planmaker` (`id` or `cfg`, `aiq`), `planmanage` (`id`), `planquiz` (`first`), `recap` (`tab`, `day`, `month`, `year`,
`story`), `web:progress` (`mark`, `book`, `chapter`), `imagemaker` (`text`, `ref`, `version`), `memorize` (`key` or
`text`, `ref`, `version`), `memorizelist`.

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
- **Plan maker** (bibley-planmaker.js): builder (Ask AI through the app's AI seam, name, Whole Bible / OT / NT /
  Gospels / Psalms & Proverbs / Mix it up / Choose books / Passages / Day by day, pace by days, chapters a day or end
  date, start date, rest weekdays, live preview), "Help me build a plan" quiz (incl. the first-run welcome and AI topic
  plans), a saved plan's page (rename, start / resume, edit, share as text, delete). Saves to `bibley_myplans_v1`.
- **Reading progress** (bibley-progress.js): overall ring and stats, books by group, a book's chapters, a chapter's
  verses, "Mark what I've read" (whole books, chapters, verse bitmaps in `bibley_progress_v1`), opened-but-not-marked.
- **Recap** (bibley-recap.js) Day / Week / Month / Year with picker, tiles, rings, rhythm and calendars, books, kept
  verses, study counts; Copy; **recap stories** (bibley-recap-story.js) and the share image.
- **Verse image maker** (bibley-studio.js imageMaker): every background, font, size, format and option, preview,
  share / save / wallpaper behind the platform seam; settings in `bibley_imagemaker_v1`.
- **Older Memorize** (when Memory verses are off in Settings): list and the 6-step practice, `bibley_memorize_v1`.

Data: the web's keys and JSON only (`PlanKeys`), edited in place so unknown fields survive.

## Still on the web (Navigator.openWeb → `WebScripts`)
Settings help tips ("How progress is counted", "How Recap counts", "Verse wallpapers") and Settings itself. Calendar
and fasting are untouched (web only). The `WebScripts` for the plan maker, recap, progress, image maker and older
Memorize stay as fallbacks but nothing in the module opens them now.

Reader jumps (chapter chips, Continue reading, Read chapter, verse references, Open in reader) open the native reader:
the place is saved in `bible_last_pos_v1` the way the web saves it (the reader follows that key), then `Routes.READER`.
The web dock's streak badge is hidden by the native bar; the pill sits in the Today / Plans headers instead.

## Tests
- `GoldenTest`: scheduler, text tools, built-in plans, Advent dates, summaries and VOTD picks against goldens made by
  running the web's own code in Node (`tools/`); wisdom list and verse counts against the web files.
- `RepositoryTest`: native writes give the web's JSON; unknown fields survive; streaks, stash, rest days, VOTD cache.
- `PlanMakerGoldenTest`: passage / day-list parsing, the scheduler (every source, pace and rest-day mix), `quizCfg`,
  `parseAI`, the saved record and export text, against `planmaker-golden.json` made by running bibley-planmaker.js
  in Node (`tools/planmaker-golden.js`).
- `Round3DataTest`: progress marks (verse bitmaps as the web's base64, group / reader marks), Recap index and totals,
  the day log's per-device writes, older Memorize; web JSON in and out, unknown fields kept.
- `ScreenshotTest`, `Round3ScreenshotTest`: Roborazzi, light + dark at 411 dp, into `build/test-results/roborazzi`
  (Today, Plans, Memory verses; plan maker, quiz, manage, progress home / mark / book / chapter, recap day / week /
  month / year, story, image maker, Memorize list). `Round3ScreenshotTest` also checks the image maker's settings.
