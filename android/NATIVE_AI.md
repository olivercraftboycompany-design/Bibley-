# Phone AI (native on-device LLM)

The Android app can download and run large models on the phone for the Study Assistant, using the
**MobiInfer** engine (llama.cpp-omni fork with Hexagon NPU + LES expert streaming). See `native/NOTICE`
for licensing: MobiInfer © 2026 Erhu Feng, Apache-2.0 with additional commercial-use terms — Bibley is free
and uses it non-commercially; llama.cpp/ggml MIT.

## Backends
| Backend | Source | Notes |
|---|---|---|
| Hexagon NPU (HTP v73/v75/v79/v81/v85) | MobiInfer v0.5.14 prebuilt `libggml-hexagon.so` + DSP skels | Snapdragon 8 Gen 2 and newer. Tiled experts stream from flash (LES), slot bank 64 (128 at ≥15 GB RAM). |
| Vulkan GPU | MobiInfer prebuilt `libggml-vulkan.so` | `backend:"gpu"` option; falls back to CPU if it fails to load. |
| CPU | MobiInfer prebuilt `libggml-cpu.so` (+ `-v86` variant for i8mm/bf16 CPUs) | mmap, works on any arm64 phone (Android 8+). |

Bibley's own code is only `native/` (JNI + core, built into `libbibley_llm.so`) and the Kotlin side
(`NativeLLM.kt`, `LLMBridge.kt`, `NativeAiActivity.kt`). Libraries are committed under `app/src/main/jniLibs`,
so Gradle/CI needs no NDK. arm64-v8a only. APKs extract native libs (`useLegacyPackaging`), required for the DSP.

## Models (downloaded, never bundled; SHA-256 verified; pause/resume; Wi-Fi warning; storage check)
| id | Name | Size | Source |
|---|---|---|---|
| `qwen35-35b-npu` | Big — Qwen3.5 35B (MoE, 3B active), NPU | 14.02 GB (43 files: experts-stripped GGUF + 41 tiled expert layers; vision/drafts skipped) | https://modelscope.cn/models/fengerhu1/Qwen3.5-35B-A3B-gguf-hexagon-q2k (checked against its SHA256SUMS) |
| `qwen35-35b-cpu` | Big — Qwen3.5 35B Q2_K (CPU) | 13.25 GB | https://modelscope.cn/models/fengerhu1/Qwen3.5-35B-A3B-gguf-q2k |
| `qwen3vl-4b` | Medium — Qwen3-VL 4B Q4_K_M | 2.50 GB | https://modelscope.cn/models/Qwen/Qwen3-VL-4B-Instruct-GGUF |

Recommendation: ≥11 GB RAM + Hexagon v73+ → NPU 35B; ≥11 GB without NPU → CPU 35B (slow, ~0.7–1.5 tok/s);
otherwise Medium. The NPU preset is hidden on phones without a supported NPU.

## JS bridge: `window.BibleyNativeLLM`
Only present inside the Android app, only on the Bibley site. All return values are strings (parse JSON).
- `isAvailable()` → boolean (arm64, Android 8+, engine loaded)
- `getStatus()` → `{available, error, devices, soc, htpArch, npu, ramGb, freeBytes, wifi, recommended, loaded, backend, busy}`
- `listModels()` → `[{id, name, description, sizeBytes, downloadedBytes, state, error, speedBps, needsNpu, runnable, hidden, recommended, warning, speedNote, url}]`
  - `state`: `none | queued | downloading | verifying | paused | error | installed | loaded | cancelled`
- `download(id[, allowCellular])` → `""` started, `"wifi_required"` (ask, then call with `true`), or an error message
- `pause(id)`, `cancel(id)` (deletes partial files), `delete(id)` → boolean, `unload()`, `openManager()`
- `generate(requestId, messagesJson, optionsJson)` — messages `[{role, content}]`; options
  `{model?, maxTokens=768, temperature=0.7, topP=0.9, topK=40, backend="cpu"|"gpu", nCtx=4096}`
- `stop()`

Events: `window.addEventListener('bibley-native-llm', e => e.detail)` where `detail.type` is
`download` (`{model}`), `loading` (`{model}`), `token` (`{requestId, text}`), `done`
(`{requestId, tokens, promptTokens, ms, tokensPerSec, backend}`) or `error` (`{requestId, message}`).

Native screen: deep link `bibley://native-ai` (or `BibleyNativeLLM.openManager()`).

## Rebuild libbibley_llm.so
Cross-compile `native/bibley_llm_core.cpp native/bibley_llm_jni.cpp` for `aarch64-linux-android26` with
`-I<MobiInfer>/include -I<MobiInfer>/ggml/include`, link `-lllama -lggml -lggml-base -llog` against the
jniLibs folder, libc++ static, `-Wl,--version-script=native/exports.map -Wl,-z,max-page-size=16384`.
Host smoke test: build MobiInfer's `llama` target for the host (CPU), then
`clang++ native/bibley_llm_core.cpp native/host_test.cpp ... && ./a.out model.gguf "question"`.

## Not verified
No real phone was available: NPU load of the tiled 35B bundle, Vulkan, and download speed are untested on hardware.
Verified: host (Linux arm64) generation + streaming through the same core with a tiny GGUF; APK build/sign.

