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
