# Shepherd — the Bibley Big-Model Engine

On-device inference for large Mixture-of-Experts (MoE) models (20–50B total, ~3B active) on Android phones,
including older phones (slowly). Built on **upstream llama.cpp (MIT), pinned to release `b13844`** plus one small
patch (`patches/0001-shepherd-hot-cold-experts.patch`). No MobiInfer code is used; its ideas (expert streaming,
lookahead prefetch, an elastic expert cache, hot/cold packing) were studied and re-implemented from scratch.

## The Shepherd Method
| Part | What it does | Where |
|---|---|---|
| Expert streaming | Dense/shared weights stay in RAM; routed experts stay in the GGUF on flash (mmap) and are read on demand into an **LRU expert cache** sized from free RAM. The cache shrinks under memory pressure (`/proc/meminfo` monitor, Android `onTrimMemory`). Evicted experts are dropped with `madvise`/`fadvise(DONTNEED)`. | `src/expert_store.*` |
| Lookahead prefetch | At each layer the next layer's router is applied to the current (re-normalized) hidden state; the predicted experts are read asynchronously while the current layer computes. A prefetch never evicts experts the current or previous token used. | `ExpertStore::on_hidden` |
| Bible-domain profiling | Runs the model over a Bible corpus (KJV, Matthew Henry commentary, Bible Q&A prompts — all from this repo) and records per-layer expert hit counts. | `tools/shepherd-profile.cpp`, `tools/make_bible_corpus.py` |
| Hot/cold tiers + pruning | Repacks a GGUF: hot experts (most used on Bible text) at Q4_K in RAM, cold experts at Q2_K on flash, each group one contiguous block, router rows permuted to match; optionally prunes the least-used experts with a router mask. Exact (no-prune) repack is mathematically identical to the source. | `tools/shepherd_pack.py`, patch (loader + `build_moe_ffn`: two ranged `MUL_MAT_ID`s) |
| Long context | Quantized KV cache (Q8_0 default, Q4_0 option) with flash attention; whole-chat KV save/restore to flash. | `shepherd.cpp` |
| Speculative decoding | Lossless draft-and-verify with a same-vocabulary draft model (engine API; not yet wired in the app — see ROADMAP). | `shepherd.cpp` |
| Device check | The app measures chip/NPU/Vulkan, RAM, storage, storage read speed, Android version and thermal state, then picks the method and tier (NPU model on flagship Snapdragons, streamed big model, lighter pack with a small cache, compact model, or Bibley Cloud). | `android/.../Shepherd.kt` |

## Build
```
engine/scripts/fetch-llama.sh                 # pinned llama.cpp + patch
cmake -S engine -B engine/build -G Ninja -DCMAKE_BUILD_TYPE=Release && cmake --build engine/build
ctest --test-dir engine/build                 # unit tests
engine/scripts/e2e.sh engine/build model.gguf # end-to-end + benchmark matrix
ANDROID_NDK_HOME=... engine/scripts/build-android.sh   # -> android/app/src/main/jniLibs/arm64-v8a/libbibley_shepherd.so
```
CI: `.github/workflows/shepherd-engine.yml` (Linux x86-64 build, tests, e2e on IBM Granite 3.1 1B-A400M, Android
cross-compile), and the Android workflows build the engine library before the APK.

## Tools
- `shepherd-bench -m M.gguf [--budget-mb N] [--gbps 1.5] [--no-prefetch] [--no-stream] [-d draft.gguf]` — JSON stats.
- `shepherd-profile -m M.gguf -f corpus.txt -o profile.json`
- `shepherd_pack.py SRC_Q8.gguf profile.json OUT.gguf --hot-frac 0.25 [--prune-frac 0.25]`, then the printed
  `llama-quantize` command.
- `shepherd-qa -m M.gguf -q eval/bible_qa.json` — 60-question multiple-choice Bible QA by log-likelihood.

See `BENCHMARKS.md` for measured numbers and `ROADMAP.md` for what is not done.
