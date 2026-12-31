# Shepherd benchmarks (batch 1)

All numbers are real measurements, not estimates. **No phone was available**: "old phone" means a RAM budget plus a
simulated 1.5 GB/s flash (every expert read goes through a bandwidth throttle). Model: IBM Granite 3.1 1B-A400M
instruct (MoE, 24 layers, 32 experts, top-8). The ~30B model was not run (no disk/RAM for it in the sandbox).

## 1. Expert streaming — speed and RAM (GitHub Actions ubuntu-latest, x86-64, 4 vCPU; Q4_K_M 822 MB)
From `scripts/e2e.sh` in CI run 52878400404 (job "engine"). 64 greedy tokens, 1.5 GB/s simulated flash.
Budget = share of the model file allowed in RAM for experts (+360 MB for dense weights, KV and buffers).

| config | tok/s | expert-cache hit | next-layer prediction | read MB/token | IO wait ms/token | peak RSS MB |
|---|---|---|---|---|---|---|
| plain mmap (everything in RAM, = stock llama.cpp path) | 62.5 | — | — | 0 | 0 | 959 |
| budget 100%, prefetch off | 55.8 | 0.94 | — | 11 | 19 | 972 |
| budget 100%, prefetch on | 50.0 | 0.95 | 0.89 | 11 | 17 | 972 |
| budget 60%, prefetch off | 12.5 | 0.77 | — | 44 | 80 | 763 |
| budget 60%, prefetch on | 9.9 | 0.82 | 0.89 | 53 | 85 | 743 |
| budget 30% ("old phone"), prefetch off | 4.2 | 0.43 | — | 110 | 235 | 533 |
| budget 30% ("old phone"), prefetch on | 3.9 | 0.52 | 0.89 | 118 | 236 | 516 |

* **Correctness:** with streaming (any budget, prefetch on or off) the greedy answer is byte-identical to plain mmap
  (checked in CI every run).
* **Lookahead prediction works** (89% of next-layer experts predicted from the current hidden state) and raises the
  cache hit rate, but **it does not raise tokens/s here**: this model's per-layer compute is tiny (~0.5 ms), so there is
  little compute to hide reads behind, and the 11% mispredictions add reads on a saturated flash. The app therefore
  ships with prefetch **off**; it should pay off on bigger models / slower phone CPUs and must be measured on a device.
* Streaming cuts peak RSS roughly in proportion to the budget (959 -> 533 MB at 30%), at a large speed cost when the
  flash is the bottleneck: at 1.5 GB/s and ~110 MB of expert reads per token the ceiling is ~13 tok/s, and real
  random-read speed on old phones is lower than sequential.

## 2. Bible-domain profiling (sandbox, Linux arm64, 2 cores)
`shepherd-profile` over 31,766 tokens of the Bible corpus (KJV minus John/Romans, Matthew Henry, Bible Q&A prompts):
per layer the top 25% of experts take **46%** of routings (min 36%), the bottom 25% only **8.8%**; 3 of 768 experts
never fired. Granite's routing is fairly flat, so hot/cold gains are limited on this model.

## 3. Hot/cold tiers and pruning — quality (sandbox, arm64)
Source Q8_0 -> repacked from the profile -> `llama-quantize` (no imatrix). Perplexity on held-out KJV John + Romans
(12 x 512 tokens; low absolute values because KJV text is heavily memorized by LLMs), and the 60-question Bible QA.

| variant | file MB | held-out PPL | Bible QA |
|---|---|---|---|
| baseline Q4_K_M (all experts Q4_K/Q6_K) | 822 | 1.62 | 56.7% |
| hot 25% Q4_K + cold 75% Q2_K (Shepherd tiers) | 558 | 6.47 | 36.7% |
| uniform Q2_K experts (same size class, no profile) | 487 | 12.28 | 28.3% |
| hot 25% Q4_K + cold Q2_K + prune 25% least-used | 459 | 12.22 | 21.7% |

* Profile-guided tiers are clearly better than uniform 2-bit at similar size (PPL 6.5 vs 12.3, QA 36.7% vs 28.3%), and
  tiers+prune match uniform-Q2 perplexity at a smaller file.
* **But none of the 2-bit variants keeps answer quality on this 1B model** (QA drops 20+ points). They are not shipped:
  the app's Big model presets use stock GGUFs. Next: cold at Q3_K, a Bible imatrix, and repeat on Qwen3-30B-A3B, where
  2-bit experts are known to hold up far better (ROADMAP item 1).
* Pruning 25% of experts (kept 91% of routings) is too aggressive for a top-8-of-32 model.
* Exact repack check (types unchanged, no prune): answers are near-identical but **not bit-identical** to the source
  (QA 61.7% vs 65.0%, 3/60 answers differ, mean log-prob of the right answer -2.043 vs -2.024). For scale, the same stock
  file scores 63.3% on x86 CI vs 65.0% on arm64 — kernel differences alone flip 1-3 answers — but the cause of the
  repack difference is not isolated yet (ROADMAP). Streaming a repacked file is byte-identical to running it unstreamed.

## 4. Reproduce
```
engine/scripts/e2e.sh engine/build granite-3.1-1b-a400m-instruct-Q4_K_M.gguf        # table 1
shepherd-profile -m M.gguf -f profile.txt -o profile.json                            # section 2
shepherd_pack.py SRC_Q8.gguf profile.json packed-q8.gguf --hot-frac 0.25 [--prune-frac 0.25]
llama-quantize --allow-requantize --tensor-type 'exps\.cold=q2_k' --tensor-type 'exps\.weight=q4_k' packed-q8.gguf packed.gguf q4_k_m
llama-perplexity -m packed.gguf -f heldout.txt -c 512 --chunks 12; shepherd-qa -m packed.gguf -q eval/bible_qa.json
```
