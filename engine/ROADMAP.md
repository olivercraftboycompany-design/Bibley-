# Shepherd Method — roadmap

Batch 1 (this PR) delivers the working core: expert streaming with an LRU expert cache and lookahead prefetch,
Bible-domain expert profiling, the hot/cold packer, the device check that picks the method and tier, the JNI bridge and
the opt-in "Big model" toggle in the Android app, and CI. Everything below is **not done yet**, in priority order.

## Batch 2 (top)
0. **Fix the exact-repack difference**: a no-prune repack with unchanged types gives near-identical but not
   bit-identical answers (BENCHMARKS.md §3). Suspects: per-call activation scaling (amax) or kernel choice in the two
   ranged MUL_MAT_IDs. Must be bit-exact before packed models ship.
0b. **Adaptive prefetch**: enable lookahead only when measured IO wait per layer is below compute time (BENCHMARKS.md §1).
1. **Host the Bible-profiled hot/cold packs.** The packer works (see BENCHMARKS.md), but the app still downloads stock
   GGUFs because packed files need a download host (a Hugging Face repo under Oliver's account). Then: profile
   Qwen3-30B-A3B on the Bible corpus (needs a machine with ~20 GB disk/RAM, not this sandbox), pack hot Q4_K / cold
   Q2_K (+ optional prune), measure perplexity/QA vs stock Q3_K_M / Q2_K, and switch "Bibley Big" / "Big Lite" to them.
2. **Cold-expert merging** (Oliver approved): per layer, cluster rarely-fired experts by weight/output similarity
   (cosine of flattened, dequantized weights and of outputs on profiling activations), merge each cluster into one
   shared expert (average, or activation-weighted), and remap the router (logical -> physical expert table applied
   inside the ranged MUL_MAT_ID ids). Gate: held-out Bible perplexity within +2% and QA accuracy unchanged.
3. **Early exit** (Oliver approved): confidence-based layer skipping for easy tokens — either a light exit head
   trained on the residual stream at a few depths, or self-speculative layer skipping (draft with layers skipped,
   verify with the full model, so output is unchanged). Validate token agreement vs full depth and QA accuracy.
4. **Speculative decoding in the app.** The engine already has a lossless draft-and-verify loop
   (`shepherd_params.draft_path`, the target samples every position, so the output distribution is unchanged), but it
   is not benchmarked and the app passes no draft model yet. Needs a draft with the same vocabulary
   (Qwen3-0.6B for Qwen3-30B-A3B) and acceptance-rate measurements.
5. **KV paging to flash.** Batch 1 has a quantized KV cache (Q8_0 default, Q4_0 option) and whole-conversation
   save/restore to flash (`shepherd_kv_save/load`). Paging *old KV blocks* to flash during a long chat is not done
   (upstream's `kv_offload_dir` covers sparse-attention layers only).
6. **Faster kernels on new phones.** Engine builds plain armv8-a for compatibility with old phones; add runtime CPU
   variants (dotprod/i8mm/SVE via GGML_CPU_ALL_VARIANTS) and dense-weight repacking when RAM allows.
7. **NPU/GPU for Shepherd.** Today flagship Snapdragons are routed to the existing Phone AI NPU model; Shepherd itself
   is CPU-only. Vulkan offload of dense layers with CPU experts is the next step.

## Later
- Desktop build (Tauri app) of the engine; macOS/Windows file APIs for eviction.
- Per-chat expert warm-up from the profile (pin the experts a question is likely to need).
- Tile experts into fixed-size blocks so a cold read is always one aligned read (MobiInfer-style idea).
- Device check: measure random 1-3 MB reads (what expert reads look like) instead of one sequential read.

## Known limits (honest)
- Never run on a real phone. All numbers are from a Linux arm64 sandbox with a simulated flash bandwidth.
- On FUSE file systems (the sandbox's JuiceFS) `posix_fadvise(DONTNEED)` on a mapped model caused SIGBUS; benchmarks ran
  from tmpfs. Android's ext4/f2fs handle this normally, but it must be confirmed on a device.
- The ~30B tier was not benchmarked (no disk/RAM for a 11-15 GB model in this sandbox).
