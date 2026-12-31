// Bibley Offline AI (Gemma), 2026-12-29, sw bibley-v162.
// On-device Google Gemma for the Study Assistant chat: a Model Manager with condensed preset GGUF models, and a
// "Cloud AI / On-device (Gemma)" switch. Inference is llama.cpp compiled to WebAssembly through wllama 4.0.0
// (vendored in vendor/wllama/, MIT): WebGPU when the browser has a real GPU adapter, multi-threaded WASM SIMD on the
// CPU when the page is cross-origin isolated (Bibley's service worker adds COOP/COEP), else single-threaded WASM.
// Models are saved in the Origin Private File System by bibley-gemma-worker.js and never leave the device; the
// on-device chat sends no text to any server.
//
// Design credit: the Model Manager is inspired by MobiInfer-Android (github.com/fengerhu1/MobiInfer-Android, Copyright 2026
// Erhu Feng, Apache-2.0 + commercial-use terms): its ModelInfo catalog fields (hfRepo / hfBranch / file names /
// byte sizes / bundleManifestFile = "SHA256SUMS"), RamTier memory tiers, StoragePreflight (256 MiB headroom), HTTP
// Range resume with pause / resume / cancel / delete, and AdaptiveColumnLayout (single column capped at 720px, wider
// layout on tablets and unfolded foldables). This file is Bibley's own JavaScript; no MobiInfer source was copied.
// See THIRD-PARTY-NOTICES.md. Not portable to a browser and left out: Hexagon NPU, Vulkan, FastRPC, LES expert
// streaming, image generation.
(function () {
  "use strict";
  var LS = "bibley_gemma_v1", LS_MIRROR = "bibley_gemma_mirror", LS_PRIV = "bibley_gemma_private_convos";
  var CATALOG_VERSION = 1;
  var HF = "https://huggingface.co/";
  var ENGINE_JS = "vendor/wllama/wllama.js", ENGINE_WASM = "vendor/wllama/wllama.wasm", ENGINE_CACHE = "bibley-gemma-engine-v1";
  var TERMS_URL = "https://ai.google.dev/gemma/terms", PUP_URL = "https://ai.google.dev/gemma/prohibited_use_policy";
  var TERMS_NOTICE = "Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms";
  var MARGIN = 256 * 1024 * 1024; // StoragePreflight safety headroom

  // ---- Preset catalog (MobiInfer ModelInfo-style). SHA256SUMS = the git-LFS SHA-256 of each file at the pinned
  // revision, read from the Hugging Face API on 2026-12-29 and checked against real downloads. All repos ungated.
  var CATALOG = [
    { id: "gemma3-270m", tier: "Tiny", displayName: "Gemma 3 270M", upstream: "google/gemma-3-270m-it", quant: "Q4_K_S", params: "270M",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-270m-it", hfBranch: "df0fbd9ea87b660378368bf88c1aab3c165c0913",
      ggufFiles: [["model.shard-00001-of-00002.gguf", 185259104], ["model.shard-00002-of-00002.gguf", 64630688]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "0abe6583f9b31f59981479a8ad51be3f34ec2ce22c0b995cfb54b19509a835c4  model.shard-00001-of-00002.gguf\n" +
        "b1fa18344ca715a8c0ac24f1e963c45a9df548433373cb13bee006a418358f72  model.shard-00002-of-00002.gguf\n",
      minRamGb: 2, recRamGb: 3, needsWebGPU: false, nCtx: 2048, maxNew: 220, clip: 700,
      speed: "Fastest", quality: "Short, simple answers", desc: "The smallest Gemma. Quick on any phone, but its answers are basic and often get facts wrong: best for quick questions about a verse in front of you." },
    { id: "gemma3-1b", tier: "Small", displayName: "Gemma 3 1B", upstream: "google/gemma-3-1b-it", quant: "Q4_K_S", params: "1B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-1b-it", hfBranch: "e48b9d7a3c543b7e33fd75271b3acf2527ce9bdb",
      ggufFiles: [["model.shard-00001-of-00003.gguf", 327382272], ["model.shard-00002-of-00003.gguf", 316867104], ["model.shard-00003-of-00003.gguf", 136744224]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "cdff44ab79d76f22b8fa21cbba368442a7b16ed247633bc6aba282608b59542a  model.shard-00001-of-00003.gguf\n" +
        "531d5601b41a050244ead38ab51f0b688f2b267f593dcb5a2ec6109281267f13  model.shard-00002-of-00003.gguf\n" +
        "49bf12730642280df25ad5d8eea424080b3e05c0fbed494f267047477e4966ef  model.shard-00003-of-00003.gguf\n",
      minRamGb: 3, recRamGb: 4, needsWebGPU: false, nCtx: 3072, maxNew: 320, clip: 1500,
      speed: "Fast", quality: "Good everyday answers", desc: "The best balance for phones and tablets: clear answers with verse references." },
    { id: "gemma2-2b", tier: "Medium", displayName: "Gemma 2 2B", upstream: "google/gemma-2-2b-it", quant: "Q4_K_S", params: "2.6B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-2-2b-it", hfBranch: "4b4a2cc881dc67c3dceab410a42fc91dd01a26c4",
      ggufFiles: [["model.shard-00001-of-00004.gguf", 489878752], ["model.shard-00002-of-00004.gguf", 489957472], ["model.shard-00003-of-00004.gguf", 483450944], ["model.shard-00004-of-00004.gguf", 175365024]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "4a1055dd1c9d8f4da9796762b9386c1df3fb219d68c516041eaeff9ce9615576  model.shard-00001-of-00004.gguf\n" +
        "cfaf887355d451eef8aa96f26a552e9c3c3fd011bc21f95f00200ac3636da9ea  model.shard-00002-of-00004.gguf\n" +
        "5316b6297f1dfcf3cf28fb35efcb4aa422b4302adacf3acee66ad663b0f77c0e  model.shard-00003-of-00004.gguf\n" +
        "8272640e0f7ac680058792e35048bfcff7a075d3781a2b1ecaa0321015c546c2  model.shard-00004-of-00004.gguf\n",
      minRamGb: 6, recRamGb: 8, needsWebGPU: false, nCtx: 4096, maxNew: 400, clip: 2200,
      speed: "Medium", quality: "Fuller, more careful answers", desc: "For tablets and computers. Much better answers; slow on a phone's processor." },
    { id: "gemma3-4b", tier: "Large", displayName: "Gemma 3 4B", upstream: "google/gemma-3-4b-it", quant: "Q4_K_S", params: "4B",
      hfRepo: "Felladrin/gguf-sharded-Q4_K_S-gemma-3-4b-it", hfBranch: "fe78e38a43a206ddd52a7457ae811d2928e49992",
      ggufFiles: [["model.shard-00001-of-00005.gguf", 557026144], ["model.shard-00002-of-00005.gguf", 550132544], ["model.shard-00003-of-00005.gguf", 550450112], ["model.shard-00004-of-00005.gguf", 546035520], ["model.shard-00005-of-00005.gguf", 174150208]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "a91cf24ad26c254daca1ce37ce973ea4964722e92614bb126e173f80fd2d9d6e  model.shard-00001-of-00005.gguf\n" +
        "56488a5c874e3031a0534d024b158c572a08f42e4be73d384a2ce21ca4070787  model.shard-00002-of-00005.gguf\n" +
        "af054ffa4a44c9326461c01f2b84086c9c52d970141b6f2694665c15fcfde168  model.shard-00003-of-00005.gguf\n" +
        "db8354c51a856fbc21534973d9b3557ee482a200c654f1fa61b4a7b614a4fea7  model.shard-00004-of-00005.gguf\n" +
        "677449041b01bec935b302d7aa38ba78ba174f721f3917d0874d021addcf8050  model.shard-00005-of-00005.gguf\n",
      minRamGb: 8, recRamGb: 8, needsWebGPU: true, nCtx: 4096, maxNew: 450, clip: 2500,
      speed: "Slower", quality: "Best answers", desc: "For computers with a graphics chip (WebGPU) and 8 GB of memory or more." },
    // ---- From MobiInfer-Android's own catalog (ModelInfo.kt): the two entries a browser can run. Same files and the same
    // sources MobiInfer downloads from (ModelScope first, raced against the identical Hugging Face file, first to answer
    // wins); SHA-256 from ModelScope's / Hugging Face's LFS records (MobiInfer pins no hash for these two). Its 15-35B MoE
    // Hexagon bundles (Qwen4-35B-A3B, Qwen3.5-35B-A3B, MiniCPM5-15B-A2.5B, MiniCPM-V 4.7, Sage-A1.5, Qwen3-30B-A3B) need the
    // Snapdragon NPU and expert streaming and are left out.
    { id: "qwen3-vl-4b", group: "mobiinfer", tier: "MobiInfer", displayName: "Qwen3-VL-4B", upstream: "Qwen/Qwen3-VL-4B-Instruct (text only, no image encoder)", quant: "Q4_K_M", params: "4B",
      mobiinferId: "qwen3-vl-4b-instruct",
      sources: [{ ms: "Qwen/Qwen3-VL-4B-Instruct-GGUF", rev: "1813bcf9426c995f21c6e674692d3406df7c1f4b" }, { hf: "Qwen/Qwen3-VL-4B-Instruct-GGUF", rev: "1cd86afb9a95c410a6038ab3b40d8b578c892266" }],
      ggufFiles: [["Qwen3VL-4B-Instruct-Q4_K_M.gguf", 2497281664]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a  Qwen3VL-4B-Instruct-Q4_K_M.gguf\n",
      minRamGb: 8, recRamGb: 8, needsWebGPU: false, forms: ["tablet", "computer"], nCtx: 4096, maxNew: 450, clip: 2500,
      speed: "Slow without WebGPU", quality: "Strong answers", desc: "Qwen's 4B model from MobiInfer's list, used for text only. Computer recommended: about 2.5 GB, and it needs 8 GB of memory." },
    { id: "qwen3.5-9b", group: "mobiinfer", tier: "MobiInfer", displayName: "Qwen3.5-9B", upstream: "Qwen/Qwen3.5-9B", quant: "Q4_K_M", params: "9B",
      mobiinferId: "qwen3.5-9b-q4km.gguf (text encoder of MobiInfer's MOSS-Image bundle)",
      sources: [{ ms: "fengerhu1/moss-image-hexagon", rev: "e8141eb7d0f94832c02ab803955f63e85f06141a" }, { hf: "unsloth/Qwen3.5-9B-GGUF", rev: "3885219b6810b007914f3a7950a8d1b469d598a5", remote: "Qwen3.5-9B-Q4_K_M.gguf" }],
      ggufFiles: [["qwen3.5-9b-q4km.gguf", 5680522464]],
      bundleManifestFile: "SHA256SUMS",
      SHA256SUMS: "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8  qwen3.5-9b-q4km.gguf\n",
      minRamGb: 8, recRamGb: 16, needsWebGPU: true, forms: ["computer"], thinking: true, nCtx: 4096, maxNew: 500, clip: 3000,
      speed: "Needs a strong computer", quality: "Best answers", desc: "MobiInfer's 9B Qwen3.5. Strong desktops only: a 5.7 GB download that needs a graphics chip (WebGPU) and about 16 GB of memory." }
  ];
  function parseSums(txt) { var o = {}; String(txt || "").split("\n").forEach(function (l) { var m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(l.trim()); if (m) o[m[2]] = m[1]; }); return o; }
  CATALOG.forEach(function (m) { var s = parseSums(m.SHA256SUMS); m.totalBytes = m.ggufFiles.reduce(function (a, f) { return a + f[1]; }, 0); m.files = m.ggufFiles.map(function (f) { return { name: f[0], bytes: f[1], sha256: s[f[0]] }; }); });
  function byId(id) { for (var i = 0; i < CATALOG.length; i++) if (CATALOG[i].id === id) return CATALOG[i]; return null; }
  // Every source for one file; the worker races them and keeps the first that answers (MobiInfer's ModelDownloadMirrors idea).
  function fileUrls(m, name) {
    var urls = [], hfPath = null;
    (m.sources || [{ hf: m.hfRepo, rev: m.hfBranch }]).forEach(function (src) {
      var remote = src.remote || name;
      if (src.ms) urls.push("https://modelscope.cn/models/" + src.ms + "/resolve/" + src.rev + "/" + remote);
      if (src.hf) { hfPath = src.hf + "/resolve/" + src.rev + "/" + remote; urls.push(HF + hfPath); }
    });
    var mir = ""; try { mir = localStorage.getItem(LS_MIRROR) || ""; } catch (e) {}
    if (mir && /^https?:\/\//.test(mir) && hfPath) return [mir.replace(/\/?$/, "/") + hfPath];   // tests / a self-hosted mirror
    return urls;
  }

  // ---- settings ----
  function cfg() { var c = {}; try { c = JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) {} return { mode: c.mode === "gemma" ? "gemma" : (c.mode === "phone" && NL() ? "phone" : "cloud"), model: byId(c.model) ? c.model : "", engine: c.engine === "cpu" ? "cpu" : "auto" }; }
  function setCfg(p) { var c = Object.assign(cfg(), p || {}); try { localStorage.setItem(LS, JSON.stringify(c)); } catch (e) {} emit(); return c; }

  // ---- device profile (MobiInfer RamTier, adapted to what a browser can see) ----
  var devP = null;
  function formFactor() {
    var n = navigator, ua = n.userAgent || "", tp = n.maxTouchPoints || 0, sc = window.screen || {};
    var side = Math.min(sc.width || innerWidth, sc.height || innerHeight), wide = Math.max(sc.width || innerWidth, sc.height || innerHeight);
    var ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && tp > 1);
    var mobileUA = (n.userAgentData && n.userAgentData.mobile) || /Android.+Mobile|iPhone|iPod|Mobi/i.test(ua);
    if (ipad || (/Android/i.test(ua) && !/Mobile/i.test(ua)) || (tp > 0 && side >= 600 && side <= 1100 && !/Windows|Macintosh|CrOS|Linux x86/.test(ua))) return "tablet";
    if (mobileUA || (tp > 0 && side < 600)) return "phone";
    return wide && side < 600 && tp > 0 ? "phone" : "computer";
  }
  function foldable() { try { return !!(matchMedia("(horizontal-viewport-segments: 2)").matches || matchMedia("(vertical-viewport-segments: 2)").matches || (window.screen && screen.isExtended === false && navigator.devicePosture && navigator.devicePosture.type === "folded")); } catch (e) { return false; } }
  function ramTier(gb) { return gb <= 0 ? "unknown" : gb < 6 ? "<=6 GB" : gb < 11 ? "8 GB" : gb < 14 ? "12 GB" : gb < 20 ? "16 GB" : "24 GB+"; }
  function device(force) {
    if (devP && !force) return devP;
    devP = (async function () {
      var ff = formFactor(), dm = navigator.deviceMemory, guessed = !(dm > 0);
      var ram = dm > 0 ? dm : ff === "phone" ? 4 : ff === "tablet" ? 6 : 8;
      var gpu = { ok: false, why: "no WebGPU in this browser" };
      try {
        if (navigator.gpu) {
          var a = await Promise.race([navigator.gpu.requestAdapter(), new Promise(function (r) { setTimeout(function () { r(null); }, 3000); })]);
          if (!a) gpu.why = "no graphics adapter";
          else {
            var info = a.info || {}, fb = !!(a.isFallbackAdapter || info.isFallbackAdapter) || /swiftshader/i.test((info.architecture || "") + " " + (info.description || "") + " " + (info.vendor || ""));
            var lim = a.limits || {};
            gpu = { ok: !fb, why: fb ? "software adapter only" : "", vendor: info.vendor || "", arch: info.architecture || "", maxBuffer: lim.maxBufferSize || 0, maxStorage: lim.maxStorageBufferBindingSize || 0, f16: a.features && a.features.has ? a.features.has("shader-f16") : false };
            if (gpu.ok && gpu.maxBuffer && gpu.maxBuffer < 256 * 1048576) { gpu.ok = false; gpu.why = "graphics buffers too small"; }
          }
        }
      } catch (e) { gpu.why = "WebGPU didn't start"; }
      var coi = !!self.crossOriginIsolated && typeof SharedArrayBuffer === "function", hc = navigator.hardwareConcurrency || 4;
      var opfs = !!(navigator.storage && navigator.storage.getDirectory);
      var ua = navigator.userAgent || "", webview = /; wv\)|OliverApp\//.test(ua) || location.hostname === "appassets.androidplatform.net";
      return { form: ff, foldable: foldable(), webview: webview, appName: /OliverApp\//.test(ua) ? "the Bibley app" : webview ? "an in-app browser" : "", ramGb: ram, ramGuessed: guessed, ramTier: ramTier(ram), gpu: gpu, coi: coi, threads: coi ? Math.max(1, Math.min(4, hc - (ff === "computer" ? 2 : 1))) : 1, cores: hc, opfs: opfs };
    })();
    return devP;
  }
  function recommend(d) {
    if (!d) return "gemma3-1b";
    // The Android app's WebView is not cross-origin isolated (sw.js leaves COOP/COEP off there), so llama.cpp runs on one
    // thread: only Tiny or Small are sensible.
    // Gemma 3 1B (Small) is the default everywhere; Tiny only where memory is short.
    return d.ramGb >= (d.form === "phone" || d.webview ? 4 : 3) ? "gemma3-1b" : "gemma3-270m";
  }
  // StoragePreflight: remaining payload + 256 MiB headroom must fit in the browser's quota.
  function preflight(m, onDisk, est) {
    var remaining = Math.max(0, m.totalBytes - (onDisk || 0));
    if (!est || !(est.quota > 0)) return { ok: true, remaining: remaining, free: -1 };
    var free = Math.max(0, est.quota - (est.usage || 0));
    return { ok: remaining === 0 || free >= remaining + MARGIN, remaining: remaining, free: free, deficit: Math.max(0, remaining + MARGIN - free) };
  }
  // 2026-12-29: the two MobiInfer models download and verify, but loading them could not be checked yet (the test machine
  // ran out of memory), so they stay off until that is verified. localStorage bibley_gemma_mobiinfer = "1" shows them.
  function miOn() { try { return localStorage.getItem("bibley_gemma_mobiinfer") === "1"; } catch (e) { return false; } }
  function shown(m, d) { if (m.group === "mobiinfer" && !miOn()) return false; return !m.forms || m.forms.indexOf(d.form) >= 0; }
  function fit(m, d, pf) {
    if (!shown(m, d)) return { key: "big", text: "Computer only", why: "Made for computers" + (m.forms.indexOf("tablet") >= 0 ? " and big tablets" : "") };
    if (m.needsWebGPU && !d.gpu.ok) return { key: "big", text: "Too big", why: "Needs a graphics chip (WebGPU): " + d.gpu.why };
    if (d.ramGb < m.minRamGb) return { key: "big", text: "Too big", why: "Needs about " + m.minRamGb + " GB of memory; this device has " + (d.ramGuessed ? "about " : "") + d.ramGb + " GB" };
    if (pf && !pf.ok) return { key: "big", text: "Not enough space", why: "Free up about " + fmtBytes(pf.deficit) + " of storage" };
    if (d.webview && !d.gpu.ok && (m.tier === "Medium" || m.tier === "Large")) return { key: "tight", text: "Tight fit", why: "In " + (d.appName || "this app") + " the model runs on one processor thread, so this one is very slow. Tiny or Small work best here" };
    if (m.recRamGb > 8 && d.ramGb >= 8) return { key: "tight", text: "Tight fit", why: "Needs about " + m.recRamGb + " GB of memory; browsers report at most 8 GB, so check that this computer has " + m.recRamGb + " GB or more" };
    if (m.group === "mobiinfer" && !d.gpu.ok) return { key: "tight", text: "Tight fit", why: "Runs on the processor here, so answers are slow" };
    if (d.ramGb < m.recRamGb || (m.tier === "Medium" && !d.gpu.ok && d.form === "phone")) return { key: "tight", text: "Tight fit", why: "It runs, but slowly and may close other apps" };
    return { key: "fits", text: "Fits your device", why: "" };
  }
  function fmtBytes(b) { b = +b || 0; return b >= 1e9 ? (b / 1e9).toFixed(b >= 1e10 ? 0 : 2) + " GB" : b >= 1e6 ? Math.round(b / 1e6) + " MB" : b >= 1e3 ? Math.round(b / 1e3) + " KB" : b + " B"; }

  // ---- store: what is on the device, download state ----
  var W = null, rid = 0, waits = {}, st = {}, subs = [], scanned = null, scanP = null;
  function emit() { subs.forEach(function (f) { try { f(); } catch (e) {} }); paintPill(); }
  function on(f) { subs.push(f); return function () { subs = subs.filter(function (x) { return x !== f; }); }; }
  function worker() {
    if (W) return W;
    W = new Worker("bibley-gemma-worker.js");
    W.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.rid && waits[m.rid]) { var w = waits[m.rid]; delete waits[m.rid]; m.t === "err" ? w.no(new Error(m.error)) : w.ok(m); if (m.t !== "deleted") return; }
      var s = m.id ? (st[m.id] = st[m.id] || {}) : null;
      if (m.t === "prog") { s.state = m.phase === "verify" ? "verifying" : "downloading"; s.loaded = m.loaded; s.total = m.total; s.bps = m.bps; s.file = m.file; }
      else if (m.t === "done") { s.state = "ready"; s.loaded = s.total = m.total; s.error = ""; markScan(m.id, m.total, m.files, true); try { toastSafe(byId(m.id).displayName + " is downloaded and verified"); } catch (e) {} }
      else if (m.t === "paused") { s.state = "paused"; s.loaded = m.loaded; markScan(m.id, m.loaded, null, false); }
      else if (m.t === "cancelled" || m.t === "deleted") { st[m.id] = { state: "none" }; if (scanned) delete scanned[m.id]; }
      else if (m.t === "err") { s.state = "error"; s.error = m.error; if (m.code === "sha" && scanned) delete scanned[m.id]; }
      emit();
    };
    W.onerror = function (e) { Object.keys(st).forEach(function (k) { if (st[k].state === "downloading" || st[k].state === "verifying") { st[k].state = "error"; st[k].error = "The download helper stopped" + (e && e.message ? ": " + e.message : ""); } }); W = null; emit(); };
    return W;
  }
  function call(msg) { return new Promise(function (ok, no) { var id = ++rid; waits[id] = { ok: ok, no: no }; msg.rid = id; try { worker().postMessage(msg); } catch (e) { delete waits[id]; no(e); } }); }
  function markScan(id, bytes, files, complete) { scanned = scanned || {}; var x = scanned[id] = scanned[id] || { manifest: { files: {} } }; x.bytes = bytes; if (files) x.manifest.files = files; x.manifest.complete = complete; }
  function scan(force) {
    if (scanP && !force) return scanP;
    if (!window.Worker || !(navigator.storage && navigator.storage.getDirectory)) { scanned = {}; return Promise.resolve(scanned); }
    scanP = call({ t: "scan" }).then(function (r) { scanned = r.models || {}; Object.keys(scanned).forEach(function (id) { var s = st[id] = st[id] || {}; if (s.state === "downloading" || s.state === "verifying") return; s.state = isComplete(id) ? "ready" : scanned[id].bytes > 0 ? "paused" : "none"; s.loaded = scanned[id].bytes; s.total = (byId(id) || {}).totalBytes; }); emit(); return scanned; },
      function () { scanned = scanned || {}; return scanned; });
    return scanP;
  }
  function isComplete(id) {
    var m = byId(id), x = scanned && scanned[id]; if (!m || !x || !x.manifest) return false;
    return m.files.every(function (f) { var v = x.manifest.files && x.manifest.files[f.name]; return v && v.sha256 === f.sha256 && v.bytes === f.bytes && (!x.sizes || x.sizes[f.name] === undefined || x.sizes[f.name] === f.bytes); });
  }
  function state(id) { var s = st[id] || {}; return Object.assign({ state: isComplete(id) ? "ready" : "none", loaded: 0, total: (byId(id) || {}).totalBytes }, s); }
  function hasModel(id) { id = id || cfg().model; return !!id && isComplete(id); }
  function anyModel() { return CATALOG.filter(function (m) { return isComplete(m.id); }).map(function (m) { return m.id; }); }
  function usedBytes() { var n = 0; if (scanned) Object.keys(scanned).forEach(function (k) { n += scanned[k].bytes || 0; }); return n; }
  async function persist() { try { if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist(); return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) { return false; } }
  async function estimate() { try { return navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null; } catch (e) { return null; } }
  async function cacheEngine() {
    try { var c = await caches.open(ENGINE_CACHE); for (var u of [ENGINE_JS, ENGINE_WASM]) { var abs = new URL(u, document.baseURI).href; if (!(await c.match(abs))) { var r = await fetch(abs, { cache: "reload" }); if (r.ok) await c.put(abs, r); } } return true; } catch (e) { return false; }
  }
  async function download(id) {
    var m = byId(id); if (!m) throw new Error("unknown model");
    if (!(navigator.storage && navigator.storage.getDirectory)) throw new Error("This browser can't save AI models on the device (no private file storage). Try Chrome, Edge, Safari 17+ or Firefox.");
    if (navigator.onLine === false) throw new Error("You're offline. Connect to download " + m.displayName + ".");
    var pf = preflight(m, (scanned && scanned[id] && scanned[id].bytes) || 0, await estimate());
    if (!pf.ok) throw new Error("Not enough space: free up about " + fmtBytes(pf.deficit) + " first.");
    persist(); cacheEngine();
    st[id] = Object.assign(st[id] || {}, { state: "downloading", total: m.totalBytes, error: "" }); emit();
    worker().postMessage({ t: "dl", id: id, catalog: CATALOG_VERSION, files: m.files.map(function (f) { return { name: f.name, bytes: f.bytes, sha256: f.sha256, urls: fileUrls(m, f.name) }; }) });
    if (!cfg().model) setCfg({ model: id });
  }
  function pause(id) { worker().postMessage({ t: "pause", id: id }); }
  function cancel(id) { worker().postMessage({ t: "cancel", id: id }); }
  async function remove(id) { if (eng && eng.id === id) await unload(); await call({ t: "delete", id: id }); st[id] = { state: "none" }; if (scanned) delete scanned[id]; if (cfg().model === id) setCfg({ model: anyModel()[0] || "" }); emit(); }

  // ---- engine: llama.cpp (wllama) ----
  var eng = null, engP = null, WL = null, curAc = null;
  async function opfsBlobs(m) {
    var d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("bibley-gemma")).getDirectoryHandle(m.id);
    var out = []; for (var i = 0; i < m.files.length; i++) out.push(await (await d.getFileHandle(m.files[i].name)).getFile());
    return out;
  }
  async function engineUrl(u) {
    var abs = new URL(u, document.baseURI).href;
    try { var c = await caches.open(ENGINE_CACHE), hit = await c.match(abs); if (!hit) { var r = await fetch(abs); if (r.ok) { await c.put(abs, r.clone()); } } } catch (e) {}
    return abs;
  }
  function loadEngine(id, onProg) {
    var m = byId(id || cfg().model); if (!m) return Promise.reject(new Error("Pick a Gemma model first"));
    if (eng && eng.id === m.id) return Promise.resolve(eng);
    if (engP && engP.id === m.id) return engP.p;
    var p = (async function () {
      if (eng) await unload();
      if (!isComplete(m.id)) { await scan(true); if (!isComplete(m.id)) throw Object.assign(new Error(m.displayName + " isn't downloaded yet"), { code: "nomodel" }); }
      var prog = function (t, pc) { if (onProg) try { onProg({ text: t, percent: pc }); } catch (e) {} };
      prog("Starting the on-device engine\u2026", 5);
      var js = await engineUrl(ENGINE_JS), wasm = await engineUrl(ENGINE_WASM);
      WL = WL || await import(js);
      var d = await device(), blobs = await opfsBlobs(m), useGpu = cfg().engine !== "cpu" && d.gpu.ok, last = null;
      var tries = useGpu ? [true, false] : [false];
      for (var i = 0; i < tries.length; i++) {
        var wl = new WL.Wllama({ default: wasm }, { suppressNativeLog: true, logger: { debug: function () {}, log: function () {}, info: function () {}, warn: function () {}, error: function (x) { console.warn("[Bibley Gemma]", x); } } });
        try {
          prog("Loading " + m.displayName + (tries[i] ? " on the graphics chip\u2026" : " on the processor\u2026"), 40);
          await wl.loadModel(blobs, { n_ctx: m.nCtx, n_batch: 256, n_threads: d.threads, n_gpu_layers: tries[i] ? 999 : 0 });
          var tmpl = null; try { tmpl = wl.getChatTemplate ? wl.getChatTemplate() : null; } catch (e) {}
          eng = { id: m.id, wl: wl, gpu: tries[i], threads: (function () { try { return wl.getNumThreads(); } catch (e) { return d.threads; } })(), multi: (function () { try { return wl.isMultithread(); } catch (e) { return false; } })(), template: !!tmpl };
          prog(m.displayName + " is ready", 100); emit();
          return eng;
        } catch (e) { last = e; try { await wl.exit(); } catch (x) {} }
      }
      throw last || new Error("The engine couldn't load " + m.displayName);
    })();
    engP = { id: m.id, p: p };
    p.then(function () { engP = null; }, function () { engP = null; });
    return p;
  }
  async function unload() { var e = eng; eng = null; if (e) { try { await e.wl.exit(); } catch (x) {} } emit(); }

  // Gemma chat template. The GGUF carries Gemma's own Jinja template and llama.cpp applies it; this is the fallback
  // for a file without one. Gemma has no system role: the system text goes at the top of the first user turn.
  function gemmaPrompt(msgs) {
    var sys = "", out = "<bos>", first = true;
    msgs.forEach(function (x) {
      if (x.role === "system") { sys += (sys ? "\n\n" : "") + x.content; return; }
      var role = x.role === "assistant" ? "model" : "user", c = String(x.content || "").trim();
      if (role === "user" && first && sys) { c = sys + "\n\n" + c; first = false; } else if (role === "user") first = false;
      out += "<start_of_turn>" + role + "\n" + c + "<end_of_turn>\n";
    });
    return out + "<start_of_turn>model\n";
  }
  function stripThink(t) { return String(t || "").replace(/<think>[\s\S]*?(<\/think>|$)/g, "").replace(/<\/?think>/g, "").replace(/^\s+/, ""); }
  function clip(t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "\u2026" : t; }
  function systemPrompt(m) {
    var depth = ""; try { depth = localStorage.getItem("bibley_ai_depth_v1") || ""; } catch (e) {}
    var s = "You are Bibley, a warm and careful Bible study helper. Answer in plain words" + (m.tier === "Tiny" ? ", in 2 or 3 short sentences." : ", in 3 to 6 short sentences.") +
      " Base your answer on the Bible and name references like John 3:16. Only quote verses you are sure of; never invent verses, quotes, Hebrew or Greek words. If Christians disagree, say so kindly. If you don't know, say so.";
    if (depth === "simple") s += " Use very simple words."; else if (depth === "deep" && m.tier !== "Tiny") s += " Add brief background and one or two cross-references.";
    return s;
  }
  // Gemma 3 270M often stops at once or talks about itself under a long system text; a short one plus one worked example
  // makes it answer (tested on 2026-12-29: John 3:16 / Moses / grace / why did Jesus die).
  var EXAMPLE = [{ role: "user", content: "What is prayer?" }, { role: "assistant", content: "Prayer is talking with God and listening to him. Jesus taught his followers how to pray in the Lord's Prayer (Matthew 6:9-13), and Paul says to pray about everything instead of worrying (Philippians 4:6)." }];
  function buildMessages(q, ctx, m, retry) {
    ctx = ctx || {};
    var tiny = m.tier === "Tiny";
    var msgs = retry ? [] : [{ role: "system", content: tiny ? "You are a kind Bible study helper. Answer in 2 or 3 plain sentences and name a Bible verse." : systemPrompt(m) }];
    if (tiny || retry) EXAMPLE.forEach(function (x) { msgs.push({ role: x.role, content: x.content }); });
    var hist = (ctx.history || []).slice(m.tier === "Tiny" ? -2 : -4);
    hist.forEach(function (h) { if (h && h.content) msgs.push({ role: h.role === "user" ? "user" : "assistant", content: clip(h.content, m.tier === "Tiny" ? 200 : 360) }); });
    var s0 = msgs[0] && msgs[0].role === "system" ? 1 : 0;
    while (msgs.length > s0 && msgs[s0].role !== "user") msgs.splice(s0, 1);
    for (var i = s0 + 1; i < msgs.length; i++) if (msgs[i].role === msgs[i - 1].role) { msgs[i - 1].content += "\n" + msgs[i].content; msgs.splice(i, 1); i--; }
    var p = "", vs = (ctx.verses || []).slice(0, m.tier === "Tiny" ? 2 : 4);
    var named = vs.length && ctx.chapterRef && !vs.some(function (v) { return String(v.ref).indexOf(ctx.chapterRef + ":") === 0; });
    if (vs.length) p += "Verses the question names (KJV):\n" + vs.map(function (v) { return v.ref + " " + clip(v.text, 320); }).join("\n");
    if (ctx.chapterRef && !named) {
      p += (p ? "\n" : "") + "The reader has " + ctx.chapterRef + (ctx.version ? " (" + ctx.version + ")" : "") + " open.";
      if (ctx.ref) p += " Selected verse: " + ctx.ref + (ctx.text ? ' "' + clip(ctx.text, 300) + '"' : "") + ".";
      if (ctx.chapter) p += "\nPassage: " + clip(ctx.chapter, m.clip);
    }
    var u = (p ? p + "\n\n" : "") + (tiny || retry ? "" : "Question: ") + String(q || "").trim();
    if (msgs.length > 1 && msgs[msgs.length - 1].role === "user") msgs[msgs.length - 1].content += "\n\n" + u; else msgs.push({ role: "user", content: u });
    return msgs;
  }
  // ask() streams the answer. The only network use is none: the model is read from this device's storage.
  async function ask(q, opts) {
    opts = opts || {};
    if (cfg().mode === "phone" && !opts.model) return phoneAsk(q, opts);
    var m = byId(opts.model || cfg().model) || byId(anyModel()[0]);
    if (!m || !isComplete(m.id)) { await scan(); m = byId(opts.model || cfg().model) || byId(anyModel()[0]); }
    if (!m || !isComplete(m.id)) throw Object.assign(new Error("Download a Gemma model to use on-device AI"), { code: "nomodel" });
    var e = await loadEngine(m.id, opts.onProgress);
    var ac = new AbortController(); curAc = ac;
    var ctx = Object.assign({}, opts.context || {});
    if (!ctx.verses) ctx.verses = await namedVerses(q);
    var text = "", timings = null, t0 = performance.now(), first = 0;
    var samp = { max_tokens: m.maxNew, temperature: 0.3, top_k: 40, top_p: 0.9, penalty_repeat: 1.1, abortSignal: ac.signal, stream: true };
    for (var attempt = 0; attempt < 2 && !text.trim() && !ac.signal.aborted; attempt++) try {   // an empty answer gets one retry with the worked example and no system text
      var msgs = buildMessages(q, ctx, m, attempt > 0); text = "";
      var it = e.template ? await e.wl.createChatCompletion(Object.assign({ messages: msgs }, m.thinking ? { chat_template_kwargs: { enable_thinking: false } } : {}, samp)) : await e.wl.createCompletion(Object.assign({ prompt: gemmaPrompt(msgs), stop: ["<end_of_turn>", "<start_of_turn>"] }, samp));
      for await (var ch of it) {
        if (ch.timings) timings = ch.timings;
        var c0 = ch.choices && ch.choices[0], d = c0 ? (c0.delta ? c0.delta.content : c0.text) : "";
        if (d) { if (!first) first = performance.now(); text += d; if (opts.onToken) try { opts.onToken(stripThink(text)); } catch (x) {} }
        if (ac.signal.aborted) break;
      }
    } catch (err) { if (!(ac.signal.aborted || (err && /abort/i.test(err.name + " " + err.message)))) throw err; }
    if (curAc === ac) curAc = null;
    text = stripThink(text).replace(/<\/?(?:end_of_turn|start_of_turn)>/g, "").trim();
    var n = timings ? timings.predicted_n : 0, ms = timings ? timings.predicted_ms : 0;
    var tps = n >= 5 && ms > 0 ? n / ms * 1000 : 0;
    return { text: text || (ac.signal.aborted ? "(stopped)" : ""), stopped: ac.signal.aborted, model: m.id, name: m.displayName, gpu: e.gpu, threads: e.threads, tps: tps, firstMs: first ? Math.round(first - t0) : 0, timings: timings,
      note: m.displayName + " \u00b7 on this device (" + (e.gpu ? "graphics chip" : e.threads > 1 ? e.threads + " CPU threads" : "CPU") + ")" + (tps ? " \u00b7 " + tps.toFixed(1) + " tokens/s" : "") + " \u00b7 nothing was sent to a server" };
  }
  // Verses named in the question, from the KJV saved on this device (no network): small models quote far better
  // when the verse text is in front of them.
  async function namedVerses(q) {
    var L = window.BibleyLocalAI; if (!L || !L.findByReference || !L.ensureKJV) return [];
    try { if (!(L.kjvReady && L.kjvReady())) await Promise.race([L.ensureKJV(), new Promise(function (r) { setTimeout(r, 2500); })]); return (L.kjvReady && L.kjvReady()) ? (L.findByReference(q) || []).slice(0, 4) : []; } catch (e) { return []; }
  }
  var stoppedAt = 0;
  function stop() { if (phoneCur) { var n = NL(); if (n) n.stop(); return true; } if (curAc) { stoppedAt = Date.now(); curAc.abort(); return true; } return false; }
  // wllama rejects an internal promise when a generation is aborted; that rejection is expected, not an error.
  window.addEventListener("unhandledrejection", function (e) { var r = e.reason; if (Date.now() - stoppedAt < 5000 && /abort/i.test(String(r && (r.name + " " + r.message) || r))) e.preventDefault(); });

  // ---- privacy: conversations answered on the device are never summarised by the cloud memory ----
  function privSet() { try { return JSON.parse(localStorage.getItem(LS_PRIV)) || []; } catch (e) { return []; } }
  function markPrivate(convoId) { if (!convoId) return; var a = privSet(); if (a.indexOf(convoId) < 0) { a.push(convoId); try { localStorage.setItem(LS_PRIV, JSON.stringify(a.slice(-300))); } catch (e) {} } }
  function blocksMemory(convoId) { return isOn() || (!!convoId && privSet().indexOf(convoId) >= 0); }

  // ---- mode ----
  function isOn() { var m = cfg().mode; return m === "gemma" || m === "phone"; }
  function setMode(v) { setCfg({ mode: v === "gemma" ? "gemma" : v === "phone" && NL() ? "phone" : "cloud" }); if (v === "gemma") scan(); }

  // ---- Phone AI: the Android app's native engine (window.BibleyNativeLLM, MobiInfer) for big models ----
  function NL() { try { var n = window.BibleyNativeLLM; return n && n.isAvailable && n.isAvailable() ? n : null; } catch (e) { return null; } }
  function phoneModels() { var n = NL(); try { return n ? JSON.parse(n.listModels()) : []; } catch (e) { return []; } }
  function phoneReady() { return phoneModels().filter(function (m) { return m.state === "installed" || m.state === "loaded"; }); }
  function openPhone() { var n = NL(); if (n && n.openManager) n.openManager(); }
  var phoneSeq = 0, phoneCur = null;
  function phoneAsk(q, opts) {
    var n = NL(); if (!n) return Promise.reject(new Error("Phone AI is only in the Bibley Android app"));
    var ready = phoneReady();
    if (!ready.length) { openPhone(); return Promise.reject(Object.assign(new Error("Download a Phone AI model first"), { code: "nomodel" })); }
    var pm = ready.filter(function (m) { return m.recommended; })[0] || ready[0];
    var m = { id: pm.id, displayName: pm.name, tier: "Big", clip: 2400, maxNew: 768 };
    return (async function () {
      var ctx = Object.assign({}, opts.context || {});
      if (!ctx.verses) ctx.verses = await namedVerses(q);
      var rid = "bq" + (++phoneSeq) + "-" + Date.now(), text = "", t0 = performance.now(), first = 0;
      if (opts.onProgress) try { opts.onProgress({ text: "Starting " + pm.name + " on this phone\u2026", percent: 10 }); } catch (x) {}
      return await new Promise(function (ok, no) {
        function h(e) {
          var d = e.detail || {}; if (d.requestId !== rid) return;
          if (d.type === "token") { if (!first) first = performance.now(); text += d.text || ""; if (opts.onToken) try { opts.onToken(stripThink(text)); } catch (x) {} }
          else if (d.type === "done" || d.type === "error") {
            window.removeEventListener("bibley-native-llm", h); phoneCur = null;
            if (d.type === "error" && !text) return no(new Error(d.message || "Phone AI stopped"));
            var tps = d.tokensPerSec || 0; text = stripThink(text).trim();
            ok({ text: text || "(stopped)", stopped: false, model: pm.id, name: pm.name, gpu: d.backend !== "cpu", threads: 4, tps: tps, firstMs: first ? Math.round(first - t0) : 0,
              note: pm.name + " \u00b7 on this phone (" + (d.backend === "npu" ? "NPU" : d.backend === "gpu" ? "graphics chip" : "CPU") + ")" + (tps ? " \u00b7 " + tps.toFixed(1) + " tokens/s" : "") + " \u00b7 nothing was sent to a server" });
          }
        }
        window.addEventListener("bibley-native-llm", h); phoneCur = rid;
        n.generate(rid, JSON.stringify(buildMessages(q, ctx, m, false)), JSON.stringify({ model: pm.id, maxTokens: 768, temperature: 0.3 }));
      });
    })();
  }
  function curName() { if (cfg().mode === "phone") { var r = phoneReady(); return r.length ? (r.filter(function (x) { return x.recommended; })[0] || r[0]).name.replace(/^\w+ \u2014 /, "") : "Phone AI"; } var m = byId(cfg().model) || byId(anyModel()[0]); return m ? m.displayName : "Gemma"; }

  // ---- UI helpers ----
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toastSafe(t, ms) { try { if (window.BibleyToast && window.BibleyToast.show) window.BibleyToast.show(t, { ms: ms || 3000 }); else if (window.BibleyFX && window.BibleyFX.ui && window.BibleyFX.ui.toast) window.BibleyFX.ui.toast(t, ms); } catch (e) {} }
  var SV = function (p, extra) { return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + ">" + p + "</svg>"; };
  var IC = {
    chip: SV('<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/><path d="M10 10h4v4h-4z"/>'),
    cloud: SV('<path d="M17.5 19a4.5 4.5 0 0 0 .5-8.97A6 6 0 0 0 6.34 9.5 4.5 4.5 0 0 0 6.5 19z"/>'),
    dl: SV('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    pause: SV('<path d="M9 5v14M15 5v14"/>'),
    play: SV('<path d="M7 4l12 8-12 8z"/>'),
    x: SV('<path d="M6 6l12 12M18 6L6 18"/>'),
    trash: SV('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
    check: SV('<path d="M5 12l5 5 9-11"/>'),
    shield: SV('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    disk: SV('<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
    phone: SV('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
    tablet: SV('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>'),
    computer: SV('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
    stop: SV('<rect x="7" y="7" width="10" height="10" rx="1.5"/>')
  };

  // ---- Model Manager sheet ----
  var sheet = null, lastFocus = null;
  function openManager(focusId) {
    if (sheet) { paintManager(); return; }
    lastFocus = document.activeElement;
    sheet = document.createElement("div");
    sheet.className = "gm-wrap"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "gmTitle");
    sheet.innerHTML = '<div class="gm-scrim" data-gm="close"></div><div class="gm-sheet"><div class="gm-head"><div><h2 class="gm-title" id="gmTitle">Offline AI</h2><p class="gm-sub">On-device answers. Nothing you ask leaves this device.</p></div><button type="button" class="gm-x" data-gm="close" aria-label="Close">' + IC.x + '</button></div><div class="gm-body"><div class="gm-side"></div><div class="gm-list" role="list"></div><div class="gm-more"></div></div></div>';
    document.body.appendChild(sheet);
    requestAnimationFrame(function () { if (sheet) sheet.classList.add("open"); });
    sheet.addEventListener("click", onSheetClick);
    sheet.addEventListener("keydown", function (e) { if (e.key === "Escape") closeManager(); });
    unsubM = on(paintManager);
    paintManager();
    Promise.all([device(), scan(true)]).then(function () { paintManager(); if (focusId) { var c = sheet && sheet.querySelector('[data-id="' + focusId + '"]'); if (c) c.scrollIntoView({ block: "nearest" }); } });
    setTimeout(function () { var x = sheet && sheet.querySelector(".gm-x"); if (x) x.focus(); }, 60);
  }
  var unsubM = null, paintT = 0;
  function closeManager() {
    if (!sheet) return; var s = sheet; sheet = null; if (unsubM) { unsubM(); unsubM = null; }
    s.classList.remove("open"); setTimeout(function () { s.remove(); }, 240);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) {}
  }
  async function paintManager() {
    if (!sheet) return;
    var d = await device(), est = await estimate(); if (!sheet) return;
    var c = cfg(), rec = recommend(d), side = sheet.querySelector(".gm-side"), list = sheet.querySelector(".gm-list");
    var gpuTxt = d.gpu.ok ? "WebGPU graphics chip" : "Processor (WASM" + (d.threads > 1 ? ", " + d.threads + " threads" : ", 1 thread") + ")";
    var used = usedBytes(), free = est && est.quota ? Math.max(0, est.quota - (est.usage || 0)) : -1;
    var sideH =
      '<div class="gm-card gm-dev"><span class="gm-ic">' + (IC[d.form] || IC.computer) + '</span><div><b>This ' + (d.form === "computer" ? "computer" : d.form) + (d.foldable ? " (foldable)" : "") + "</b><small>" + (d.ramGuessed ? "About " : "") + d.ramGb + " GB memory \u00b7 runs on: " + esc(gpuTxt) + (d.webview && !d.coi ? " \u00b7 in " + esc(d.appName) + " the engine uses one thread, so answers come more slowly" : "") + "</small></div></div>" +
      '<div class="gm-seg" role="radiogroup" aria-label="AI for the Study Assistant chat">' +
        '<button type="button" role="radio" aria-checked="' + (c.mode === "cloud") + '" class="' + (c.mode === "cloud" ? "on" : "") + '" data-gm="mode-cloud">' + IC.cloud + "<span>Cloud</span></button>" +
        '<button type="button" role="radio" aria-checked="' + (c.mode === "gemma") + '" class="' + (c.mode === "gemma" ? "on" : "") + '" data-gm="mode-gemma" title="On-device AI in this browser">' + IC.chip + "<span>On-device</span></button>" +
        (NL() ? '<button type="button" role="radio" aria-checked="' + (c.mode === "phone") + '" class="' + (c.mode === "phone" ? "on" : "") + '" data-gm="mode-phone" title="Phone AI: the Bibley app\'s own engine">' + IC.phone + "<span>Phone</span></button>" : "") + "</div>" +
      (NL() ? '<div class="gm-phone"><p class="gm-note">Phone runs Bibley\'s biggest models with the Bibley app\'s own engine, right on this phone.</p><button type="button" class="gm-btn gm-btn-phone" data-gm="phone-manage">' + IC.phone + '<span>Phone AI models</span><span class="gm-chev" aria-hidden="true">\u203a</span></button></div>' : "") +
      '<p class="gm-note">' + (c.mode === "gemma" ? (hasModel(c.model) ? "The Study Assistant chat answers with " + esc(curName()) + " on this device, online or offline." : "Download a model below, then the chat answers on this device.") : "Cloud answers by default. Switch to On-device to keep every question on this device.") + "</p>" +
      (eng ? '<p class="gm-note">' + IC.check + " " + esc(byId(eng.id).displayName) + " is loaded (" + (eng.gpu ? "graphics chip" : eng.threads + " thread" + (eng.threads > 1 ? "s" : "")) + ').</p>' : "");
    if (side._h !== sideH) { side.innerHTML = side._h = sideH; }
    var more = sheet.querySelector(".gm-more"), moreH =
      '<div class="gm-card gm-store"><span class="gm-ic">' + IC.disk + '</span><div><b>Storage</b><small>Models use ' + fmtBytes(used) + (free >= 0 ? " \u00b7 " + fmtBytes(free) + " free for Bibley" : "") + "</small></div></div>" +
      '<div class="gm-gl">Engine</div><div class="gm-seg gm-seg-sm" role="radiogroup" aria-label="Engine">' +
        '<button type="button" role="radio" aria-checked="' + (c.engine === "auto") + '" class="' + (c.engine === "auto" ? "on" : "") + '" data-gm="eng-auto"><span>Auto</span></button>' +
        '<button type="button" role="radio" aria-checked="' + (c.engine === "cpu") + '" class="' + (c.engine === "cpu" ? "on" : "") + '" data-gm="eng-cpu"><span>Processor only</span></button></div>' +
      '<p class="gm-note">Auto uses the graphics chip (WebGPU) when this device has one, and the processor otherwise. Phones without WebGPU still work, more slowly.</p>' +
      '<div class="gm-terms">' + IC.shield + '<p>' + esc(TERMS_NOTICE) + '. By downloading you agree to the <a href="' + TERMS_URL + '" target="_blank" rel="noopener">Gemma Terms of Use</a> and <a href="' + PUP_URL + '" target="_blank" rel="noopener">Prohibited Use Policy</a>. Models are Google\u2019s Gemma, condensed (4-bit GGUF) and run by llama.cpp in your browser. Gemma can be wrong: check what it says against the Bible.</p></div>';
    if (more._h !== moreH) more.innerHTML = more._h = moreH;
    var showMI = CATALOG.some(function (m) { return m.group === "mobiinfer" && shown(m, d); });
    if (list.getAttribute("data-mi") !== String(showMI)) {
      list.setAttribute("data-mi", String(showMI));
      list.innerHTML = '<div class="gm-gl">Gemma presets</div><div class="gm-grp" data-grp="gemma"></div>' +
        (showMI ? '<div class="gm-gl gm-gl-mi">MobiInfer models</div><p class="gm-note gm-mi-note">From MobiInfer\u2019s own model list: the two that run in a browser. Computer recommended.</p><div class="gm-grp" data-grp="mobiinfer"></div>'
          : miOn() ? '<p class="gm-note gm-mi-note">Two larger models from MobiInfer\u2019s list (Qwen3-VL-4B, Qwen3.5-9B) are offered on computers.</p>' : "");
    }
    CATALOG.forEach(function (m) {
      if (!shown(m, d)) return;
      var grp = list.querySelector('.gm-grp[data-grp="' + (m.group || "gemma") + '"]') || list;
      var s = state(m.id), x = scanned && scanned[m.id], pf = preflight(m, x ? x.bytes : 0, est), f = fit(m, d, pf);
      var pc = s.total ? Math.min(100, Math.floor((s.loaded || 0) / s.total * 100)) : 0, busy = s.state === "downloading" || s.state === "verifying";
      var inUse = c.mode === "gemma" && c.model === m.id && s.state === "ready";
      var status = s.state === "ready" ? IC.check + " Downloaded \u00b7 SHA-256 verified \u00b7 works offline"
        : s.state === "downloading" ? "Downloading\u2026 " + fmtBytes(s.loaded) + " of " + fmtBytes(s.total) + " (" + pc + "%)" + (s.bps ? " \u00b7 " + fmtBytes(s.bps) + "/s" : "")
        : s.state === "verifying" ? "Checking SHA-256\u2026 " + esc(String(s.file || "").replace(/^model\./, ""))
        : s.state === "paused" ? "Paused at " + fmtBytes(s.loaded) + " of " + fmtBytes(s.total) + " (" + pc + "%)"
        : s.state === "error" ? "Stopped: " + esc(String(s.error || "").slice(0, 140))
        : "Not downloaded";
      var btns = s.state === "ready" ? (inUse ? '<span class="gm-inuse">' + IC.check + "In use</span>" : '<button type="button" class="fx-btn small primary" data-gm="use" data-id="' + m.id + '">Use</button>') + '<button type="button" class="fx-btn small gm-quiet" data-gm="del" data-id="' + m.id + '" aria-label="Delete ' + esc(m.displayName) + '">' + IC.trash + "Delete</button>"
        : busy ? '<button type="button" class="fx-btn small" data-gm="pause" data-id="' + m.id + '"' + (s.state === "verifying" ? " disabled" : "") + ">" + IC.pause + 'Pause</button><button type="button" class="fx-btn small gm-quiet" data-gm="cancel" data-id="' + m.id + '">' + IC.x + "Cancel</button>"
        : s.state === "paused" || (s.state === "error" && x && x.bytes) ? '<button type="button" class="fx-btn small primary" data-gm="dl" data-id="' + m.id + '">' + IC.play + 'Resume</button><button type="button" class="fx-btn small gm-quiet" data-gm="cancel" data-id="' + m.id + '">' + IC.x + "Cancel</button>"
        : '<button type="button" class="fx-btn small' + (f.key !== "big" && m.id === rec ? " primary" : "") + '" data-gm="dl" data-id="' + m.id + '">' + IC.dl + "Download \u00b7 " + fmtBytes(m.totalBytes) + "</button>";
      var key = [s.state, f.key, inUse, m.id === rec, s.state === "error" ? s.error : "", x && x.bytes ? 1 : 0].join("|");
      var card = grp.querySelector('.gm-model[data-id="' + m.id + '"]');
      if (card && card.getAttribute("data-k") === key) {   // same buttons: only the status line and bar move, so focus stays put
        var stE = card.querySelector(".gm-st"), bar = card.querySelector(".gm-prog");
        if (stE && stE.innerHTML !== status) stE.innerHTML = status;
        if (bar) { bar.firstChild.style.width = pc + "%"; bar.setAttribute("aria-valuenow", pc); }
        return;
      }
      var had = card && card.contains(document.activeElement) ? document.activeElement.getAttribute("data-gm") : null;
      var html = '<div class="gm-model gm-' + f.key + (inUse ? " gm-on" : "") + '" role="listitem" data-id="' + m.id + '" data-k="' + esc(key) + '">' +
        '<div class="gm-mh"><span class="gm-tier">' + esc(m.tier) + '</span><span class="gm-name">' + esc(m.displayName) + "</span>" + (m.id === rec ? '<em class="gm-rec">Recommended</em>' : m.group === "mobiinfer" ? '<em class="gm-pc">Computer recommended</em>' : "") + '<span class="gm-badge gm-b-' + f.key + '"' + (f.why ? ' title="' + esc(f.why) + '"' : "") + ">" + esc(f.text) + "</span></div>" +
        '<div class="gm-meta">' + fmtBytes(m.totalBytes) + " \u00b7 " + esc(m.speed) + " \u00b7 " + esc(m.quality) + "</div>" +
        '<p class="gm-desc">' + esc(m.desc) + (f.why ? ' <span class="gm-why">' + esc(f.why) + ".</span>" : "") + "</p>" +
        '<div class="gm-st" aria-live="polite">' + status + "</div>" +
        (busy || s.state === "paused" ? '<div class="gm-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '"><i style="width:' + pc + '%"></i></div>' : "") +
        '<div class="gm-btns">' + btns + "</div>" +
        '<div class="gm-src">' + esc(m.params) + " parameters \u00b7 " + esc(m.quant) + " GGUF, " + m.files.length + (m.files.length > 1 ? " files" : " file") + " \u00b7 from " + esc(m.upstream) + (m.sources ? " \u00b7 ModelScope or Hugging Face" : "") + "</div></div>";
      if (card) card.outerHTML = html; else grp.insertAdjacentHTML("beforeend", html);
      if (had) { var nc = list.querySelector('.gm-model[data-id="' + m.id + '"]'), btn = nc && (nc.querySelector('[data-gm="' + had + '"]') || nc.querySelector("button")); if (btn) btn.focus(); }
    });
  }
  async function onSheetClick(e) {
    var b = e.target.closest && e.target.closest("[data-gm]"); if (!b || !sheet) return;
    var a = b.getAttribute("data-gm"), id = b.getAttribute("data-id");
    if (a === "close") { closeManager(); return; }
    if (a === "phone-manage") { openPhone(); return; }
    if (a === "mode-phone") { setMode("phone"); toastSafe("Phone AI is on for the chat"); if (!phoneReady().length) openPhone(); return; }
    if (a === "mode-cloud" || a === "mode-gemma") { setMode(a === "mode-gemma" ? "gemma" : "cloud"); toastSafe(a === "mode-gemma" ? "On-device AI is on for the chat" : "Cloud AI is on for the chat"); return; }
    if (a === "eng-auto" || a === "eng-cpu") { setCfg({ engine: a.slice(4) }); if (eng) unload(); return; }
    if (a === "dl") { var m = byId(id), d = await device(), f = fit(m, d, null);
      if (f.key === "big" && !(await confirmBox(m.displayName + " may be too big for this device. " + f.why + ". Download anyway?", "Download anyway"))) return;
      try { await download(id); } catch (err) { toastSafe(String(err && err.message || err), 5000); st[id] = Object.assign(st[id] || {}, { state: "error", error: String(err && err.message || err) }); emit(); } return; }
    if (a === "pause") { pause(id); return; }
    if (a === "cancel") { if (await confirmBox("Stop downloading " + byId(id).displayName + " and remove the part already saved?", "Cancel download")) cancel(id); return; }
    if (a === "del") { if (await confirmBox("Remove " + byId(id).displayName + " (" + fmtBytes(byId(id).totalBytes) + ") from this device? You can download it again any time.", "Delete")) { await remove(id); toastSafe(byId(id).displayName + " removed"); } return; }
    if (a === "use") { setCfg({ model: id, mode: "gemma" }); if (eng && eng.id !== id) unload(); toastSafe(byId(id).displayName + " is on for the chat"); return; }
  }
  async function confirmBox(msg, ok) {
    try { if (window.BibleyDialog && window.BibleyDialog.confirm) return await window.BibleyDialog.confirm(msg, { title: "Offline AI", okLabel: ok, danger: /delete|cancel/i.test(ok) }); } catch (e) {}
    try { if (typeof window.bConfirm === "function") return await window.bConfirm(msg, { title: "Offline AI", okLabel: ok }); } catch (e) {}
    return window.confirm(msg);
  }

  // ---- AI panel: Cloud AI / On-device (Gemma) / Phone switch, in the engine pill's menu (2026-12-30, Oliver: the strip
  // above the chat box moved into the pill's ▾ menu so the bottom shows only the input and Send) ----
  function modeAction(a) {
    if (a === "manage") { openManager(); return; }
    setMode(a); if (a === "gemma" && !hasModel()) openManager(recommendSync()); if (a === "phone" && !phoneReady().length) openPhone();
  }
  function mountPanel() { paintBar(); on(paintBar); scan(); }
  function recommendSync() { return CATALOG[1].id; }
  function barHtml() {
    var c = cfg(), ph = c.mode === "phone", g = c.mode === "gemma", ready = hasModel(c.model) || anyModel().length > 0;
    // short single-line labels (2026-12-31, Oliver: the strip overflowed the menu and "On-device (Gemma)" truncated)
    var gTitle = "On-device AI in this browser" + (g && ready ? " \u00b7 " + ((byId(cfg().model) || byId(anyModel()[0]) || {}).displayName || "") : "");
    return '<div class="gm-seg gm-seg-bar" role="radiogroup" aria-label="Chat AI"><button type="button" role="radio" aria-checked="' + !(g || ph) + '" class="' + (g || ph ? "" : "on") + '" data-gmb="cloud" title="Cloud AI">' + IC.cloud + '<span>Cloud</span></button><button type="button" role="radio" aria-checked="' + g + '" class="' + (g ? "on" : "") + '" data-gmb="gemma" title="' + esc(gTitle) + '">' + IC.chip + "<span>On-device</span></button>" + (NL() ? '<button type="button" role="radio" aria-checked="' + ph + '" class="' + (ph ? "on" : "") + '" data-gmb="phone" title="Phone AI: the Bibley app\'s own engine">' + IC.phone + "<span>Phone</span></button>" : "") + '</div><button type="button" class="gm-manage" data-gmb="manage" aria-label="Offline AI models" title="Offline AI models">' + IC.dl + "</button>";
  }
  // the switch lives in #gmModeBar inside the pill menu (#laiMenu) while that menu is open
  function paintBar() {
    var bar = document.getElementById("gmModeBar"); if (!bar) return;
    bar.innerHTML = barHtml();
  }
  function menuBar(menu) {
    if (!menu || menu.querySelector("#gmModeBar")) return;
    var sec = document.createElement("div"); sec.className = "u-bdt-0 u-mt-0 lai-sec gm-menu-sec"; sec.setAttribute("role", "presentation");
    sec.innerHTML = "Chat AI<small>Who answers in the Study Assistant chat</small>";
    var bar = document.createElement("div"); bar.id = "gmModeBar"; bar.className = "gm-bar gm-bar-menu";
    menu.insertBefore(bar, menu.firstChild); menu.insertBefore(sec, bar);
    var first = sec.nextSibling && sec.nextSibling.nextSibling; if (first && first.classList) { first.classList.remove("u-bdt-0"); first.classList.remove("u-mt-0"); }
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("[data-gmb]"); if (!b) return; e.stopPropagation();
      var a = b.getAttribute("data-gmb");
      if (a === "manage" || a === "phone" || a === "gemma") { try { if (window.BibleyLocalAI && window.BibleyLocalAI.closeSwitcher) window.BibleyLocalAI.closeSwitcher(); } catch (x) {} }
      modeAction(a);
    });
    paintBar();
  }
  var pillGuard = false;
  function paintPill() {
    if (pillGuard) return;
    var p = document.getElementById("aiEnginePill"), bd = document.querySelector(".ai-head .model-badge");
    if (!isOn()) { if (p && p.dataset.gm) { delete p.dataset.gm; if (window.BibleyLocalAI && window.BibleyLocalAI.setConfig) { try { window.BibleyLocalAI.setConfig({}); } catch (e) {} } } return; }
    pillGuard = true;
    var t = curName() + " \u00b7 on device";
    if (p && p.textContent !== t + " \u25be") { p.textContent = t + " \u25be"; p.dataset.gm = "1"; p.title = curName() + " answers on this device"; }
    if (p && !p.classList.contains("local")) p.classList.add("local");
    if (bd && bd.textContent !== curName() + " \u2014 on this device, private") bd.textContent = curName() + " \u2014 on this device, private";
    pillGuard = false;
  }
  function watchPill() {
    var p = document.getElementById("aiEnginePill"); if (!p) return;
    new MutationObserver(function () { if (isOn()) paintPill(); }).observe(p, { childList: true, characterData: true, subtree: true });
  }

  // ---- Settings > AI Engine: Offline AI (Gemma) group ----
  function mountSettings(el) {
    if (!el || el.querySelector(".gm-set")) return;
    var c = cfg(), ready = anyModel();
    var box = document.createElement("div"); box.className = "gm-set"; box.setAttribute("data-anchor", "gemma");
    box.innerHTML = '<div class="bs-gl">Offline AI \u00b7 Gemma</div><button type="button" class="bs-row gm-setrow" data-gms="open"><span class="bs-ic">' + IC.chip + '</span><span class="bs-t">Model Manager<small>' +
      (ready.length ? esc(ready.map(function (id) { return byId(id).displayName; }).join(", ")) + " on this device" : "Download Google Gemma to answer on this device, offline") + " \u00b7 " + (c.mode === "gemma" ? "On-device chat is on" : "Cloud AI chat is on") + '</small></span><span class="bs-chev" aria-hidden="true">\u203a</span></button>';
    el.insertBefore(box, el.firstChild);
    box.addEventListener("click", function (e) { if (e.target.closest("[data-gms]")) openManager(); });
    scan().then(function () { var s = box.querySelector("small"); var r = anyModel(); if (s && r.length) s.textContent = r.map(function (id) { return byId(id).displayName; }).join(", ") + " on this device \u00b7 " + (cfg().mode === "gemma" ? "On-device chat is on" : "Cloud AI chat is on"); });
  }

  function init() { mountPanel(); watchPill(); paintPill(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else setTimeout(init, 0);

  window.BibleyGemma = {
    CATALOG: CATALOG, TERMS_URL: TERMS_URL, TERMS_NOTICE: TERMS_NOTICE, menuBar: menuBar, modeAction: modeAction, config: cfg, setConfig: setCfg, isOn: isOn, setMode: setMode, open: openManager, close: closeManager,
    device: device, recommend: recommend, fit: fit, preflight: preflight, scan: scan, state: state, hasModel: function (id) { return cfg().mode === "phone" ? true : hasModel(id); }, phone: { available: function () { return !!NL(); }, models: phoneModels, ready: phoneReady, open: openPhone }, models: anyModel, download: download, pause: pause, cancel: cancel, remove: remove,
    load: loadEngine, unload: unload, ask: ask, stop: stop, on: on, name: curName, blocksMemory: blocksMemory, markPrivate: markPrivate, mountSettings: mountSettings, mountPanel: mountPanel,
    loaded: function () { return eng ? { id: eng.id, gpu: eng.gpu, threads: eng.threads, multi: eng.multi, template: eng.template } : null; },
    _test: { gemmaPrompt: gemmaPrompt, buildMessages: buildMessages, parseSums: parseSums, fmtBytes: fmtBytes, ramTier: ramTier, worker: function () { return worker(); }, call: call }
  };
})();
