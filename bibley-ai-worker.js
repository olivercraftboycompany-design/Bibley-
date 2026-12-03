/* bibley-ai-worker.js - Bibley 8.7.1 (2026-12-02): runs Bibley 3.0's language model off the main thread, so the app stays
   scrollable and tappable while it downloads, loads and writes. Module worker, started by bibley-local-ai.js.
   Backends: WebGPU through WebLLM (CreateMLCEngine works inside a dedicated worker) or CPU / WASM through Transformers.js.
   Same model files and Cache Storage as before (webllm/*, transformers-cache), so nothing is downloaded again.
   Messages in:  { t: "load", id, backend, gpuId, cpu, rev, dtype, webllmUrl, tjsUrl }
                 { t: "gen", id, msgs, max, thinking, eos }   { t: "abort" }   { t: "unload", id }
   Messages out: { t: "prog", id, percent, stage, text }  { t: "ready", id, modelId }  { t: "delta", id, text }
                 { t: "done", id, aborted }  { t: "err", id, error }  { t: "unloaded", id } */
let W = null, eng = null, T = null, tok = null, model = null, stopper = null, backend = "", aborted = false, extra = {};
const post = m => self.postMessage(m);

async function load(m) {
  backend = m.backend;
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
  aborted = false;
  // Tokens go out in small batches (every ~60 ms) so the page isn't flooded with messages.
  let buf = "", last = 0;
  const flush = force => { const now = Date.now(); if (buf && (force || now - last >= 60)) { post({ t: "delta", id: m.id, text: buf }); buf = ""; last = now; } };
  const push = d => { if (d) { buf += d; flush(false); } };
  if (backend === "webgpu" && eng) {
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
  post({ t: "done", id: m.id, aborted });
}

async function unload() {
  try { if (eng) await eng.unload(); } catch (e) {}
  try { if (model && model.dispose) await model.dispose(); } catch (e) {}
  eng = null; model = null; tok = null;
}

self.onmessage = async ev => {
  const m = ev.data || {};
  if (m.t === "abort") { aborted = true; try { if (stopper) stopper.interrupt(); } catch (e) {} try { if (eng && backend === "webgpu") eng.interruptGenerate(); } catch (e) {} return; }
  try {
    if (m.t === "load") await load(m);
    else if (m.t === "gen") await gen(m);
    else if (m.t === "unload") { await unload(); post({ t: "unloaded", id: m.id }); }
  } catch (e) { post({ t: "err", id: m.id, error: String(e && e.message || e) }); }
};
post({ t: "hello" });
