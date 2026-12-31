#!/usr/bin/env bash
# End-to-end check of the Shepherd engine on a small real MoE model.
#   e2e.sh BUILD_DIR MODEL.gguf
# 1. plain mmap (no streaming) greedy answer = reference
# 2. streaming with a tight RAM budget and a simulated 1.5 GB/s flash, prefetch on and off: the answer must be identical
# 3. Bible-domain profiling on a slice of the corpus, QA scorer
set -euo pipefail
B="$1"; M="$2"; HERE="$(cd "$(dirname "$0")/.." && pwd)"; OUT="${E2E_OUT:-e2e-out}"; mkdir -p "$OUT"
N=48; P="Who was Moses, and why is he important in the Bible? Answer in three sentences."
"$B/shepherd-bench" -m "$M" --no-stream -n $N -p "$P" --out "$OUT/ref.txt" --label plain | tee "$OUT/plain.json"
SIZE=$(stat -c %s "$M"); BUDGET=$(( SIZE * 45 / 100 / 1048576 ))
"$B/shepherd-bench" -m "$M" -n $N -p "$P" --budget-mb $BUDGET --gbps 1.5 --out "$OUT/stream.txt" --label stream-prefetch | tee "$OUT/stream.json"
"$B/shepherd-bench" -m "$M" -n $N -p "$P" --budget-mb $BUDGET --gbps 1.5 --no-prefetch --out "$OUT/stream-np.txt" --label stream-noprefetch | tee "$OUT/stream-np.json"
cmp "$OUT/ref.txt" "$OUT/stream.txt" && echo "streaming (prefetch) output identical to plain mmap"
cmp "$OUT/ref.txt" "$OUT/stream-np.txt" && echo "streaming (no prefetch) output identical to plain mmap"
python3 - "$OUT/stream.json" <<'P'
import json,sys
s=json.load(open(sys.argv[1]))["stats"]
assert s["streaming"], s
assert s["evictions"] > 0, "budget should force evictions"
assert s["prediction_accuracy"] > 0.5, s["prediction_accuracy"]
print("hit rate %.3f, prediction accuracy %.3f, evictions %d" % (s["cache_hit_rate"], s["prediction_accuracy"], s["evictions"]))
P
# benchmark matrix: RAM budget (share of the model file) x prefetch, flash throttled to 1.5 GB/s (old-phone class)
for pct in 30 60 100; do
  for pf in on off; do
    B_MB=$(( SIZE * pct / 100 / 1048576 + 360 ))
    extra=""; [ $pf = off ] && extra="--no-prefetch"
    "$B/shepherd-bench" -m "$M" -n 64 -p "$P" --budget-mb $B_MB --gbps 1.5 $extra --label "budget${pct}-prefetch-$pf" >> "$OUT/matrix.jsonl"
  done
done
"$B/shepherd-bench" -m "$M" -n 64 -p "$P" --no-stream --label "plain-mmap" >> "$OUT/matrix.jsonl"
python3 - "$OUT/matrix.jsonl" <<'P' | tee "$OUT/bench.md"
import json,sys
print("| config | tok/s | cache hit | prefetch acc | read MB/token | io wait ms/token | peak RSS MB |")
print("|---|---|---|---|---|---|---|")
for l in open(sys.argv[1]):
    r=json.loads(l); s=r["stats"]; n=max(1,s.get("gen_tokens",1))
    rd=(s.get("bytes_demand",0)+s.get("bytes_prefetch",0))/1e6/n
    print(f"| {r['label']} | {s['tokens_per_sec']:.2f} | {s.get('cache_hit_rate',1):.2f} | {s.get('prediction_accuracy',0):.2f} | {rd:.0f} | {s.get('io_wait_ms',0)/n:.0f} | {s['peak_rss_bytes']/1e6:.0f} |")
P
python3 "$HERE/tools/make_bible_corpus.py" "$HERE/.." "$OUT/corpus" --max-mb 0.05
"$B/shepherd-profile" -m "$M" -f "$OUT/corpus/profile.txt" -o "$OUT/profile.json" --max-chunks 8
python3 -c "import json;p=json.load(open('$OUT/profile.json'));assert p['tokens']>500 and sum(map(sum,p['counts']))>0;print('profile ok',p['tokens'],'tokens')"
"$B/shepherd-qa" -m "$M" -q "$HERE/eval/bible_qa.json" | tee "$OUT/qa.json"
echo "e2e passed"
