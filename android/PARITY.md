# Bibley for Android: parity & performance audit (batch 1)

Branch `feature/bibley-android-parity`, December 30, 2026. Source of truth: the web app at
https://olivercraftboycompany-design.github.io/Bibley-/ (same repository root).

## 1. How the Android app is built, and what "parity" means for it

The Android app (`com.bibley.app`) is a **native shell around the live web app**: one full-screen WebView loads
the GitHub Pages site, and a set of native bridges (`window.AndroidApp`, `window.BibleyDeviceNative`, …) plus a
document-start script (`assets/bibley-shim.js`) supply what WebView can't do. Every push to `main` reaches the
app on its next launch with no APK update. That design is kept on purpose: re-implementing Bibley 10.x
(reader, 72 versions, compare, study tools, Study Notebook, AI, plans, recaps, Fellowship, calls, maps, lost books,
church fathers, …) natively would fork the product and fall behind the web on day one.

So every web route, view, button, setting and gesture is present in the app by construction. **Parity gaps are the
places where Android's WebView behaves differently from Chrome**: missing web APIs, APIs that exist but do nothing,
and platform integrations a browser gets for free. This audit lists each web capability the site uses, what the
app did before this batch, and what it does now.

Method: every web file was searched for the browser APIs it calls (`speechSynthesis`, `Notification`,
`showNotification`, `navigator.share`/`canShare`, `window.print`, `navigator.vibrate`, `getUserMedia`,
`getDisplayMedia`, `SpeechRecognition`, `clipboard`, `requestFullscreen`, `PushManager`, `storage.persist`, file
inputs, `<a download>`, media session, deep links, manifest shortcuts) and for every native bridge it probes
(`AndroidApp.*`, `BibleyDeviceNative.*`, `BibleyNative*`). Each hit was checked against Android System WebView's
documented support (MDN browser-compat-data `webview_android`) and the app's code.

## 2. Parity table

Legend: ✅ works like Chrome · 🆕 fixed/added in this batch · ⏭ next batch · ➖ not used by the web app

