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
python3 "$HERE/tools/make_bible_corpus.py" "$HERE/.." "$OUT/corpus" --max-mb 0.05
"$B/shepherd-profile" -m "$M" -f "$OUT/corpus/profile.txt" -o "$OUT/profile.json" --max-chunks 8
python3 -c "import json;p=json.load(open('$OUT/profile.json'));assert p['tokens']>500 and sum(map(sum,p['counts']))>0;print('profile ok',p['tokens'],'tokens')"
"$B/shepherd-qa" -m "$M" -q "$HERE/eval/bible_qa.json" | tee "$OUT/qa.json"
echo "e2e passed"
