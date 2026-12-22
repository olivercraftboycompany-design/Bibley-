(() => {
  "use strict";
  const S = window.SpeechRecognition || window.webkitSpeechRecognition;
  const errorText = {
    "not-allowed": "Microphone access was blocked. Allow it in your site settings, then try again.",
    "service-not-allowed": "This browser's speech service is unavailable. Try the mic on your keyboard.",
    "audio-capture": "Couldn't get audio from the microphone. Check your input device, then try again.",
    "no-speech": "No speech was detected. Try again a little closer to the microphone.",
    "network": "The browser's speech service couldn't connect. Try again or use the mic on your keyboard.",
    "language-not-supported": "This browser doesn't support your device's speech language. Try the mic on your keyboard."
  };
  function trackInputSupported() {
    // Older engines ignore an audio-track argument and open a second mic stream.
    if (!navigator.mediaDevices?.getUserMedia || /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.userAgentData?.mobile || navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) return false;
    const c = /Chrom(?:e|ium)\/(\d+)/.exec(navigator.userAgent), f = /Firefox\/(\d+)/.exec(navigator.userAgent);
    return !!(c && +c[1] >= 135 || f && +f[1] >= 160);
  }
  function combine(a, b) {
    return a + (a && b && !/\s$/.test(a) && !/^[,.;:!?)]/.test(b) ? " " : "") + b;
  }
  function mount(panel, draft, options) {
    const $ = s => panel.querySelector(s), mic = $("[data-mic]"), add = $("[data-add]"), discard = $("[data-discard]"),
      edit = $("textarea"), status = $("[role=status]"), live = $("[data-partial]"),
      level = $("meter"), privacy = $("[data-privacy]");
    const supported = !!S && window.isSecureContext, language = navigator.language || "en-US";
    let disposed = false, active = null, local = false, useHints = true;
    edit.value = draft.text || "";
    const say = t => { status.textContent = t; };
    function controls() {
      mic.disabled = !supported || !!active?.stopping;
      mic.textContent = active ? "Stop mic" : "Start mic";
      add.disabled = !!active || !edit.value.trim();
      edit.readOnly = !!active;
    }
    function release(s) {
      clearTimeout(s.timer); cancelAnimationFrame(s.frame);
      s.stream?.getTracks().forEach(t => t.stop());
      s.audio?.close().catch(() => {});
      try { s.vc?.stop(); } catch {}
      if (s.rec) s.rec.onstart = s.rec.onspeechstart = s.rec.onresult = s.rec.onerror = s.rec.onend = null;
      level.hidden = true; level.value = 0; live.textContent = "";
    }
    function finish(s, message, abort) {
      if (active !== s) return;
      active = null;
      release(s);
      if (abort) try { s.rec?.abort(); } catch {}
      say(message); controls();
    }
    function stop() {
      const s = active;
      if (!s || s.stopping) return;
      if (!s.rec) { finish(s, "Microphone canceled.", true); return; }
      s.stopping = true; say("Finishing the current phrase…"); controls();
      clearTimeout(s.timer);
      s.timer = setTimeout(() => finish(s, "Listening stopped. Check the transcript before adding it.", true), 2500);
      try { s.rec.stop(); } catch { finish(s, "Listening stopped.", true); }
    }
    function showLevel(s, stream) {
      if (!window.AudioContext) return;
      try {
        const a = s.audio = new AudioContext(), src = a.createMediaStreamSource(stream), meter = a.createAnalyser();
        src.connect(meter); meter.fftSize = 512;
        const samples = new Float32Array(meter.fftSize);
        level.hidden = false; a.resume().catch(() => {});
        function frame() {
          if (active !== s) return;
          meter.getFloatTimeDomainData(samples);
          let squares = 0; for (const x of samples) squares += x * x;
          const rms = Math.sqrt(squares / samples.length);
          level.value = Math.min(1, rms * 6);
          s.peak = Math.max(s.peak || 0, rms);
          s.frame = requestAnimationFrame(frame);
        }
        frame();
      } catch { level.hidden = true; }
    }
    async function start() {
      if (!supported || active || disposed) return;
      const s = active = { seen: new Set(), local };
      say("Waiting for the microphone…"); controls();
      s.timer = setTimeout(() => finish(s, "Couldn't start the microphone. Check site permission and try again.", true), 20000);
      let track;
      if (trackInputSupported()) {
        try {
          // Use the browser's real microphone processing, not post-hoc text correction.
          s.stream = await navigator.mediaDevices.getUserMedia({ audio: {
            channelCount: { ideal: 1 }, noiseSuppression: { ideal: true },
            autoGainControl: { ideal: true }, echoCancellation: { ideal: true }
          } });
          if (disposed || active !== s) { s.stream.getTracks().forEach(t => t.stop()); return; }
          track = s.stream.getAudioTracks()[0];
          if (!track || track.readyState !== "live") { finish(s, errorText["audio-capture"], true); return; }
          if (window.BibleyVoiceClean && window.BibleyVoiceClean.enabled()) {
            try { const vc = await window.BibleyVoiceClean.wrap(s.stream); if (active !== s) { vc.stop(); return; } if (vc.cleaned) { s.vc = vc; track = vc.stream.getAudioTracks()[0] || track; } } catch {}
          }
          showLevel(s, s.vc ? s.vc.stream : s.stream);
        } catch (e) {
          if (active !== s) return;
          finish(s, e?.name === "NotAllowedError" ? errorText["not-allowed"] : errorText["audio-capture"], true); return;
        }
      }
      try {
        const r = s.rec = new S();
        r.lang = language; r.continuous = true; r.interimResults = true;
        if (s.local && "processLocally" in r) r.processLocally = true;
        if (s.local && useHints && language.startsWith("en") && window.SpeechRecognitionPhrase && "phrases" in r) {
          try { r.phrases = options.phrases.map(t => new window.SpeechRecognitionPhrase(t, 2.0)); s.hints = r.phrases.length > 0; } catch {}
        }
        r.onstart = () => {
          if (active !== s || s.stopping) return;
          say("Listening… speak normally.");
          clearTimeout(s.timer); s.timer = setTimeout(stop, 120000);
        };
        r.onspeechstart = () => { if (active === s && !s.stopping) { s.heard = true; say("Voice detected. Keep speaking or tap Stop mic."); } };
        r.onresult = e => {
          if (active !== s) return;
          const interim = [];
          for (let i = Math.max(0, e.resultIndex || 0); i < e.results.length; i++) {
            const result = e.results[i], words = String(result[0]?.transcript || "").trim();
            if (!words) continue;
            if (result.isFinal && !s.seen.has(i)) { s.seen.add(i); s.transcribed = true; draft.text = edit.value = combine(edit.value, words); }
            else if (!result.isFinal) interim.push(words);
          }
          live.textContent = interim.join(" ");
        };
        r.onerror = e => {
          if (e.error === "phrases-not-supported" && s.hints) {
            useHints = false; finish(s, "This speech engine doesn't accept word hints. Tap Start mic again.", true); return;
          }
          finish(s, errorText[e.error] || "Listening stopped. Check the transcript or try again.", true);
        };
        r.onend = () => {
          const message = s.transcribed ? "Check the transcript, then add it to your note." : s.heard || s.peak > 0.03 ? "The mic picked up sound, but no words came through. Try a shorter phrase or use your keyboard's mic." : "No words were captured. Try again closer to the microphone.";
          finish(s, message, false);
        };
        if (track) r.start(track); else r.start();
      } catch { finish(s, "Couldn't start dictation. Try the microphone on your device keyboard.", true); }
    }
    mic.onclick = () => { if (active) stop(); else start(); };
    edit.oninput = () => { draft.text = edit.value; controls(); };
    add.onclick = () => { if (!active && edit.value.trim()) options.insert(edit.value.trim()); };
    discard.onclick = () => options.discard();
    const pause = () => { if (active) finish(active, "Microphone stopped when you left the page. Any completed words are still here.", true); };
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pause);
    if (!supported) { say("Browser dictation isn't available here. Use your device keyboard’s mic, type, or paste below."); privacy.hidden = true; }
    else {
      say("Tap Start mic when you're ready.");
      // Only use a local recognizer if the browser already has its language data.
      // Never prompt for a pack or download a model from this feature.
      if (S.available) Promise.resolve().then(() => S.available({ langs: [language], processLocally: true })).then(availability => {
        if (disposed || availability !== "available") return;
        local = true;
        if (!active) privacy.textContent = "Speech recognition is on this device.";
      }).catch(() => {});
    }
    controls();
    return () => {
      disposed = true;
      if (active) finish(active, "", true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pause);
    };
  }
  window.BibleyNotebookDictation = { mount };
})();
