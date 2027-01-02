# Bibley native (Kotlin + Compose)

The Android app is moving from "WebView around the site" to native Compose screens, one feature at a time.
**Nothing is removed on the way:** any screen that is not native yet opens in the app's one WebView (the live
site, same origin), so storage, sign-in, audio, calls and every web feature keep working.

## Modules

```
app/              Shell: MainActivity (WebView + all existing bridges, widgets, TTS, notifications, updater,
                  Phone AI…), NativeShell (bottom bar + native stage over the WebView), Features.kt, WebFallbacks.
core/model/       Pure Kotlin. Books, Verse/Chapter/BibleVersion, KvStore + MirrorMerge, repositories for the
                  web's localStorage data (highlights, bookmarks, reading position…).
core/network/     Pure Kotlin. Http (HttpURLConnection), BibleyApi (bibley-api Worker, token from bibley_account_v1).
core/bible/       Pure Kotlin. VersionCatalog (all web versions, generated) + BibleRepository (bundled .json.gz,
                  Bibley's Bible files, bolls.life, helloao, NET, bible-api — same sources as the web).
core/data/        Android. Room (web_kv mirror), DataStore (native-only settings), WebStorageBridge
                  (WebView localStorage/IndexedDB <-> Room), asset/disk Bible files, BibleyData (the graph).
core/ui/          Android/Compose. BibleyTheme (Light/Sepia/Dark, Fraunces + Source Serif 4), BibleyIcons (the
                  web's line icons), BibleyBottomBar, BibleyDialog, nav contracts (Routes, Navigator, Feature).
feature/<name>/   One module per native feature. Depends on core:ui + core:data only. Never on app or another feature.
```

Rules: `core:model`, `core:network`, `core:bible` stay free of Android imports (they become Kotlin Multiplatform
`commonMain` later). Features talk to each other only through routes (`Navigator.open(Routes.X)`).

## Data: one set of data for web and native

User data stays in the web's **localStorage keys, same names, same JSON** (`WebKeys`). Room mirrors them
(`web_kv` table); `WebStorageBridge` keeps both sides equal:

- after every page load the bridge reads the Bibley keys before pushing anything. Native screens wait for the
  first completed import. Web changes and cloud pulls signal the bridge to read again;
- a native edit enters Room's pending queue right away, even if the native screen stays open. Before pushing,
  the bridge combines the change with the latest localStorage value and verifies that value at write time.
  A quota or merge failure leaves the affected key pending without blocking other keys;
- a fully empty snapshot restores the saved reader/study keys Room knows are durable. It does not restore old
  sign-ins, credentials, or sync metadata. Repositories keep the web's original keys and JSON fields;
- Data the web keeps in IndexedDB (not localStorage) is not mirrored into Room. A feature that needs it reads it on
  demand with `WebStorageBridge.exportIndexedDb(database, store)`, which returns the store as `[{key, value}]`.

Never invent a new storage format for data the web also shows. Native-only settings go in `NativeSettings` (DataStore).

## Add a native screen

1. `include(":feature:notes")` in `settings.gradle.kts` (own line), copy `feature/reader/build.gradle.kts`, change the namespace.
2. In the module: `object NotesFeature : Feature { override val screens = listOf(NativeScreen(Routes.NOTES) { nav, args -> NotesScreen(nav) }) }`
3. Add `NotesFeature,` to `app/.../Features.kt` and `implementation(project(":feature:notes"))` to `app/build.gradle.kts`.
4. Read/write data through a repository on `KvStore` (add it to `core:model` if it is a pure JSON shape, then a
   `by lazy` line in `BibleyData`). Get the graph with `BibleyData.get(LocalContext.current)`.
5. Use `BibleyTheme` colours/typography (`Bibley.colors`, `MaterialTheme.typography`) and `BibleyDialog`; no
   platform dialogs or toasts. UI text says "Bibley" only (vendor names only in Settings > About).
6. After writing a web setting, `nav.runWeb(script)` has the page re-apply it without showing the web (feature:settings `WebScripts.REAPPLY`).
   Anything your screen can't do yet: `nav.openWeb(script)` or `nav.open(Routes.web("x"))` with a script in
   `WebFallbacks`. A native screen for a route wins over its fallback automatically; keep the fallback entry.
7. Tests: JVM tests for logic in core modules; Robolectric for Room/Android; screenshots light + dark at 411 dp.

## Parallel work: who owns what

| Area | Module | Routes |
|---|---|---|
| Reader, versions, compare, search | `feature:reader` | `reader` |
| Notes, highlights list, bookmarks, My Bible | `feature:notes` | `notes`, `mybible` |
| Plans, plan maker, streaks, progress, recaps and stories, memory verses, verse image maker, older Memorize | `feature:plans` | `plans`, `today`, `web:progress`, `recap`, `planmaker`, `planmanage`, `planquiz`, `imagemaker`, `memorize`, `memorizelist`, `memverses` |
| Reference tools (dictionary, Strong's, fathers…) | `feature:reference` | `web:reference-*` |
| Audio (narration, drama, hymns) | `feature:audio` | `audio` (Voice screen); reader Listen/bar/highlight via `core.ui.nav.Playback` |
| Account, Cloud Sync, backup, Friends | `feature:account` | `web:account`, `web:friends` |
| Full Study Notebook (navigation, library, editor, templates, notebooks) and Writings | `feature:notebook` | `web:notebook`, `web:writings` |
| Fellowship: chats, servers, channels, live messages, message actions, friends, shared notes, Discover, server admin, calls (WebRTC) | `feature:fellowship` | `fellowship` |
| Settings (all pages, More menu, native-shell switch) | `feature:settings` | `web:settings`, `settings:*`, `more` |
| Study Assistant chat, Call Bibley, On-device models, study tools, deep study, writing helper | `feature:ai` | `ai`, `ai-call`, `ai-models`, `ai-study`, `ai-deep-study`, `ai-write` |

Shared files touched by everyone are one-liners only: `settings.gradle.kts`, `app/build.gradle.kts`,
`Features.kt`, `WebKeys` (add a constant), `BibleyData` (add a lazy line). Rebase, don't reformat them.

## Entry points across features

Menus and sheets open other features' screens by the shared names in `core.ui.nav.Routes` (`AUDIO`, `MEMORY_VERSES`, `RECAP`, `PROGRESS`, `PLAN_MAKER`, `IMAGE_MAKER`,
`NOTEBOOK`, `WRITINGS`, `FRIENDS`, `REFERENCE`, `REF_*`), never by depending on the module; the app's `RoutesTest`
checks each name against its owner. The More menu (feature:settings) and the reader's verse sheet use them.
One Daily dose of wisdom screen: feature:plans draws both `wisdom` and the Study tools' `web:reference-wisdom`.
The memory-verse scheduler (SM-2) lives in `core:model` (`core.model.memory.MemSched`), shared by memory verses and the
alphabet quiz, as the web shares `BibleyMemSched`.

## Tab badges

A feature can put a red count on a bottom-bar tab: override `Feature.tabBadges(context)` with a `Flow<Map<route, n>>`.
The shell collects every feature's flow for the app's life. Fellowship's count reads the web's own cache
(`bibley_fs_cache_v1`, kept fresh by the web's background poll) so it costs no extra requests.

## Build

`node android/tools/gen-versions.mjs` regenerates the version list from the web (CI checks it).
CI (`android-debug.yml`, any non-main branch): JVM + Robolectric tests, debug APK artifact, R8 check.
Merging `android/` into main publishes a signed release to every user: only Oliver merges.
The native shell can be switched off per device (`NativeSettings.nativeShellEnabled`) to get the classic all-web app.
