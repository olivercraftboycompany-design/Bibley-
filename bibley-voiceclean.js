(() => {
  "use strict";
  if (window.BibleyVoiceClean) return;
  const K = "bibley_voiceclean_v1";
  const DIR = "vendor/voiceclean/";
  let modP = null, lastError = null;
  const prefs = () => { try { return JSON.parse(localStorage.getItem(K) || "{}") || {}; } catch (e) { return {}; } };
  const enabled = () => prefs().on !== false;
  function setEnabled(on) {
    try { localStorage.setItem(K, JSON.stringify(Object.assign(prefs(), { on: !!on }))); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent("bibley:voiceclean", { detail: { on: !!on } })); } catch (e) {}
  }
  const supported = () => typeof WebAssembly !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
  function url(f) { try { return new URL(DIR + f, document.baseURI).href; } catch (e) { return DIR + f; } }
  function load() {
    if (!supported()) return Promise.reject(new Error("WebAssembly audio is not available here"));
    if (!modP) {
      modP = import(url("voiceclean.js")).then(async m => {
        await m.default({ module_or_path: url("voiceclean_bg.wasm") });
        if (typeof m.Cleaner !== "function") throw new Error("voiceclean has no Cleaner");
        return m;
      });
      modP.catch(e => { lastError = e; modP = null; });
    }
    return modP;
  }
  const raw = (stream, why) => ({ stream, cleaned: false, error: why || null, latency: 0, setBypass() {}, level: () => 0, stop() {} });

  async function wrap(stream, opts) {
    const o = opts || {};
    if (!stream || !stream.getAudioTracks || !stream.getAudioTracks().length) return raw(stream, "no audio");
    if (!o.force && !enabled()) return raw(stream, "off");
    let ctx = null;
    try {
      const m = await load();
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      if (ctx.state === "suspended") { try { await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 800))]); } catch (e) {} }
      if (ctx.state !== "running") throw new Error("Audio is paused by the browser");
      const cleaner = new m.Cleaner(ctx.sampleRate, o.strength || "normal", o.transients !== false, o.lookaheadMs == null ? null : o.lookaheadMs);
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(1024, 1, 1);
      const dst = ctx.createMediaStreamDestination();
      const mute = ctx.createGain(); mute.gain.value = 0;
      let failed = false, bypass = false, rmsIn = 0, rmsOut = 0;
      const rms = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
      proc.onaudioprocess = e => {
        const i = e.inputBuffer.getChannelData(0), out = e.outputBuffer.getChannelData(0);
        if (failed) out.set(i);
        else { try { cleaner.processInto(i, out); } catch (err) { failed = true; lastError = err; out.set(i); } }
        rmsIn = rms(i); rmsOut = rms(out);
      };
      src.connect(proc); proc.connect(dst); proc.connect(mute); mute.connect(ctx.destination);
      const ins = stream.getAudioTracks();
      const outTrack = dst.stream.getAudioTracks()[0];
      const sync = () => { if (outTrack) outTrack.enabled = ins.every(t => t.enabled); };
      let stopped = false;
      return {
        stream: dst.stream, cleaned: true, error: null, latency: cleaner.latency, sampleRate: ctx.sampleRate,
        setBypass(on) { bypass = !!on; try { cleaner.setBypass(bypass); } catch (e) {} },
        get bypassed() { return bypass; },
        get failed() { return failed; },
        level: which => which === "in" ? rmsIn : rmsOut,
        sync,
        stop() {
          if (stopped) return; stopped = true;
          try { proc.onaudioprocess = null; src.disconnect(); proc.disconnect(); mute.disconnect(); } catch (e) {}
          try { dst.stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          try { cleaner.free(); } catch (e) {}
          try { ctx.close(); } catch (e) {}
        }
      };
    } catch (e) {
      lastError = e;
      if (ctx) { try { ctx.close(); } catch (x) {} }
      return raw(stream, e && e.message || "voiceclean failed");
    }
  }
  window.BibleyVoiceClean = { enabled, setEnabled, supported, load, wrap, version: "0.1.0", lastError: () => lastError };
})();
