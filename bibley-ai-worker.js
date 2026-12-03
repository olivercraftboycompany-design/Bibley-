/* bibley-ai-worker.js - Bibley 8.8 (2026-12-02): runs Bibley 3.0's language model off the main thread, so the app stays
   scrollable and tappable while it downloads, loads and writes. Module worker, started by bibley-local-ai.js.
   Backends: "llamacpp" (v8.8, the default: llama.cpp compiled to WebAssembly through wllama, SIMD, multi-threaded when the page is
   cross-origin isolated, GGUF model kept in the browser's private file system (OPFS) so it downloads once), WebGPU through WebLLM
   (CreateMLCEngine works inside a dedicated worker) or CPU / WASM through Transformers.js.
   wllama starts its own inner worker (plus its thread pool) from here, so nothing of it ever runs on the page's thread.
   Same model files and Cache Storage as before for WebLLM / Transformers.js (webllm/*, transformers-cache).
   Messages in:  { t: "load", id, backend, gpuId, cpu, rev, dtype, webllmUrl, tjsUrl, gguf, wllamaUrl, wllamaWasm, nCtx, nBatch, threads }
                 { t: "gen", id, msgs, max, thinking, eos }   { t: "abort" }   { t: "unload", id }
   Messages out: { t: "prog", id, percent, stage, text }  { t: "ready", id, modelId }  { t: "delta", id, text }
                 { t: "done", id, aborted }  { t: "err", id, error }  { t: "unloaded", id } */
let W = null, eng = null, T = null, tok = null, model = null, stopper = null, backend = "", aborted = false, extra = {};
let WL = null, wl = null, ac = null, nCtx = 2048;   // v8.8 llama.cpp (wllama)
const post = m => self.postMessage(m);
const quiet = { debug() {}, log() {}, info() {}, warn: (...a) => console.warn("[Bibley AI]", ...a), error: (...a) => console.error("[Bibley AI]", ...a) };

// v8.8: llama.cpp in WebAssembly. Threads only when the page is cross-origin isolated (SharedArrayBuffer); otherwise wllama's
// single-thread build runs. Phone tuning comes from the page: n_ctx 2048, n_batch 256-512, threads = max(1, min(4, cores - 2)).
async function loadLlama(m) {
  post({ t: "prog", id: m.id, percent: 0, stage: "engine", text: "Loading the CPU engine..." });
  WL = WL || await import(m.wllamaUrl);
  const mt = !!self.crossOriginIsolated && typeof SharedArrayBuffer === "function";
  nCtx = m.nCtx || 2048;
  wl = new WL.Wllama({ default: m.wllamaWasm }, { logger: quiet, suppressNativeLog: true, allowOffline: true });
  let lastPost = 0;
  try {
    await wl.loadModelFromUrl(m.gguf, { n_ctx: nCtx, n_batch: m.nBatch || 512, n_threads: mt ? Math.max(1, m.threads || 1) : 1, n_gpu_layers: 0, allowOffline: true,
      progressCallback: ({ loaded, total }) => {
        // already saved on this device: wllama reports the whole size at once, so say "loading", not "downloading"
        if (!lastPost && total && loaded >= total) { lastPost = 1; post({ t: "prog", id: m.id, percent: 99, stage: "load", text: "Loading from this device..." }); return; }
        const now = Date.now(); if (!total || (now - lastPost < 150 && loaded < total)) return; lastPost = now;
        post({ t: "prog", id: m.id, percent: Math.min(99, Math.round(loaded / total * 100)), stage: "download", text: Math.round(loaded / 1048576) + " of " + Math.round(total / 1048576) + " MB" });
      } });
  } catch (e) { try { await wl.exit(); } catch (x) {} wl = null; throw e; }
  const th = (() => { try { return wl.getNumThreads(); } catch (e) { return mt ? m.threads : 1; } })(), multi = (() => { try { return wl.isMultithread(); } catch (e) { return false; } })();
  post({ t: "ready", id: m.id, modelId: "llamacpp:" + String(m.gguf).split("/").pop() + " (" + (multi ? th + " threads" : "1 thread") + ")", threads: th, multithread: multi, isolated: !!self.crossOriginIsolated });
}
// Keep the prompt inside n_ctx with room for the answer: drop the oldest conversation turns first, then shorten the longest message.
async function fitPrompt(msgs, max) {
  const room = nCtx - max - 32, count = async a => { let n = 0; for (const x of a) n += (await wl.tokenize(String(x.content || ""))).length + 6; return n; };
  let a = msgs.map(x => ({ role: x.role, content: String(x.content || "") })), n = await count(a);
  while (n > room && a.length > 2) { const i = a.findIndex((x, k) => k > 0 && k < a.length - 1); if (i < 0) break; a.splice(i, 1); n = await count(a); }
  while (n > room) { let k = 0; a.forEach((x, i) => { if (x.content.length > a[k].content.length) k = i; }); const c = a[k].content; if (c.length < 200) break; a[k].content = c.slice(0, Math.floor(c.length * Math.max(0.3, room / n * 0.95))); n = await count(a); }
  return a;
}