## Native AI screens (feature:ai, round 2)
| Route | What | Data / keys (same as the web) |
|---|---|---|
| `ai` | Study Assistant chat. On-device mode now answers natively: the picked On-device model on NativeLLM, or Bibley 3.0's look-ups (verses, chapters, Strong's numbers, greetings, "verses about…") when no model is downloaded. | `bibley_gemma_v1` (`mode`, `model`, `engine`), `bibley_gemma_private_convos` |
| `ai-call` | Call Bibley: Android SpeechRecognizer → Bibley API (call prompt + ACT line) → device voice (feature:audio's AndroidSpeaker). Minimizing keeps the call going; the chat's Call button returns to it. | saves the call with `BibleyMemory.noteCall` in the page |
| `ai-models` | On-device model manager: the web's in-browser presets (same files, ids and SHA-256), downloaded and run natively (group `ondevice` in `NativeLLM.presets`, hidden from the Phone AI list). | `bibley_gemma_v1.model` |
| `ai-study` | Study tools for a verse: word study, cross-references, Fathers on this verse, commentaries. Args `tool`, `b`, `c`, `v`, `version`. | `bibley_study_v1`, `bibley_fathers_v1`; files from the site (`study-data-index.json` …) cached in `cacheDir/bibley-ai-data` |
| `ai-deep-study` | Deep study: Hebrew OT / Greek NT manuscripts with tappable words. Args `version` (`hebmss`/`grkmss`), `b`, `c`. | `hebrew-ot-strongs-N.json`, `greek-nt-strongs-N.json` |
| `ai-write` | Writing helper and Proverb maker. Args `mode` (`feedback`/`proverb`), `text`, `title`, `sel`, `where`. | `bibley_write_v1` |

### Final pass (feature:ai, round 3)
- **Bibley 3.0 offline assistant, all of its no-model answers** (`Bibley3.kt`, `Bibley3Words.kt`, `Bibley3People.kt`, ported from
  bibley-offline-assistant.js): the question classifier (`question-router.json`, same FNV-1a hashed features and weights) and the
  web's routing rules; conversation state per chat (follow-ups: "next verse", "verse 4", "chapter 2", "explain it", "simpler",
  "tell me more", "where is that?", "what about Boaz?", "yes" to an offer, "not that one", pronouns); Strong's numbers; English
  words (Webster's 1913 `webster-dictionary-N.json` + the KJV's Hebrew/Greek words from `strongs-transliterations.json`);
  transliterations ("agape"); Hebrew / Greek script (`hebrew-word-forms.json` / `greek-word-forms.json`, whole-verse match);
  the original words of a verse and the word behind one English word (`hebrew-ot-strongs-N.json` / `greek-nt-strongs-N.json`
  + `kjv-strongs-N.json`); people facts (`bible-people.json`: who, family, derived relatives, death, where their story is,
  "which John?" clarifying questions); counts, famous lists, comparisons, advice verses, plain-English wording of a verse.
  Same files as the web (cached in `cacheDir/bibley-ai-data`, through `SiteFiles` / feature:ai's file cache; feature:reference
  reads its own dictionaries, and features don't depend on each other, so the AI reads these files itself).
  Questions only a language model can answer get the web's Lite answer plus one note per chat with **On-device models** and
  **Ask in the web chat** (the web chat's full Bibley 3.0), so nothing is lost.
- **Call Bibley voice** (`CallVoice.kt`): Bibley Voice (feature:audio's on-device Kokoro through its `Speaker` interface; the app's
  `AppAiHost.BibleyVoiceOut` borrows the reader's one voice, stops any reading, and gives its listener back) when it is
  downloaded (a call never starts the download), then the web's server voice (the proxy's `/speak`, same back-off key
  `bibley_call_tts_off`: 6 h when unavailable, 10 min when busy), then the device voice. A failure part-way hands the rest on.
- **Server speech-to-text** (the web's default hearing): each turn is recorded (AudioRecord 16 kHz, `AndroidMic`), cut with
  the web's voice-activity rules (`CallVad`) and sent to the proxy's `/transcribe?provider=…` (same proxy order and
  `bibley_call_proxy_v1` preference). When the server can't take a turn (no mic permission yet, server unreachable, mic busy)
  the phone's SpeechRecognizer listens for that turn, as the web's `srTurn()`.
- **Insert writing-helper suggestion into note**: `ai-write` takes arg `noteId`; with it the helper shows **Insert** (feedback
  suggestions, "> [!NOTE] Suggestion: …") and **Insert into note** (proverb block). Insert goes back and opens
  `Routes.NOTEBOOK` with `id = <noteId>` and `insert = <Markdown>` (`AiRoutes.insertArgs`).
  **Notebook hook (for feature:notebook):** when the Study Notebook is opened with `insert`, append that Markdown to the end of
  note `id` (a blank line before it) and open the note; the web does the same through `opts.onInsert`. Until the hook reads
  `insert`, the notebook simply opens the note. Editors that open the helper pass `noteId` to get the Insert buttons.

Still on the web: the red letters and the reader's study tiles (the reader owns them; it opens `ai-study`), and Bibley 3.0's
language-model conversation itself (the web chat; the native chat links to it). The two computer-only catalogue entries stay
hidden on phones (Qwen3-VL-4B is the Phone AI "Bibley Medium", Qwen3.5-9B needs a computer).
