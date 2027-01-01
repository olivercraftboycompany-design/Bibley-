# Bibley desktop (Mac, Windows, Linux): plan for the native app

Status: `core:model`, `core:network` and `core:bible` are Kotlin Multiplatform. Nothing else has moved.

There is already a Tauri desktop app in `desktop/` on the branch `handoff/2026-12-31` that ships the whole web app.
It stays. The native desktop app replaces it only after it has every feature and Oliver says so.

## Decision needed first: the web fallback

Screens that are not native yet open in the app's one WebView, and user data lives in that page's localStorage.
A desktop app needs the same, or features disappear and data splits.

- Embed Chromium (JCEF, e.g. through KCEF). Keeps one set of data and every web feature. Much bigger download.
- Open missing screens in the system browser. Small, but that browser has its own localStorage, so data splits. Not advised.
- Keep Tauri as the desktop app until the native screens reach parity. No new cost today.

Advice: keep Tauri for users now, and use JCEF in the native desktop build. Prove JCEF + the storage bridge
(localStorage and IndexedDB, camera/microphone, downloads) in a spike before moving any feature.

## Targets and source sets

Android and desktop both run on the JVM, so `java.*` code can be shared between them. Only `android.*`,
`androidx` Android-only libraries and Android resources have to move.

- `commonMain`: Compose UI and logic.
- `jvmMain` (later a shared parent of `androidMain` and `desktopMain` where a module needs both targets): `java.*` code.
- `androidMain` / `desktopMain`: one implementation per platform seam.

Versions: stay on Kotlin 2.0.21 and use Compose Multiplatform 1.7.3, which matches the Jetpack Compose 1.7.6 in
today's BOM (2024.12.01). Do not upgrade Compose and move modules in the same change.
Source: https://kotlinlang.org/docs/multiplatform/compose-compatibility-and-versioning.html

## Order

1. `core:ui` (404 lines).
2. `core:data` (322 lines).
3. A `desktop/`-side shell module (e.g. `android/desktopApp`): window, navigation, More menu, web fallback.
4. `feature:reader`, as the proof of the whole path.
5. `notes`, `plans`, `reference`, `account`, `settings`.
6. `notebook`, `ai`, `audio`, `fellowship` (most platform work, last).

Each move is its own change: Android builds and screenshots must be unchanged before the next one starts.

## core:ui

| Android-only | Where | Replacement |
|---|---|---|
| `com.android.library` + Jetpack Compose artifacts | build file | KMP + `org.jetbrains.compose`, `androidTarget()` + `jvm("desktop")` |
| `R.font.*` (`res/font`) | `Theme.kt` | Compose resources, or `expect` font families |
| `android.content.Context` in `Feature.tabBadges` | `nav/Navigation.kt` | `expect class PlatformContext`. Touches every override and the shell |
| `kotlinx-coroutines-android` | build file | `androidMain`; `kotlinx-coroutines-swing` on desktop |
| `ui-tooling`, `ui-tooling-preview` | build file | Android debug only |

`Dialog`, `ImageVector` and `PathParser` exist in Compose Multiplatform.

## core:data

| Android-only | Where | Replacement |
|---|---|---|
| Room 2.6.1 | `RoomKvStore.kt` | Room 2.7+ (KMP) with the same schema, plus a migration test on an existing Android database |
| DataStore Preferences + `Context` | `NativeSettings.kt` | `datastore-preferences-core` with a per-OS file path |
| `androidx.webkit`, `@JavascriptInterface`, `org.json` | `WebStorageBridge.kt` | interface in common; JCEF implementation on desktop; kotlinx.serialization for JSON |
| `Context`, APK assets | `BibleFiles.kt`, `BibleyData.kt` | classpath resources and an app-data folder (`%APPDATA%`, `~/Library/Application Support`, XDG) |

The APK's `bundleBibles` task (bibles/*.json.gz, sections.json, kjv-red-letter.json) needs a desktop twin.

## Feature modules

All of them: `com.android.library`, Jetpack Compose artifacts, `LocalContext` where used, `kotlinx-coroutines-android`,
Robolectric tests (these stay on the Android target).