async function load(m) {
  backend = m.backend;
  if (m.backend === "llamacpp") return loadLlama(m);
  if (m.backend === "webgpu") {
    post({ t: "prog", id: m.id, percent: 0, stage: "engine", text: "Loading the GPU engine..." });
    W = W || await import(m.webllmUrl);
    eng = await W.CreateMLCEngine(m.gpuId, { initProgressCallback: r => post({ t: "prog", id: m.id, percent: Math.round((r.progress || 0) * 100),
      stage: /fetch|download|loading model from cache/i.test(r.text || "") ? "download" : "load", text: r.text || "" }) });
    post({ t: "ready", id: m.id, modelId: m.gpuId });
    return;
  }
  post({ t: "prog", id: m.id, percent: 0, stage: "engine", text: "Loading the CPU engine..." });
  T = T || await import(m.tjsUrl);
  T.env.allowLocalModels = false; T.env.useBrowserCache = true;
  const files = {}, rev = m.rev ? { revision: m.rev } : {};
  let lastPost = 0;
  const cb = x => {
    if (!x || !x.file) return;
    if (x.status === "progress" || x.status === "done") { const f = files[x.file] || (files[x.file] = { l: 0, t: 0 }); if (x.total) f.t = x.total; f.l = x.status === "done" ? f.t : (x.loaded || 0); }
    let l = 0, t = 0; for (const k in files) { l += files[k].l; t += files[k].t; }
    const now = Date.now(); if (!t || (now - lastPost < 150 && x.status !== "done")) return; lastPost = now;
    post({ t: "prog", id: m.id, percent: Math.min(99, Math.round(l / t * 100)), stage: "download", text: Math.round(l / 1048576) + " of " + Math.round(t / 1048576) + " MB" });
  };
  tok = await T.AutoTokenizer.from_pretrained(m.cpu, Object.assign({ progress_callback: cb }, rev));
  model = await T.AutoModelForCausalLM.from_pretrained(m.cpu, Object.assign({ dtype: m.dtype, device: "wasm", progress_callback: cb }, rev));
  extra = {};
  const names = (model.sessions && model.sessions.model && model.sessions.model.inputNames) || [];
  if (names.indexOf("num_logits_to_keep") >= 0 && typeof BigInt64Array !== "undefined") { if (model.forward_params && model.forward_params.indexOf("num_logits_to_keep") < 0) model.forward_params.push("num_logits_to_keep"); extra.num_logits_to_keep = new T.Tensor("int64", new BigInt64Array([BigInt(1)]), []); }
  if (m.eos) extra.eos_token_id = m.eos;
  post({ t: "ready", id: m.id, modelId: m.cpu + (m.rev ? "@" + m.rev.slice(0, 7) : "") + " (" + m.dtype + ")" });
}

async function gen(m) {
  aborted = false; let timings = null;
  // Tokens go out in small batches (every ~60 ms) so the page isn't flooded with messages.
  let buf = "", last = 0;
  const flush = force => { const now = Date.now(); if (buf && (force || now - last >= 60)) { post({ t: "delta", id: m.id, text: buf }); buf = ""; last = now; } };
  const push = d => { if (d) { buf += d; flush(false); } };
  if (backend === "llamacpp" && wl) {
    ac = new AbortController();
    try {
      const msgs = await fitPrompt(m.msgs, m.max);
      if (aborted) throw Object.assign(new Error("aborted"), { name: "AbortError" });
      const it = await wl.createChatCompletion({ messages: msgs, stream: true, max_tokens: m.max, temperature: 0.1, top_k: 40, top_p: 0.9, penalty_repeat: 1.1,
        abortSignal: ac.signal, chat_template_kwargs: m.thinking ? { enable_thinking: false } : undefined });
      for await (const ch of it) { if (ch.timings) timings = ch.timings; if (aborted) break; push(ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content); }
    } catch (e) { if (!aborted && !(e && (e.name === "AbortError" || e.name === "WllamaAbortError"))) throw e; aborted = true; }
    ac = null;
  } else if (backend === "webgpu" && eng) {
    const req = { messages: m.msgs, stream: true, temperature: 0.1, max_tokens: m.max }; if (m.thinking) req.extra_body = { enable_thinking: false };
    const s = await eng.chat.completions.create(req);
    for await (const ch of s) { if (aborted) { try { eng.interruptGenerate(); } catch (e) {} break; } push(ch.choices && ch.choices[0] && ch.choices[0].delta && ch.choices[0].delta.content); }
  } else if (model) {
    const o = { add_generation_prompt: true, return_dict: true }; if (m.thinking) o.enable_thinking = false;
    const inp = tok.apply_chat_template(m.msgs, o);
    const streamer = new T.TextStreamer(tok, { skip_prompt: true, skip_special_tokens: true, callback_function: t => push(t) });
    stopper = T.InterruptableStoppingCriteria ? new T.InterruptableStoppingCriteria() : null;
    const args = Object.assign({}, inp, extra, { max_new_tokens: m.max, do_sample: false, repetition_penalty: 1.1, streamer });
    if (stopper) args.stopping_criteria = stopper;
    await model.generate(args);
    stopper = null;
  } else throw new Error("not-loaded");
  flush(true);
  post({ t: "done", id: m.id, aborted, timings: timings ? { prompt_n: timings.prompt_n, prompt_ms: Math.round(timings.prompt_ms), predicted_n: timings.predicted_n, predicted_ms: Math.round(timings.predicted_ms) } : null });
}

async function unload() {
  try { if (wl) await wl.exit(); } catch (e) {}
  wl = null;
  try { if (eng) await eng.unload(); } catch (e) {}
  try { if (model && model.dispose) await model.dispose(); } catch (e) {}
  eng = null; model = null; tok = null;
}

self.onmessage = async ev => {
  const m = ev.data || {};
  if (m.t === "abort") { aborted = true; try { if (ac) ac.abort(); } catch (e) {} try { if (stopper) stopper.interrupt(); } catch (e) {} try { if (eng && backend === "webgpu") eng.interruptGenerate(); } catch (e) {} return; }
  try {
    if (m.t === "load") await load(m);
    else if (m.t === "gen") await gen(m);
    else if (m.t === "unload") { await unload(); post({ t: "unloaded", id: m.id }); }
  } catch (e) { post({ t: "err", id: m.id, error: String(e && e.message || e) }); }
};
post({ t: "hello" });
