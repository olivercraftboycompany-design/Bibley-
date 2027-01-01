# Bibley native — handoff (2026-12-31, 19:25 CST)

Snapshot of `feature/bibley-native` at 8f9d252. **main is untouched (bcff9e6).** Nothing native has been released.
Plan: fully native Android with Kotlin + Compose, written Kotlin-Multiplatform-ready, then Windows/Mac/Linux from the same code.

## Merged into feature/bibley-native
| Feature | PR | Merge | Still web |
|---|---|---|---|
| Skeleton / native shell | #63 | c186c64 | — |
| Reader (151 versions, compare, search, highlights) | #65 | efcd5f4 | — |
| Account (sign in, Cloud Sync, backup, Friends) | #66 | 668f302 | — |
| Settings + More menu | #67 | 9d64c97 | offline Bibles, AI engine, modes, widgets, data, chat history, memory, tester, themes, wallpaper (round 2 in progress) |
| Notes + My Bible | #68 | 8731905 | — |
| Study tools (dictionary, Strong's, family tree, Fathers/Summa, Lost Books, wisdom) | #69 | 4605cc4 | Bible maps, alphabet quiz (in progress) |
| Plans, Today, memory verses | #70 | 31eae69 | plan maker, recaps, reading progress, image maker |
| Fellowship round 1 | #71 | be0f876 | — |
| AI chat (cloud + on-device Shepherd) | #72 | 4c0da96 | Call Bibley, deep study, write helper, study tools (round 2 in progress) |
| Read-aloud player | #73 | 036da38 | Bibley Voice (Kokoro), drama, narration, hymns (round 2 in progress) |
| Study Notebook + Writings | #74 | 1025400 | locked notes, books, exports, dictation, live edit (round 2 in progress) |
| Fellowship round 2 (actions, friends, discover, admin, WebRTC calls) | #77 | 8f9d252 | account password/devices, avatar picker |

Base CI last confirmed green at 1025400 (run 53063371403).

## In progress when this was written (branches may hold pushed work)
- native-integrate → `feature/native-integrate`: wire More/verse sheet to native screens, dedupe wisdom, maps + alphabet quiz
- native-audio round 2 → `feature/native-audio-2`
- native-ai round 2 → `feature/native-ai-2`
- native-notebook round 2 → `feature/native-notebook-2`
- native-settings round 2 → new branch off feature/bibley-native

## Next steps
1. Land the round-2 branches above into feature/bibley-native (merge base into branch, CI green, merge commit).
2. Build a debug APK and test on a real phone (nothing has run on real hardware yet; calls only vs fake WebRTC).
3. Optional: `abiFilters` in app/build.gradle.kts to shrink APK (WebRTC adds 6–12 MB per ABI).
4. Kotlin Multiplatform conversion: move modules to commonMain; desktop implementations for each platform seam (TTS/audio, WebRTC, llama.cpp engine, storage, file pickers); notes/notebook share duplicated code to move into core.
5. Desktop packaging: exe/msi, dmg, AppImage/deb.
6. Merge to main only with Oliver's go-ahead (merging android/ publishes a signed release to all users).

## Rules
- Merge into feature/bibley-native only; never main without approval. Never force-push main.
- Never remove a Bibley feature; unported screens fall back to the web.
- Bibley names in UI; vendor credit only in Settings > About. Bibley-styled dialogs.
- Keep the web's storage keys; keep unknown JSON fields.

Docs: android/NATIVE.md, android/PARITY.md.
