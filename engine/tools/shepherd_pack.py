#!/usr/bin/env python3
"""shepherd_pack: repack a MoE GGUF into the Shepherd hot/cold expert layout from an expert profile.

Per MoE layer, experts are ordered by how often they fired on the profiling corpus (shepherd-profile).
  * hot experts  (router ids [0, n_hot))          -> blk.N.ffn_{gate,up,down}_exps.weight  (kept in RAM, higher precision)
  * cold experts (router ids [n_hot, n_keep))      -> blk.N.ffn_{gate,up,down}_exps.cold.weight (streamed from flash, 2-3 bit)
  * pruned experts (router ids [n_keep, n_expert)) -> removed; blk.N.ffn_gate_inp.mask = -1e9 so the router never picks them
The router rows (ffn_gate_inp, and exp_probs_b if present) are permuted the same way, so with no pruning the model computes
exactly what the original computes. Each expert group is one contiguous block in the file, hottest first, so cold reads are
few large sequential reads.

The output keeps the source tensor types (use a Q8_0/F16 source); then quantize the groups with llama-quantize, e.g.
  llama-quantize --allow-requantize --imatrix bible.imatrix \
     --tensor-type 'ffn_(gate|up|down)_exps\\.cold=q2_k' --tensor-type 'ffn_(gate|up|down)_exps\\.weight=q4_k' \
     packed-q8.gguf packed.gguf q4_k_m
(this script prints the exact command).
"""
from __future__ import annotations

import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.environ.get("GGUF_PY", os.path.join(os.path.dirname(__file__), "..", "third_party", "gguf-py")))
import gguf  # noqa: E402