| Module | Android-only dependencies | Desktop replacement |
|---|---|---|
| reader | `LocalContext` | none needed beyond the common changes |
| notes | `LocalContext` | same |
| plans | `PlansAndroid.kt` (Context, Intent share, clipboard); `assets/plans` | copy to clipboard instead of share; classpath resources |
| reference | `RefPlatform.kt` (Context, Intent, BitmapFactory); `assets/reference` | Skia image decode; classpath resources |
| account | `Uri`, `rememberLauncherForActivityResult` (file pick/save) | `expect` file dialogs |
| settings | `AndroidPlatform.kt` (Activity, notifications, DND access, connectivity, SharedPreferences, Typeface, VideoView, MediaController, system settings intents); `AudioDevicePages.kt` (lifecycle); `room-runtime` for storage stats | hide phone-only rows only where the feature cannot exist; list each one for Oliver before hiding. JetBrains lifecycle artifacts; video needs a player or the web fallback |
| notebook | `AndroidNotebook.kt` (TextToSpeech, SpeechRecognizer, RECORD_AUDIO, PrintManager + WebView printing, FileProvider, Bitmap/Canvas export, clipboard, activity results, BackHandler) | Kokoro or OS voices; dictation has no JDK equivalent (web fallback); `java.awt.print` or JCEF printing; AWT/Skia rendering; file dialogs |
| ai | `AiPlatform.kt` (Context, files); on-device llama.cpp lives in `app` (`NativeLLM`, `engine/`) | build `engine/` for each desktop OS and CPU with its own JNI packaging. Largest unknown |
| audio | Media3/ExoPlayer and its cache; `onnxruntime-android`; AudioTrack, AudioFocus; TextToSpeech; `NarrationService` (foreground service, MediaSession, notifications); ConnectivityManager | an audio player library (JavaFX Media or vlcj, to be tested with the real file formats); `com.microsoft.onnxruntime:onnxruntime` (same Java API); `javax.sound`; no service needed; media keys per OS |
| fellowship | `io.getstream:stream-webrtc-android` (`WebRtcMedia.kt`, `SurfaceViewRenderer` in `AndroidView`); foreground service and notifications; Vibrator; permissions; clipboard; activity results; BackHandler | `dev.onvoid.webrtc:webrtc-java` has a different API, so put calls behind an interface and test Android-to-desktop calls; or keep calls on the web fallback. OkHttp already runs on desktop |

## app module (does not move; desktop needs its own shell)

Android-only: MainActivity and the WebView bridges, NativeShell, widgets, alarms and verse-of-the-day
notifications, web notifications, updater, shortcuts, MediaService, TTS and speech bridges, printing, sharing,
NativeLLM, Shepherd engine. Desktop needs its own update, notification and deep-link handling. Home-screen widgets
have no desktop equivalent; say so to Oliver.

## Packaging

Use the Compose Multiplatform Gradle plugin (`jpackage`, JDK 17+). It cannot cross-compile, so each OS builds on
its own runner. Source: https://kotlinlang.org/docs/multiplatform/compose-native-distribution.html

| OS | Formats | Notes |
|---|---|---|
| Windows | `.msi`, `.exe` | `windows-latest`. Unsigned installers show a SmartScreen warning; a signing certificate costs money |
| macOS | `.dmg` | Separate Apple silicon and Intel builds (jpackage does not make a universal one). Without signing and notarization (paid Apple Developer membership) users must override Gatekeeper |
| Linux | `.deb`, `.rpm` | build on the oldest Ubuntu you support. `.AppImage` is not a plugin format: run `appimagetool` on the `createDistributable` output |

- New workflow file, artifacts only. Do not publish releases or reuse the Tauri `desktop-v*` tags.
- Same app id and data folder from the first build, so updates keep user data. Moving data from the Tauri app needs
  an explicit export/import step (Cloud Sync or backup file); it does not carry over by itself.
- JCEF and llama.cpp natives must be bundled or downloaded per OS and signed on macOS.

## Tests per moved module

JVM tests for logic, the existing Robolectric screenshots (light and dark, 411 dp) unchanged on Android, and
desktop screenshots at a desktop window size once the shell exists.

## Not verified

Library choices for JCEF, audio playback and desktop WebRTC have not been tried in this repo.
