#!/usr/bin/env bash
# Cross-compile libbibley_shepherd.so for arm64-v8a and copy it into the app's jniLibs.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
NDK="${ANDROID_NDK_HOME:-${ANDROID_NDK:-}}"
[ -n "$NDK" ] || { echo "set ANDROID_NDK_HOME"; exit 1; }
"$HERE/scripts/fetch-llama.sh"
cmake -S "$HERE" -B "$HERE/build-android" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-26
cmake --build "$HERE/build-android" --target bibley_shepherd -j"$(nproc)"
OUT="$HERE/../android/app/src/main/jniLibs/arm64-v8a"
mkdir -p "$OUT"
"$NDK"/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip --strip-unneeded -o "$OUT/libbibley_shepherd.so" "$HERE/build-android/libbibley_shepherd.so"
ls -la "$OUT/libbibley_shepherd.so"