def plan_layer(counts: np.ndarray, n_used: int, hot_frac: float, prune_frac: float, min_keep_mult: float = 2.0):
    n = len(counts)
    order = np.argsort(-counts, kind="stable")  # most used first
    n_prune = int(np.floor(prune_frac * n))
    n_keep = max(n - n_prune, int(np.ceil(n_used * min_keep_mult)), n_used + 1)
    n_keep = min(n_keep, n)
    n_hot = int(round(hot_frac * n))
    n_hot = max(1, min(n_hot, n_keep - 1))  # >= 1 hot and >= 1 cold expert per layer
    return order.tolist(), n_hot, n_keep


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", help="source GGUF (Q8_0 or F16 recommended)")
    ap.add_argument("profile", help="profile JSON from shepherd-profile")
    ap.add_argument("out", help="output GGUF (same tensor types as the source)")
    ap.add_argument("--hot-frac", type=float, default=0.25, help="share of each layer's experts kept hot (default 0.25)")
    ap.add_argument("--prune-frac", type=float, default=0.0, help="share of each layer's least-used experts to remove (default 0)")
    ap.add_argument("--hot-type", default="q4_k")
    ap.add_argument("--cold-type", default="q2_k")
    ap.add_argument("--base-type", default="q4_k_m")
    ap.add_argument("--plan-out", help="write the per-layer plan (permutation, n_hot, n_keep, coverage) as JSON")
    args = ap.parse_args()

    prof = json.load(open(args.profile))
    counts = [np.array(c, dtype=np.float64) for c in prof["counts"]]
    reader = gguf.GGUFReader(args.src)
    arch = reader.fields[gguf.Keys.General.ARCHITECTURE].contents()
    n_used = int(reader.fields[f"{arch}.expert_used_count"].contents())
    n_expert = int(reader.fields[f"{arch}.expert_count"].contents())

    tensors = {t.name: t for t in reader.tensors}
    layers = sorted({int(t.name.split(".")[1]) for t in reader.tensors if t.name.endswith("ffn_down_exps.weight")})
    plan = {}
    for il in layers:
        c = counts[il] if il < len(counts) else np.zeros(n_expert)
        perm, n_hot, n_keep = plan_layer(c, n_used, args.hot_frac, args.prune_frac)
        tot = c.sum() or 1.0
        plan[il] = dict(perm=perm, n_hot=n_hot, n_keep=n_keep,
                        hot_coverage=float(c[perm[:n_hot]].sum() / tot),
                        kept_coverage=float(c[perm[:n_keep]].sum() / tot))

    writer = gguf.GGUFWriter(args.out, arch=arch, endianess=reader.endianess)
    for field in reader.fields.values():
        if field.name == gguf.Keys.General.ARCHITECTURE or field.name.startswith("GGUF."):
            continue
        vt = field.types[0]
        st = field.types[-1] if vt == gguf.GGUFValueType.ARRAY else None
        writer.add_key_value(field.name, field.contents(), vt, sub_type=st)
    writer.add_string("shepherd.layout", "hotcold-v1")
    writer.add_array("shepherd.layers", [int(i) for i in layers])
    writer.add_array("shepherd.n_hot", [int(plan[i]["n_hot"]) for i in layers])
    writer.add_array("shepherd.n_keep", [int(plan[i]["n_keep"]) for i in layers])
    writer.add_string("shepherd.profile_corpus", str(prof.get("corpus", "")))
    writer.add_uint64("shepherd.profile_tokens", int(prof.get("tokens", 0)))

    # tensor data is read with plain file reads (no mmap) and written one tensor at a time, so packing a 30B model
    # needs only about one tensor's worth of RAM
    src = open(args.src, "rb")

    def load(t):
        src.seek(t.data_offset)
        return np.frombuffer(src.read(t.n_bytes), dtype=t.data.dtype).reshape(t.data.shape)

    def sel(t, idx):
        shape = (len(idx),) + tuple(t.data.shape[1:])
        per = t.n_bytes // t.data.shape[0]

        def prod():
            out = bytearray()
            for e in idx:
                src.seek(t.data_offset + int(e) * per)
                out += src.read(per)
            return np.frombuffer(bytes(out), dtype=t.data.dtype).reshape(shape)
        return shape, per * len(idx), prod

    jobs = []  # (name, shape, dtype, nbytes, type, producer)
    for t in reader.tensors:
        name = t.name
        parts = name.split(".")
        il = int(parts[1]) if parts[0] == "blk" and parts[1].isdigit() else -1
        if il in plan and any(name.endswith(f"ffn_{k}_exps.weight") for k in ("gate", "up", "down", "gate_up")):
            p = plan[il]
            base = name[: -len(".weight")]
            for nm, idx in ((name, p["perm"][: p["n_hot"]]), (base + ".cold.weight", p["perm"][p["n_hot"]: p["n_keep"]])):
                shape, nb, prod = sel(t, idx)
                jobs.append((nm, shape, t.data.dtype, nb, t.tensor_type, prod))
        elif il in plan and (name.endswith("ffn_gate_inp.weight") or name.endswith("exp_probs_b.bias")):
            p = plan[il]
            shape, nb, prod = sel(t, p["perm"])
            jobs.append((name, shape, t.data.dtype, nb, t.tensor_type, prod))
            if name.endswith("ffn_gate_inp.weight"):
                mask = np.zeros(n_expert, dtype=np.float32)
                mask[p["n_keep"]:] = -1e9  # finite: llama-quantize rejects inf; exp(-1e9) is exactly 0
                jobs.append((f"blk.{il}.ffn_gate_inp.mask", mask.shape, mask.dtype, mask.nbytes,
                             gguf.GGMLQuantizationType.F32, (lambda m=mask: m)))
        else:
            jobs.append((name, tuple(t.data.shape), t.data.dtype, t.n_bytes, t.tensor_type, (lambda t=t: load(t))))

    for name, shape, dtype, nb, ty, _ in jobs:
        writer.add_tensor_info(name, shape, dtype, nb, ty)
    writer.write_header_to_file()
    writer.write_kv_data_to_file()
    writer.write_ti_data_to_file()
    for name, shape, dtype, nb, ty, prod in jobs:
        writer.write_tensor_data(prod(), tensor_endianess=reader.endianess)
    writer.close()

    if args.plan_out:
        json.dump({str(k): v for k, v in plan.items()}, open(args.plan_out, "w"))
    hc = np.mean([plan[i]["hot_coverage"] for i in layers])
    kc = np.mean([plan[i]["kept_coverage"] for i in layers])
    print(f"layers={len(layers)} n_expert={n_expert} n_used={n_used} n_hot={plan[layers[0]]['n_hot']} "
          f"n_keep={plan[layers[0]]['n_keep']} hot_coverage={hc:.3f} kept_coverage={kc:.4f}")
    print("quantize with:")
    print(f"  llama-quantize --allow-requantize [--imatrix FILE] "
          f"--tensor-type 'ffn_(gate|up|down|gate_up)_exps\\.cold={args.cold_type}' "
          f"--tensor-type 'ffn_(gate|up|down|gate_up)_exps\\.weight={args.hot_type}' {args.out} OUT.gguf {args.base_type}")


if __name__ == "__main__":
    main()