| Web capability (where the site uses it) | WebView on its own | Before this batch | Now |
|---|---|---|---|
| All screens, routes, settings, gestures, themes, typography, layout (whole site) | renders | ✅, but the shim injected CSS that **restyled the site** (forced `h1` sizes, header padding, `border-radius:5px` on anything with *pill*/*bookmark* in its class, `backdrop-filter:none` on every button, `overflow-x:hidden` on html/body, a 6-column grid on any `*bottom*`/`*tab-bar*` nav) | 🆕 override removed; the app shows exactly the web layout (the web's own dock-fit / More tab, liquid glass, UI shape settings all apply) |
| Device voice read-aloud, Drama voices, word pronunciation, Call Bibley replies, recap narration (`speechSynthesis` in index.html, bibley-voice, bibley-drama, bibley-lexicon, bibley-recap, bibley-study-notebook, bibley-call) | **absent** (`speechSynthesis` undefined) | ❌ "device voice" never spoke; `ttsSupported()` false | 🆕 `speechSynthesis` + `SpeechSynthesisUtterance` backed by Android TextToSpeech (`TtsBridge.kt`): queue, `speaking`/`pending`/`paused`, start/end/error/boundary/pause/resume events, `getVoices()` + `voiceschanged`, voice/lang/rate/pitch/volume, texts over 4000 chars split at sentence breaks; pause/resume continues from the last word |
| Calendar reminders (bibley-calendar), fasting goal reached (bibley-fasting), Fellowship incoming-call alert (bibley-fellowship) — `Notification`, `registration.showNotification`, `getNotifications`, `requestPermission` | **absent** | ❌ silently fell back to an in-page toast; Fellowship call alerts never showed | 🆕 Notification API polyfill → Android notifications (`WebNotifications.kt`, `NotifyBridge`): permission maps to Android 13 POST_NOTIFICATIONS, tags replace, `renotify`, `silent`, `requireInteraction` → high-priority "Calls" channel, `close()`, `getNotifications({tag})`, tap opens Bibley and fires `onclick` (page notifications) or the service worker's `bibley-open-verse` behaviour (registration notifications). Honours Bibley's pause switch and quiet hours |
| Share verse images, recap stories, wallpapers, notebook exports (`navigator.share({files})`, `canShare`) in bibley-studio, bibley-recap-story, bibley-share, bibley-features, bibley-study-notebook | **absent** | text only (index.html polyfill rejected files → "Sharing isn't available, so it was downloaded") | 🆕 `navigator.share`/`canShare` with files → Android share sheet via FileProvider (`Sharing.kt`), multiple files, text + title |
| Verse wallpapers "Set as wallpaper" (bibley-studio probes `BibleyDeviceNative.setWallpaper`) | n/a | ❌ button hidden (bridge missing) | 🆕 `setWallpaper(dataUrl, home/lock/both)` via WallpaperManager (+ `SET_WALLPAPER`) |
| Print / Save as PDF: chapter print (bibley-reading), Study Notebook book print & PDF (bibley-study-notebook) | `window.print()` ignored | chapter: `AndroidApp.print` printed the live WebView, which the page un-mounts 1.5 s later, so previews could show the normal reader; notebook: `window.print()` did nothing | 🆕 `window.print` polyfill + `AndroidApp.print` both snapshot the print layout the instant printing starts and print it from an off-screen WebView (`Printer.kt`); `beforeprint`/`afterprint` fire like in Chrome; canvases and form values kept |
| Haptics (`navigator.vibrate`: Fellowship ring, long-press) | needs the app's VIBRATE permission | ❌ silent | 🆕 `VIBRATE` permission |
| Dictation, Call Bibley, call captions (`SpeechRecognition`) | object may exist but has no recognition service | polyfill only when the object was missing | 🆕 always Android SpeechRecognizer inside the app |
| Launcher shortcuts (manifest `shortcuts`: Continue reading, Search the Bible, Ask AI) | n/a | ❌ none | 🆕 same three as dynamic shortcuts (`Shortcuts.kt`); warm-start links that differ only by `#hash` now reach the page |
| Media Session (Audio Bible, narration, hymns, read-aloud controls) | no system controls | ✅ media notification + lock screen via `MediaService` | ✅ unchanged (cleaned up) |
| Microphone for calls/dictation in background | — | ✅ foreground mic notification | ✅ |
| `<a download>` blob:/data: files, http downloads | blob/data unsupported | ✅ Downloads/Bibley | ✅ (now uses the page's own toast) |
| Daily-verse push (bibley-device `PushManager`) | no Push API | ✅ native daily reminder (AlarmManager), quiet hours, pause | ✅ (receivers moved to coroutines) |
| Widgets: Verse of the Day, Daily Wisdom, Bibley Quick, Time with God, Streak & plan | n/a | ✅ | ✅ redraws off the main thread; Daily Wisdom list verified identical to the site's `wisdom.json` (141 items); VOTD pick unit-tested against the web's `votdRef` |
| Time with God (Do Not Disturb), focus timer | n/a | ✅ | ✅ |
| Phone AI (`BibleyNativeLLM`, bibley-gemma model manager) | n/a | ✅ but manager screen did heavy work on the main thread and used stock AlertDialogs | 🆕 see §3; Bibley-styled dialogs; follows the page's Light/Sepia/Dark palette and insets |
| In-app updates (Settings > Check for updates) | n/a | ✅ | ✅ coroutine-based, Bibley dialog, page toast for "up to date" |
| File pickers (Notebook import, avatar, backups) | ✅ via chooser | ✅ | ✅ |
| Camera/mic permission prompts, WebRTC calls, AudioWorklet voiceclean | ✅ | ✅ | ✅ |
| Fullscreen (`requestFullscreen` in index.html) | via custom view | ✅ | ✅ |
| Offline (service worker, Cache Storage, IndexedDB, OPFS) | ✅ | ✅ | ✅ |
| Clipboard copy (`navigator.clipboard.writeText`) | ✅ with user gesture | ✅ | ✅ |
| Back button/gesture through the page's history, predictive back | — | ✅ | ✅ |
| Deep links (`/Bibley-/…?verse=`, shared notes/writings links) | — | ✅ | ✅ |
| Screen sharing in Fellowship calls (`getDisplayMedia`) | **absent** | ❌ | ⏭ batch 2 |
| Notifications while the app is fully closed (calendar, fasting, Fellowship messages) | — | ❌ (the web app schedules them from the open page, in Chrome too) | ⏭ batch 2 |
| Geolocation, Web Bluetooth, Badging, Contacts, File System Access | — | ➖ | ➖ |

## 3. Performance and code-quality fixes

Main-thread work removed:
1. **Every resume parsed `wisdom.json` on the main thread** (`onResume` → `Widgets.refreshAll` → `Wisdom.update`
   read and parsed the 141-entry asset each time). Now parsed once per process, and all widget redraws run on
   `Dispatchers.IO`.
2. **`CookieManager.flush()` blocked the main thread in every `onPause`** (it waits for disk). Now on IO.
3. **The shim asset was read on the main thread in `onCreate`.** Now read on IO before the first load.
4. **Phone AI manager** loaded ~15 native libraries (`System.loadLibrary` + engine init) and did `StatFs`/file
   size checks on the main thread on first draw, then rebuilt the whole screen on every download progress event
   (several per second). Status is now read on IO and redraws are coalesced to at most every 300 ms.
5. **Raw `thread {}` in widget/alarm receivers** replaced by `goAsync()` + an app-wide `SupervisorJob` scope on
   the bounded IO pool; Votd fetch is a `suspend` function.
6. **Updater** used its own executor and posted to possibly-destroyed activities; it now runs in
   `lifecycleScope`, clears old APKs from cache, and skips automatic checks in debug builds.

Correctness and threading:
7. `NativeLLM` listener set and download map were touched from the main, network and bridge threads without
   synchronisation → `CopyOnWriteArraySet` / `ConcurrentHashMap`; RAM and NPU detection are computed once.
8. On a renderer crash the WebView was destroyed twice (client and `onDestroy`). Fixed.
9. Widget/shortcut actions stayed in the intent and re-ran after the activity was recreated. Extras are now consumed.
10. The 12 s splash fallback used an un-cancelled `Handler` callback; it is now lifecycle-scoped.

Smells removed:
11. Dead duplicate `BibleyNativeUi.kt` (a second, unused copy of the theme-colour bridge) deleted; one CSS colour
    parser (`CssColor.kt`) instead of two.
12. Stock `AlertDialog`s (Phone AI) and native toasts replaced by `BibleyDialog` (Editorial palette, matches the
    page) and the page's own `BibleyToast` when the site is on screen.
13. AI-style boilerplate removed (Updater's "Fixed in-app updater replacing obfuscated classes…" changelog header,
    "1./2./3." comment lists, `try { } catch (e: Exception) {}` blocks). Comments now say *why*, not *what*.
14. `MainActivity` (480 lines doing everything) split into `MainActivity` (lifecycle, intents, permissions),
    `WebClients.kt` (WebViewClient/ChromeClient/downloads), `ShellOverlays.kt` (splash/offline screen) and focused
    bridges. Settings object renamed `P` → `Prefs`; keys unchanged.

### Decisions (and why)
* **Views, not Compose.** The native UI is two small screens (update sheet, Phone AI manager). Compose would add
  ~2–3 MB and a second UI toolkit for no user-visible gain; the WebView is the UI.
* **SharedPreferences, not DataStore/Room.** All user data (notes, highlights, plans, accounts) lives in the web
  app's IndexedDB/localStorage inside the WebView and syncs through Bibley's server. Native code keeps ~20 small
  settings that widget providers and alarm receivers must read synchronously. The file (`bibley`) and every key
  are unchanged, so reminders, quiet hours, focus state and widget data survive the update.
* **AlarmManager, not WorkManager,** for the daily verse and Time with God: they fire at a time the user picked;
  WorkManager would let them drift by up to 15 minutes or more.

## 4. Build and tests
* New workflow `.github/workflows/android-debug.yml`: on any non-main branch push touching `android/`, runs
  `testDebugUnitTest assembleDebug assembleRelease` (the release build is unsigned in CI here and only checks that R8/minify passes;
  it is not uploaded) and uploads `Bibley-debug-<run>` (package `com.bibley.app.debug`, installs next to the real app).
* Unit tests (`app/src/test/.../PureLogicTest.kt`): Verse of the Day matches the web's `votdRef` for three
  dates; version comparison for the updater; safe file names for shares/downloads.
* The shim's new polyfills were exercised in Node against mocked bridges (TTS queue/pause/resume/cancel,
  notification permission/click/tag/close, file share).
* Release signing, package id, `android.yml` and release flow are untouched.

## 5. Not yet verified on a real phone
Everything native in this batch compiles and the logic was tested off-device, but none of it has been run on a
phone yet. Please check: device-voice read-aloud (start, pause, resume, stop, next chapter), calendar reminder
and fasting notifications (permission prompt on Android 13+), a Fellowship call alert, sharing a verse image,
Set as wallpaper (home/lock), chapter print and Study Notebook print/PDF preview, long-press launcher shortcuts,
vibration on an incoming call, Phone AI manager on a Snapdragon phone.

## 6. Next batches
**Batch 2 — notifications that work with the app closed, and calls**
* Hand calendar reminders and fasting goals to `AlarmManager` (small web change: bibley-calendar/fasting pass
  their schedule to a new `BibleyDeviceNative.schedule()`), so they fire with the app swiped away.
* Fellowship messages and calls with the app closed: either FCM (free, needs a Firebase project and
  `google-services.json` from Oliver, plus a Worker change) or a WorkManager poll of `/api/fs` every 15 min.
* Notification actions for calls (Answer / Decline) and `onclose` when a notification is swiped away.
* Screen sharing in calls (`getDisplayMedia`) via MediaProjection + a `mediaProjection` foreground service.

**Batch 3 — platform polish**
* Offline first launch: bundle a snapshot of the site and serve it with `WebViewAssetLoader`
  (index.html already recognises `appassets.androidplatform.net`).
* Receive shares from other apps (text/images → Study Notebook) once the web has an entry point for it.
* Follow Android's font size (`textZoom`) after checking every screen still fits.
* Per-app language list (Android 13) mapped to the web's language setting; themed (monochrome) launcher icon.
* Batch Phone AI tokens into fewer `evaluateJavascript` calls.
* Phone AI model names come from the web's model catalogue, which shows vendor model names (Qwen) outside
  Settings > About. That's a web-side decision; flagged for Oliver rather than changed here.
