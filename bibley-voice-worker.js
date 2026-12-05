/* bibley-voice-worker.js - Bibley 9.9.1 (2026-12-05): Bibley Voice, a natural human-sounding read-aloud voice.
   Kokoro-82M v1.0 (Apache-2.0, hexgrad) through kokoro-js 1.2.1 (Apache-2.0, vendored as kokoro.web.js), int8 ONNX on
   WebAssembly (~92 MB, downloaded once from Hugging Face and kept in the browser's "transformers-cache").
   Runs here, off the main thread, so reading never freezes the app. One job at a time, in order. */
import { KokoroTTS } from "./kokoro.web.js";
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
let tts = null, loading = null, chain = Promise.resolve(), cancelled = 0;
function load() {
  if (tts) return Promise.resolve(tts);
  if (!loading) {
    let last = -1;
    loading = KokoroTTS.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback: p => {
      if (p && p.status === "progress" && /\.onnx/.test(p.file || "")) { const pct = Math.floor(p.progress || 0); if (pct !== last) { last = pct; postMessage({ type: "progress", pct }); } }
    } }).then(t => { tts = t; postMessage({ type: "ready" }); return t; }, e => { loading = null; throw e; });
  }
  return loading;
}
self.onmessage = e => {
  const m = e.data || {};
  if (m.type === "load") { load().catch(err => postMessage({ type: "error", id: null, error: String(err && err.message || err) })); return; }
  if (m.type === "cancel") { cancelled = Math.max(cancelled, m.gen || 0); return; }
  if (m.type === "speak") {
    chain = chain.then(async () => {
      if ((m.gen || 0) <= cancelled) return postMessage({ type: "skipped", id: m.id });
      try {
        const t = await load();
        const a = await t.generate(m.text, { voice: m.voice || "af_heart", speed: m.speed || 1 });
        const out = new Float32Array(a.audio);
        postMessage({ type: "audio", id: m.id, sr: a.sampling_rate, audio: out }, [out.buffer]);
      } catch (err) { postMessage({ type: "error", id: m.id, error: String(err && err.message || err) }); }
    });
  }
};
