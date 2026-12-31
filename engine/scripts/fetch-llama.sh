#!/usr/bin/env bash
# Fetch upstream llama.cpp at the pinned release tag and apply Shepherd's patches.
set -euo pipefail
TAG="${LLAMA_TAG:-b13844}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
DST="$HERE/third_party/llama.cpp"
if [ -f "$DST/.shepherd-$TAG" ]; then echo "llama.cpp $TAG already prepared"; exit 0; fi
rm -rf "$DST"; mkdir -p "$HERE/third_party"
curl -sSL "https://github.com/ggml-org/llama.cpp/archive/refs/tags/$TAG.tar.gz" | tar xz -C "$HERE/third_party"
mv "$HERE/third_party/llama.cpp-$TAG" "$DST"
for p in "$HERE"/patches/*.patch; do (cd "$DST" && patch -p1 --forward < "$p"); done
touch "$DST/.shepherd-$TAG"
echo "llama.cpp $TAG ready at $DST"
