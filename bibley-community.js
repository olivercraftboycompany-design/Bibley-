/* Bibley Community — Editorial Flat Community, Shared Notes & UMC WebRTC Voice Calls
 * No profile pictures / avatars anywhere (text name + @handle only).
 * Integrates UMC WebRTC mesh voice calling architecture (calls.js / meet.js / db.js).
 */
(function () {
  "use strict";

  const STORE_KEY = "bibley_community_v1";
  const ACCOUNT_KEY = "bibley_account_v1";
  const VOICECLEAN_URL =
    "https://cdn.jsdelivr.net/gh/olivercraftboycompany-design/voiceclean@v0.1.0/pkg/voiceclean.js";
  const VOICECLEAN_STORE_KEY = "bibley_voiceclean_v1";
  function loadVoiceCleanPref() { try { const v = localStorage.getItem(VOICECLEAN_STORE_KEY); return v === null ? true : v === "true"; } catch (_) { return true; } } function saveVoiceCleanPref(on) { try { localStorage.setItem(VOICECLEAN_STORE_KEY, on ? "true" : "false"); } catch (_) {} }
  
  // UMC WebRTC constants
  const CALL_MAX = 5;
  const STUN = [
    "stun:stun.l.google.com:19302",
    "stun:stun1.l.google.com:19302",
  ];
  const POLL_FLUSH = 40;
  const POLL_CONNECTING = 250;
  const POLL_RINGING = 600;
  const POLL_CONNECTED = 1100;
  const POLL_BACKOFF_MAX = 5000;

  function uid(prefix) {
    return (
      (prefix || "id") +
      "_" +
      Date.now().toString(36) +
      "_" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function fmtTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (_) {
      return "";
    }
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Read account state from localStorage / window.BibleyServer (text-only)
  function getAccount() {
    try {
      const srv = window.BibleyServer;
      if (srv && typeof srv.getAccount === "function") {
        const a = srv.getAccount();
        if (a && (a.id || a.email || a.handle || a.username)) {
          return {
            id: String(a.id || a.userId || a.email || "local_user"),
            name: String(a.displayName || a.name || a.username || "Reader"),
            handle: String(a.handle || a.username || (a.email || "reader").split("@")[0]).replace(/^@/, ""),
            token: a.token || a.access_token || null,
            authenticated: true,
          };
        }
      }
    } catch (_) {}

    try {
      const raw = localStorage.getItem(ACCOUNT_KEY);
      if (raw) {
        const a = JSON.parse(raw);
        if (a && typeof a === "object") {
          const handle = String(a.handle || a.username || (a.email || "reader").split("@")[0]).replace(/^@/, "");
          return {
            id: String(a.id || a.userId || handle || "local_user"),
            name: String(a.displayName || a.name || a.username || "Reader"),
            handle,
            token: a.token || a.access_token || null,
            authenticated: Boolean(a.token || a.access_token || a.id),
          };
        }
      }
    } catch (_) {}

    return {
      id: "local_reader",
      name: "Local Reader",
      handle: "reader",
      token: null,
      authenticated: false,
    };
  }

  // Extensible API adapter (defaults to safe local fallback + /api/social/* wiring)
  const defaultAPI = {
    signalingBase: "https://bibley-api.bibley.workers.dev",
    turnServers: [],
    async fetchSocial(path, opts) {
      const acct = getAccount();
      const headers = Object.assign(
        { "Content-Type": "application/json" },
        opts && opts.headers ? opts.headers : {}
      );
      if (acct.token) headers.Authorization = "Bearer " + acct.token;
      const res = await fetch(path, Object.assign({}, opts, { headers }));
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    },
    async addFriend(handle) {
      return this.fetchSocial("/api/social/friends/request", {
        method: "POST",
        body: JSON.stringify({ handle }),
      });
    },
    async acceptFriend(id) {
      return this.fetchSocial("/api/social/friends/" + encodeURIComponent(id) + "/accept", {
        method: "POST",
      });
    },
    async declineFriend(id) {
      return this.fetchSocial("/api/social/friends/" + encodeURIComponent(id) + "/decline", {
        method: "POST",
      });
    },
    async removeFriend(id) {
      return this.fetchSocial("/api/social/friends/" + encodeURIComponent(id), {
        method: "DELETE",
      });
    },
    async listFriends() {
      return this.fetchSocial("/api/social/friends", { method: "GET" });
    },
  };

  window.BibleyCommunityAPI = Object.assign({}, defaultAPI, window.BibleyCommunityAPI || {});

  function api() {
    return window.BibleyCommunityAPI || defaultAPI;
  }

  function defaultState() {
    return {
      friends: [],
      requests: [],
      threads: [
        {
          id: "thread_general",
          name: "Study Group",
          kind: "group",
          members: ["reader"],
          messages: [],
        },
      ],
      communities: [
        {
          id: "comm_psalms",
          name: "Psalms & Prayer",
          description: "Slow reading and prayerful notes through the Psalter.",
          channels: [
            { id: "ch_general", name: "general", messages: [] },
            { id: "ch_reflections", name: "reflections", messages: [] },
          ],
        },
      ],
      notes: [
        {
          id: "note_welcome",
          title: "Study Note",
          scope: "group",
          reference: "John 1:1",
          excerpt: "",
          body: "",
          collaborators: [],
          updatedAt: nowIso(),
        },
      ],
      activeThreadId: "thread_general",
      activeCommunityId: "comm_psalms",
      activeChannelId: "ch_general",
      activeNoteId: "note_welcome",
      voicecleanEnabled: loadVoiceCleanPref(),
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed || {});
    } catch (_) {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  let state = loadState();
  let isOpen = false;
  let activeTab = "friends";
  let statusNotice = "";
  let rootEl = null;
  let launcherEl = null;

  // =========================================================================
  // UMC WebRTC Voice-Call Engine (adapted from static/calls.js, static/meet.js, src/db.js)
  // =========================================================================
  const S = {
    active: false,
    previewOnly: false,
    callId: null,
    mid: null,
    seq: 0,
    phase: "idle", // idle | ringing | connecting | connected | preview | ended
    title: "Voice Call",
    muted: false,
    listenOnly: false,
    autoplayBlocked: false,
    voiceclean: loadVoiceCleanPref(), voiceCleanEnabled: loadVoiceCleanPref(), voiceCleanPipeline: null,
    voicecleanStatus: "off",
    signalingAvailable: null,
    honestNotice: "",
    error: "",
    pollTimer: null,
    pollMs: POLL_CONNECTED,
    backoffMs: 0,
    localStream: null,
    rawMicStream: null,
    audioCtx: null,
    analyser: null,
    meterRaf: null,
    localLevel: 0,
    speaking: false,
    peers: {}, // memberKey -> { id, seq, name, handle, pc, cq, rq, audioEl, level, speaking, iceState }
    members: [], // [{ id, seq, name, handle, muted, level }]
    incoming: null, // { id, fromName, fromHandle, title }
    dirtySignals: [],
    lastSeqSent: 0,
  };

  function exposeCallHook() {
    window.__bibleyCall = {
      active: S.active,
      previewOnly: S.previewOnly,
      callId: S.callId,
      mid: S.mid,
      seq: S.seq,
      phase: S.phase,
      muted: S.muted,
      listenOnly: S.listenOnly,
      localLevel: S.localLevel,
      speaking: S.speaking,
      voiceclean: S.voiceclean, voiceCleanEnabled: S.voiceCleanEnabled,
      voicecleanStatus: S.voicecleanStatus,
      signalingAvailable: S.signalingAvailable,
      pollMs: S.pollMs,
      peerCount: Object.keys(S.peers).length,
      memberCount: S.members.length,
      callMax: CALL_MAX,
      getStats: async function () {
        const out = {};
        for (const k of Object.keys(S.peers)) {
          const p = S.peers[k];
          if (p && p.pc && typeof p.pc.getStats === "function") {
            const report = await p.pc.getStats();
            const entries = [];
            report.forEach((v) => entries.push(v));
            out[k] = { iceState: p.pc.iceConnectionState, count: entries.length };
          }
        }
        return out;
      },
    };
  }

  function sigUrl(path) {
    const base = String(api().signalingBase || "").replace(/\/+$/, "");
    return base + path;
  }

  function iceServers() {
    const servers = STUN.map((u) => ({ urls: u }));
    const turn = api().turnServers;
    if (Array.isArray(turn)) {
      turn.forEach((t) => {
        if (t && t.urls) servers.push(t);
      });
    }
    return servers;
  }

  function memberKey(m) {
    return String(m.id) + ":" + String(m.seq || 0);
  }

  async function sigFetch(path, opts) {
    const acct = getAccount();
    const headers = Object.assign(
      { "Content-Type": "application/json" },
      opts && opts.headers ? opts.headers : {}
    );
    if (acct.token) headers.Authorization = "Bearer " + acct.token;
    const res = await fetch(sigUrl(path), Object.assign({}, opts, { headers }));
    if (res.status === 404 || res.status === 405 || res.status === 501) {
      const err = new Error("Signaling endpoint unavailable (" + res.status + ")");
      err.code = "SIGNALING_MISSING";
      throw err;
    }
    if (!res.ok) {
      throw new Error("Signaling HTTP " + res.status);
    }
    return res.json();
  }

  async function createVoiceCleanPipeline(rawStream) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC || !rawStream) return null; let ctx = null, cleaner = null; try { const mod = await import(/* @vite-ignore */ VOICECLEAN_URL); if (mod && typeof mod.default === "function") await mod.default(); if (!mod || typeof mod.Cleaner !== "function") throw new Error("Missing Cleaner export"); ctx = new AC(); if (ctx.state === "suspended") await ctx.resume(); cleaner = new mod.Cleaner(ctx.sampleRate, "normal", true, 24); const src = ctx.createMediaStreamSource(rawStream); const proc = ctx.createScriptProcessor(1024, 1, 1); const dest = ctx.createMediaStreamDestination(); proc.onaudioprocess = (ev) => { const inp = ev.inputBuffer.getChannelData(0); const out = ev.outputBuffer.getChannelData(0); if (cleaner) { if (typeof cleaner.processInto === "function") { cleaner.processInto(inp, out); } else { out.set(cleaner.process(inp)); } } else { out.set(inp); } }; src.connect(proc); proc.connect(dest); return { stream: dest.stream, rawStream, cleaner, ctx, setEnabled(on) { try { if (cleaner && typeof cleaner.setBypass === "function") cleaner.setBypass(!on); } catch (_) {} S.voicecleanStatus = on ? "active" : "off"; }, dispose() { try { src.disconnect(); } catch (_) {} try { proc.disconnect(); } catch (_) {} try { if (cleaner && typeof cleaner.free === "function") cleaner.free(); } catch (_) {} try { ctx.close(); } catch (_) {} } }; } catch (err) { try { if (cleaner && typeof cleaner.free === "function") cleaner.free(); } catch (_) {} try { if (ctx) ctx.close(); } catch (_) {} return null; } } async function tryEnableVoiceClean(stream) {
    if (!S.voiceclean) {
      S.voicecleanStatus = "off";
      return stream;
    }
    try {
      S.voicecleanStatus = "loading"; if (S.voiceCleanPipeline) { S.voiceCleanPipeline.setEnabled(true); return S.voiceCleanPipeline.stream; } const vcPipe = await createVoiceCleanPipeline(stream); if (vcPipe) { S.voiceCleanPipeline = vcPipe; S.voicecleanStatus = "active"; return vcPipe.stream; } S.voicecleanStatus = "unavailable (raw mic fallback)"; S.honestNotice = S.honestNotice || "Voice cleaning unavailable (offline or CDN blocked); using raw microphone."; return stream;
      const mod = await import(/* @vite-ignore */ VOICECLEAN_URL);
      if (mod && typeof mod.default === "function") {
        await mod.default();
      }
      if (mod && typeof mod.processStream === "function") {
        const cleaned = await mod.processStream(stream);
        S.voicecleanStatus = "active";
        return cleaned || stream;
      }
      S.voicecleanStatus = "loaded (passthrough)";
      return stream;
    } catch (_) {
      S.voicecleanStatus = "unavailable (bypassed)";
      return stream;
    }
  }

  function startMeter(stream) {
    stopMeter();
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || !stream) return;
      const ctx = new AC();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      S.audioCtx = ctx;
      S.analyser = analyser;

      const tick = () => {
        if (!S.active) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / buf.length);
        const pct = Math.min(100, Math.round(rms * 320));
        S.localLevel = S.muted || S.listenOnly ? 0 : pct;
        S.speaking = S.localLevel > 14;
        updateMeterDom();
        exposeCallHook();
        S.meterRaf = requestAnimationFrame(tick);
      };
      S.meterRaf = requestAnimationFrame(tick);
    } catch (_) {}
  }

  function stopMeter() {
    if (S.meterRaf) {
      cancelAnimationFrame(S.meterRaf);
      S.meterRaf = null;
    }
    if (S.audioCtx) {
      try {
        S.audioCtx.close();
      } catch (_) {}
      S.audioCtx = null;
    }
    S.analyser = null;
    S.localLevel = 0;
    S.speaking = false;
  }

  function updateMeterDom() {
    if (!rootEl) return;
    const fill = rootEl.querySelector("[data-bcomm-local-meter]");
    if (fill) fill.style.width = S.localLevel + "%";
    const card = rootEl.querySelector("[data-bcomm-local-participant]");
    if (card) card.classList.toggle("is-speaking", S.speaking);
  }

  async function acquireMic() {
    S.listenOnly = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      S.listenOnly = true;
      S.honestNotice =
        "Microphone API unavailable in this browser context. Continuing in listen-only mode.";
      return null;
    }
    try {
      const raw = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      S.rawMicStream = raw;
      const processed = await tryEnableVoiceClean(raw);
      S.localStream = processed;
      startMeter(processed);
      return processed;
    } catch (err) {
      S.listenOnly = true;
      S.honestNotice =
        "Microphone permission denied or unavailable (" +
        (err && err.name ? err.name : "error") +
        "). Listen-only fallback active.";
      return null;
    }
  }

  function stopLocalTracks() {
    stopMeter();
    [S.localStream, S.rawMicStream].forEach((st) => {
      if (st) {
        st.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch (_) {}
        });
      }
    });
    if (S.voiceCleanPipeline) { S.voiceCleanPipeline.dispose(); S.voiceCleanPipeline = null; } S.localStream = null;
    S.rawMicStream = null;
  }

  // Trickle ICE helpers from UMC: cq (outbound), rq (inbound), flushIce(), drain()
  function queueSignal(msg) {
    S.dirtySignals.push(msg);
    schedulePoll(POLL_FLUSH);
  }

  function flushIce(peer) {
    if (!peer || !peer.cq.length) return;
    const batch = peer.cq.splice(0, peer.cq.length);
    batch.forEach((candidate) => {
      queueSignal({
        to: peer.id,
        toSeq: peer.seq,
        type: "ice",
        candidate,
      });
    });
  }

  async function drain(peer) {
    if (!peer || !peer.pc || !peer.pc.remoteDescription) return;
    while (peer.rq.length) {
      const c = peer.rq.shift();
      try {
        await peer.pc.addIceCandidate(new RTCIceCandidate(c));
      } catch (_) {}
    }
  }

  function ensurePeer(m) {
    const key = memberKey(m);
    if (S.peers[key]) return S.peers[key];

    const pc = new RTCPeerConnection({ iceServers: iceServers() });
    const peer = {
      id: String(m.id),
      seq: m.seq || 0,
      name: m.name || m.handle || "Participant",
      handle: m.handle || String(m.id),
      pc,
      cq: [],
      rq: [],
      audioEl: null,
      iceState: "new",
    };

    // Audio-only sendrecv transceiver (UMC pattern)
    const tx = pc.addTransceiver("audio", { direction: "sendrecv" });
    if (S.localStream && !S.muted && !S.listenOnly) {
      const track = S.localStream.getAudioTracks()[0];
      if (track && tx && tx.sender) {
        tx.sender.replaceTrack(track).catch(() => {});
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        peer.cq.push(e.candidate.toJSON ? e.candidate.toJSON() : e.candidate);
        flushIce(peer);
      }
    };

    pc.oniceconnectionstatechange = () => {
      peer.iceState = pc.iceConnectionState;
      if (peer.iceState === "connected" || peer.iceState === "completed") {
        S.phase = "connected";
      }
      exposeCallHook();
      render();
    };

    pc.ontrack = (e) => {
      const stream = e.streams && e.streams[0];
      if (!stream) return;
      if (!peer.audioEl) {
        const audio = document.createElement("audio");
        audio.autoplay = true;
        audio.playsInline = true;
        audio.srcObject = stream;
        peer.audioEl = audio;
        document.body.appendChild(audio);
      } else {
        peer.audioEl.srcObject = stream;
      }
      peer.audioEl.play().catch(() => {
        S.autoplayBlocked = true;
        render();
      });
    };

    S.peers[key] = peer;

    // Glare-free offerer rule from UMC: m.id < S.mid
    if (String(m.id) < String(S.mid)) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          queueSignal({
            to: peer.id,
            toSeq: peer.seq,
            type: "offer",
            sdp: pc.localDescription,
          });
        })
        .catch(() => {});
    }

    return peer;
  }

  function closePeer(key) {
    const p = S.peers[key];
    if (!p) return;
    try {
      p.pc.close();
    } catch (_) {}
    if (p.audioEl && p.audioEl.parentNode) {
      try {
        p.audioEl.parentNode.removeChild(p.audioEl);
      } catch (_) {}
    }
    delete S.peers[key];
  }

  function closeAllPeers() {
    Object.keys(S.peers).forEach(closePeer);
  }

  async function handleSignal(sig) {
    if (!sig || !sig.from) return;
    const peer = ensurePeer({ id: sig.from, seq: sig.fromSeq || 0 });
    const pc = peer.pc;
    if (sig.type === "offer" && sig.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      await drain(peer);
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      queueSignal({
        to: peer.id,
        toSeq: peer.seq,
        type: "answer",
        sdp: pc.localDescription,
      });
    } else if (sig.type === "answer" && sig.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      await drain(peer);
    } else if (sig.type === "ice" && sig.candidate) {
      if (pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(sig.candidate));
        } catch (_) {}
      } else {
        peer.rq.push(sig.candidate);
      }
    }
  }

  function clearPoll() {
    if (S.pollTimer) {
      clearTimeout(S.pollTimer);
      S.pollTimer = null;
    }
  }

  function nextPollInterval() {
    if (S.backoffMs > 0) return S.backoffMs;
    if (S.phase === "connecting") return POLL_CONNECTING;
    if (S.phase === "ringing") return POLL_RINGING;
    return POLL_CONNECTED;
  }

  function schedulePoll(ms) {
    clearPoll();
    if (!S.active || S.previewOnly || !S.callId) return;
    S.pollMs = ms;
    exposeCallHook();
    S.pollTimer = setTimeout(syncCall, ms);
  }

  async function syncCall() {
    if (!S.active || S.previewOnly || !S.callId) return;
    try {
      const payload = {
        mid: S.mid,
        seq: S.seq,
        muted: S.muted,
        s: S.lastSigId || 0, signals: S.dirtySignals.splice(0, 6),
      };
      const data = await sigFetch(
        "/api/calls/" + encodeURIComponent(S.callId) + "/sync",
        { method: "POST", body: JSON.stringify(payload) }
      );
      S.backoffMs = 0;
      S.signalingAvailable = true;

      const list = Array.isArray(data.members) ? data.members.slice(0, CALL_MAX) : [];
      S.members = list;
      const alive = new Set();
      for (const m of list) {
        if (String(m.id) === String(S.mid)) continue;
        const k = memberKey(m);
        alive.add(k);
        ensurePeer(m);
      }
      Object.keys(S.peers).forEach((k) => {
        if (!alive.has(k)) closePeer(k);
      });

      if (Array.isArray(data.signals)) {
        for (const sig of data.signals) {
          if (sig && sig.id) S.lastSigId = Math.max(S.lastSigId || 0, Number(sig.id) || 0); await handleSignal(sig);
        }
      }

      if (S.phase !== "connected" && Object.keys(S.peers).length > 0) {
        S.phase = "connecting";
      }
      render();
      schedulePoll(nextPollInterval());
    } catch (err) {
      if (err && err.code === "SIGNALING_MISSING") {
        S.signalingAvailable = false;
        S.previewOnly = true;
        S.phase = "preview";
        S.honestNotice =
          "Voice call signaling (/api/calls/*) is not yet live on bibley-api. Remote audio is disabled; local microphone preview & UI controls are active.";
        clearPoll();
        exposeCallHook();
        render();
        return;
      }
      S.backoffMs = Math.min(
        POLL_BACKOFF_MAX,
        S.backoffMs ? S.backoffMs * 2 : POLL_CONNECTED
      );
      schedulePoll(S.backoffMs);
    }
  }

  async function startCall(target) {
    const acct = getAccount();
    open();
    setTab("calls");

    if (S.active) hangUp();

    S.active = true;
    S.previewOnly = false;
    S.mid = acct.id;
    S.seq = (S.seq || 0) + 1;
    S.muted = false;
    S.autoplayBlocked = false;
    S.voiceclean = Boolean(state.voicecleanEnabled);
    S.error = "";
    S.honestNotice = "";
    S.title =
      (target && (target.title || target.name || target.handle)) ||
      "Direct Voice Call";
    S.phase = "ringing";
    S.members = [
      {
        id: acct.id,
        seq: S.seq,
        name: acct.name,
        handle: acct.handle,
        muted: false,
      },
    ];
    exposeCallHook();
    render();

    await acquireMic();

    try {
      const invite = target && target.invitees ? target.invitees : [];
      const created = await sigFetch("/api/calls/new", {
        method: "POST",
        body: JSON.stringify({
          title: S.title,
          max: CALL_MAX,
          member: { id: acct.id, seq: S.seq, name: acct.name, handle: acct.handle },
          invitees: invite,
        }),
      });
      S.signalingAvailable = true;
      S.callId = created.id || created.callId || uid("call"); if (created.mid != null) S.mid = created.mid; if (created.seq != null) S.seq = created.seq; S.lastSigId = 0;
      S.phase = "connecting";
      exposeCallHook();
      render();
      schedulePoll(POLL_CONNECTING);
    } catch (err) {
      S.signalingAvailable = false;
      S.previewOnly = true;
      S.callId = null;
      S.phase = "preview";
      S.honestNotice =
        "Signaling backend (/api/calls/*) is not yet live on bibley-api. Showing honest local mic preview only (no fake remote audio).";
      exposeCallHook();
      render();
    }
  }

  async function joinIncoming() {
    if (!S.incoming) return;
    const inc = S.incoming;
    S.incoming = null;
    const acct = getAccount();
    S.active = true;
    S.previewOnly = false;
    S.callId = inc.id;
    S.mid = acct.id;
    S.seq = (S.seq || 0) + 1;
    S.title = inc.title || "Voice Call from @" + inc.fromHandle;
    S.phase = "connecting";
    S.honestNotice = "";
    await acquireMic();
    try {
      const joined = await sigFetch("/api/calls/" + encodeURIComponent(S.callId) + "/join", {
        method: "POST",
        body: JSON.stringify({ id: acct.id, seq: S.seq, name: acct.name, handle: acct.handle }),
      });
      S.signalingAvailable = true; if (joined && joined.mid != null) S.mid = joined.mid; if (joined && joined.seq != null) S.seq = joined.seq; S.lastSigId = (joined && joined.s != null) ? Number(joined.s) || 0 : 0;
      schedulePoll(POLL_CONNECTING);
    } catch (_) {
      S.signalingAvailable = false;
      S.previewOnly = true;
      S.phase = "preview";
      S.honestNotice =
        "Signaling backend (/api/calls/*) is not yet live on bibley-api. Remote audio is unavailable.";
    }
    exposeCallHook();
    render();
  }

  function declineIncoming() {
    const inc = S.incoming;
    S.incoming = null;
    if (inc && inc.id) {
      sigFetch("/api/calls/" + encodeURIComponent(inc.id) + "/decline", {
        method: "POST",
        body: JSON.stringify({ id: getAccount().id }),
      }).catch(() => {});
    }
    render();
  }

  async function addPersonToCall(handle) {
    const clean = String(handle || "").trim().replace(/^@/, "");
    if (!clean) return;
    if (S.members.length >= CALL_MAX) {
      S.error = "Direct/group calls support up to " + CALL_MAX + " participants (CALL_MAX = 5).";
      render();
      return;
    }
    if (S.previewOnly || !S.callId) {
      S.honestNotice =
        "Cannot ring @" + clean + " until /api/calls/{id}/add signaling is deployed on bibley-api.";
      render();
      return;
    }
    try {
      await sigFetch("/api/calls/" + encodeURIComponent(S.callId) + "/add", {
        method: "POST",
        body: JSON.stringify({ handle: clean }),
      });
      S.error = "";
    } catch (_) {
      S.error = "Could not add @" + clean + " (signaling endpoint unavailable).";
    }
    render();
  }

  function toggleMute() {
    S.muted = !S.muted;
    const track =
      S.localStream && !S.listenOnly ? S.localStream.getAudioTracks()[0] : null;
    Object.keys(S.peers).forEach((k) => {
      const p = S.peers[k];
      if (!p || !p.pc) return;
      const sender = p.pc.getSenders().find((s) => s.track === null || (s.track && s.track.kind === "audio"));
      if (sender && typeof sender.replaceTrack === "function") {
        sender.replaceTrack(S.muted ? null : track).catch(() => {});
      }
    });
    if (S.localStream) {
      S.localStream.getAudioTracks().forEach((t) => {
        t.enabled = !S.muted;
      });
    }
    if (S.muted) {
      S.localLevel = 0;
      S.speaking = false;
    }
    exposeCallHook();
    render();
  }

  async function toggleVoiceClean() {
    state.voicecleanEnabled = !state.voicecleanEnabled;
    S.voiceclean = state.voicecleanEnabled; S.voiceCleanEnabled = S.voiceclean; saveVoiceCleanPref(S.voiceclean);
    saveState();
    if (S.rawMicStream && S.active) {
      if (S.voiceclean) {
        S.localStream = await tryEnableVoiceClean(S.rawMicStream);
      } else {
        if (S.voiceCleanPipeline) S.voiceCleanPipeline.setEnabled(false); S.localStream = S.rawMicStream;
        S.voicecleanStatus = "off";
      }
      startMeter(S.localStream);
      const track = S.localStream.getAudioTracks()[0] || null;
      Object.keys(S.peers).forEach((k) => {
        const p = S.peers[k];
        if (!p || !p.pc) return;
        const sender = p.pc.getSenders().find((s) => s.track === null || (s.track && s.track.kind === "audio"));
        if (sender) sender.replaceTrack(S.muted ? null : track).catch(() => {});
      });
    } else {
      S.voicecleanStatus = S.voiceclean ? "armed (on next call)" : "off";
    }
    exposeCallHook();
    render();
  }

  function unlockAudio() {
    Object.keys(S.peers).forEach((k) => {
      const el = S.peers[k] && S.peers[k].audioEl;
      if (el) el.play().catch(() => {});
    });
    S.autoplayBlocked = false;
    render();
  }

  function hangUp() {
    const cid = S.callId;
    const mid = S.mid;
    const wasPreview = S.previewOnly;
    clearPoll();
    closeAllPeers();
    stopLocalTracks();
    S.active = false;
    S.previewOnly = false;
    S.callId = null;
    S.phase = "idle";
    S.members = [];
    S.dirtySignals = [];
    S.autoplayBlocked = false;
    if (cid && !wasPreview) {
      try {
        fetch(sigUrl("/api/calls/" + encodeURIComponent(cid) + "/leave"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mid, seq: S.seq }),
          keepalive: true,
        }).catch(() => {});
      } catch (_) {}
    }
    exposeCallHook();
    render();
  }

  // pagehide sendBeacon leave (UMC pattern)
  window.addEventListener("pagehide", function () {
    if (S.active && S.callId && !S.previewOnly && navigator.sendBeacon) {
      const blob = new Blob(
        [JSON.stringify({ mid: S.mid, seq: S.seq })],
        { type: "application/json" }
      );
      navigator.sendBeacon(
        sigUrl("/api/calls/" + encodeURIComponent(S.callId) + "/leave"),
        blob
      );
    }
  });

  // =========================================================================
  // UI Rendering (Strict Editorial Flat, zero avatars)
  // =========================================================================
  function ensureDom() {
    if (!launcherEl) {
      launcherEl = document.createElement("button");
      launcherEl.type = "button";
      launcherEl.className = "bcomm-launcher";
      launcherEl.setAttribute("aria-expanded", "false");
      launcherEl.setAttribute("aria-label", "Open Bibley Community");
      launcherEl.innerHTML =
        '<span class="bcomm-launcher-icon" aria-hidden="true"></span><span>Community</span>';
      launcherEl.addEventListener("click", function () {
        if (isOpen) close();
        else open();
      });
      document.body.appendChild(launcherEl);
    }

    if (!rootEl) {
      rootEl = document.createElement("section");
      rootEl.className = "bcomm-root";
      rootEl.setAttribute("role", "dialog");
      rootEl.setAttribute("aria-label", "Bibley Community");
      document.body.appendChild(rootEl);
    }
  }

  function renderFriends() {
    const reqHtml = state.requests.length
      ? state.requests
          .map(
            (r) =>
              '<div class="bcomm-list-item">' +
              '<div class="bcomm-person">' +
              '<span class="bcomm-person-name">' + escapeHtml(r.name || r.handle) + "</span>" +
              '<span class="bcomm-person-handle">@' + escapeHtml(r.handle) + " &middot; Pending request</span>" +
              "</div>" +
              '<div class="bcomm-row">' +
              '<button type="button" class="bcomm-btn bcomm-btn-sm bcomm-btn-primary" data-action="accept-req" data-id="' + escapeHtml(r.id) + '">Accept</button>' +
              '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="decline-req" data-id="' + escapeHtml(r.id) + '">Decline</button>' +
              "</div></div>"
          )
          .join("")
      : '<div class="bcomm-empty">No pending friend requests.</div>';

    const frHtml = state.friends.length
      ? state.friends
          .map(
            (f) =>
              '<div class="bcomm-list-item">' +
              '<div class="bcomm-person">' +
              '<span class="bcomm-person-name">' + escapeHtml(f.name || f.handle) + "</span>" +
              '<span class="bcomm-person-handle">@' + escapeHtml(f.handle) + " &middot; " + escapeHtml(f.status || "Offline") + "</span>" +
              "</div>" +
              '<div class="bcomm-row">' +
              '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="dm-friend" data-handle="' + escapeHtml(f.handle) + '" data-name="' + escapeHtml(f.name || f.handle) + '">Chat</button>' +
              '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="call-friend" data-handle="' + escapeHtml(f.handle) + '" data-name="' + escapeHtml(f.name || f.handle) + '">Call</button>' +
              '<button type="button" class="bcomm-btn bcomm-btn-sm bcomm-btn-danger" data-action="remove-friend" data-id="' + escapeHtml(f.id) + '">Remove</button>' +
              "</div></div>"
          )
          .join("")
      : '<div class="bcomm-empty">No friends added yet. Add someone by @handle above.</div>';

    return (
      '<div class="bcomm-section">' +
      '<div class="bcomm-section-head">' +
      '<h2 class="bcomm-h2">Friends</h2>' +
      '<span class="bcomm-muted">Text-only directory &middot; no avatars</span>' +
      "</div>" +
      '<form class="bcomm-panel" data-form="add-friend">' +
      '<label class="bcomm-h3" for="bcomm-add-handle">Add a friend</label>' +
      '<div class="bcomm-row">' +
      '<input id="bcomm-add-handle" name="handle" class="bcomm-input bcomm-row-grow" placeholder="@handle (e.g. grace_reader)" required />' +
      '<button type="submit" class="bcomm-btn bcomm-btn-primary">Send Request</button>' +
      "</div>" +
      '<div class="bcomm-faint">Uses /api/social/* when signed in; falls back safely to local storage.</div>' +
      "</form>" +
      '<div class="bcomm-h3">Requests</div>' +
      '<div class="bcomm-list">' + reqHtml + "</div>" +
      '<div class="bcomm-h3">Your Friends</div>' +
      '<div class="bcomm-list">' + frHtml + "</div>" +
      "</div>"
    );
  }

  function renderChats() {
    const active =
      state.threads.find((t) => t.id === state.activeThreadId) ||
      state.threads[0] ||
      null;
    const acct = getAccount();

    const listHtml = state.threads
      .map((t) => {
        const sel = active && active.id === t.id ? " is-selected" : "";
        return (
          '<button type="button" class="bcomm-list-btn' + sel + '" data-action="select-thread" data-id="' + escapeHtml(t.id) + '">' +
          '<span class="bcomm-person-name">' + escapeHtml(t.name) + "</span>" +
          '<span class="bcomm-person-handle">' + (t.kind === "group" ? "Group" : "1-on-1") + " &middot; " + (t.messages.length || 0) + " messages</span>" +
          "</button>"
        );
      })
      .join("");

    const msgsHtml =
      active && active.messages.length
        ? active.messages
            .map((m) => {
              const mine = m.authorHandle === acct.handle ? " is-mine" : "";
              return (
                '<div class="bcomm-msg' + mine + '">' +
                '<div class="bcomm-msg-meta">' +
                '<span class="bcomm-msg-author">' + escapeHtml(m.authorName) + " (@" + escapeHtml(m.authorHandle) + ")</span>" +
                "<span>" + escapeHtml(fmtTime(m.at)) + "</span>" +
                "</div>" +
                '<div class="bcomm-msg-text">' + escapeHtml(m.text) + "</div>" +
                "</div>"
              );
            })
            .join("")
        : '<div class="bcomm-empty">No messages in this thread yet.</div>';

    return (
      '<div class="bcomm-section">' +
      '<div class="bcomm-section-head">' +
      '<h2 class="bcomm-h2">Chats</h2>' +
      '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="new-group-chat">+ New Group</button>' +
      "</div>" +
      '<div class="bcomm-split">' +
      '<div class="bcomm-list">' + listHtml + "</div>" +
      '<div class="bcomm-thread">' +
      '<div class="bcomm-thread-head">' +
      '<div><strong>' + escapeHtml(active ? active.name : "Select a chat") + '</strong>' +
      (active ? ' <span class="bcomm-tag">' + escapeHtml(active.kind === "group" ? "Group" : "Direct") + "</span>" : "") +
      "</div>" +
      (active
        ? '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="call-thread">Start Call</button>'
        : "") +
      "</div>" +
      '<div class="bcomm-messages">' + msgsHtml + "</div>" +
      (active
        ? '<form class="bcomm-composer" data-form="send-chat">' +
          '<input name="text" class="bcomm-input" placeholder="Write a message..." autocomplete="off" required />' +
          '<button type="submit" class="bcomm-btn bcomm-btn-primary">Send</button>' +
          "</form>"
        : "") +
      "</div></div></div>"
    );
  }

  function renderCommunities() {
    const comm =
      state.communities.find((c) => c.id === state.activeCommunityId) ||
      state.communities[0] ||
      null;
    const ch =
      comm && comm.channels
        ? comm.channels.find((x) => x.id === state.activeChannelId) || comm.channels[0]
        : null;
    const acct = getAccount();

    const commList = state.communities
      .map((c) => {
        const sel = comm && comm.id === c.id ? " is-selected" : "";
        return (
          '<button type="button" class="bcomm-list-btn' + sel + '" data-action="select-community" data-id="' + escapeHtml(c.id) + '">' +
          '<span class="bcomm-person-name">' + escapeHtml(c.name) + "</span>" +
          '<span class="bcomm-person-handle">' + escapeHtml(c.description || "") + "</span>" +
          "</button>"
        );
      })
      .join("");

    const chTabs =
      comm && comm.channels
        ? comm.channels
            .map((x) => {
              const cls = ch && ch.id === x.id ? "bcomm-btn bcomm-btn-sm bcomm-btn-primary" : "bcomm-btn bcomm-btn-sm";
              return (
                '<button type="button" class="' + cls + '" data-action="select-channel" data-id="' + escapeHtml(x.id) + '"># ' + escapeHtml(x.name) + "</button>"
              );
            })
            .join("")
        : "";

    const msgsHtml =
      ch && ch.messages && ch.messages.length
        ? ch.messages
            .map((m) => {
              const mine = m.authorHandle === acct.handle ? " is-mine" : "";
              return (
                '<div class="bcomm-msg' + mine + '">' +
                '<div class="bcomm-msg-meta">' +
                '<span class="bcomm-msg-author">' + escapeHtml(m.authorName) + " (@" + escapeHtml(m.authorHandle) + ")</span>" +
                "<span>" + escapeHtml(fmtTime(m.at)) + "</span>" +
                "</div>" +
                '<div class="bcomm-msg-text">' + escapeHtml(m.text) + "</div>" +
                "</div>"
              );
            })
            .join("")
        : '<div class="bcomm-empty">No posts in #' + escapeHtml(ch ? ch.name : "channel") + " yet.</div>";

    return (
      '<div class="bcomm-section">' +
      '<div class="bcomm-section-head">' +
      '<h2 class="bcomm-h2">Communities</h2>' +
      '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="new-community">+ New Community</button>' +
      "</div>" +
      '<div class="bcomm-split">' +
      '<div class="bcomm-list">' + commList + "</div>" +
      '<div class="bcomm-thread">' +
      '<div class="bcomm-thread-head">' +
      '<div class="bcomm-row">' + chTabs + "</div>" +
      '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="new-channel">+ Channel</button>' +
      "</div>" +
      '<div class="bcomm-messages">' + msgsHtml + "</div>" +
      (ch
        ? '<form class="bcomm-composer" data-form="send-channel">' +
          '<input name="text" class="bcomm-input" placeholder="Post to #' + escapeHtml(ch.name) + '..." autocomplete="off" required />' +
          '<button type="submit" class="bcomm-btn bcomm-btn-primary">Post</button>' +
          "</form>"
        : "") +
      "</div></div></div>"
    );
  }

  function renderNotes() {
    const active =
      state.notes.find((n) => n.id === state.activeNoteId) ||
      state.notes[0] ||
      null;

    const listHtml = state.notes
      .map((n) => {
        const sel = active && active.id === n.id ? " is-selected" : "";
        return (
          '<button type="button" class="bcomm-list-btn' + sel + '" data-action="select-note" data-id="' + escapeHtml(n.id) + '">' +
          '<span class="bcomm-person-name">' + escapeHtml(n.title || "Untitled Note") + "</span>" +
          '<span class="bcomm-person-handle">' + escapeHtml(n.reference || "Freeform") + " &middot; " + escapeHtml(n.scope === "group" ? "Group" : "1-on-1") + "</span>" +
          "</button>"
        );
      })
      .join("");

    const editorHtml = active
      ? '<form class="bcomm-panel" data-form="save-note">' +
        '<div class="bcomm-row">' +
        '<input name="title" class="bcomm-input bcomm-row-grow" value="' + escapeHtml(active.title) + '" placeholder="Note title" />' +
        '<select name="scope" class="bcomm-select" style="width:auto">' +
        '<option value="direct"' + (active.scope === "direct" ? " selected" : "") + '>1-on-1</option>' +
        '<option value="group"' + (active.scope !== "direct" ? " selected" : "") + '>Group</option>' +
        "</select>" +
        "</div>" +
        '<div class="bcomm-verse-block">' +
        '<div class="bcomm-verse-ref">' + escapeHtml(active.reference || "Freeform Study Note") + "</div>" +
        (active.excerpt ? '<div class="bcomm-verse-excerpt">' + escapeHtml(active.excerpt) + "</div>" : "") +
        "</div>" +
        '<div class="bcomm-row">' +
        '<input name="reference" class="bcomm-input bcomm-row-grow" value="' + escapeHtml(active.reference) + '" placeholder="Scripture reference (e.g. Romans 8:28 or blank for freeform)" />' +
        "</div>" +
        '<input name="excerpt" class="bcomm-input" value="' + escapeHtml(active.excerpt || "") + '" placeholder="Optional verse excerpt" />' +
        '<textarea name="body" class="bcomm-textarea" placeholder="Write shared study notes here...">' + escapeHtml(active.body || "") + "</textarea>" +
        '<div class="bcomm-row">' +
        '<button type="submit" class="bcomm-btn bcomm-btn-primary">Save Note</button>' +
        '<button type="button" class="bcomm-btn bcomm-btn-danger" data-action="delete-note" data-id="' + escapeHtml(active.id) + '">Delete</button>' +
        '<span class="bcomm-faint">Stored locally under bibley_community_v1</span>' +
        "</div>" +
        "</form>"
      : '<div class="bcomm-empty">Select or create a shared note.</div>';

    return (
      '<div class="bcomm-section">' +
      '<div class="bcomm-section-head">' +
      '<h2 class="bcomm-h2">Shared Notes</h2>' +
      '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="new-note">+ New Note</button>' +
      "</div>" +
      '<div class="bcomm-split">' +
      '<div class="bcomm-list">' + listHtml + "</div>" +
      editorHtml +
      "</div></div>"
    );
  }

  function renderCalls() {
    const acct = getAccount();
    const ringHtml = S.incoming
      ? '<div class="bcomm-ring-card">' +
        '<div><strong>Incoming Call:</strong> ' + escapeHtml(S.incoming.fromName) + " (@" + escapeHtml(S.incoming.fromHandle) + ")</div>" +
        '<div class="bcomm-row">' +
        '<button type="button" class="bcomm-btn bcomm-btn-primary" data-action="join-incoming">Accept</button>' +
        '<button type="button" class="bcomm-btn bcomm-btn-danger" data-action="decline-incoming">Decline</button>' +
        "</div></div>"
      : "";

    const noticeText =
      S.honestNotice ||
      (S.signalingAvailable === false
        ? "Signaling endpoints (/api/calls/*) are not yet deployed on bibley-api. Remote audio is disabled; local microphone preview is available."
        : "Uses UMC WebRTC full-mesh architecture (audio-only, CALL_MAX = 5, glare-free offerer rule, Trickle ICE cq/rq, adaptive polling).");

    const noticeHtml =
      '<div class="bcomm-status-bar"><strong>Status:</strong> ' +
      escapeHtml(noticeText) +
      (S.error ? ' <span style="color:#a63d40">&middot; ' + escapeHtml(S.error) + "</span>" : "") +
      "</div>";

    if (!S.active) {
      return (
        '<div class="bcomm-section">' +
        '<div class="bcomm-section-head">' +
        '<h2 class="bcomm-h2">Calls</h2>' +
        '<span class="bcomm-muted">Audio-only mesh &middot; Max ' + CALL_MAX + " participants</span>" +
        "</div>" +
        ringHtml +
        noticeHtml +
        '<div class="bcomm-panel">' +
        '<h3 class="bcomm-h3">Start a Voice Call</h3>' +
        '<p class="bcomm-muted" style="margin:0">Opens local audio preview and attempts /api/calls/new signaling without faking remote audio.</p>' +
        '<div class="bcomm-row">' +
        '<button type="button" class="bcomm-btn bcomm-btn-primary" data-action="start-call-now">Start Voice Call</button>' +
        '<label class="bcomm-checkbox-label">' +
        '<input type="checkbox" data-action="toggle-voiceclean"' + (state.voicecleanEnabled ? " checked" : "") + " />" +
        "<span>Enable optional voiceclean DSP hook (" + escapeHtml(S.voicecleanStatus) + ")</span>" +
        "</label>" +
        "</div></div></div>"
      );
    }

    const participants = S.members.length
      ? S.members
      : [{ id: acct.id, seq: S.seq, name: acct.name, handle: acct.handle, muted: S.muted }];

    const pHtml = participants
      .map((m) => {
        const isLocal = String(m.id) === String(S.mid);
        const level = isLocal ? S.localLevel : 0;
        const speakingCls = isLocal && S.speaking ? " is-speaking" : "";
        return (
          '<div class="bcomm-participant' + speakingCls + '"' + (isLocal ? " data-bcomm-local-participant" : "") + ">" +
          '<div class="bcomm-person">' +
          '<span class="bcomm-person-name">' + escapeHtml(m.name || m.handle) + (isLocal ? " (You)" : "") + "</span>" +
          '<span class="bcomm-person-handle">@' + escapeHtml(m.handle || m.id) + (isLocal && S.muted ? " &middot; Muted" : isLocal && S.listenOnly ? " &middot; Listen-only" : "") + "</span>" +
          "</div>" +
          '<div class="bcomm-meter"><div class="bcomm-meter-fill" style="width:' + level + '%"' + (isLocal ? " data-bcomm-local-meter" : "") + "></div></div>" +
          "</div>"
        );
      })
      .join("");

    return (
      '<div class="bcomm-section">' +
      '<div class="bcomm-section-head">' +
      '<h2 class="bcomm-h2">Calls</h2>' +
      '<span class="bcomm-tag">' + escapeHtml(S.phase) + "</span>" +
      "</div>" +
      ringHtml +
      noticeHtml +
      (S.autoplayBlocked
        ? '<div class="bcomm-ring-card"><span>Browser blocked remote audio autoplay.</span><button type="button" class="bcomm-btn bcomm-btn-primary" data-action="unlock-audio">Enable Audio</button></div>'
        : "") +
      '<div class="bcomm-call-card">' +
      '<div class="bcomm-call-head">' +
      '<div><h3 class="bcomm-h3">' + escapeHtml(S.title) + '</h3>' +
      '<span class="bcomm-muted">' + participants.length + " / " + CALL_MAX + " participants &middot; poll " + S.pollMs + "ms</span></div>" +
      '<label class="bcomm-checkbox-label">' +
      '<input type="checkbox" data-action="toggle-voiceclean"' + (S.voiceclean ? " checked" : "") + " />" +
      "<span>voiceclean (" + escapeHtml(S.voicecleanStatus) + ")</span>" +
      "</label>" +
      "</div>" +
      '<div class="bcomm-call-participants">' + pHtml + "</div>" +
      '<form class="bcomm-row" data-form="add-to-call">' +
      '<input name="handle" class="bcomm-input bcomm-row-grow" placeholder="Add person by @handle" />' +
      '<button type="submit" class="bcomm-btn">Add person</button>' +
      "</form>" +
      '<div class="bcomm-call-controls">' +
      '<button type="button" class="bcomm-btn" data-action="toggle-mute">' + (S.muted ? "Unmute" : "Mute") + "</button>" +
      '<button type="button" class="bcomm-btn bcomm-btn-danger" data-action="hang-up">Hang up</button>' +
      "</div></div></div>"
    );
  }

  function render() {
    ensureDom();
    if (launcherEl) {
      launcherEl.setAttribute("aria-expanded", isOpen ? "true" : "false");
    }
    rootEl.classList.toggle("is-open", isOpen);
    if (!isOpen) return;

    const acct = getAccount();
    const tabs = [
      ["friends", "Friends"],
      ["chats", "Chats"],
      ["communities", "Communities"],
      ["notes", "Shared Notes"],
      ["calls", "Calls"],
    ];

    const tabsHtml = tabs
      .map(
        (t) =>
          '<button type="button" class="bcomm-tab' + (activeTab === t[0] ? " is-active" : "") + '" data-tab="' + t[0] + '">' + t[1] + "</button>"
      )
      .join("");

    let bodyHtml = "";
    if (activeTab === "friends") bodyHtml = renderFriends();
    else if (activeTab === "chats") bodyHtml = renderChats();
    else if (activeTab === "communities") bodyHtml = renderCommunities();
    else if (activeTab === "notes") bodyHtml = renderNotes();
    else if (activeTab === "calls") bodyHtml = renderCalls();

    const banner = statusNotice
      ? '<div class="bcomm-status-bar" style="max-width:980px;width:100%;margin:0 auto">' + escapeHtml(statusNotice) + "</div>"
      : "";

    rootEl.innerHTML =
      '<header class="bcomm-header">' +
      '<div class="bcomm-brand">' +
      '<h1 class="bcomm-title">Community</h1>' +
      '<div class="bcomm-account-line"><strong>' + escapeHtml(acct.name) + "</strong> &middot; @" + escapeHtml(acct.handle) + (acct.authenticated ? " &middot; Signed in" : " &middot; Local mode") + "</div>" +
      "</div>" +
      '<div class="bcomm-header-actions">' +
      '<button type="button" class="bcomm-btn bcomm-btn-sm" data-action="close-panel">Close</button>' +
      "</div>" +
      "</header>" +
      '<nav class="bcomm-tabs" aria-label="Community sections">' + tabsHtml + "</nav>" +
      '<main class="bcomm-body">' + banner + bodyHtml + "</main>";

    bindEvents();
  }

  function bindEvents() {
    if (!rootEl) return;

    rootEl.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.getAttribute("data-tab")));
    });

    rootEl.querySelectorAll("[data-action]").forEach((el) => {
      const action = el.getAttribute("data-action");
      if (action === "toggle-voiceclean") {
        el.addEventListener("change", toggleVoiceClean);
        return;
      }
      el.addEventListener("click", async () => {
        statusNotice = "";
        if (action === "close-panel") {
          close();
        } else if (action === "accept-req") {
          const id = el.getAttribute("data-id");
          const req = state.requests.find((r) => r.id === id);
          if (req) {
            try {
              if (getAccount().authenticated) await api().acceptFriend(id);
            } catch (_) {}
            state.requests = state.requests.filter((r) => r.id !== id);
            state.friends.push({ id: req.id, name: req.name || req.handle, handle: req.handle, status: "Connected" });
            saveState();
            render();
          }
        } else if (action === "decline-req") {
          const id = el.getAttribute("data-id");
          try {
            if (getAccount().authenticated) await api().declineFriend(id);
          } catch (_) {}
          state.requests = state.requests.filter((r) => r.id !== id);
          saveState();
          render();
        } else if (action === "remove-friend") {
          const id = el.getAttribute("data-id");
          try {
            if (getAccount().authenticated) await api().removeFriend(id);
          } catch (_) {}
          state.friends = state.friends.filter((f) => f.id !== id);
          saveState();
          render();
        } else if (action === "dm-friend") {
          const handle = el.getAttribute("data-handle");
          const name = el.getAttribute("data-name") || handle;
          let t = state.threads.find((x) => x.kind === "direct" && x.members.includes(handle));
          if (!t) {
            t = { id: uid("thr"), name, kind: "direct", members: [getAccount().handle, handle], messages: [] };
            state.threads.unshift(t);
          }
          state.activeThreadId = t.id;
          saveState();
          setTab("chats");
        } else if (action === "call-friend") {
          const handle = el.getAttribute("data-handle");
          const name = el.getAttribute("data-name") || handle;
          startCall({ title: "Call with " + name, invitees: [handle] });
        } else if (action === "select-thread") {
          state.activeThreadId = el.getAttribute("data-id");
          saveState();
          render();
        } else if (action === "new-group-chat") {
          const name = window.prompt("Group chat name:");
          if (name && name.trim()) {
            const t = { id: uid("grp"), name: name.trim(), kind: "group", members: [getAccount().handle], messages: [] };
            state.threads.unshift(t);
            state.activeThreadId = t.id;
            saveState();
            render();
          }
        } else if (action === "call-thread") {
          const t = state.threads.find((x) => x.id === state.activeThreadId);
          startCall({ title: t ? t.name : "Group Call", invitees: t ? t.members : [] });
        } else if (action === "select-community") {
          state.activeCommunityId = el.getAttribute("data-id");
          const c = state.communities.find((x) => x.id === state.activeCommunityId);
          state.activeChannelId = c && c.channels[0] ? c.channels[0].id : null;
          saveState();
          render();
        } else if (action === "select-channel") {
          state.activeChannelId = el.getAttribute("data-id");
          saveState();
          render();
        } else if (action === "new-community") {
          const name = window.prompt("Community name:");
          if (name && name.trim()) {
            const cid = uid("comm");
            const chid = uid("ch");
            state.communities.push({
              id: cid,
              name: name.trim(),
              description: "Shared study fellowship",
              channels: [{ id: chid, name: "general", messages: [] }],
            });
            state.activeCommunityId = cid;
            state.activeChannelId = chid;
            saveState();
            render();
          }
        } else if (action === "new-channel") {
          const c = state.communities.find((x) => x.id === state.activeCommunityId);
          const name = c ? window.prompt("Channel name (lowercase):") : "";
          if (c && name && name.trim()) {
            const ch = { id: uid("ch"), name: name.trim().toLowerCase().replace(/\s+/g, "-"), messages: [] };
            c.channels.push(ch);
            state.activeChannelId = ch.id;
            saveState();
            render();
          }
        } else if (action === "select-note") {
          state.activeNoteId = el.getAttribute("data-id");
          saveState();
          render();
        } else if (action === "new-note") {
          const n = {
            id: uid("note"),
            title: "New Study Note",
            scope: "group",
            reference: "",
            excerpt: "",
            body: "",
            collaborators: [],
            updatedAt: nowIso(),
          };
          state.notes.unshift(n);
          state.activeNoteId = n.id;
          saveState();
          render();
        } else if (action === "delete-note") {
          const id = el.getAttribute("data-id");
          state.notes = state.notes.filter((n) => n.id !== id);
          state.activeNoteId = state.notes[0] ? state.notes[0].id : null;
          saveState();
          render();
        } else if (action === "start-call-now") {
          startCall({ title: "Voice Call" });
        } else if (action === "join-incoming") {
          joinIncoming();
        } else if (action === "decline-incoming") {
          declineIncoming();
        } else if (action === "toggle-mute") {
          toggleMute();
        } else if (action === "hang-up") {
          hangUp();
        } else if (action === "unlock-audio") {
          unlockAudio();
        }
      });
    });

    const addFriendForm = rootEl.querySelector('[data-form="add-friend"]');
    if (addFriendForm) {
      addFriendForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const handle = String(new FormData(addFriendForm).get("handle") || "").trim().replace(/^@/, "");
        if (!handle) return;
        let synced = false;
        if (getAccount().authenticated) {
          try {
            await api().addFriend(handle);
            synced = true;
          } catch (_) {}
        }
        state.friends.push({
          id: uid("fr"),
          name: handle,
          handle,
          status: synced ? "Request sent" : "Saved locally",
        });
        statusNotice = synced
          ? "Friend request sent to @" + handle + " via /api/social/*."
          : "Added @" + handle + " locally (sign in or deploy /api/social/* to sync remotely).";
        saveState();
        render();
      });
    }

    const sendChatForm = rootEl.querySelector('[data-form="send-chat"]');
    if (sendChatForm) {
      sendChatForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = String(new FormData(sendChatForm).get("text") || "").trim();
        const t = state.threads.find((x) => x.id === state.activeThreadId);
        if (!text || !t) return;
        const acct = getAccount();
        t.messages.push({
          id: uid("msg"),
          authorName: acct.name,
          authorHandle: acct.handle,
          text,
          at: nowIso(),
        });
        saveState();
        render();
      });
    }

    const sendChForm = rootEl.querySelector('[data-form="send-channel"]');
    if (sendChForm) {
      sendChForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = String(new FormData(sendChForm).get("text") || "").trim();
        const c = state.communities.find((x) => x.id === state.activeCommunityId);
        const ch = c && c.channels.find((x) => x.id === state.activeChannelId);
        if (!text || !ch) return;
        const acct = getAccount();
        ch.messages.push({
          id: uid("cmsg"),
          authorName: acct.name,
          authorHandle: acct.handle,
          text,
          at: nowIso(),
        });
        saveState();
        render();
      });
    }

    const saveNoteForm = rootEl.querySelector('[data-form="save-note"]');
    if (saveNoteForm) {
      saveNoteForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const n = state.notes.find((x) => x.id === state.activeNoteId);
        if (!n) return;
        const fd = new FormData(saveNoteForm);
        n.title = String(fd.get("title") || "").trim() || "Untitled Note";
        n.scope = String(fd.get("scope") || "group");
        n.reference = String(fd.get("reference") || "").trim();
        n.excerpt = String(fd.get("excerpt") || "").trim();
        n.body = String(fd.get("body") || "");
        n.updatedAt = nowIso();
        statusNotice = "Saved note \"" + n.title + "\" to localStorage.";
        saveState();
        render();
      });
    }

    const addToCallForm = rootEl.querySelector('[data-form="add-to-call"]');
    if (addToCallForm) {
      addToCallForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const handle = String(new FormData(addToCallForm).get("handle") || "").trim();
        if (handle) addPersonToCall(handle);
      });
    }
  }

  // Public API
  function open() {
    isOpen = true;
    render();
  }

  function close() {
    isOpen = false;
    render();
  }

  function setTab(tab) {
    const allowed = ["friends", "chats", "communities", "notes", "calls"];
    if (allowed.includes(tab)) {
      activeTab = tab;
      render();
    }
  }

  window.BibleyCommunity = {
    open,
    close,
    setTab,
    startCall,
  };

  exposeCallHook();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureDom);
  } else {
    ensureDom();
  }
})();
