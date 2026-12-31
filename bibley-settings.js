(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !C) return;
  const K_SET = "bibley_settings_v2", K_FLAGS = "bibley_flags_v1";
  const APP_VER = "1.9", WEB_VER = "10.10.20";
  const ui = FX.ui, esc = ui.esc, toast = ui.toast;
  // saved data of the wrong shape (damaged or hand-edited) counts as missing, so one bad key can't stop the app opening
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); if (v == null) return d; if (Array.isArray(d)) return Array.isArray(v) ? v.filter(x => x != null) : d; if (d && typeof d === "object" && (typeof v !== "object" || Array.isArray(v))) return d; return v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast("Couldn't save: storage is full"); return false; } };
  const NAT = window.BibleyDeviceNative || null;
  const de = document.documentElement;

  const LOG = [];
  const logp = (lvl, msg) => { LOG.push(new Date().toISOString().slice(11, 19) + " " + lvl + " " + String(msg).slice(0, 300)); if (LOG.length > 200) LOG.shift(); };
  window.addEventListener("error", e => logp("error", (e.message || "") + " @" + (e.filename || "").split("/").pop() + ":" + (e.lineno || "")));
  window.addEventListener("unhandledrejection", e => logp("reject", e.reason && (e.reason.message || e.reason)));
  logp("info", "Settings module loaded (" + WEB_VER + ")");

  const sv = (d, extra) => '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + ">" + d + "</svg>";
  const BX_IC = {
    map: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/></svg>',
    time: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v17"/><circle cx="12" cy="7" r="1.8"/><circle cx="12" cy="13" r="1.8"/><circle cx="12" cy="19" r="1.4"/><path d="M14 7h5.5M4.5 13H10"/></svg>',
    img: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>',
    users: '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="16.5" cy="8" r="2.6"/><path d="M16 13c2.4 0 4 1.3 4.5 3.8"/></svg>'
  };
  const IC = {
    palette: sv('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.5 1.7-1.5H17a3.5 3.5 0 0 0 3.5-3.5c0-4.3-3.8-7.7-8.5-7.7z"/><circle cx="7.8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15" cy="7.6" r="1"/>'),
    book: sv('<path d="M12 6.5C10.4 5 8 4.5 4 4.5v14c4 0 6.4.5 8 2 1.6-1.5 4-2 8-2v-14c-4 0-6.4.5-8 2z"/><path d="M12 6.5v14"/>'),
    modes: sv('<circle cx="8" cy="8" r="3.5"/><circle cx="16" cy="16" r="3.5"/><path d="M14 4.5h5.5V10M4.5 14V19.5H10"/>'),
    layout: sv('<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M3.5 16h17M9 16v4.5M15 16v4.5"/>'),
    grid: sv('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    phone: sv('<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>'),
    moon: sv('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
    notes: sv('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z"/><path d="M6 3v18"/><path d="M10 8h6M10 12h6M10 16h4"/>'),
    audio: sv('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
    data: sv('<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12v6c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8v-6"/>'),
    lock: sv('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    info: sv('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>'),
    flask: sv('<path d="M9.5 3.5h5M10 3.5v6L4.8 18a1.8 1.8 0 0 0 1.6 2.5h11.2a1.8 1.8 0 0 0 1.6-2.5L14 9.5v-6"/><path d="M7.5 14.5h9"/>'),
    chev: '<svg class="bs-chev" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 6l6 6-6 6"/></svg>',
    back: sv('<path d="M14.5 6l-6 6 6 6"/>'),
    close: sv('<path d="M6 6l12 12M18 6L6 18"/>'),
    search: sv('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
    up: sv('<path d="M6.5 14.5L12 9l5.5 5.5"/>'), down: sv('<path d="M6.5 9.5L12 15l5.5-5.5"/>'),
    eye: sv('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    focus: sv('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.5"/>'),
    sunset: sv('<path d="M3 18.5h18M6.5 18.5a5.5 5.5 0 0 1 11 0M12 4.5v3M4.9 9.9l1.8 1.8M19.1 9.9l-1.8 1.8"/>'),
    child: sv('<circle cx="12" cy="6" r="2.5"/><path d="M8 21v-6.5L6 11l3-1.5h6l3 1.5-2 3.5V21M12 14.5V21"/>'),
    bulb: sv('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>'),
    study: sv('<path d="M3 8.5L12 4l9 4.5-9 4.5z"/><path d="M7 10.5v5c1.5 1.5 3 2 5 2s3.5-.5 5-2v-5M21 8.5v5.5"/>'),
    pray: sv('<path d="M12 3.5c-1 2-1.5 4-1.5 6.5L7 15.5 8.5 20h4l2.5-4.5V10c0-2.5-1-4.5-3-6.5z"/><path d="M12 3.5c1 2 1.5 4 1.5 6.5"/>'),
    cloud: sv('<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z"/><path d="M4 4l16 16"/>'),
    access: sv('<circle cx="12" cy="4.8" r="1.8"/><path d="M5 8.5l7 1.5 7-1.5M12 10v4.5M12 14.5L9 21M12 14.5l3 6.5"/>'),
    sun: sv('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>'),
    flame: sv('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>'),
    chip: sv('<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>'),
    chat: sv('<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8.5L6 20.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13.2h5"/>'),
    mem: sv('<path d="M12 4.5a7.5 7.5 0 1 0 7.5 7.5"/><path d="M12 8v4.2l2.8 1.7"/><path d="M16.5 4.8l3 .3-.3 3"/>'),
    callic: sv('<path d="M6.6 4.5h2.6l1.3 3.6-1.8 1.2a10 10 0 0 0 5.9 5.9l1.2-1.8 3.6 1.3v2.6a1.8 1.8 0 0 1-1.9 1.8C10.8 18.6 5.4 13.2 4.8 6.4a1.8 1.8 0 0 1 1.8-1.9z"/>'),
    trash: sv('<path d="M5 7h14M10 7V5h4v2M7 7l.8 12h8.4L17 7"/>'),
    shield: sv('<path d="M12 3.5l7 3v5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5v-5z"/>'),
    star: sv('<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>'),
    refresh: sv('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4"/>'),
    plus: sv('<path d="M12 5v14M5 12h14"/>'),
    user: sv('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.8 20c.9-3.6 3.7-5.6 7.2-5.6s6.3 2 7.2 5.6"/>'),
    wheel: sv('<ellipse cx="12" cy="19" rx="8.5" ry="2"/><path d="M9 16.8c-1.6-1.4-2.5-3.3-2.5-5.3 0-1.7.9-3 2.2-3.8.5-.3.8-.8.8-1.4V4.5h5v1.8c0 .6.3 1.1.8 1.4 1.3.8 2.2 2.1 2.2 3.8 0 2-.9 3.9-2.5 5.3"/><path d="M9.5 4.5h5"/>'),
    sync: sv('<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 4 4 0 0 1-.5 7.5z"/><path d="M10 13.5l2-2 2 2M12 11.5v5"/>')
  };

  const DEF = { themeMode: "", accent: "gold", face: "", width: "normal", margin: "m", vnum: "sup", layout: "paragraph",
    labels: true, dock: ["today", "scroll", "mb", "fellow", "plans", "notes", "writings", "progress", "calendar", "aa"], dockHidden: ["calendar"], density: "comfortable", radius: "soft", motion: "on",
    today: ["votd", "widgets", "wisdom", "continue", "focus", "plan", "recap", "links", "memory"], todayHidden: [], tts: 0.95,
    mode: "", modeBackup: null, modeOpts: {}, night: { on: false, type: "time", start: "21:30", end: "06:30" }, widgetCardHidden: false };
  const S = () => { const s = Object.assign({}, DEF, load(K_SET, {})); s.night = Object.assign({}, DEF.night, s.night || {}); s.modeOpts = s.modeOpts || {}; return s; };
  function setS(patch) { const s = Object.assign(load(K_SET, {}), patch); save(K_SET, s); applyAll(); }
  const flagsState = () => Object.assign({ unlocked: false, flags: {} }, load(K_FLAGS, {}));
  const prefs = () => FX.prefs.get();

  const FACES = [["source", "Source Serif", "'Source Serif 4', Georgia, serif", "serif"], ["georgia", "Classic serif", "Georgia, 'Noto Serif', 'Times New Roman', serif", "serif"],
    ["fraunces", "Fraunces", "'Fraunces', Georgia, serif", "serif"], ["sans", "System sans", "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", "sans"],
    ["condensed", "Condensed sans", "'Roboto Condensed', 'sans-serif-condensed', 'Arial Narrow', sans-serif", "sans"]];
  const ACCENTS = [["gold", "Gold", "#c9a867", "#8a6420"], ["sage", "Sage", "#9cb79a", "#4f7350"], ["slate", "Slate blue", "#93abd0", "#3f5f8c"], ["rose", "Clay rose", "#cf9f94", "#95544a"], ["lavender", "Lavender", "#ad9fd2", "#64568f"]];
  const THEMES = [["dark", "Dark", "#141b2e", "#e8e1d0"], ["light", "Light", "#fbfaf7", "#1d2230"], ["sepia", "Sepia", "#f4ecd8", "#3b2f22"], ["black", "True black", "#000000", "#e8e1d0"], ["system", "System", "linear", ""]];
  const PALETTES = [["sunset", "Sunset", "dark", true], ["aurora", "Aurora", "dark", true], ["ocean", "Ocean", "dark", false], ["forest", "Forest", "dark", false],
    ["rose", "Rose", "light", false], ["midnight", "Midnight", "dark", false], ["sand", "Sand", "light", false], ["crimson", "Crimson", "dark", false]];
  const CUSTOM_DEF = { accent: "#ffcf8a", bg: "#3d1768", bg2: "#c0571f", grad: true };
  const BT_KEYS = ["--bg", "--bg-header", "--bg-panel", "--ink", "--ink-dim", "--ink-faint", "--gold", "--gold-soft", "--border", "--panel-border",
    "--ui-hair", "--ui-surface", "--ui-surface-2", "--ui-press", "--st8-red", "--btm-bg1", "--btm-bg2"];
  const btHex = h => { h = String(h || "").trim().replace(/^#/, ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); if (!/^[0-9a-f]{6}$/i.test(h)) return null; return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const btStr = c => "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const btMix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const btLum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const btCon = (a, b) => { const x = btLum(a), y = btLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const btMin = (c, list) => Math.min.apply(null, list.map(b => btCon(c, b)));
  function btFix(c, toward, list, need) { let t = 0, out = c; while (btMin(out, list) < need && t < 1) { t = Math.min(1, t + 0.04); out = btMix(c, toward, t); } return out; }
  function btDerive(o) {
    const W = [255, 255, 255], K = [0, 0, 0];
    let b1 = btHex(o.bg) || [20, 27, 46], b2 = o.grad ? (btHex(o.bg2) || b1) : null;
    const acc0 = btHex(o.accent) || [201, 168, 103];
    const stops = () => b2 ? [b1, b2, btMix(b1, b2, 0.5), btMix(b1, b2, 0.35)] : [b1];
    const dark = btMin(W, stops()) >= btMin(K, stops());
    const ink = dark ? btMix(W, acc0, 0.06) : btMix([18, 18, 24], acc0, 0.12);
    const away = dark ? K : W;
    const dimOf = list => Math.min.apply(null, list.map(b => btCon(btMix(b, ink, 0.8), b)));
    for (let i = 0; i < 25 && dimOf(stops()) < 4.5; i++) { b1 = btMix(b1, away, 0.04); if (b2) b2 = btMix(b2, away, 0.04); }
    const mid = b2 ? btMix(b1, b2, 0.35) : b1;
    const header = btMix(b1, K, dark ? 0.22 : 0.05);
    const panel = btMix(mid, K, dark ? 0.12 : 0.03);
    const all = stops().concat([header, panel]);
    const gold = btFix(acc0, ink, all, 4.5);
    const red = btFix(dark ? [255, 138, 128] : [179, 38, 30], ink, all, 4.5);
    const g = btStr(gold), n = btStr(ink);
    const vars = { "--bg": btStr(mid), "--bg-header": btStr(header), "--bg-panel": btStr(panel), "--ink": n, "--ink-dim": n + "cc", "--ink-faint": n + "a3",
      "--gold": g, "--gold-soft": btStr(btMix(gold, ink, dark ? 0.45 : 0.3)), "--border": g + "45", "--panel-border": btStr(btMix(mid, ink, dark ? 0.18 : 0.15)),
      "--ui-hair": g + "2e", "--ui-surface": dark ? "#ffffff0d" : "#ffffff73", "--ui-surface-2": dark ? "#ffffff14" : "#ffffffa6", "--ui-press": g + "24",
      "--st8-red": btStr(red), "--btm-bg1": btStr(b1), "--btm-bg2": btStr(b2 || b1) };
    return { dark, grad: !!b2, vars, ratio: Math.round(btMin(ink, all) * 10) / 10 };
  }
  const customOf = s => { const c = Object.assign({}, CUSTOM_DEF, s.custom || {}); ["accent", "bg", "bg2"].forEach(k => { if (!btHex(c[k])) c[k] = CUSTOM_DEF[k]; }); c.grad = !!c.grad; return c; };
  function paletteState(id, custom) {
    if (id === "custom") { const d = btDerive(custom); return { palette: "custom", pbase: d.dark ? "dark" : "light", pcls: "btm-pal btm-custom " + (d.dark ? "btm-dk" : "btm-lt") + (d.grad ? " btm-grad" : ""), tv: d.vars, custom }; }
    const pl = PALETTES.find(x => x[0] === id); if (!pl) return null;
    return { palette: id, pbase: pl[2], pcls: "btm-pal btm-" + id + " " + (pl[2] === "dark" ? "btm-dk" : "btm-lt") + (pl[3] ? " btm-grad" : ""), tv: null };
  }
  function setPalette(id, custom) {
    const st = paletteState(id, custom || customOf(S())); if (!st) return;
    if (prefs().theme !== st.pbase) FX.prefs.set("theme", st.pbase);
    setS(Object.assign({ themeMode: "" }, st));
  }
  function clearPalette() { const cur = load(K_SET, {}); if (!cur.palette) return; ["palette", "pbase", "pcls", "tv"].forEach(k => delete cur[k]); save(K_SET, cur); applyAll(); }
  const paletteOn = (s, p) => !!(s.palette && s.pcls && s.pbase && (p.theme || "dark") === s.pbase && s.mode !== "night" && s.mode !== "prayer" && !(s.mode === "access" && modeOpts("access").contrast));
  const themeLabel = th => { const t = THEMES.find(x => x[0] === th) || PALETTES.find(x => x[0] === th); return th === "custom" ? "Custom" : (t || THEMES[0])[1]; };
  const mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  let applying = false;
  function currentTheme() { const s = S(); if (paletteOn(s, prefs())) return s.palette; if (s.themeMode === "black") return "black"; if (s.themeMode === "system") return "system"; return prefs().theme || "dark"; }
  function syncSystemTheme() {
    const s = S(); if (s.themeMode !== "system") return;
    const want = mq && !mq.matches ? "light" : "dark";
    if (prefs().theme !== want) FX.prefs.set("theme", want);
  }
  function afterPrefs() { if (!applying) applyAll(true); }
  function applyAll(fromPrefs) {
    applying = true;
    try {
      const s = S(), p = prefs(), fl = flagsState();
      const cls = new Set();
      if (s.themeMode === "black" && (p.theme || "dark") === "dark") cls.add("theme-black");
      const palOn = paletteOn(s, p);
      if (palOn) String(s.pcls).split(/\s+/).forEach(c => { if (/^btm-[a-z]+$/.test(c)) cls.add(c); });
      if (s.mode) cls.add("mode-" + s.mode);
      const mo = s.mode ? modeOpts(s.mode) : {};
      if (s.density === "compact") cls.add("bs-compact");
      if (s.radius && s.radius !== "soft") cls.add("bs-r-" + s.radius);
      if (s.motion && s.motion !== "on") cls.add("bs-motion-" + s.motion);
      if (s.width !== "normal") cls.add("bs-w-" + s.width);
      if (s.margin !== "m") cls.add("bs-m-" + s.margin);
      if (s.vnum !== "sup") cls.add("bs-vn-" + s.vnum);
      if (s.layout === "verse") cls.add("bs-verse-lines");
      if (!s.labels) cls.add("bs-nolabels");
      if (s.mode === "focus") { if (mo.dock) cls.add("bs-hide-dock"); if (mo.top) cls.add("bs-hide-top"); }
      if (s.mode === "night") { cls.add("bs-night-" + (mo.warmth || "med")); }
      if (s.mode === "kids") { if (mo.simple) cls.add("bs-simple-nav"); }
      if (s.mode === "study") { if (mo.lines) cls.add("bs-verse-lines"); if (mo.marks) cls.add("bs-study-marks"); }
      if (s.mode === "access") { if (mo.contrast) cls.add("bs-contrast"); if (mo.motion) cls.add("bs-motion-off"); }
      if (s.mode === "lowdata") { if (mo.fonts) cls.add("bs-sysfonts"); if (mo.motion) cls.add("bs-motion-off"); }
      Object.keys(fl.flags || {}).forEach(k => { if (fl.flags[k]) cls.add("flag-" + k); });
      [...de.classList].forEach(c => { if (/^(theme-black|mode-|bs-|flag-|btm-)/.test(c) && !cls.has(c)) de.classList.remove(c); });
      cls.forEach(c => de.classList.add(c));
      if (s.accent && s.accent !== "gold") de.setAttribute("data-accent", s.accent); else de.removeAttribute("data-accent");
      const face = FACES.find(f => f[0] === s.face);
      if (face) de.style.setProperty("--fx-verse-font", face[2]);
      if (s.mode === "night") { const dim = mo.dim == null ? 25 : mo.dim; de.style.setProperty("--bs-dim", String(dim / 100)); } else de.style.removeProperty("--bs-dim");
      ensureDim(s.mode === "night");
      const tv = palOn && s.palette === "custom" && s.tv && typeof s.tv === "object" ? s.tv : null;
      BT_KEYS.forEach(k => { if (tv && typeof tv[k] === "string") de.style.setProperty(k, tv[k]); else de.style.removeProperty(k); });
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta && cls.has("theme-black")) meta.setAttribute("content", "#000000");
      if (meta && palOn) { const hc = getComputedStyle(de).getPropertyValue("--bg-header").trim(); if (hc) meta.setAttribute("content", hc); }
      if (meta && s.mode === "night") meta.setAttribute("content", "#0f0b07");
      applyDock(s); applyTodayOrder();
    } catch (e) { logp("error", "applyAll " + e.message); }
    applying = false;
  }
  function ensureDim(on) {
    let d = document.querySelector(".bs-dim");
    if (on && !d) { d = document.createElement("div"); d.className = "bs-dim"; d.setAttribute("aria-hidden", "true"); document.body.appendChild(d); }
    if (!on && d) d.remove();
  }
  if (mq && mq.addEventListener) mq.addEventListener("change", () => { syncSystemTheme(); });

  const DOCK_NAMES = { today: "Today", scroll: "Scroll", mb: "My Bible", fellow: "Fellowship", plans: "Plans", notes: "Notes", writings: "Writings", progress: "Progress", calendar: "Calendar", aa: "Settings" };
  const NEW_HIDDEN_10 = ["calendar"];
  const addMissingTab = (order, k) => { if (k === "fellow" && order.includes("mb")) order.splice(order.indexOf("mb") + 1, 0, k); else if (k === "scroll") order.splice(Math.min(1, order.length), 0, k); else if (k !== "aa" && order.includes("aa")) order.splice(order.indexOf("aa"), 0, k); else order.push(k); };
  function applyDock(s) {
    const dock = document.querySelector(".fx-dock"); if (!dock) return;
    const order = (s.dock || DEF.dock).filter(k => DOCK_NAMES[k]); Object.keys(DOCK_NAMES).forEach(k => { if (!order.includes(k)) addMissingTab(order, k); });
    if (!s.dock10) { const cur = load(K_SET, {}); cur.dock10 = 1; cur.dockHidden = (cur.dockHidden || DEF.dockHidden).filter(k => !NEW_HIDDEN_10.includes(k)).concat(NEW_HIDDEN_10); save(K_SET, cur); s = Object.assign({}, s, cur); }
    let hidden = s.dockHidden || [];
    if (s.mode === "kids" && modeOpts("kids").simple) hidden = hidden.concat(["plans"]);
    order.forEach(k => { const b = dock.querySelector('[data-a="' + k + '"]'); if (b) { dock.appendChild(b); b.hidden = k !== "aa" && hidden.includes(k); b.classList.toggle("bs-off", b.hidden); } });
  }

  const TODAY_BASE = { votd: "Verse of the day", widgets: "Add widgets card", wisdom: "Daily dose of wisdom", continue: "Continue reading", focus: "Time with God", plan: "Streak & reading plan", recap: "Recap", links: "Shortcuts (My Bible, Plans, Settings)", memory: "Memory verses" };
  const TN = () => Object.assign({}, TODAY_BASE, window.BibleyTen ? window.BibleyTen.todayNames() : {});
  function todayParts(body) {
    const m = {};
    const kids = [...body.children];
    kids.forEach((el, i) => {
      if (el.classList.contains("fx-votd")) m.votd = [el];
      else if (el.classList.contains("fx-wis-slot") || el.classList.contains("fx-wis")) m.wisdom = [el];
      else if (el.classList.contains("fx-continue")) { m.continue = [el]; const nx = kids[i + 1]; if (nx && nx.classList.contains("fx-continue-gap")) m.continue.push(nx); }
      else if (el.classList.contains("dv-today-slot")) m.focus = [el];
      else if (el.classList.contains("fx-today-plan")) m.plan = [el];
      else if (el.classList.contains("rcs-today")) m.recap = [el];
      else if (el.classList.contains("fx-today-links")) m.links = [el];
      else if (el.matches('[data-a="memlist"]')) m.memory = [el];
      else if (el.classList.contains("bs-wcard")) m.widgets = [el];
      else if (el.dataset && el.dataset.tcard) m[el.dataset.tcard] = [el];
    });
    return m;
  }
  function applyTodayOrder() {
    const sheet = document.querySelector('.fx-sheet[data-view="today"]'); if (!sheet) return;
    const body = sheet.querySelector(".fx-sheet-body"); if (!body || !body.children.length) return;
    const s = S();
    if (!body.querySelector(".bs-wcard") && NAT && !s.widgetCardHidden && !(s.todayHidden || []).includes("widgets")) body.appendChild(widgetCard());
    const parts = todayParts(body);
    const order = (s.today || DEF.today).slice(); Object.keys(TN()).forEach(k => { if (!order.includes(k)) order.push(k); });
    const hidden = s.todayHidden || [];
    const focusFirst = s.mode === "prayer";
    const ord = focusFirst ? ["focus"].concat(order.filter(k => k !== "focus")) : order;
    ord.forEach(k => (parts[k] || []).forEach(el => { body.appendChild(el); el.classList.toggle("bs-off", hidden.includes(k)); }));
  }
  const todayObs = new MutationObserver(() => { const sh = document.querySelector('.fx-sheet[data-view="today"]'); if (sh && !sh.dataset.bsDone) {  } applyTodaySoon(); });
  let tq = 0; function applyTodaySoon() { clearTimeout(tq); tq = setTimeout(() => { todayObs.disconnect(); applyTodayOrder(); observeToday(); }, 30); }
  function observeToday() { const sh = document.querySelector(".fx-sheet"); if (sh) todayObs.observe(sh, { attributes: true, attributeFilter: ["data-view"], childList: true, subtree: false }), todayObs.observe(sh.querySelector(".fx-sheet-body"), { childList: true }); }
  const waitSheet = setInterval(() => { if (document.querySelector(".fx-sheet")) { clearInterval(waitSheet); observeToday(); applyTodayOrder(); } }, 400);
  let dockSeen = null; setInterval(() => { const d = document.querySelector(".fx-dock"); if (d && d !== dockSeen) { dockSeen = d; applyDock(S()); } }, 700);

  const WIDGETS = [["verse", "Verse of the Day", "Today's verse, opens the reader"], ["quick", "Bibley Quick", "Continue reading, streak, Today, Notes"], ["focus", "Time with God", "A 1x1 button that starts a session"], ["streak", "Streak & plan", "Your streak and plan progress"]];
  // Every preview does what its label says when tapped. Home-screen "Add" is only offered for widgets the installed
  // Android app really has: older apps turn any other kind into a Verse of the Day widget.
  const canPin = k => k === "verse" || k === "quick" || !!(NAT && NAT.widgetKinds && String(NAT.widgetKinds()).split(",").indexOf(k) >= 0);
  const RUN_LABEL = { focus: "Start", streak: "View" };
  function widgetMock(k) {
    const pl = FX.plan && FX.plan(); let st = 0; try { st = FX._test.streak().n || 0; } catch {}
    const tap = (run, cls, label, inner) => '<button type="button" class="' + cls + '" data-run="' + run + '" aria-label="' + label + '">' + inner + "</button>";
    if (k === "verse") return tap("votd", "bs-wm v", "Read today\u2019s verse", '<span class="eb">' + IC.sun + 'Verse of the day</span><span class="tx">Today\u2019s verse</span><span class="rf"></span>');
    if (k === "quick") return '<div class="bs-wm q"><div class="hd"><b>Bibley</b>' + tap("streak", "st", "Show streak", IC.flame + (st ? st + "-day" : "Streak")) + "</div>" + tap("continue", "ct", "Continue reading", IC.book + "<span>Continue reading</span>") +
      '<div class="bt">' + tap("today", "qb", "Open Today", "Today") + tap("notes", "qb", "Open Notes", "Notes") + "</div></div>";
    if (k === "focus") return tap("focus", "bs-wm f", "Start Time with God", IC.moon + "<span>Pray</span>");
    return tap("streak", "bs-wm s", "Show streak and plan progress", '<span class="n">' + st + '</span><span class="l">day streak</span><span class="bar"><i style="width:' + (pl ? pl.pct : 0) + '%"></i></span><span class="p">' + esc(pl ? "Day " + pl.day + " of " + pl.total : "No plan yet") + "</span>");
  }
  function runWidget(a) {
    const go = () => { if (window.BibleyDevice) window.BibleyDevice.run(a); else toast("Still loading, try again"); };
    if (root && root.classList.contains("open")) close(go); else go();
  }
  function wireWidgets(el) {
    el.querySelectorAll("[data-run]").forEach(b => b.onclick = () => runWidget(b.dataset.run));
    el.querySelectorAll("[data-pin]").forEach(b => b.onclick = () => pinWidget(b.dataset.pin));
    const v = el.querySelector(".bs-wm.v");
    if (v && window.BibleyDevice) window.BibleyDevice._test.votd().then(x => { if (!x) return; v.querySelector(".rf").textContent = x.ref; if (x.text) v.querySelector(".tx").textContent = "\u201c" + x.text + "\u201d"; }).catch(() => {});
  }
  const widgetNote = () => canPin("focus") && canPin("streak") ? "" : "Tap a widget to use it. Time with God and Streak & plan open inside Bibley; they don\u2019t have home-screen widgets yet.";
  function pinWidget(k) {
    if (!NAT || !NAT.pinWidget) { toast("Widgets are available in the Android app"); return; }
    if (!canPin(k)) return;
    let r = ""; try { r = NAT.pinWidget(k); } catch (e) { r = "error"; }
    if (r === "requested") toast("Choose where to put it on your home screen");
    else toast("Long-press your home screen, tap Widgets, then find Bibley", 4200);
  }
  function widgetCard() {
    const el = document.createElement("div"); el.className = "fx-card bs-wcard";
    el.innerHTML = '<div class="bs-wc-h"><div class="fx-eyebrow">' + IC.grid + 'Home-screen widgets</div><button type="button" class="bs-x" aria-label="Hide this card">' + IC.close + '</button></div>' +
      '<p class="fx-muted bs-wc-p">Keep today\'s verse and your streak one glance away.</p><div class="bs-wc-row">' +
      WIDGETS.map(w => '<div class="bs-wc-it">' + widgetMock(w[0]) + "<span>" + esc(w[1]) + "</span>" + (canPin(w[0]) ? '<button type="button" class="em" data-pin="' + w[0] + '">' + IC.plus + "Add</button>" : '<button type="button" class="em" data-run="' + w[0] + '">' + RUN_LABEL[w[0]] + "</button>") + "</div>").join("") + "</div>" + (widgetNote() ? '<p class="fx-muted bs-wc-p">' + esc(widgetNote()) + "</p>" : "");
    el.querySelector(".bs-x").onclick = () => { setS({ widgetCardHidden: true }); el.remove(); toast("Hidden. Find widgets in Settings any time"); };
    wireWidgets(el);
    return el;
  }
  function pushPlanToWidgets() {
    if (!NAT || !NAT.setWidgetData) return;
    if (window.BibleyWidgetData && window.BibleyWidgetData.send(true)) return;
    try { const pl = FX.plan(); let st = 0; try { st = FX._test.streak().n || 0; } catch {}
      const pos = load("bible_last_pos_v1", null);
      NAT.setWidgetData(JSON.stringify({ cont: pos && C.BOOKS[pos.bookIdx] ? ui.refOf(pos.bookIdx, pos.chapter) : "", streak: st, plan: pl ? pl.name : "", planDay: pl ? pl.day : 0, planTotal: pl ? pl.total : 0, planPct: pl ? pl.pct : 0 }));
    } catch (e) { logp("warn", "widget data " + e.message); }
  }

  const MODES = [
    { id: "focus", name: "Focus", sub: "Just the words. Hides the bottom bar and extra buttons.", ic: IC.focus, opts: [["dock", "Hide the bottom bar", true], ["top", "Hide extra top-bar buttons", true]] },
    { id: "night", name: "Night", sub: "Warm, dim and easy on the eyes after dark.", ic: IC.moon, opts: [["warmth", "Warmth", "med", [["low", "Low"], ["med", "Medium"], ["high", "High"]]], ["dim", "Dim the screen", 25, "range"]] },
    { id: "kids", name: "Simple", sub: "Bigger text and fewer buttons. Good for kids.", ic: IC.child, opts: [["size", "Bigger text", true], ["simple", "Simpler navigation", true]] },
    { id: "study", name: "Study", sub: "Verse numbers, one verse per line, notes marked.", ic: IC.study, opts: [["lines", "One verse per line", true], ["marks", "Mark notes and highlights clearly", true]] },
    { id: "prayer", name: "Prayer", sub: "Calm colours, Time with God first on Today.", ic: IC.pray, opts: [["start", "Open Time with God when turned on", true]] },
    { id: "lowdata", name: "Low data", sub: "System fonts and no animations. Offline Bibles work as usual.", ic: IC.cloud, opts: [["fonts", "Use system fonts", true], ["motion", "Turn off animations", true]] },
    { id: "access", name: "Accessibility", sub: "Large text, high contrast and reduced motion.", ic: IC.access, opts: [["size", "Large text", true], ["contrast", "High contrast", true], ["motion", "Reduce motion", true]] }
  ];
  function modeOpts(id) {
    const m = MODES.find(x => x.id === id); const o = {}; if (!m) return o;
    m.opts.forEach(op => o[op[0]] = op[2]);
    return Object.assign(o, (S().modeOpts || {})[id] || {});
  }
  function modePrefPatch(id, o) {
    const p = prefs();
    if (id === "kids" && o.size) return { size: Math.max(p.size, 22) };
    if (id === "access" && o.size) return { size: Math.max(p.size, 24) };
    if (id === "night" || id === "prayer") return { theme: "dark" };
    return {};
  }
  function setMode(id, opts) {
    const s = S();
    if (s.mode) {
      const b = s.modeBackup || {};
      Object.keys(b.prefs || {}).forEach(k => FX.prefs.set(k, b.prefs[k]));
      if (b.themeMode !== undefined) { const cur = load(K_SET, {}); cur.themeMode = b.themeMode; save(K_SET, cur); }
    }
    if (!id) { setS({ mode: "", modeBackup: null, modeAuto: false }); return; }
    const o = modeOpts(id), patch = modePrefPatch(id, o), p = prefs(), back = { prefs: {} };
    Object.keys(patch).forEach(k => back.prefs[k] = p[k]);
    if (id === "night" || id === "prayer") back.themeMode = S().themeMode;
    const extra = { mode: id, modeBackup: back, modeAuto: !!(opts && opts.auto) };
    if (id === "night" || id === "prayer") extra.themeMode = "";
    const cur = Object.assign(load(K_SET, {}), extra); save(K_SET, cur);
    Object.keys(patch).forEach(k => FX.prefs.set(k, patch[k]));
    applyAll();
    if (id === "prayer" && o.start && !(opts && opts.quiet) && window.BibleyDevice) setTimeout(() => close(() => window.BibleyDevice.openFocus()), 200);
  }
  function setModeOpt(id, k, v) {
    const s = load(K_SET, {}); s.modeOpts = s.modeOpts || {}; s.modeOpts[id] = Object.assign({}, s.modeOpts[id] || {}, { [k]: v }); save(K_SET, s);
    if (S().mode === id && (k === "size")) { setMode(id, { quiet: true }); return; }
    applyAll();
  }
  const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
  function sunsetMin(d) {
    const lon = -d.getTimezoneOffset() / 60 * 15, lat = 38 * Math.PI / 180;
    const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
    const decl = 23.44 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + doy) / 365);
    const ha = Math.acos(Math.max(-1, Math.min(1, (Math.sin(-0.833 * Math.PI / 180) - Math.sin(lat) * Math.sin(decl)) / (Math.cos(lat) * Math.cos(decl))))) * 180 / Math.PI;
    const tzLon = -d.getTimezoneOffset() / 60 * 15;
    return Math.round(720 + ha * 4 + (tzLon - lon) * 4);
  }
  const fmtMin = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ":" + String(mm).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
  function nightWindow(now) {
    const n = S().night; const start = n.type === "sunset" ? sunsetMin(now) : toMin(n.start), end = toMin(n.end);
    const t = now.getHours() * 60 + now.getMinutes();
    return start <= end ? (t >= start && t < end) : (t >= start || t < end);
  }
  function nightTick() {
    const s = S(); if (!s.night.on) return;
    const inside = nightWindow(new Date());
    if (inside && !s.mode && s.nightSkip !== new Date().toDateString()) { setMode("night", { auto: true }); toast("Night mode is on for the evening"); }
    else if (!inside && s.mode === "night" && s.modeAuto) setMode("");
  }
  setInterval(nightTick, 60000);

  const FLAGS = [["reader", "Test new reader layout", "A centered column with a quieter chapter heading"], ["floatnav", "Test floating bottom bar", "The bottom bar floats as a rounded bar"],
    ["bigtitles", "Test large-title headers", "Bigger titles on sheets and Settings pages"], ["compactcards", "Test compact verse cards", "Tighter rows in lists, My Bible and the notebook"],
    ["newtoday", "Test new Today layout", "Shortcuts as a 2-column grid, bigger verse card"]];
  function setFlag(k, v) { const f = flagsState(); f.flags[k] = !!v; save(K_FLAGS, f); applyAll(); logp("info", "flag " + k + "=" + !!v); }

  let root = null, stack = [], depth = 0;
  function build() {
    if (root) return;
    root = document.createElement("section"); root.className = "bs-root"; root.setAttribute("role", "dialog"); root.setAttribute("aria-label", "Settings");
    root.innerHTML = '<div class="bs-head"><button type="button" class="bs-hb bs-back" aria-label="Back">' + IC.back + '</button><div class="bs-title">Settings</div><button type="button" class="bs-hb bs-close" aria-label="Close">' + IC.close + '</button></div><div class="bs-body"></div>';
    document.body.appendChild(root);
    root.querySelector(".bs-back").onclick = () => history.back();
    root.querySelector(".bs-close").onclick = () => close();
    window.addEventListener("popstate", e => {
      if (!root.classList.contains("open")) return;
      const st = e.state && e.state.bibleySettings;
      if (!st) { hide(); return; }
      if (st < stack.length) { stack = stack.slice(0, st); render(); }
    });
  }
  function open(page, anchor) {
    build();
    const sh = document.querySelector(".fx-sheet.open");
    if (sh && !root.classList.contains("open")) {
      let done = false; const go = () => { if (done) return; done = true; window.removeEventListener("popstate", go); setTimeout(() => open(page, anchor), 20); };
      window.addEventListener("popstate", go); setTimeout(go, 400); closeSheetSafe(); return;
    }
    if (!root.classList.contains("open")) { stack = []; root.classList.add("open"); }
    nav(page || "home", anchor);
  }
  const PAGE_ALIAS = { appearance: "pw-look", layout: "pw-homenav", welcome: "pw-welcome", appbg: "appbg" };
  function nav(page, anchor) {
    if (PAGE_ALIAS[page]) { anchor = anchor || PAGE_ALIAS[page]; page = "potter"; }
    const g = page === "potter" && anchor ? pwGroup(anchor) : null;
    if (g) {
      const top = stack[stack.length - 1];
      if (!top || !/^potter(:|$)/.test(top.page)) { stack.push({ page: "potter", anchor: null }); try { history.pushState({ bibleySettings: stack.length }, ""); } catch {} }
      page = "potter:" + g[0]; if (/^pw-(look|text|homenav|home|welcome|open|tester)$/.test(anchor)) anchor = null;
    }
    stack.push({ page, anchor }); try { history.pushState({ bibleySettings: stack.length }, ""); } catch {}
    render();
  }
  function hide() { if (!root) return; root.classList.remove("open"); stack = []; }
  function close(then) {
    if (!root || !root.classList.contains("open")) { if (typeof then === "function") then(); return; }
    const n = stack.length; hide();
    if (typeof then === "function") { let done = false; const run = () => { if (done) return; done = true; window.removeEventListener("popstate", onp); setTimeout(then, 30); }; const onp = () => run(); window.addEventListener("popstate", onp); setTimeout(run, 450); }
    if (n) try { history.go(-n); } catch {}
  }
  function closeSheetSafe() { try { ui.closeSheet(); } catch {} }
  function render() {
    const top = stack[stack.length - 1]; if (!top) return;
    const pg = PAGES[top.page] || PAGES.home;
    root.dataset.page = top.page;
    root.querySelector(".bs-title").textContent = typeof pg.title === "function" ? pg.title() : pg.title;
    root.querySelector(".bs-back").style.visibility = stack.length > 1 ? "visible" : "hidden";
    const body = root.querySelector(".bs-body"); body.innerHTML = ""; body.scrollTop = 0;
    const el = document.createElement("div"); el.className = "bs-page"; body.appendChild(el);
    pg.render(el);
    if (top.anchor) setTimeout(() => { const a = el.querySelector('[data-anchor="' + top.anchor + '"]'); if (a) { a.scrollIntoView({ block: /^pw-/.test(top.anchor) ? "start" : "center" }); a.classList.add("bs-flash"); setTimeout(() => a.classList.remove("bs-flash"), 1600); } }, 60);
  }
  const rerender = () => { const top = stack[stack.length - 1]; if (top) top.anchor = null; const b = root.querySelector(".bs-body"), y = b.scrollTop; render(); b.scrollTop = y; };

  // 2026-12-28 the official Bibley Discord: an ordinary link (new tab, rel=noopener) styled as a settings row
  const DISCORD_URL = "https://discord.gg/caHK2bFAA";
  const DISCORD_IC = '<svg class="ui-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M8.6 6.9a13.5 13.5 0 0 1 6.8 0l.7-1.3a11.8 11.8 0 0 1 3.4 1.1c1.8 2.7 2.6 5.8 2.3 9.2a12.4 12.4 0 0 1-3.8 1.9l-1-1.5"/><path d="M8.6 6.9l-.7-1.3a11.8 11.8 0 0 0-3.4 1.1C2.7 9.4 1.9 12.5 2.2 15.9a12.4 12.4 0 0 0 3.8 1.9l1-1.5"/><path d="M6.6 15.3c3.4 1.6 7.4 1.6 10.8 0"/><path d="M9 11.4v1.2M15 11.4v1.2"/></svg>';
  const EXT_IC = '<svg class="ui-ic bs-ext" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4.5h5.5V10M19.5 4.5L11 13M17 14v5.5H4.5V7H10"/></svg>';
  const discordRow = () => '<a class="bs-row bs-link" href="' + DISCORD_URL + '" target="_blank" rel="noopener noreferrer" data-anchor="discord"><span class="bs-ic">' + DISCORD_IC + '</span><span class="bs-t">Join the Bibley Discord<small>Chat with the Bibley community, share ideas, get help</small></span>' + EXT_IC + "</a>";
  const row = (o) => '<button type="button" class="bs-row" data-go="' + (o.go || "") + '"' + (o.ga ? ' data-ga="' + o.ga + '"' : "") + (o.anchor ? ' data-anchor="' + o.anchor + '"' : "") + (o.act ? ' data-act="' + o.act + '"' : "") + '><span class="bs-ic">' + o.ic + '</span><span class="bs-t">' + esc(o.t) + (o.s ? "<small>" + esc(o.s) + "</small>" : "") + "</span>" + (o.right || IC.chev) + "</button>";
  const sw = (k, on, dis) => '<label class="dv-sw bs-sw"><input type="checkbox" data-sw="' + k + '"' + (on ? " checked" : "") + (dis ? " disabled" : "") + '><span></span></label>';
  const swRow = (k, t, sub, on, anchor, ic) => '<div class="bs-row bs-static"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + ">" + (ic ? '<span class="bs-ic">' + ic + "</span>" : "") + '<span class="bs-t">' + esc(t) + (sub ? "<small>" + esc(sub) + "</small>" : "") + "</span>" + sw(k, on) + "</div>";
  const seg = (k, val, opts) => '<div class="fx-seg bs-seg" data-seg="' + k + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '" class="' + (String(val) === String(v) ? "on" : "") + '">' + l + "</button>").join("") + "</div>";
  const group = (label, inner, anchor) => '<div class="bs-group"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + ">" + (label ? '<div class="bs-gl">' + esc(label) + "</div>" : "") + '<div class="bs-card">' + inner + "</div></div>";
  const field = (label, inner, anchor, right) => '<div class="bs-field"' + (anchor ? ' data-anchor="' + anchor + '"' : "") + '><div class="bs-fl"><span>' + esc(label) + "</span>" + (right ? "<b>" + right + "</b>" : "") + "</div>" + inner + "</div>";
  function wire(el, handlers) {
    el.querySelectorAll("[data-go]").forEach(b => { if (b.dataset.go) b.onclick = () => nav(b.dataset.go, b.dataset.ga || undefined); });
    el.querySelectorAll("[data-act]").forEach(b => b.onclick = () => handlers.act && handlers.act(b.dataset.act, b));
    el.querySelectorAll("[data-sw]").forEach(i => i.onchange = () => handlers.sw && handlers.sw(i.dataset.sw, i.checked, i));
    el.querySelectorAll("[data-seg]").forEach(sg => sg.querySelectorAll("button").forEach(b => b.onclick = () => { sg.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); handlers.seg && handlers.seg(sg.dataset.seg, b.dataset.v, b); }));
  }

  const INDEX = [
    ["Tips", "tips help guide guides how to features shortcuts faq tutorial learn search", "tips", ""],
    ["Settings guide (video)", "settings guide video tour watch how to customize walkthrough tutorial", "tips", "guide"],
    ["Get the Bibley app", "get app download install android apk desktop windows mac linux iphone ipad home screen", "getapp", ""],
    ["Join the Bibley Discord", "discord community chat server join bibley discord help feedback", "about", "discord"],
    ["Offline Bibles", "offline bibles save for offline download translation saved no internet storage kjv bsb web", "offline", ""],
    ["Account & Cloud Sync", "account cloud sync database sql sqlite login log in sign in signin sign up signup register create account username backup restore devices new phone password", "account", "acct"],
    ["Download or restore a backup", "backup download restore move my account new server moving migrate migration transfer", "account", "acct"],
    ["Request unlimited Bibley Cloud", "request unlimited bibley cloud ai limit 100 replies per day quota daily ai budget", "account", "acctai"],
    ["Sync now", "sync now cloud backup database refresh", "account", "acct"], ["Auto-sync", "auto sync automatic cloud", "account", "acct"],
    ["Change password", "change password account login", "account", "acct"], ["Sign out", "sign out log out logout account", "account", "acct"], ["Delete account", "delete account remove cloud data database privacy", "account", "acct"],
    ["Theme", "dark light sepia black system colour color", "appearance", "theme"], ["Colour themes", "colour color themes palette sunset gradient purple orange aurora teal violet ocean blue forest green rose pink midnight sand crimson red custom background", "appearance", "palettes"], ["Accent colour", "accent color gold sage blue rose lavender", "appearance", "accent"],
    ["Font", "font family typeface serif sans", "appearance", "font"], ["Text size", "font size bigger smaller large", "appearance", "size"],
    ["Line spacing", "line height spacing", "appearance", "lh"], ["Text width", "width column measure", "appearance", "width"], ["Margins", "margin padding edges", "appearance", "margin"],
    ["Card density", "compact comfortable density", "appearance", "density"], ["Corner roundness", "corners round radius square", "appearance", "radius"],
    ["Animations", "motion animation reduce", "appearance", "motion"], ["Reset appearance", "reset default", "appearance", "reset"],
    ["Verse numbers", "verse number style superscript inline hidden", "reading", "vnum"], ["Paragraph or verse per line", "layout paragraph lines", "reading", "layout"],
    ["Section headings", "sections headings titles chapter split", "reading", "sections"], ["Section context", "section context background notes headings", "reading", "sectionctx"],
    ["Bible version", "translation version kjv web nkjv nlt nasb", "reading", "version"],
    ["Modes", "modes presets", "modes", ""], ["Focus mode", "focus distraction", "modes", "m-focus"], ["Night mode", "night dark warm dim", "modes", "m-night"],
    ["Simple mode", "kids simple child", "modes", "m-kids"], ["Study mode", "study cross references notes", "modes", "m-study"], ["Prayer mode", "prayer pray", "modes", "m-prayer"],
    ["Low data mode", "low data offline", "modes", "m-lowdata"], ["Accessibility mode", "accessibility large high contrast", "modes", "m-access"],
    ["Night mode schedule", "schedule sunset auto night time", "modes", "sched"],
    ["Bottom bar", "bottom bar tabs reorder dock", "home", "dock"], ["Bottom bar labels", "labels", "home", "labels"], ["Today cards", "today home cards reorder", "home", "today"],
    ["Widgets", "widget home screen add", "widgets", ""], ["Notifications", "notifications quiet hours pause dnd do not disturb", "device", ""], ["Quiet hours", "quiet hours", "device", ""],
    ["Time with God", "time with god prayer timer dnd do not disturb", "device", ""], ["Daily verse notification", "daily verse reminder notification", "device", ""],
    ["Study AI depth", "ai depth simple deep explain", "study", "depth"], ["Study Notebook", "notes notebook", "study", "nb"], ["Writing helper", "writing helper get feedback ai opinion critique review my writing clarity theology check tone grammar suggestions coach notebook writings turn off hide", "study", "whhelper"], ["Proverb maker", "proverb maker proverbs saying wisdom verses paragraph unified ai notebook turn off hide", "study", "whproverb"], ["Memory verses", "memorize memory", "study", "mem"],
    ["Reading plans", "plans streak", "study", "plans"],
    ["Memory verses", "memory verses memorize memorise memorization flashcards flash cards spaced repetition review due scripture memory learn by heart", "study", "mvon"],
    ["Memory verse daily goal", "memory verses daily goal reviews per day target", "study", "mvgoal"],
    ["Memory verse translation", "memory verses translation version kjv which bible", "study", "mvtr"], ["Read aloud speed", "audio speech voice read aloud speed tts", "audio", "tts"], ["Clean up my microphone (voiceclean)", "microphone mic noise cleanup voiceclean denoise hum voice clean", "audio", "voiceclean"], ["Recorded narration when available", "recorded narration human voice audio bible bsb web berean world english barry hays david williams mp3 listen read aloud", "audio", "narration"], ["Audio Bible", "audio bible listen player voice bibley voice kokoro heart narrator dramatized drama keep playing next chapter", "audio", "drama"], ["Read aloud voice", "bibley voice natural human voice reader read aloud audio narrator", "audio", "voice"],
    ["Export backup", "backup export save", "data", "export"], ["Import backup", "backup import restore", "data", "import"], ["Storage used", "storage space", "data", "usage"],
    ["AI Engine", "ai engine bibley agents agent bibley 3.0 on-device on device local ai offline ai webllm webgpu cpu wasm model verse lookup teachings augustine calvin", "aiengine", "aimode"], ["Bibley Agents", "bibley agents agent on-device model local offline ai", "aiengine", "aiagents"], ["Bibley 3.0 (Hebrew & Greek)", "bibley 3.0 hebrew greek strong's dictionary define word original language recommended lite mode full model download", "aiengine", "aimodel1"], ["Use full model / Lite mode", "lite mode full model look-ups only download language model lag slow phone", "aiengine", "aimodel1"], ["Teachings in on-device answers", "teachings theology doctrine augustine confessions calvin institutes historic christian writers on-device ai sources", "aiengine", "aidl"], ["Clear local model cache", "clear delete local model cache bibley 2.1 storage", "aiengine", "aidl"],
    ["Chat history", "chat history calls conversations past delete", "history", ""], ["What Bibley remembers", "memory remember forget facts ai", "memory", ""],
    ["Compare differences", "compare diff differences parallel translations highlight words percent", "reading", "cmpdiff"],
    ["Church Fathers", "church fathers library patristic early church augustine athanasius irenaeus justin tertullian origen cyprian chrysostom basil gregory ambrose jerome leo damascus confessions city of god portraits hide show turn off", "reading", "cfafathers"],
    ["Summa Theologica", "summa theologica theologiae thomas aquinas questions articles catena aurea golden chain gospels library hide show turn off", "reading", "cfasumma"],
    ["Study tools", "study tools word study strongs greek hebrew cross references fathers commentary red letters", "reading", "studytools"],
    ["Word study", "word study strongs strong's concordance greek hebrew original language lexicon definition transliteration interlinear kjv tap a word", "reading", "stwords"],
    ["Cross-references", "cross references crossrefs related verses treasury of scripture knowledge tsk openbible", "reading", "stxref"],
    ["Fathers on this verse", "fathers on this verse church fathers aquinas summa catena aurea golden chain quotes citations what the fathers said patristic", "reading", "stfathers"],
    ["Red letters", "red letters red letter words of jesus christ red text", "reading", "stred"],
    ["Commentaries", "commentaries commentary matthew henry concise jamieson fausset brown jfb notes explanation", "reading", "stcomm"],
    ["Reading progress", "reading progress percent percentage bible read chapters read verses read books read mark read tick off check off ot nt old new testament how much have i read", "study", "pgon"],
    ["Mark what I've read", "mark what i've read read outside the app elsewhere add books chapters verses i read already paper bible church", "study", "pgon"],
    ["Reset reading progress", "reset reading progress clear chapters read marks start over", "study", "pgreset"],
    ["Recap", "recap daily weekly monthly yearly summary stats statistics history progress time streak week month year review wrapped", "study", "recap"], ["Your year", "year in review yearly recap wrapped story share image", "study", "recapyear"], ["Recap cards on Today", "recap today card yesterday month year", "study", "rctoday"], ["Recap week starts on", "week start sunday monday recap calendar", "study", "recapweek"],
    ["Maps & timelines", "maps map bible lands places routes exodus abraham paul journeys missionary rome jesus ministry galilee timelines timeline kings judges prophets patriarchs early church places in this chapter hide show turn off", "explore", "bxmaps"],
    ["Verse images", "verse image picture wallpaper share background canvas png make image turn off hide", "explore", "bximages"],
    ["Friends & groups", "friends friend requests feed activity encourage encouragement reading groups group plan discussion social community turn off hide", "explore", "bxfriends"],
    ["Share my reading with friends", "share my reading friends activity privacy feed read chapters", "explore", "bxshare"],
    ["Smart verse search", "smart verse search bibley search find verses by meaning semantic search describe a verse download offline", "aiengine", "vsearch"],
    ["Privacy", "privacy data ai", "privacy", ""], ["What's new", "whats new changelog updates", "about", "wn"], ["Version", "version about build", "about", "ver"],
    ["Bibley Cloud", "bibley cloud 3.0 4.0 server ai model 100 replies per day limit online", "aiengine", "aiswitch"], ["Bibley API", "bibley api pro flash plus cloud model online", "aiengine", "aiswitch"],
    ["Offline AI", "offline ai on device bibley 3.0 4.0 no internet", "aiengine", "aiagents"],
    ["Offline AI (Gemma)", "gemma google offline ai on-device on device model manager download local private llama.cpp", "aiengine", "gemma"]
  ];
  const canCheckUpdate = () => !!(window.AndroidApp && typeof window.AndroidApp.checkForUpdate === "function");
  if (canCheckUpdate()) INDEX.push(["Check for updates", "check for updates update app new version android apk", "about", "upd"]);
  const PG_NAMES = { offline: "Offline Bibles", tips: "Tips", getapp: "Get the Bibley app", account: "Account & Cloud Sync", aiengine: "Bibley AI \u00b7 AI Engine", appearance: "Appearance", reading: "Reading", modes: "Modes", home: "Home & navigation", widgets: "Widgets", device: "Notifications & device", study: "Study & notes", audio: "Audio", data: "Data & backup", privacy: "Privacy", about: "About", tester: "Tester", explore: "Maps, images & friends", appbg: "Tester \u00b7 App background", potter: "The Potter\u2019s Wheel" };
  const PW_READ = ["vnum", "layout", "sections", "sectionctx", "stred"];
  INDEX.forEach(r => { if (r[2] === "appearance" || r[2] === "home" || (r[2] === "reading" && PW_READ.includes(r[3]))) r[2] = "potter"; });
  INDEX.unshift(["The Potter\u2019s Wheel", "potters wheel potter customize customise customization personalize personalise make it yours look style shape appearance colours", "potter", ""]);
  INDEX.push(["Verse wallpaper", "verse wallpaper lock screen home screen phone background picture", "potter", "wallpaper"], ["Classic reading sheet", "classic quick reading sheet old settings size font theme", "potter", "classic"]);

  const modeName = () => { const s = S(); const m = MODES.find(x => x.id === s.mode); return m ? m.name + " mode is on" : "Focus, Night, Simple, Study and more"; };
  const PAGES = {};
  PAGES.home = { title: "Settings", render(el) {
    const s = S(), fl = flagsState(), p = prefs();
    const th = themeLabel(currentTheme());
    el.innerHTML = '<div class="bs-search">' + IC.search + '<input type="search" placeholder="Search settings" aria-label="Search settings"></div><div class="bs-results" hidden></div><div class="bs-groups">' +
      (s.mode ? '<div class="bs-banner">' + (MODES.find(m => m.id === s.mode) || {}).ic + "<span>" + esc(modeName()) + '</span><button type="button" class="fx-btn small" data-act="modeoff">Turn off</button></div>' : "") +
      group("Account", row({ ic: IC.user, t: "Account & Cloud Sync", s: acctSub(), go: "account", right: acctBadge() + IC.chev })) +
      group("Help", row({ ic: IC.bulb, t: "Tips", s: "Search features, guides & shortcuts", go: "tips" }) +
        (window.BibleyGetApp && !window.BibleyGetApp.inApp() ? row({ ic: IC.phone, t: "Get the Bibley app", s: window.BibleyGetApp.subtitle(), go: "getapp", anchor: "getapp" }) : "")) +
      group("Look & feel", row({ ic: IC.wheel, t: "The Potter\u2019s Wheel", s: "Shape Bibley your way \u00b7 " + th + " \u00b7 " + p.size + "px \u00b7 " + ((FACES.find(f => f[0] === s.face) || (p.font === "sans" ? FACES[3] : FACES[0]))[1]), go: "potter", anchor: "potter" }) +
        row({ ic: IC.book, t: "Reading", s: "Bible version, libraries, study tools, offline", go: "reading" })) +
      group("Device", (window.BibleyFocusUI ? (() => { const f = window.BibleyFocusUI.get(); return swRow("focus", "Focus mode", "", f.on, "focus", window.BibleyFocusUI.icon) + (f.needsAccess ? '<div class="bs-bf-ask"><span>' + esc(window.BibleyFocusUI.ask) + '</span><button type="button" class="fx-btn small primary" data-act="focusallow">Allow</button></div>' : ""); })() : "") + (NAT ? row({ ic: IC.grid, t: "Widgets", s: "Add widgets to your home screen", go: "widgets" }) : "") +
        row({ ic: IC.phone, t: "Notifications & device", s: "Quiet hours, pause, Time with God", go: "device" })) +
      group("Study", row({ ic: IC.notes, t: "Study & notes", s: "Notebook, AI depth, plans, memory verses", go: "study" }) +
        row({ ic: IC.audio, t: "Audio", s: "Voice and read aloud speed", go: "audio" })) +
      group("Bibley AI", row({ ic: IC.chip, t: "AI Engine", s: window.BibleyLocalAI && window.BibleyLocalAI.label ? window.BibleyLocalAI.label() : "Bibley 3.0", go: "aiengine" }) + row({ ic: IC.chat, t: "Chat history", s: "Open or delete past chats and calls", go: "history" }) +
        row({ ic: IC.mem, t: "What Bibley remembers", s: memSub(), go: "memory" })) +
      group("Explore & share", row({ ic: BX_IC.map, t: "Maps, images & friends", s: "Bible maps, timelines, verse images, friends & groups", go: "explore" })) +
      group("Community", discordRow()) +
      group("Your data", row({ ic: IC.data, t: "Data & backup", s: "Export or import everything", go: "data" }) +
        row({ ic: IC.shield, t: "Privacy", s: "What stays on this phone", go: "privacy" })) +
      group("", row({ ic: IC.info, t: "About Bibley", s: "Version " + APP_VER + " \u00b7 What's new", go: "about" }) +
        (fl.unlocked ? row({ ic: IC.flask, t: "Tester", s: "Experimental UI and tools", go: "tester", right: '<span class="bs-tag">Labs</span>' + IC.chev }) : "")) +
      "</div>";
    const inp = el.querySelector("input"), res = el.querySelector(".bs-results"), grp = el.querySelector(".bs-groups");
    inp.oninput = () => {
      const q = inp.value.trim().toLowerCase();
      if (!q) { res.hidden = true; grp.hidden = false; return; }
      const idx = INDEX.filter(r => NAT || r[2] !== "widgets").concat(fl.unlocked ? [["Tester", "tester labs experimental playground debug log cache storage keys", "tester", ""], ["Test UI updates", "tester flags experimental test new reader layout floating bottom bar large title headers compact verse cards today layout", "potter", "flags"], ["App background", "app background wallpaper photo picture image backdrop tester overlay", "potter", "bgpick"]] : []);
      const hits = idx.filter(([t, k]) => (t + " " + k).toLowerCase().includes(q));
      const tw = q.split(/\s+/), th = TIPS.filter(t => tw.every(w => (t[1] + " " + t[2] + " " + t[3]).toLowerCase().includes(w))).slice(0, 6);
      const all = hits.concat(th.map(t => [t[1], "", "tips", "", t]));
      res.innerHTML = all.length ? '<div class="bs-card">' + all.map((h, i) => '<button type="button" class="bs-row bs-hit" data-i="' + i + '"><span class="bs-t">' + esc(h[0]) + "<small>" + esc(h[4] ? "Tips" : h[2] === "potter" ? pwName(h[3]) : PG_NAMES[h[2]]) + "</small></span>" + IC.chev + "</button>").join("") + "</div>" : '<div class="bs-empty">No settings match \u201c' + esc(inp.value) + "\u201d</div>";
      res.querySelectorAll(".bs-hit").forEach(b => b.onclick = () => { const h = all[+b.dataset.i]; if (h[4]) { tipQ = h[0]; tipCat = "all"; } nav(h[2], h[3]); });
      res.hidden = false; grp.hidden = true;
    };
    wire(el, { act: a => { if (a === "movenow" && window.BibleyMove) window.BibleyMove.open(); if (a === "modeoff") { setMode(""); rerender(); } if (a === "focusallow" && window.BibleyFocusUI) window.BibleyFocusUI.requestAccess(); },
      sw: (k, v) => { if (k === "focus" && window.BibleyFocusUI) { window.BibleyFocusUI.set(v, { quiet: true }); rerender(); } } });
    if (window.BibleySync) { const unS = window.BibleySync.on(() => { if (!el.isConnected) { unS(); return; } const r = el.querySelector('[data-go="account"]'); if (r) { const sm = r.querySelector("small"); if (sm) sm.textContent = acctSub(); const b = r.querySelector(".bs-acb"); if (b) b.outerHTML = acctBadge(); } }); }
    if (window.BibleyFocusUI) { const un = window.BibleyFocusUI.subscribe(f => { if (!el.isConnected) { un(); return; } const i = el.querySelector('[data-sw="focus"]'); if (!i || i.checked !== f.on || !!el.querySelector(".bs-bf-ask") !== f.needsAccess) rerender(); }); }
  } };

  function pwAppearance(el, part) {
    const LOOK = part === "look", TEXT = part === "text";
    const s = S(), p = prefs(), th = currentTheme(), cus = customOf(s);
    const face = s.face || (p.font === "sans" ? "sans" : "source");
    el.innerHTML = (LOOK ? field("Theme", '<div class="bs-themes">' + THEMES.map(t => '<button type="button" class="bs-th' + (th === t[0] ? " on" : "") + '" data-theme="' + t[0] + '"><span class="sw btm-sw btm-sw-' + t[0] + '"></span>' + t[1] + "</button>").join("") + "</div>", "theme") +
      field("Colour themes", '<div class="bs-themes bs-palettes">' + PALETTES.map(t => '<button type="button" class="bs-th' + (th === t[0] ? " on" : "") + '" data-palette="' + t[0] + '" aria-pressed="' + (th === t[0]) + '"><span class="sw btm-sw btm-sw-' + t[0] + (t[3] ? " btm-sw-grad" : "") + '"><i></i></span>' + t[1] + "</button>").join("") +
        '<button type="button" class="bs-th btm-th-custom' + (th === "custom" ? " on" : "") + '" data-palette="custom" aria-pressed="' + (th === "custom") + '"><span class="sw btm-sw btm-sw-custom' + (cus.grad ? " btm-sw-grad" : "") + '"><i></i></span>Custom</button></div>' +
        (th === "custom" ? '<div class="btm-cedit" data-anchor="customtheme">' +
          '<label class="btm-crow"><span>Main colour<small>Buttons, verse numbers and links</small></span><input type="color" class="btm-color" data-bt="accent" value="' + esc(cus.accent) + '" aria-label="Main colour"></label>' +
          '<label class="btm-crow"><span>Background</span><input type="color" class="btm-color" data-bt="bg" value="' + esc(cus.bg) + '" aria-label="Background colour"></label>' +
          '<div class="btm-crow btm-crow-sw"><span>Gradient<small>Blend the background into a second colour</small></span>' + sw("btgrad", cus.grad) + "</div>" +
          '<label class="btm-crow btm-crow-bg2' + (cus.grad ? "" : " is-off") + '"><span>Second colour</span><input type="color" class="btm-color" data-bt="bg2" value="' + esc(cus.bg2) + '" aria-label="Second background colour"' + (cus.grad ? "" : " disabled") + "></label>" +
          '<p class="btm-cnote">Text colour is picked for you so it stays easy to read. Contrast now <b class="btm-ratio">' + btDerive(cus).ratio + ":1</b>.</p></div>" : ""), "palettes") +
      (th === "custom" || PALETTES.some(t => t[0] === th) ? "" : field("Accent colour", '<div class="bs-accents">' + ACCENTS.map(a => '<button type="button" class="bs-ac' + (s.accent === a[0] ? " on" : "") + '" data-accent="' + a[0] + '" aria-label="' + a[1] + '" title="' + a[1] + '"><span style="background:' + (th === "light" || th === "sepia" ? a[3] : a[2]) + '"></span></button>').join("") + '<span class="bs-acname">' + esc((ACCENTS.find(a => a[0] === s.accent) || ACCENTS[0])[1]) + "</span></div>", "accent")) +
      field("Corners", seg("radius", s.radius, [["square", "Square"], ["soft", "Soft"], ["round", "Round"]]), "radius") +
      field("Card density", seg("density", s.density, [["comfortable", "Comfortable"], ["compact", "Compact"]]), "density") +
      field("Animations", seg("motion", s.motion, [["on", "On"], ["reduced", "Reduced"], ["off", "Off"]]), "motion") +
      group("", row({ ic: IC.modes, t: "Modes", s: modeName(), go: "modes", anchor: "pwmodes" })) : "") +
      (TEXT ? '<div class="bs-preview" data-anchor="preview"><div class="bs-pv-card"><div class="bs-pv-h"><span class="fx-eyebrow">Preview</span><span class="bs-pv-ref">John 1</span></div><p class="bs-pv-t"><sup>1</sup> In the beginning was the Word, and the Word was with God, and the Word was God. <sup>2</sup> The same was in the beginning with God.</p><div class="bs-pv-row"><span class="bs-pv-btn">' + IC.book + 'Continue</span><span class="bs-pv-chip">Highlight</span></div></div></div>' +
      field("Font", '<div class="bs-fonts">' + FACES.map(f => '<button type="button" class="bs-font' + (face === f[0] ? " on" : "") + '" data-face="' + f[0] + '" style="font-family:' + f[2].replace(/"/g, "'") + '"><b>Aa</b><span>' + f[1] + "</span></button>").join("") + "</div>", "font") +
      field("Text size", '<input class="fx-range bs-range" data-range="size" type="range" min="14" max="30" step="1" value="' + p.size + '" aria-label="Text size">', "size", '<span class="v-size">' + p.size + "px</span>") +
      field("Line spacing", seg("lh", p.lh, [[1.5, "Tight"], [1.78, "Normal"], [2.1, "Roomy"], [2.4, "Airy"]]), "lh") +
      field("Text width", seg("width", s.width, [["narrow", "Narrow"], ["normal", "Normal"], ["wide", "Wide"]]), "width") +
      field("Margins", seg("margin", s.margin, [["s", "Small"], ["m", "Medium"], ["l", "Large"]]), "margin") +
      group("", row({ ic: IC.book, t: "Classic reading sheet", s: "The quick size, font and theme sheet", act: "classic", anchor: "classic" })) : "") +
      (part === "reset" ? '<button type="button" class="fx-btn block bs-quiet bs-reset" data-act="reset" data-anchor="reset">' + IC.refresh + "Reset look, text and reading view</button>" : "");
    el.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => {
      const t = b.dataset.theme;
      clearPalette();
      if (t === "black") { setS({ themeMode: "black" }); FX.prefs.set("theme", "dark"); }
      else if (t === "system") { setS({ themeMode: "system" }); syncSystemTheme(); }
      else { setS({ themeMode: "" }); FX.prefs.set("theme", t); }
      applyAll(); rerender();
    });
    el.querySelectorAll("[data-accent]").forEach(b => b.onclick = () => { setS({ accent: b.dataset.accent }); rerender(); });
    el.querySelectorAll("[data-palette]").forEach(b => b.onclick = () => { if (S().mode === "night" || S().mode === "prayer") setMode(""); setPalette(b.dataset.palette); rerender(); });
    const palBox = el.querySelector(".bs-palettes");
    const paintCustomSwatch = c => { if (!palBox) return; palBox.style.setProperty("--btm-cus-a", c.bg); palBox.style.setProperty("--btm-cus-b", c.grad ? c.bg2 : c.bg); palBox.style.setProperty("--btm-cus-c", c.accent);
      const swc = palBox.querySelector(".btm-sw-custom"); if (swc) swc.classList.toggle("btm-sw-grad", !!c.grad); };
    paintCustomSwatch(cus);
    let btRaf = 0;
    const btLive = patch => { const c = Object.assign(customOf(S()), patch); paintCustomSwatch(c); cancelAnimationFrame(btRaf); btRaf = requestAnimationFrame(() => { setPalette("custom", c); const r = el.querySelector(".btm-ratio"); if (r) r.textContent = btDerive(c).ratio + ":1"; }); };
    el.querySelectorAll("[data-bt]").forEach(i => { i.oninput = () => btLive({ [i.dataset.bt]: i.value }); i.onchange = i.oninput; });
    el.querySelectorAll("[data-face]").forEach(b => b.onclick = () => { const f = FACES.find(x => x[0] === b.dataset.face); setS({ face: f[0] }); FX.prefs.set("font", f[3]); rerender(); });
    const r = el.querySelector('[data-range="size"]'); if (r) r.oninput = () => { FX.prefs.set("size", +r.value); el.querySelector(".v-size").textContent = r.value + "px"; };
    wire(el, {
      seg: (k, v) => { if (k === "lh") FX.prefs.set("lh", +v); else setS({ [k]: v }); },
      sw: (k, v) => { if (k !== "btgrad") return; btLive({ grad: v }); const r = el.querySelector(".btm-crow-bg2"), ci = r && r.querySelector("input"); if (r) r.classList.toggle("is-off", !v); if (ci) ci.disabled = !v; },
      act: async a => { if (a === "classic") { close(() => FX.readingSheet()); return; }
        if (a === "reset") { if (!(await bConfirm("Reset theme, colours, fonts, size and layout to the defaults? Your notes and highlights are not touched.", { title: "Reset the look?", okLabel: "Reset" }))) return;
        if (S().mode) setMode("");
        const cur = load(K_SET, {}); ["themeMode", "accent", "face", "width", "margin", "vnum", "layout", "density", "radius", "motion", "labels", "palette", "pbase", "pcls", "tv", "custom"].forEach(k => delete cur[k]); save(K_SET, cur);
        de.style.removeProperty("--fx-verse-font");
        ["size", "font", "lh", "theme"].forEach(k => FX.prefs.set(k, FX.prefs.defaults[k]));
        applyAll(); rerender(); toast("Appearance reset"); } }
    });
  }

  const CFA = () => { if (window.BibleyFathers) return window.BibleyFathers.prefs(); const p = load("bibley_fathers_v1", {}) || {}; return { fathers: p.fathers !== false, summa: p.summa !== false }; };
  PAGES.reading = { title: "Reading", render(el) {
    const s = S(), vs = document.getElementById("versionSelect");
    el.innerHTML = group("", row({ ic: IC.wheel, t: "How the page looks", s: "Verse numbers, layout, headings and red letters are in The Potter\u2019s Wheel", go: "potter", ga: "pw-readview" })) +
      group("Libraries", swRow("cfaFathers", "Church Fathers", "18 early church fathers and their writings, with portraits", CFA().fathers, "cfafathers", window.BibleyFathers ? window.BibleyFathers.icon : IC.book) +
        swRow("cfaSumma", "Summa Theologica", "St. Thomas Aquinas, every question and article. Also turns his Catena Aurea on the Gospels on or off, in the library and in Fathers on this verse", CFA().summa, "cfasumma", IC.book) +
        (window.BibleyFathers && window.BibleyFathers.visible() ? row({ ic: IC.book, t: "Open " + window.BibleyFathers.label(), s: "Also in the Books menu and More", act: "cfaopen" }) : ""), "libraries") +
      (() => { const T = window.BibleyStudyTools, sp = T ? T.prefs() : (load("bibley_study_v1", {}) || {}), on = k => sp[k] !== false, I = T ? T.icons : {};
        return group("Study tools", swRow("stWords", "Word study", "Tap a word in a KJV verse for its Greek or Hebrew word, Strong's number and meaning", on("words"), "stwords", I.words || IC.book) +
          swRow("stXref", "Cross-references", "Related verses for any verse you tap", on("xref"), "stxref", I.xref || IC.book) +
          swRow("stFathers", "Fathers on this verse", "What the Church Fathers and Aquinas said about a verse, with the Catena Aurea first on the Gospels", on("fathers"), "stfathers", I.fathers || IC.book) +
          swRow("stComm", "Commentaries", "Matthew Henry and Jamieson-Fausset-Brown, from More or a verse", on("comm"), "stcomm", I.comm || IC.book) +
          (T ? row({ ic: IC.info, t: "Sources & credits", s: "Where the study data comes from", act: "stcredits" }) : ""), "studytools"); })() +
      (window.BibleyReading ? group("Compare", swRow("cmpDiff", "Highlight differences", "Mark the words that differ between the two translations and show how different each chapter is", window.BibleyReading.diff.get(), "cmpdiff")) : "") +
      field("Bible version", '<select class="fx-input bs-select" data-anchor="version">' + (vs ? vs.innerHTML : "") + "</select>", "version") +
      group("", row({ ic: IC.data, t: "Offline Bibles", s: "What's saved on this phone \u00b7 Save for offline", go: "offline", anchor: "offline" }));
    const sel = el.querySelector(".bs-select"); if (vs && sel) { sel.value = vs.value; sel.onchange = () => { vs.value = sel.value; vs.dispatchEvent(new Event("change", { bubbles: true })); toast("Bible version: " + sel.options[sel.selectedIndex].text); }; }
    wire(el, { sw: (k, on) => {
      if (k === "cmpDiff" && window.BibleyReading) window.BibleyReading.diff.set(on);
      const stKey = { stWords: "words", stXref: "xref", stFathers: "fathers", stComm: "comm" }[k];
      if (stKey) setStudyPref(stKey, on);
      if (k === "cfaFathers" || k === "cfaSumma") { const patch = k === "cfaFathers" ? { fathers: on } : { summa: on }; if (window.BibleyFathers) window.BibleyFathers.setPrefs(patch); else { try { localStorage.setItem("bibley_fathers_v1", JSON.stringify(Object.assign(CFA(), patch))); } catch {} } rerender(); }
    }, act: async a => {
      if (a === "cfaopen" && window.BibleyFathers) { close(() => window.BibleyFathers.open(), 120); }
      if (a === "stcredits" && window.BibleyStudyTools) { close(() => window.BibleyStudyTools.credits(), 120); }
    } });
  } };

  function setStudyPref(k, on) { if (window.BibleyStudyTools) window.BibleyStudyTools.setPrefs({ [k]: on }); else { const cur = load("bibley_study_v1", {}) || {}; cur[k] = on; save("bibley_study_v1", cur); } }
  function pwReadView(el) {
    const s = S(), T = window.BibleyStudyTools, sp = T ? T.prefs() : (load("bibley_study_v1", {}) || {}), I = T ? T.icons : {};
    el.innerHTML = field("Verse numbers", seg("vnum", s.vnum, [["sup", "Small"], ["inline", "Inline"], ["hidden", "Hidden"]]), "vnum") +
      field("Layout", seg("layout", s.layout, [["paragraph", "Paragraph"], ["verse", "Verse per line"]]), "layout") +
      group("", (window.BibleySections ? (() => { const x = window.BibleySections.prefs(); return swRow("secHead", "Section headings", "Titles like \u201cThe Word Became Flesh\u201d above each passage", x.head, "sections") + (x.head ? swRow("secCtx", "Section context", "A line of background under a heading", x.ctx, "sectionctx") : ""); })() : "") +
        swRow("stRed", "Red letters", "The words of Jesus in red", sp.red !== false, "stred", I.words ? '<span class="bs-redl" aria-hidden="true">A</span>' : IC.book));
    wire(el, { seg: (k, v) => setS({ [k]: v }), sw: (k, on) => {
      if (k === "secHead" && window.BibleySections) { window.BibleySections.setPrefs({ head: on }); rerender(); }
      if (k === "secCtx" && window.BibleySections) window.BibleySections.setPrefs({ ctx: on });
      if (k === "stRed") setStudyPref("red", on);
    } });
  }

  const OB_BUSY = {};
  PAGES.offline = { title: "Offline Bibles", render(el) {
    const O = C.offline;
    if (!O) { el.innerHTML = group("", '<div class="bs-row bs-static"><span class="bs-t">Offline Bibles aren\u2019t available here.</span></div>'); return; }
    const ids = O.jsonIds(), cur = O.current();
    const line = st => st.state === "saved" ? "\u2713 Saved on this phone \u00b7 works offline"
      : st.state === "partial" ? "Partly saved: " + st.have.toLocaleString() + " of " + st.total.toLocaleString() + " " + (st.unit || "chapters") + " on this phone"
      : st.state === "never" ? "Not saved \u00b7 needs internet"
      : "Not saved on this phone" + (st.error ? " \u00b7 last try: " + st.error : "");
    const box = (id, title) => '<div class="bs-row bs-static ob-row" data-ob="' + esc(id) + '"><span class="bs-ic">' + IC.book + '</span><span class="bs-t">' + esc(title) + '<small class="ob-st" aria-live="polite">Checking\u2026</small></span><span class="ob-btns"></span></div>';
    el.innerHTML = '<p class="u-m-4px-6px-10px bs-note">Checked on this phone just now. \u201cSaved\u201d means the whole Bible is stored here and opens without internet.</p>' +
      (ids.indexOf(cur) < 0 ? group("You\u2019re reading", box(cur, O.versionName(cur)), "obcur") : "") +
      group("Whole Bibles you can save", ids.filter(id => !(O.isRemote && O.isRemote(id))).map(id => box(id, O.versionName(id) + (id === cur ? " \u00b7 reading now" : ""))).join(""), "objson") +
      (O.isRemote && ids.some(id => O.isRemote(id)) ? group("Other languages \u00b7 download when you pick them",
        '<label class="bs-row bs-static ob-find"><input type="search" class="ob-q" placeholder="Find a language" aria-label="Find a language" autocomplete="off" spellcheck="false"></label>' +
        ids.filter(id => O.isRemote(id)).map(id => { const L = (C.langBibles || []).find(o => o.id === id) || {}; return box(id, (L.english ? L.english + (L.native && L.native !== L.english ? " \u00b7 " + L.native : "") + " \u2014 " : "") + O.versionName(id) + (id === cur ? " \u00b7 reading now" : "")); }).join(""), "oblang") : "") +
      '<p class="u-m-8px-6px bs-note">Other translations (NKJV, NLT and more) are copyrighted: Bibley can only keep the chapters you open, and the oldest are dropped after about 1,500 chapters. The NET reads online only and is never kept on this phone. The King James Version is also what Bibley 3.0 reads offline.</p>';
    const paint = (rowEl, st) => {
      if (!rowEl || !el.isConnected) return;
      const id = rowEl.dataset.ob, stEl = rowEl.querySelector(".ob-st"), bt = rowEl.querySelector(".ob-btns");
      if (OB_BUSY[id]) { stEl.textContent = "Saving\u2026 (downloading and checking)"; bt.innerHTML = ""; return; }
      stEl.textContent = line(st) + (st.note && st.state !== "saved" ? " \u00b7 " + st.note : "");
      let edEl = rowEl.querySelector(".ob-ed");
      if (st.edition) { if (!edEl) { edEl = document.createElement("small"); edEl.className = "ob-st ob-ed"; stEl.insertAdjacentElement("afterend", edEl); } edEl.textContent = st.edition; } else if (edEl) edEl.remove();
      bt.innerHTML = st.canSave ? (st.state === "saved" ? '<button type="button" class="fx-btn small" data-obrm="' + esc(id) + '">Remove</button>' : '<button type="button" class="fx-btn small primary" data-obsave="' + esc(id) + '">' + (O.isRemote && O.isRemote(id) ? "Download" + (O.size && O.size(id) ? " \u00b7 " + (O.size(id) / 1048576).toFixed(1) + " MB" : "") : "Save for offline") + '</button>') : "";
      const sb = bt.querySelector("[data-obsave]"), rb = bt.querySelector("[data-obrm]");
      if (sb) sb.onclick = async () => {
        OB_BUSY[id] = 1; paint(rowEl, st);
        try { const ns = await O.save(id); delete OB_BUSY[id]; paint(rowEl, ns); toast(O.versionName(id) + " is saved on this phone"); }
        catch (e) { delete OB_BUSY[id]; const ns = await O.status(id); ns.error = String(e && e.message || e).replace(/^Couldn't save it: /, ""); paint(rowEl, ns); toast("Couldn't save " + O.versionName(id) + ": " + ns.error, 6000); }
      };
      if (rb) rb.onclick = async () => {
        if (!(await bConfirm("Remove " + O.versionName(id) + " from this phone? It downloads again the next time you open it online." + (id === "kjv" ? " Bibley 3.0 also reads the KJV, so it will need internet until the KJV is saved again." : ""), { title: "Remove offline Bible?", okLabel: "Remove" }))) return;
        paint(rowEl, await O.remove(id)); toast(O.versionName(id) + " removed from this phone");
      };
    };
    const q = el.querySelector(".ob-q");
    if (q) q.addEventListener("input", () => { const v = q.value.trim().toLowerCase(); el.querySelectorAll('[data-anchor="oblang"] .ob-row, .ob-row').forEach(r => { if (!(O.isRemote && O.isRemote(r.dataset.ob))) return; r.hidden = !!v && r.textContent.toLowerCase().indexOf(v) < 0; }); });
    el.querySelectorAll(".ob-row").forEach(r => O.status(r.dataset.ob).then(st => paint(r, st), e => { const sm = r.querySelector(".ob-st"); if (sm) sm.textContent = "Couldn't check: " + String(e && e.message || e).slice(0, 80); }));
  } };

  const BX = () => { if (window.BibleyExplore) return window.BibleyExplore.prefs(); const p = load("bibley_explore_v1", {}) || {}; return { maps: p.maps !== false, images: p.images !== false, friends: p.friends !== false, share: p.share === true }; };
  const BX_SET = patch => { if (window.BibleyExplore) window.BibleyExplore.setPrefs(patch); else { try { localStorage.setItem("bibley_explore_v1", JSON.stringify(Object.assign(BX(), patch))); } catch {} } };
  PAGES.explore = { title: "Maps, images & friends", render(el) {
    const x = BX(), signed = !!(window.BibleySync && window.BibleySync.isSignedIn());
    el.innerHTML = group("Maps & timelines", swRow("bxMaps", "Maps & timelines", "Bible maps with routes and places, and timelines of kings, prophets and more", x.maps, "bxmaps", BX_IC.map) +
        (x.maps && window.BibleyMaps ? row({ ic: BX_IC.map, t: "Open Bible maps", s: "Also in More (⋮) with Timelines and Places in this chapter", act: "bxopenmap" }) + row({ ic: BX_IC.time, t: "Open timelines", act: "bxopentime" }) : "")) +
      group("Verse images", swRow("bxImages", "Verse images", "Make image in the verse bar: backgrounds, fonts and text colour, saved as a picture", x.images, "bximages", BX_IC.img)) +
      group("Friends & groups", swRow("bxFriends", "Friends & groups", "Friends, encouragement and reading groups (needs a Bibley account)", x.friends, "bxfriends", BX_IC.users) +
        (x.friends ? swRow("bxShare", "Share my reading with friends", x.share ? "Friends see the chapters you read in their feed" : "Off: friends only see notes you choose to share", x.share, "bxshare", IC.eye) +
          row({ ic: BX_IC.users, t: "Open Friends & groups", s: signed ? "Also in More (⋮) and the Writings tab" : "Sign in first in Account & Cloud Sync", act: "bxopenfr" }) : "")) +
      '<p class="bs-note">Map data: OpenBible.info (CC BY 4.0) and Natural Earth (public domain). Friends and groups are private to the friends you accept; nothing is public.</p>';
    wire(el, { sw: (k, on) => {
      if (k === "bxMaps") { BX_SET({ maps: on }); rerender(); }
      if (k === "bxImages") { BX_SET({ images: on }); toast(on ? "Verse images are on" : "Verse images are off"); }
      if (k === "bxFriends") { BX_SET({ friends: on }); rerender(); }
      if (k === "bxShare") { BX_SET({ share: on }); toast(on ? "Friends will see what you read" : "Your reading is no longer shared"); if (on && !signed) toast("Sign in to share your reading with friends", 3500); rerender(); }
    }, act: a => {
      if (a === "bxopenmap" && window.BibleyMaps) close(() => window.BibleyMaps.open(), 120);
      if (a === "bxopentime" && window.BibleyMaps) close(() => window.BibleyMaps.openTimeline(), 120);
      if (a === "bxopenfr" && window.BibleyFriends) { if (!signed) nav("account", "acct"); else close(() => window.BibleyFriends.open(), 120); }
    } });
  } };

  PAGES.modes = { title: "Modes", render(el) {
    const s = S(), n = s.night;
    el.innerHTML = '<div class="bs-modes">' +
      MODES.map(m => '<div class="bs-mode' + (s.mode === m.id ? " on" : "") + '" data-anchor="m-' + m.id + '"><button type="button" class="bs-mode-main" data-mode="' + m.id + '"><span class="bs-ic">' + m.ic + '</span><span class="bs-t">' + esc(m.name) + "<small>" + esc(m.sub) + "</small></span></button>" + sw("mode:" + m.id, s.mode === m.id) + '<button type="button" class="bs-mode-edit" data-edit="' + m.id + '" aria-label="Customize ' + esc(m.name) + '">Customize' + IC.chev + "</button></div>").join("") + "</div>" +
      group("Night mode schedule", swRow("sched", "Turn on Night mode automatically", n.on ? (n.type === "sunset" ? "At sunset, about " + fmtMin(sunsetMin(new Date())) + ", until " + fmtMin(toMin(n.end)) : "From " + fmtMin(toMin(n.start)) + " to " + fmtMin(toMin(n.end))) : "Off", n.on, "sched", IC.sunset) +
        '<div class="bs-sched' + (n.on ? "" : " off") + '">' + seg("stype", n.type, [["sunset", "At sunset"], ["time", "At a set time"]]) +
        '<div class="bs-times">' + (n.type === "time" ? '<label>From<input type="time" class="fx-input" data-t="start" value="' + esc(n.start) + '"></label>' : "") + '<label>Until<input type="time" class="fx-input" data-t="end" value="' + esc(n.end) + '"></label></div>' + "</div>", "sched");
    el.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { const id = b.dataset.mode; setMode(S().mode === id ? "" : id); rerender(); });
    el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => nav("mode-" + b.dataset.edit));
    el.querySelectorAll('[data-t]').forEach(i => i.onchange = () => { const night = Object.assign({}, S().night, { [i.dataset.t]: i.value }); setS({ night }); nightTick(); });
    wire(el, {
      sw: (k, on) => { if (k.startsWith("mode:")) { setMode(on ? k.slice(5) : ""); rerender(); } if (k === "sched") { setS({ night: Object.assign({}, S().night, { on }) }); if (on) nightTick(); rerender(); } },
      seg: (k, v) => { if (k === "stype") { setS({ night: Object.assign({}, S().night, { type: v }) }); nightTick(); rerender(); } }
    });
  } };
  MODES.forEach(m => {
    PAGES["mode-" + m.id] = { title: m.name + " mode", render(el) {
      const s = S(), o = modeOpts(m.id), on = s.mode === m.id;
      el.innerHTML = '<div class="bs-mode-hero"><span class="bs-ic big">' + m.ic + '</span><div><b>' + esc(m.name) + " mode</b><small>" + esc(m.sub) + "</small></div></div>" +
        group("", swRow("on", on ? "On" : "Off", on ? "Turn off to go back to your own settings" : "Turn on to apply these changes", on)) +
        group("What it changes", m.opts.map(op => {
          if (op[3] === "range") return '<div class="bs-row bs-static bs-col"><span class="bs-t">' + esc(op[1]) + '<small class="v-' + op[0] + '">' + o[op[0]] + '%</small></span><input class="fx-range bs-range" type="range" min="0" max="60" step="5" value="' + o[op[0]] + '" data-mrange="' + op[0] + '"></div>';
          if (Array.isArray(op[3])) return '<div class="bs-row bs-static bs-col"><span class="bs-t">' + esc(op[1]) + "</span>" + seg("m:" + op[0], o[op[0]], op[3]) + "</div>";
          return swRow("o:" + op[0], op[1], "", !!o[op[0]]);
        }).join("")) +
        (m.id === "prayer" ? '<button type="button" class="fx-btn primary block" data-act="twg">' + IC.moon + "Start Time with God now</button>" : "") +
        (m.id === "night" ? '<button type="button" class="fx-btn block" data-go="modes" data-act="sched">' + IC.sunset + "Schedule Night mode</button>" : "");
      el.querySelectorAll("[data-mrange]").forEach(r => r.oninput = () => { el.querySelector(".v-" + r.dataset.mrange).textContent = r.value + "%"; setModeOpt(m.id, r.dataset.mrange, +r.value); });
      wire(el, {
        sw: (k, v) => { if (k === "on") { setMode(v ? m.id : ""); rerender(); } else if (k.startsWith("o:")) setModeOpt(m.id, k.slice(2), v); },
        seg: (k, v) => { if (k.startsWith("m:")) setModeOpt(m.id, k.slice(2), v); },
        act: a => { if (a === "twg" && window.BibleyDevice) { close(() => window.BibleyDevice.openFocus(), 150); } if (a === "sched") { history.back(); } }
      });
    } };
  });

  function orderList(kind, names, order, hidden, locked) {
    return order.map((k, i) => '<div class="bs-row bs-static bs-ord" data-k="' + k + '"><span class="bs-t">' + esc(names[k]) + '</span><span class="bs-ordb"><button type="button" class="bs-mini" data-mv="' + kind + ':' + k + ':-1"' + (i === 0 ? " disabled" : "") + ' aria-label="Move up">' + IC.up + '</button><button type="button" class="bs-mini" data-mv="' + kind + ':' + k + ':1"' + (i === order.length - 1 ? " disabled" : "") + ' aria-label="Move down">' + IC.down + "</button></span>" + (locked === k ? '<span class="bs-lock" title="Always shown">' + IC.lock + "</span>" : sw(kind + "-show:" + k, !hidden.includes(k))) + "</div>").join("");
  }
  function pwHomeNav(el) {
    const s = S();
    const dock = s.dock.filter(k => DOCK_NAMES[k]); Object.keys(DOCK_NAMES).forEach(k => { if (!dock.includes(k)) addMissingTab(dock, k); });
    const TODAY_NAMES = TN(); const today = s.today.filter(k => TODAY_NAMES[k]); Object.keys(TODAY_NAMES).forEach(k => { if (!today.includes(k)) today.push(k); });
    if (!NAT) today.splice(0, today.length, ...today.filter(k => k !== "widgets"));
    el.innerHTML = '<div class="bs-dockpv" data-anchor="dock">' + dock.filter(k => k === "aa" || !s.dockHidden.includes(k)).map(k => "<span>" + esc(DOCK_NAMES[k]) + "</span>").join("") + "</div>" +
      group("Bottom bar", orderList("dock", DOCK_NAMES, dock, s.dockHidden, "aa")) +
      group("", swRow("labels", "Show labels under icons", "", s.labels, "labels")) +
      group("Today cards", orderList("today", TODAY_NAMES, today, s.todayHidden), "today") +
      '<button type="button" class="fx-btn block" data-act="resetlayout">' + IC.refresh + "Reset layout</button>";
    el.querySelectorAll("[data-mv]").forEach(b => b.onclick = () => {
      const [kind, k, d] = b.dataset.mv.split(":"); const arr = (kind === "dock" ? dock : today).slice(); const i = arr.indexOf(k), j = i + (+d);
      if (j < 0 || j >= arr.length) return; arr.splice(i, 1); arr.splice(j, 0, k); setS({ [kind]: arr }); rerender();
    });
    wire(el, {
      sw: (k, on) => {
        if (k === "labels") { setS({ labels: on }); rerender(); return; }
        const [kind, key] = k.split("-show:"); const field = kind === "dock" ? "dockHidden" : "todayHidden";
        let h = (S()[field] || []).filter(x => x !== key); if (!on) h.push(key);
        if (kind === "dock" && Object.keys(DOCK_NAMES).filter(x => x !== "aa" && !h.includes(x)).length === 0) { toast("Keep at least one tab next to Settings"); rerender(); return; }
        const patch = { [field]: h }; if (kind === "today" && key === "widgets" && on) patch.widgetCardHidden = false;
        setS(patch); rerender();
      },
      act: a => { if (a === "resetlayout") { setS({ dock: DEF.dock, dockHidden: DEF.dockHidden.slice(), today: DEF.today, todayHidden: [], labels: true, widgetCardHidden: false }); rerender(); toast("Layout reset"); } }
    });
  }

  PAGES.widgets = { title: "Widgets", render(el) {
    const s = S();
    el.innerHTML = (NAT ? "" : '<p class="bs-note">Widgets come with the Bibley Android app.</p>') +
      (widgetNote() ? '<p class="bs-note">' + esc(widgetNote()) + "</p>" : "") +
      '<div class="bs-wgrid">' + WIDGETS.map(w => '<div class="bs-wcell">' + widgetMock(w[0]) + "<b>" + esc(w[1]) + "</b><small>" + esc(w[2]) + "</small>" + (canPin(w[0]) ? '<button type="button" class="fx-btn small block" data-pin="' + w[0] + '"' + (NAT ? "" : " disabled") + ">" + IC.plus + "Add</button>" : '<button type="button" class="fx-btn small block" data-run="' + w[0] + '">' + RUN_LABEL[w[0]] + "</button>") + "</div>").join("") + "</div>" +
            (NAT ? group("", swRow("card", "Show the widgets card on Today", "", !s.widgetCardHidden && !s.todayHidden.includes("widgets"))) : "");
    wireWidgets(el);
    wire(el, { sw: (k, on) => { if (k === "card") setS({ widgetCardHidden: !on, todayHidden: S().todayHidden.filter(x => x !== "widgets").concat(on ? [] : ["widgets"]) }); } });
  } };

  PAGES.device = { title: "Notifications & device", render(el) {
    el.innerHTML = '<div class="dv-settings-slot bs-devslot"></div>' + (window.BibleyDevice ? "" : '<p class="bs-note">Device settings are still loading.</p>');
    if (window.BibleyDevice) window.BibleyDevice.mountSettings(el.querySelector(".dv-settings-slot"));
  } };

  PAGES.study = { title: "Study & notes", render(el) {
    let d = ""; try { d = localStorage.getItem("bibley_ai_depth_v1") || ""; } catch {}
    el.innerHTML = field("Study AI answers", seg("depth", d, [["simple", "Simple"], ["", "Normal"], ["deep", "Deep"]]), "depth") +
      group("", row({ ic: IC.notes, t: "Study Notebook", s: "Notebooks, templates, highlights", act: "nb", anchor: "nb" }) +
        row({ ic: IC.star, t: "My Bible", s: "Highlights, notes and bookmarks", act: "mb" }) +
        row({ ic: IC.flame, t: "Reading plans", s: (FX.plan() ? FX.plan().name + " \u00b7 day " + FX.plan().day : "Pick a plan"), act: "plans", anchor: "plans" }) +
        (window.BibleyRecap ? row({ ic: window.BibleyRecap.icon, t: "Recap", s: "Your day, week, month and year in Bibley", act: "recap", anchor: "recap" }) + row({ ic: window.BibleyRecap.icon, t: "Your year", s: "Your " + new Date().getFullYear() + " in Bibley", act: "recapyear", anchor: "recapyear" }) : "") +
        row({ ic: IC.study, t: "Memory verses", s: mvSub(), act: "mem", anchor: "mem" })) +
      (() => { const M = window.BibleyMemVerse, p = M ? M.prefs() : Object.assign({ on: true, goal: 0, tr: "reader" }, load("bibley_memverses_prefs_v1", {}) || {}), ic = M ? M.icon : IC.study;
        return group("Memory verses", swRow("mvOn", "Memory verses", "Flashcards with spaced repetition: each verse comes back right before you'd forget it. Memorize is in the verse bar", p.on !== false, "mvon", ic), "mvsec") +
          (p.on !== false ? field("Daily review goal", seg("mvGoal", p.goal || 0, [[0, "Off"], [5, "5"], [10, "10"], [20, "20"], [30, "30"]]), "mvgoal") +
            field("Show memory verses in", seg("mvTr", p.tr === "added" ? "added" : "reader", [["reader", "Reader\u2019s translation"], ["added", "Translation added in"]]), "mvtr") +
            '<p class="bs-note">The reader\u2019s translation follows the version you\u2019re reading; if a verse can\u2019t load in it, the KJV is shown.</p>' : ""); })() +
      (() => { const P = window.BibleyProgress, on = P ? P.visible() : (load("bibley_progress_prefs_v1", {}) || {}).on !== false, ic = P ? P.icon : IC.book;
        return group("Reading progress", swRow("pgOn", "Reading progress", "How much of the Bible you've read. Tick off books, chapters and verses", on, "pgon", ic) +
          (on && P ? row({ ic, t: "Open reading progress", s: (() => { try { const st = P.stats(); return (st.pct >= 10 || st.pct === 0 ? Math.floor(st.pct) : st.pct) + "% read \u00b7 also in Books and More"; } catch { return "Also in Books and More"; } })(), act: "pgopen" }) + row({ ic: P.markIcon, t: P.MARK_T, s: P.MARK_S, act: "pgmark" }) : "") +
          row({ ic: IC.trash || IC.book, t: "Reset reading progress", s: "Clear every chapter and verse marked read", act: "pgreset", anchor: "pgreset" }), "pgsec"); })() +
      (() => { const W = window.BibleyWriteHelp, p = W ? W.prefs() : Object.assign({ helper: true, proverb: true }, load("bibley_write_v1", {}) || {}), I = W ? W.icons : {};
        return group("Writing", swRow("whHelper", "Writing helper", "Get feedback on a note or writing: strengths, what's unclear, suggestions and Scripture that supports or challenges it", p.helper !== false, "whhelper", I.feedback || IC.notes) +
          swRow("whProverb", "Proverb maker", "Turn a notebook paragraph into a short Proverbs-style saying drawn from related verses (AI-written, not Scripture)", p.proverb !== false, "whproverb", I.proverb || IC.book), "writing"); })() +
      (window.BibleyRecap ? group("Recap", swRow("rcToday", "Recap cards on Today", "Today so far, last month in its first week, and your year from Dec 1 to Jan 15", (load("bibley_recap_v1", {}) || {}).today !== false, "rctoday", window.BibleyRecap.icon), "recapsec") : "") +
      (window.BibleyRecap ? field("Recap week starts on", seg("recapWeek", window.BibleyRecap.weekStart(), [["auto", "Automatic"], ["0", "Sunday"], ["1", "Monday"]]), "recapweek") +
        '<p class="bs-note">Automatic follows your device\u2019s region (' + (window.BibleyRecap.weekStartResolved() === 0 ? "Sunday" : "Monday") + ").</p>" : "");
    wire(el, { sw: (k, on) => { if (k === "mvOn") { const M = window.BibleyMemVerse; if (M) M.setPrefs({ on }); else { const p = load("bibley_memverses_prefs_v1", {}) || {}; p.on = on; save("bibley_memverses_prefs_v1", p); } toast(on ? "Memory verses are on" : "Memory verses are off"); rerender(); return; } if (k === "rcToday") { if (window.BibleyRecapStory) window.BibleyRecapStory.setPrefs({ today: on }); else { const p = load("bibley_recap_v1", {}) || {}; p.today = on; save("bibley_recap_v1", p); } toast(on ? "Recap cards on Today are on" : "Recap cards on Today are off"); return; } if (k === "pgOn") { if (window.BibleyProgress) window.BibleyProgress.setPrefs({ on }); else save("bibley_progress_prefs_v1", { on }); toast(on ? "Reading progress is on" : "Reading progress is off"); rerender(); return; } const key = { whHelper: "helper", whProverb: "proverb" }[k]; if (!key) return; if (window.BibleyWriteHelp) window.BibleyWriteHelp.setPrefs({ [key]: on }); else { const cur = load("bibley_write_v1", {}) || {}; cur[key] = on; save("bibley_write_v1", cur); } toast((key === "helper" ? "Writing helper " : "Proverb maker ") + (on ? "on" : "off")); },
      seg: (k, v) => { if (k === "mvGoal" || k === "mvTr") { const M = window.BibleyMemVerse, patch = k === "mvGoal" ? { goal: +v } : { tr: v }; if (M) M.setPrefs(patch); else { const p = Object.assign(load("bibley_memverses_prefs_v1", {}) || {}, patch); save("bibley_memverses_prefs_v1", p); } if (k === "mvGoal") toast(+v ? "Daily goal: " + v + " reviews" : "Daily goal off"); return; } if (k === "recapWeek") { if (window.BibleyRecap) window.BibleyRecap.setWeekStart(v); return; } try { if (v) localStorage.setItem("bibley_ai_depth_v1", v); else localStorage.removeItem("bibley_ai_depth_v1"); } catch {} toast("Study AI: " + (v || "normal")); },
      act: async a => {
        if (a === "pgreset") { if (!(await bConfirm("Every chapter and verse marked read is cleared, including chapters marked in the reader. Your streak and reading plan stay.", { title: "Reset reading progress?", okLabel: "Reset", danger: true }))) return; if (window.BibleyProgress) window.BibleyProgress.reset(); else { try { localStorage.removeItem("bibley_progress_v1"); localStorage.removeItem("bibley_read_v1"); } catch {} } toast("Reading progress reset"); rerender(); return; }
        close(() => {
        if (a === "pgopen" && window.BibleyProgress) window.BibleyProgress.open();
        if (a === "pgmark" && window.BibleyProgress) window.BibleyProgress.openMark();
        if (a === "nb") { const b = document.querySelector('.fx-dock [data-a="notes"]'); if (b) b.click(); }
        if (a === "mb") FX.open.myBible(); if (a === "plans") FX.open.plans();
        if (a === "recap" && window.BibleyRecap) window.BibleyRecap.open();
        if (a === "recapyear" && window.BibleyRecap) window.BibleyRecap.open({ tab: "year" });
        if (a === "mem") { const M = window.BibleyMemVerse; if (M && M.enabled()) M.open(); else if (window.BibleyStudio) window.BibleyStudio.memoryList(); }
      }, 150); } });
  } };

  PAGES.audio = { title: "Audio", render(el) {
    const s = S(), BV = window.BibleyVoice;
    let html = "";
    if (BV && BV.supported()) {
      const p = BV.prefs(), vs = BV.state();
      const status = vs.state === "ready" || vs.cached ? "Downloaded. Works offline." : vs.state === "downloading" ? "Downloading " + (vs.pct || 0) + "%" : vs.state === "loading" ? "Getting ready…" : vs.state === "error" ? "Couldn't load Bibley Voice. Reading uses your device voice." : "Not downloaded yet (about 92 MB, one time).";
      html += field("Voice", seg("bvmode", p.mode, [["natural", "Bibley Voice"], ["device", "Device voice"]]) +
        `<div class="bv-status" data-bv-status>${esc(p.mode === "natural" ? status : "Uses your phone's text-to-speech, picking its most natural voice.")}</div>`, "voice");
      if (p.mode === "natural") {
        html += field("Reader", `<div class="bv-voices">${BV.VOICES.map(v => `<div class="bv-voice${v[0] === p.voice ? " on" : ""}" role="button" tabindex="0" data-bv="${v[0]}"><span class="bv-vn"><b>${esc(v[1])}</b><small>${esc(v[2])}</small></span><button type="button" class="bv-play" data-bvplay="${v[0]}">Play</button></div>`).join("")}</div>` +
          (vs.state === "ready" || vs.cached ? "" : `<button type="button" class="u-mt-12px fx-btn primary block" data-bvdl>Download Bibley Voice</button>`), "reader");
      }
    }
    // 2026-12-28 (v159) recorded human narration is back for the BSB and WEB; every other version (and those two offline) uses the one Bibley Voice
    const BN = window.BibleyNarration;
    if (BN) html += group("", swRow("bnOn", "Recorded narration when available", "The Berean Standard Bible is read by Barry Hays and the World English Bible by David Williams, recorded by people. Each chapter streams; other versions, and these two offline, are read by the one voice above.", BN.enabled(), "narration"));
    const VC = window.BibleyVoiceClean;
    if (VC && VC.supported()) html += group("Microphone", swRow("vcOn", "Clean up my microphone (voiceclean)", "Removes hum, background noise and clicks from your voice before Bibley hears it, in Call Bibley, notebook dictation and Fellowship calls. Runs on this device.", VC.enabled(), "voiceclean"));
    html += field("Read aloud speed", seg("tts", s.tts, [[0.75, "Slow"], [0.95, "Normal"], [1.15, "Fast"], [1.35, "Faster"]]), "tts");
    if (window.BibleyDrama) html += window.BibleyDrama.settingsHtml();
    el.innerHTML = html;
    if (window.BibleyDrama) window.BibleyDrama.wireSettings(el, () => PAGES.audio.render(el));
    wire(el, { seg: (k, v) => { if (k === "bvmode") { BV.setPrefs({ mode: v, asked: true }); PAGES.audio.render(el); } else setS({ tts: +v }); },
      sw: (k, on) => { if (k === "vcOn" && VC) { VC.setEnabled(on); toast(on ? "Microphone cleanup is on" : "Microphone cleanup is off"); return; } if (k === "bnOn" && BN) { BN.setEnabled(on); toast(on ? "Recorded narration is on" : "Recorded narration is off"); } } });
    if (!BV || !BV.supported()) return;
    el.querySelectorAll("[data-bv]").forEach(row => { const pick = () => { BV.setPrefs({ voice: row.dataset.bv, asked: true }); el.querySelectorAll("[data-bv]").forEach(r => r.classList.toggle("on", r === row)); }; row.onclick = e => { if (!e.target.closest("[data-bvplay]")) pick(); }; row.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }; });
    el.querySelectorAll("[data-bvplay]").forEach(b => b.onclick = () => {
      if (b.dataset.playing) { BV.stop(); return; }
      el.querySelectorAll("[data-bvplay]").forEach(x => { x.textContent = "Play"; delete x.dataset.playing; });
      BV.setPrefs({ asked: true }); b.dataset.playing = "1"; b.textContent = BV.state().state === "ready" ? "Playing…" : "Loading…";
      BV.preview(b.dataset.bvplay, () => { b.textContent = "Play"; delete b.dataset.playing; });
    });
    const dl = el.querySelector("[data-bvdl]"); if (dl) dl.onclick = () => { BV.setPrefs({ asked: true }); dl.disabled = true; BV.download().then(() => PAGES.audio.render(el), () => PAGES.audio.render(el)); };
    const stEl = el.querySelector("[data-bv-status]");
    if (stEl && BV.prefs().mode === "natural") { const off = BV.on(vs => { if (!stEl.isConnected) { off(); return; }
      stEl.textContent = vs.state === "ready" ? "Downloaded. Works offline." : vs.state === "downloading" ? "Downloading " + (vs.pct || 0) + "%" : vs.state === "loading" ? "Getting ready…" : vs.state === "error" ? "Couldn't load Bibley Voice. Reading uses your device voice." : stEl.textContent;
      el.querySelectorAll("[data-bvplay][data-playing]").forEach(x => { if (vs.state === "ready") x.textContent = "Playing…"; });
      if (vs.state === "ready" && el.querySelector("[data-bvdl]")) el.querySelector("[data-bvdl]").remove(); }); }
  } };

  function storageRows() {
    const rows = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const v = localStorage.getItem(k) || ""; rows.push([k, (k.length + v.length) * 2]); } } catch {}
    return rows.sort((a, b) => b[1] - a[1]);
  }
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : (n / 1024).toFixed(1) + " KB";
  let acctTab = "in", acctPw = false, acctBusy = false;
  const ago = t => { if (!t) return "never"; const d = Math.round((Date.now() - t) / 1000); if (d < 45) return "just now"; if (d < 3600) return Math.round(d / 60) + " min ago"; if (d < 86400) return Math.round(d / 3600) + " h ago"; return new Date(t).toLocaleDateString(); };
  const syncWord = s => s.state === "syncing" ? "Syncing\u2026" : s.state === "offline" ? "Offline" : s.state === "error" ? "Sync paused" : !s.auto ? "Auto-sync off" : s.lastSync ? "Synced" : "Signed in";
  function acctSub() {
    const B = window.BibleySync; if (!B) return "Loading\u2026";
    const s = B.status();
    return s.signedIn ? "Signed in as @" + s.user.username + " \u00b7 " + syncWord(s) : "Not signed in \u00b7 Sync notes & highlights across devices";
  }
  function acctBadge() {
    const B = window.BibleySync, s = B ? B.status() : null;
    return '<span class="bs-tag bs-acb' + (s && s.signedIn ? " on" : "") + '">' + (s && s.signedIn ? esc(syncWord(s)) : "Sign in") + "</span>";
  }
  function acctExtras(s) {
    const MV = window.BibleyMove, CA = window.BibleyCloudAI, onTab = s.signedIn && s.server === "tab";
    let h = "";
    if (MV) h += group("Backup", row({ ic: IC.data, t: "Download my backup", s: "A file with your synced data and Writings", act: "bkdown" }) + row({ ic: IC.refresh, t: "Restore from a backup", s: "Put a backup file into your account on the new server", act: "bkup" }));
    if (s.signedIn && !onTab && CA) h += group("Bibley Cloud", row({ ic: IC.chip, t: "Request unlimited", s: "100 Bibley Cloud replies a day \u00b7 checking\u2026", act: "unl", anchor: "acctai" }) + '<div class="bs-acadm" hidden>' + row({ ic: IC.shield, t: "Admin dashboard", s: "Users, sign-ups, activity, AI use, requests", act: "adm" }) + "</div>");
    return h;
  }
  function acctExtrasWire(el) {
    const CA = window.BibleyCloudAI;
    if (CA) {
      const r = el.querySelector('[data-act="unl"] small');
      if (r) CA.quota(true).then(q => { if (r.isConnected) r.textContent = q.unlimited ? "You have unlimited Bibley Cloud" : q.remaining + " of " + q.limit + " Bibley Cloud replies left today" + (q.request && q.request.status === "pending" ? " \u00b7 request sent" : ""); }).catch(() => { if (r.isConnected) r.textContent = "100 Bibley Cloud replies a day"; });
      CA.isAdmin().then(v => { const a = el.querySelector(".bs-acadm"); if (a && v) a.hidden = false; });
    }
    el.querySelectorAll('[data-act="move"],[data-act="bkdown"],[data-act="bkup"],[data-act="unl"],[data-act="adm"]').forEach(b => b.addEventListener("click", e => {
      e.stopPropagation(); const a = b.dataset.act, MV = window.BibleyMove;
      if (a === "move" && MV) MV.open(); if (a === "bkdown" && MV) MV.downloadBackup(b); if (a === "bkup" && MV) MV.pickRestore();
      if (a === "unl" && CA) CA.openUnlimited(); if (a === "adm" && CA) CA.openAdmin();
    }, true));
  }
  PAGES.account = { title: "Account & Cloud Sync", render(el) {
    const B = window.BibleySync;
    if (!B) { el.innerHTML = '<p class="bs-note">Account & Cloud Sync is still loading.</p>'; return; }
    const s = B.status();
    if (!s.signedIn) {
      const up = acctTab === "up";
      el.innerHTML = '<div data-anchor="acct"></div>' +
        seg("acctab", acctTab, [["in", "Sign In"], ["up", "Create Account"]]) +
        '<form class="bs-acct-form" autocomplete="on" novalidate>' +
          '<label class="bs-acct-l">Username<input class="fx-input" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="24" placeholder="e.g. oliver_reads" required></label>' +
          '<label class="bs-acct-l">Password<input class="fx-input" name="password" type="password" autocomplete="' + (up ? "new-password" : "current-password") + '" maxlength="200" placeholder="' + (up ? "At least 6 characters" : "Your password") + '" required></label>' +
          (up ? '<label class="bs-acct-l">Display name <i>(optional)</i><input class="fx-input" name="display_name" autocomplete="nickname" maxlength="40" placeholder="How your name shows"></label>' : "") +
          '<p class="bs-acct-err" role="alert" hidden></p>' +
          '<button type="submit" class="fx-btn primary block bs-acct-go">' + (up ? "Create Account" : "Sign In") + "</button>" +
        "</form>" +
        (s.error ? '<p class="bs-note">' + esc(s.error) + "</p>" : "") +
        (up ? "" : '<p class="bs-note">Had a Bibley account before? Sign in with the same username and password: Bibley moves it to its new server for you.</p>') + acctExtras(s);
      acctExtrasWire(el);
      const f = el.querySelector("form"), err = el.querySelector(".bs-acct-err"), go = el.querySelector(".bs-acct-go");
      f.onsubmit = e => {
        e.preventDefault(); if (acctBusy) return;
        const u = f.username.value.trim(), pw = f.password.value, dn = f.display_name ? f.display_name.value.trim() : "";
        const bad = !/^[A-Za-z0-9_-]{3,24}$/.test(u) ? "Username must be 3-24 letters, numbers, _ or -" : pw.length < 6 ? "Password must be at least 6 characters" : "";
        if (bad) { err.textContent = bad; err.hidden = false; return; }
        acctBusy = true; go.disabled = true; go.classList.add("bs-busy"); go.setAttribute("aria-busy", "true"); go.textContent = up ? "Creating account\u2026" : "Signing in\u2026"; err.hidden = true;
        (up ? B.register(u, pw, dn) : B.login(u, pw)).then(st2 => {
          acctBusy = false; acctPw = false;
          toast((up ? "Account created" : "Signed in") + " \u00b7 " + (st2.state === "ok" ? "Synced \u2713" : "will sync when online"));
          if (el.isConnected) rerender();
        }).catch(x => { acctBusy = false; if (!el.isConnected) return; go.disabled = false; go.classList.remove("bs-busy"); go.removeAttribute("aria-busy"); go.textContent = up ? "Create Account" : "Sign In"; err.textContent = String(x && x.message || x); err.hidden = false; });
      };
      wire(el, { seg: (k, v) => { if (k === "acctab") { acctTab = v; rerender(); } } });
      return;
    }
    const u = s.user;
    el.innerHTML = group("", '<div class="bs-row bs-static" data-anchor="acct"><span class="bs-ic">' + IC.user + '</span><span class="bs-t">' + esc(u.display_name || u.username) + "<small>@" + esc(u.username) + "</small></span>" + acctBadge() + "</div>" +
        '<div class="bs-row bs-static"><span class="bs-ic">' + IC.sync + '</span><span class="bs-t">Cloud Sync<small class="acct-st"></small></span></div>' +
        '<div class="ai-btns"><button type="button" class="fx-btn small primary" data-act="syncnow">Sync Now</button></div>') +
      group("", swRow("autosync", "Auto-sync", "Sync when Bibley opens and as you study", s.auto, "autosync")) + acctExtras(s) +
      group("Account", row({ ic: IC.lock, t: "Change Password", s: "Signs out your other devices", act: "pw" }) +
        (acctPw ? '<form class="bs-acct-form bs-acct-pw" novalidate><label class="bs-acct-l">Current password<input class="fx-input" name="cur" type="password" autocomplete="current-password" maxlength="200"></label><label class="bs-acct-l">New password<input class="fx-input" name="nw" type="password" autocomplete="new-password" maxlength="200" placeholder="At least 6 characters"></label><p class="bs-acct-err" role="alert" hidden></p><button type="submit" class="fx-btn small primary">Save new password</button></form>' : "") +
        row({ ic: IC.back, t: "Sign Out", s: "Your data stays on this device", act: "out" }) +
        row({ ic: IC.trash, t: "Delete Account", s: "Removes your account and its cloud data", act: "del" }));
    acctExtrasWire(el);
    const stEl = el.querySelector(".acct-st");
    const paint = x => { if (!stEl.isConnected) return; stEl.textContent = (x.state === "syncing" ? "Syncing\u2026" : x.state === "offline" ? "Offline \u00b7 will sync when you're back online" : x.state === "error" ? "Couldn't sync: " + x.error : (x.keys || 0) + " items synced \u00b7 last synced " + ago(x.lastSync)); const b = el.querySelector(".bs-acb"); if (b) b.outerHTML = acctBadge(); };
    paint(s);
    const un = B.on(x => { if (!el.isConnected) { un(); return; } if (!x.signedIn) { rerender(); return; } paint(x); });
    B.me().then(() => paint(B.status())).catch(() => {});
    const pwf = el.querySelector(".bs-acct-pw");
    if (pwf) pwf.onsubmit = e => {
      e.preventDefault(); const er = pwf.querySelector(".bs-acct-err");
      if (pwf.nw.value.length < 6) { er.textContent = "New password must be at least 6 characters"; er.hidden = false; return; }
      const sb = pwf.querySelector('button[type="submit"]'); if (sb.disabled) return;
      sb.disabled = true; sb.classList.add("bs-busy"); sb.textContent = "Saving\u2026"; er.hidden = true;
      B.changePassword(pwf.cur.value, pwf.nw.value).then(() => { acctPw = false; toast("Password changed"); rerender(); }).catch(x => { sb.disabled = false; sb.classList.remove("bs-busy"); sb.textContent = "Save new password"; er.textContent = String(x && x.message || x); er.hidden = false; });
    };
    wire(el, {
      sw: (k, v) => { if (k === "autosync") { B.setAuto(v); toast(v ? "Auto-sync is on" : "Auto-sync is off"); } },
      act: async a => {
        if (a === "syncnow") B.sync().then(x => toast(x.state === "ok" ? "Synced \u2713" : "Couldn't sync")).catch(x => toast("Couldn't sync: " + String(x && x.message || x).slice(0, 80), 4000));
        if (a === "pw") { acctPw = !acctPw; rerender(); }
        if (a === "out" && await bConfirm("Sign out of @" + u.username + "? Everything stays on this device.", { title: "Sign out?", okLabel: "Sign out" })) B.logout().then(() => { toast("Signed out"); rerender(); });
        if (a === "del") {
          if (!(await bConfirm("Delete the account @" + u.username + " and all of its cloud data? Your data on this device stays.", { title: "Delete account?", okLabel: "Delete account", danger: true }))) return;
          const pw = await bPrompt("Type your password to delete @" + u.username + ":", "", { title: "Confirm with password", okLabel: "Delete account", danger: true, type: "password" }); if (!pw) return;
          toast("Deleting\u2026"); B.deleteAccount(pw).then(() => { toast("Account deleted"); rerender(); }).catch(x => toast("Couldn't delete: " + String(x && x.message || x).slice(0, 80), 4000));
        }
      }
    });
  } };

  PAGES.aiengine = { title: "AI Engine", render(el) {
    const L = window.BibleyLocalAI;
    if (!L) { el.innerHTML = '<p class="bs-note">The AI engine switcher is still loading.</p>'; return; }
    const c = L.getConfig(), s0 = L.status(), local = c.mode === "local", MS = L.MODELS || [], noLocal = !!(L.localAllowed && !L.localAllowed());
    const be = (v, t, sub) => '<button type="button" class="bs-row bs-pick' + (c.backend === v ? " on" : "") + '" data-act="be-' + v + '"><span class="bs-t">' + esc(t) + "<small>" + esc(sub) + '</small></span><span class="bs-check">' + (c.backend === v ? "\u2713" : "") + "</span></button>";
    const card = (m, i) => { const on = local && c.modelId === m.id;
      const runs = (m.backends || []).map(b => b === "webgpu" ? "WebGPU" : "CPU").join(" or ") || "n/a";
      return '<div class="ai-model' + (on ? " on" : "") + '" data-model="' + m.id + '" data-anchor="aimodel' + (i + 1) + '"><div class="ai-mh"><span class="ai-mname">' + esc(m.name) + "</span>" + (m.tag === "Recommended" ? '<em class="ai-fam bibley">Recommended</em>' : "") + (on ? '<span class="ai-use">In use</span>' : "") + "</div>" +
        '<div class="ai-msub">' + esc(m.about) + " \u00b7 " + esc(m.params) + " parameters" + (m.tag === "Recommended" || String(m.about || "").indexOf(m.tag) === 0 ? "" : " \u00b7 " + esc(m.tag)) + " \u00b7 " + esc(m.size) + "</div>" +
        '<p class="ai-mdesc">' + esc(m.desc) + ' Full King James verse lookup and teachings built in.</p><div class="ai-mid">Runs on: ' + esc(runs) + '</div><div class="u-m-4px-0-0 ai-mav bs-note"></div>' +
        (m.id === "bibley-3.0" && window.BibleyV3 ? '<div class="ai-v3"><button type="button" class="bs-row bs-pick' + (window.BibleyV3.prefs().lite ? " on" : "") + '" data-act="v3lite"><span class="bs-t">Lite mode<small>Look-ups only: no language model download. Verses, word meanings, Hebrew and Greek still work</small></span><span class="bs-check">' + (window.BibleyV3.prefs().lite ? "\u2713" : "") + '</span></button><div class="ai-v3d"><span class="ai-v3s">Word brain: checking\u2026</span><button type="button" class="fx-btn small" data-act="v3data">Download for offline</button></div><p class="bs-note">Sources: Strong\u2019s Hebrew and Greek dictionaries (1890, public domain; JSON by Open Scriptures, CC BY-SA), Webster\u2019s 1913 dictionary (public domain), Hebrew Bible: Open Scriptures Hebrew Bible / Westminster Leningrad Codex (CC BY 4.0), Greek NT: Robinson\u2013Pierpont Byzantine Textform 2018 (public domain), KJV with Strong\u2019s numbers (public domain).</p></div>' : "") +
        '<div class="ai-mst">Checking\u2026</div><div class="ai-prog" hidden><i></i></div><div class="ai-btns">' +
        (on ? "" : '<button type="button" class="fx-btn small primary" data-act="use-' + m.id + '">Use this model</button>') +
        '<button type="button" class="fx-btn small' + (on ? " primary" : "") + '" data-act="dl-' + m.id + '">Download &amp; Load</button><button type="button" class="fx-btn small" data-act="test-' + m.id + '">Test</button><button type="button" class="fx-btn small" data-act="clear-' + m.id + '">Clear</button></div></div>'; };
    const tier = L.cloudTier ? L.cloudTier(c) : "api", pickTier = c.tier === "auto" ? tier : c.tier, bst = L.bcStatus ? L.bcStatus() : "signedout";
    const bcNote = bst === "tab" ? '<div class="u-m-8px-0-2px bs-banner bs-movebn">' + IC.sync + '<span>Bibley is moving your account to its new server by itself. Bibley Cloud works as soon as that finishes.</span></div>'
      : bst === "signedout" ? '<div class="u-m-8px-0-2px bs-banner">' + IC.user + '<span>Sign in or make a free account to use Bibley Cloud</span><button type="button" class="fx-btn small primary" data-go="account">Sign in</button></div>' : "";
    const cloudHtml = local ? "" : '<div class="u-m-10px-4px-4px bs-gl">Cloud</div>' + seg("tier", pickTier, [["bcloud", "Bibley Cloud"], ["api", "Bibley API"]]) +
      (pickTier === "bcloud" ? '<div class="u-m-10px-4px-4px bs-gl">Bibley Cloud model</div>' + seg("bc", c.bc, [["bc4", "Bibley Cloud 4.0"], ["bc3", "Bibley Cloud 3.0"], ["bcl", "Bibley Xeon"]]) + bcNote +
          '<p class="u-m-8px-4px-4px bs-note">' + (c.bc === "bc3" ? "Bibley Cloud 3.0: quick, lighter answers." : c.bc === "bcl" ? "Bibley Xeon: Bibley's own AI, built on Google's Gemma 4. Careful answers that can take up to a minute. If it's busy, Bibley Cloud 3.0 answers." : "Bibley Cloud 4.0: fuller answers with verses.") + " Runs on Bibley's own server. Everyone gets 100 Bibley Cloud replies a day (3.0, 4.0 and Xeon together); after that, or when you're offline, Bibley 3.0 on this device answers. Other AI features (writing helper, verse finder, calls) use Bibley API.</p>"
        : '<div class="u-m-10px-4px-4px bs-gl">Bibley API model</div>' + seg("cloud", c.cloud || "groq", [["groq", "Bibley Pro"], ["gemini", "Bibley Flash"], ["qwen", "Bibley Plus"]]) +
          '<p class="u-m-8px-4px-4px bs-note">' + esc(L.cloudName(c.cloud)) + " is main and " + esc(L.backupName(c.cloud)) + " backs it up. Every AI feature uses it, Study Assistant and voice calls included. If Bibley API can't be reached, or you're offline, Bibley 3.0 on this device answers.</p>");
    if (noLocal) el.innerHTML = group("Engine", cloudHtml + '<p class="bs-note bs-note-pad">On-device AI is off on phones and tablets, so Bibley uses its cloud AI here. Verse look-ups, word meanings and Hebrew and Greek still work offline.</p>', "aiswitch");
    else el.innerHTML = group("Engine", seg("mode", local ? "local" : "cloud", [["cloud", "Cloud"], ["local", "Offline"]]) + cloudHtml + (local ? '<p class="u-m-8px-4px-4px bs-note">Runs on this phone and works offline. When you pick a cloud, Bibley still answers here by itself whenever you\'re offline.</p>' : ""), "aiswitch") + (window.BibleyV3 && window.BibleyV3.prefs().lite ? '<div class="u-p-12px-14px u-m-6px-0-4px bs-card" data-anchor="aimode"><b>Lite mode is on</b><p class="u-m-4px-0-10px bs-note">Bibley 3.0 answers with look-ups (verses, word meanings, Hebrew and Greek). Turn on its language model for conversation, open questions and the writing tools.</p><button type="button" class="fx-btn primary" data-act="v3full">Use full model</button></div>' : '<span data-anchor="aimode"></span>') +
      (local ? '<div class="bs-gl ai-agents-h" data-anchor="aiagents">Offline \u00b7 Bibley Agents</div><p class="bs-note ai-agents-sub">On-device AI that runs on this phone and works offline once downloaded.</p><div class="ai-models" data-anchor="aidl">' + MS.map(card).join("") + "</div>" +
        group("Device backend", be("auto", "Auto (fast CPU engine, else WebGPU)", "Recommended") + be("webgpu", "WebGPU", "Uses the graphics chip, on devices with WebGPU") + be("cpu", "CPU (WASM)", "Uses several cores when the browser allows it"), "aibackend") +
        '<p class="bs-note ai-caps">Detected: checking this device\u2026</p>'
      : 
        group("Offline \u00b7 used when you're offline", MS.map((m, i) => row({ ic: IC.chip, t: m.name, s: m.about + " \u00b7 " + m.params + " \u00b7 " + m.size, act: "use-" + m.id })).join(""), "aiagents"));
    if (window.BibleyGemma && window.BibleyGemma.mountSettings) window.BibleyGemma.mountSettings(el);
    const VS = window.BibleySmartSearch;
    if (VS && !noLocal) el.insertAdjacentHTML("beforeend", group("Bibley Search", swRow("vsOn", "Smart verse search", "Find verses by what they mean, like \u201cverse about not worrying\u201d or \u201cDavid kills the giant\u201d. A one-time download of about " + VS.sizeMB + " MB, then it works offline", VS.isOn(), "vsearch", IC.search) +
      '<div class="bs-vs"><p class="bs-note bs-vs-st" aria-live="polite"></p><div class="ai-prog bs-vs-prog" hidden><i></i></div><div class="bs-vs-btns" hidden><button type="button" class="fx-btn small primary" data-act="vsretry">Try again</button></div></div>', "vsearchg"));
    const vsPaint = v => {
      const stEl = el.querySelector(".bs-vs-st"), bar = el.querySelector(".bs-vs-prog"), btns = el.querySelector(".bs-vs-btns"); if (!stEl) return;
      const mb = b => Math.round((b || 0) / 1e6), sz = VS.sizeMB;
      bar.hidden = !(v.on && v.state === "downloading"); btns.hidden = !(v.on && v.state === "error");
      if (!bar.hidden) bar.firstChild.style.width = (v.percent || 0) + "%";
      stEl.textContent = !v.on ? "Off. Nothing is downloaded; verse search uses keywords, as before."
        : v.state === "downloading" ? "Downloading Bibley Search\u2026 " + (v.total ? mb(v.loaded) + " of " + mb(v.total) + " MB (" + (v.percent || 0) + "%)" : "starting")
        : v.state === "loading" ? "Opening Bibley Search\u2026"
        : (v.state === "error" || (!v.saved && navigator.onLine === false)) ? (navigator.onLine === false ? "You're offline. Bibley Search downloads (about " + sz + " MB) when you're back online; until then verse search uses keywords." : "Couldn't download Bibley Search. Verse search uses keywords until it's ready.")
        : v.saved ? "\u2713 Ready \u00b7 saved on this device (about " + sz + " MB) \u00b7 works offline. Used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0."
        : "On. It downloads (about " + sz + " MB) the first time you search, or now while this page is open.";
    };
    const vsCheck = v => { if (!VS.verify || !v.on || !v.saved || v.state === "downloading" || v.state === "loading") return; VS.verify().then(x => { const stEl = el.querySelector(".bs-vs-st"); if (!stEl || !el.isConnected || x.ok) return; stEl.textContent = x.have ? "Partly saved on this phone (" + x.have + " of " + x.total + " files). The rest downloads the next time you search online." : "Not saved on this phone any more (the browser cleared it). It downloads again the next time you search online."; }).catch(() => {}); };
    if (VS) { vsPaint(VS.status()); vsCheck(VS.status()); const unVS = VS.on(v => { if (!el.isConnected) { unVS(); return; } vsPaint(v); }); }
    const capEl = el.querySelector(".ai-caps");
    const paint = s => {
      if (!el.isConnected) return;
      el.querySelectorAll(".ai-model").forEach(box => {
        const id = box.dataset.model, stEl = box.querySelector(".ai-mst"), bar = box.querySelector(".ai-prog"), mine = s.model === id;
        if (mine && s.state === "loading") { stEl.textContent = (s.text || "Downloading\u2026").slice(0, 90) + " (" + (s.percent || 0) + "%)"; bar.hidden = false; bar.firstChild.style.width = (s.percent || 0) + "%"; return; }
        bar.hidden = true;
        if (mine && s.state === "ready") { stEl.textContent = "\u2713 Loaded in memory and ready (" + (s.backend === "webgpu" ? "WebGPU" : "CPU") + ")"; return; }
        if (mine && s.state === "error") { stEl.textContent = "Couldn't load: " + String(s.error || "").slice(0, 120); return; }
        L.isCached(id).then(y => { if (el.isConnected && !(L.status().model === id && L.status().state !== "idle")) stEl.textContent = y ? "\u2713 Downloaded \u00b7 ready offline" : "Not downloaded yet"; });
      });
    };
    if (local) {
      paint(s0);
      const un = L.on(s => { if (!el.isConnected) { un(); return; } paint(s); });
      L.detectCapabilities().then(k => { if (capEl && el.isConnected) capEl.textContent = k.label + (k.mobile ? " \u00b7 phone" : "") + ""; });
      if (L.availability) el.querySelectorAll(".ai-model").forEach(box => { const av = box.querySelector(".ai-mav"); L.availability(box.dataset.model).then(a => { if (av && el.isConnected) { av.textContent = (a.ok ? "\u2713 " : "\u26a0 ") + a.note; box.classList.toggle("ai-unavail", !a.ok); } }).catch(() => {}); });
    }
    const v3s = el.querySelector(".ai-v3s"); if (v3s && window.BibleyV3) window.BibleyV3.cachedCount().then(n => { if (el.isConnected) v3s.textContent = "Word brain: " + (n >= window.BibleyV3.files.length ? "\u2713 saved for offline" : n ? "partly saved (" + n + " of " + window.BibleyV3.files.length + " files)" : "loads as you ask (about " + window.BibleyV3.sizeMB + " MB in all)"); });
    const nm = id => (L.modelInfo(id) || {}).name || "the model";
    wire(el, {
      seg: (k, v) => {
        if (k === "cloud") { L.setConfig({ mode: "cloud", tier: "api", cloud: v }); toast(L.cloudName(v) + " is main, " + L.backupName(v) + " backs it up"); rerender(); return; }
        if (k === "tier") { L.setConfig({ mode: "cloud", tier: v }); toast(v === "bcloud" ? (L.bcStatus() === "ok" || L.bcStatus() === "paused" ? L.bcName(L.getConfig().bc) + " is on" : "Bibley Cloud needs an account on Bibley's new server") : L.cloudName() + " is on"); rerender(); return; }
        if (k === "bc") { L.setConfig({ mode: "cloud", tier: "bcloud", bc: v }); toast(L.bcName(v) + " is on"); rerender(); return; }
        if (k === "mode") { L.setConfig({ mode: v }); toast(v === "local" ? L.label() + " is on" : L.label() + " is on"); rerender(); } },
      sw: (k, on) => { if (k === "vsOn" && window.BibleySmartSearch) { window.BibleySmartSearch.setOn(on).then(ok => { if (on && ok) toast("Bibley Search is ready: verse search now finds verses by meaning"); }); toast(on ? "Smart verse search is on. Downloading about " + window.BibleySmartSearch.sizeMB + " MB\u2026" : "Smart verse search is off. Its download was removed from this device"); } },
      act: async a => {
        if (a === "movenow" && window.BibleyMove) { window.BibleyMove.open(); return; }
        if (a === "vsretry" && window.BibleySmartSearch) { window.BibleySmartSearch.start().then(() => toast("Bibley Search is ready"), () => {}); return; }
        if (a.indexOf("be-") === 0) { L.setConfig({ backend: a.slice(3) }); rerender(); return; }
        if (a === "v3full" && window.BibleyV3) { window.BibleyV3.setPrefs({ lite: false }); L.setConfig({}); toast("Full model on. It downloads once, the first time a question needs it."); rerender(); return; }
        if (a === "v3lite" && window.BibleyV3) { const on = !window.BibleyV3.prefs().lite; window.BibleyV3.setPrefs({ lite: on }); L.setConfig({}); toast(on ? "Bibley 3.0 Lite mode is on: look-ups only" : "Bibley 3.0 will use its language model for conversation"); rerender(); return; }
        if (a === "v3data" && window.BibleyV3) { const sEl = el.querySelector(".ai-v3s"), V3 = window.BibleyV3, tot = V3.files.length;
          V3.downloadAll(p => { if (sEl && el.isConnected) sEl.textContent = "Word brain: downloading\u2026 " + p + "%"; }).then(() => V3.cachedCount()).then(n => { const ok = n >= tot; toast(ok ? "Bibley 3.0's word brain is saved for offline use" : "Only " + n + " of " + tot + " files were saved", ok ? 2500 : 5000); if (sEl && el.isConnected) sEl.textContent = "Word brain: " + (ok ? "\u2713 saved for offline (" + tot + " files, checked)" : "partly saved (" + n + " of " + tot + " files)"); })
            .catch(e => { const msg = String(e && e.message || e).slice(0, 120); toast("Couldn't save the word brain: " + msg, 5000); V3.cachedCount().then(n => { if (sEl && el.isConnected) sEl.textContent = "Word brain: " + (n ? "partly saved (" + n + " of " + tot + " files)" : "not saved") + " \u00b7 " + msg; }); }); return; }
        const m = a.match(/^(use|dl|test|clear)-(.+)$/); if (!m) return; const [, op, id] = m;
        if (op === "use") { if (L.pickModel) L.pickModel(id, toast); else { L.setConfig({ mode: "local", modelId: id }); toast(L.label() + " is on"); } rerender(); return; }
        if (op === "dl" || op === "test") {
          if (L.getConfig().modelId !== id || !L.isLocal()) { L.setConfig({ mode: "local", modelId: id }); const s1 = L.status(); if (s1.model && s1.model !== id) L.unload(); rerender(); }
          const run = op === "dl" ? L.loadModel(null, id).then(() => toast(nm(id) + " is ready on this device"))
            : L.generate("What does John 3:16 say?", { modelId: id }).then(r => toast(nm(id) + " test \u2713 " + r.text.replace(/\s+/g, " ").slice(0, 110) + "\u2026", 6000));
          run.catch(e => toast("Couldn't load " + nm(id) + ": " + String(e && e.message || e).slice(0, 80), 4000));
          return;
        }
        if (op === "clear" && await bConfirm("Remove " + nm(id) + " from this device? You can download it again any time.", { title: "Remove model?", okLabel: "Remove", danger: true })) L.clearCache(id).then(() => { toast(nm(id) + " removed"); rerender(); });
      }
    });
  } };

  const TIP_CATS = [["all", "All"], ["nb", "Notebook"], ["ai", "AI & Models"], ["read", "Reading & Study"], ["lb", "Lost Books"], ["acct", "Accounts & Sync"], ["look", "Appearance & Offline"], ["ten", "Calendar & more"]];
  const TIPS = [
    ["ai", "Bibley 4.0 or Bibley 3.0", "Bibley 4.0 is the smarter Bibley Agent: a bigger language model with fuller answers, about a 1 GB download, best on newer phones and computers. It only downloads when you pick it. Bibley 3.0 is lighter and runs on any phone. Both share the same look-ups. Pick either in the engine pill or Settings > AI Engine.", "bibley 4.0 smarter bigger model download 1 gb", "aiengine"],
    ["ai", "Bibley 3.0", "Bibley 3.0 is Bibley's lighter AI. It runs on your phone and knows Hebrew, Greek and English word meanings, finds verses and, with its full model on, talks with you. Every AI feature in the app uses it.", "bibley agents agent bibley 3.0 model local offline download hebrew greek", "aiengine"],
    ["ai", "Ask anything, in context", "Ask what a word means (\u201cwhat does virtue mean?\u201d), follow up with \u201cexplain that simpler\u201d, or ask a general question. Every AI uses the verse or chapter you're reading and your chat so far, and quotes real verses when they help.", "context follow up definition meaning word general question virtue explain simpler", ""],
    ["ai", "Lite mode or full model", "Lite mode answers with look-ups only (verses, word meanings, Hebrew and Greek) and downloads nothing big; it's the default on phones without WebGPU or with 4 GB of memory or less. Tap Use full model (in the engine pill's menu, under a Lite answer, or in Settings > AI Engine) for conversation, open questions and the writing tools. The model runs in the background, so Bibley stays smooth while it thinks, and closing the panel stops it.", "lite mode full model switch pill lag slow smooth stop", "aiengine"],
    ["ai", "Smart verse search", "Turn on Smart verse search in Settings > AI Engine and Bibley Search finds verses by what they mean, not only by their words: \u201cverse about not worrying\u201d finds Matthew 6, \u201cDavid kills the giant\u201d finds 1 Samuel 17. It downloads about 38 MB once and then works offline. It's used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0's verse search. Turning it off removes the download; keyword search works as before.", "smart verse search bibley search meaning semantic describe find download offline", "aiengine"],
    ["ai", "WebGPU or CPU", "Auto runs Bibley 3.0 on your phone's processor with a fast engine that uses several cores, and switches to WebGPU if that can't start. If neither can run, Bibley 3.0 answers in Lite mode.", "webgpu cpu wasm backend f16 speed cores threads", "aiengine"],
    ["ai", "Teachings in answers", "For questions about teaching and doctrine (or when a passage closely matches), on-device answers also get a short excerpt from Augustine's Confessions or Calvin's Institutes, clearly labelled as that writer's words, never Scripture. The full passages appear as cards under the answer with a link to the public-domain source. If the writings aren't downloaded yet or you're offline, the answer uses the Bible verses alone.", "teachings theology doctrine augustine calvin confessions institutes sources commentary offline", "aiengine"],
    ["ai", "Saved for offline", "Bibley 3.0's language model downloads once, the first time a question needs it, and stays saved for offline use. Clear removes it from the device.", "memory ram unload cache offline clear", "aiengine"],
    ["ai", "Real KJV verse lookup", "Bibley 3.0 looks up real King James verses for your question (references like John 3:16, keywords and 30 study topics across all 31,102 verses) and quotes them word for word.", "kjv bible verse lookup quotes topics search grounding", ""],
    ["ai", "Referenced Verses chips", "Under an AI answer, tap a Referenced Verses chip to jump straight to that verse in the reader.", "chips references tap jump", ""],
    ["ai", "Works offline", "Bibley 3.0 runs on this device, so the AI works without internet once its files are saved. In the chat, \u2713 marks a verse reference that was checked as real, \u26a0 one that doesn't exist and ? one that couldn't be checked yet. Answers keep \u201cScripture says\u201d apart from \u201cInterpretation\u201d, and a claim with no verse is marked \u201cno verse cited\u201d.", "offline internet check verify", "aiengine"],
    ["ai", "What Bibley remembers", "Bibley keeps a few short lines from your chats (like your name) to pick up where you left off. On a call, say \u201cforget that\u201d or \u201cforget everything\u201d. Edit it any time.", "memory remember forget call chat history", "memory"],
    ["nb", "Full-page Study Notebook", "Tap Notes in the bottom bar or Notebook on any verse. On a phone, switch notebooks with the pills under the header; on a computer use the sidebar.", "notebook notes open full page pills sidebar", ""],
    ["nb", "AI Grammar Fix", "In a note, tap Grammar to fix spelling, punctuation and grammar. Select text first to check just that part. Your voice, Markdown and quoted Bible verses are kept, and you review the changes before applying. Undo reverts them.", "grammar spelling punctuation ai fix correct proofread", ""],
    ["nb", "Insert Verse", "Tap Verse and type a reference (John 3:16, Ps 23:1-3, Rom 8:28) or keywords to drop the real text at your cursor. Pick KJV or ASV above the results.", "insert verse scripture reference kjv asv american standard quote", ""],
    ["nb", "Verse preview", "Any reference in a note (like John 3:16) becomes a link: tap it to read the verse, copy it or jump to the chapter.", "verse preview popover link reference tap", ""],
    ["nb", "Write, Split and Preview", "Write to type, Preview to see formatting with tappable checklists. Split shows both side by side on wider screens.", "write split preview mode markdown", ""],
    ["nb", "Formatting & checklists", "Use the toolbar for headings, bold, italic, quotes, callout boxes, lists and checklists (- [ ]). Tick boxes in Preview.", "format toolbar heading bold italic quote callout list checklist", ""],
    ["nb", "9 study templates", "New note offers SOAP, Sermon Notes, Verse Breakdown, Prayer Notes, Character Study, Chapter Summary, Devotional, Word Study or blank.", "templates soap sermon prayer character chapter devotional word", ""],
    ["nb", "Paper, focus & dictation", "From \u22ef pick Clean, Warm Parchment or Lined paper, turn on Focus mode for distraction-free writing, or dictate with your voice where the browser supports it.", "paper parchment lined focus mode dictation voice microphone", ""],
    ["nb", "Export & print", "From \u22ef export a note or a whole notebook as Markdown or text, copy it, share it, or Print / Save as PDF.", "export markdown md txt pdf print share copy", ""],
    ["nb", "Keyboard shortcuts", "Ctrl/\u2318+B bold, Ctrl/\u2318+I italic, Ctrl/\u2318+Z undo, Shift+Ctrl/\u2318+Z or Ctrl+Y redo, Esc closes popups and Focus mode. Enter continues lists.", "keyboard shortcuts ctrl cmd undo redo bold italic escape", ""],
    ["read", "Back and forward", "The arrows next to Books in the top bar retrace the chapters you opened, like a web browser. Your phone's Back button steps back through them too when nothing else is open. The list lasts until you close Bibley.", "history back forward previous chapter arrows retrace undo navigation", ""],
    ["read", "Compare differences", "In Compare, words that differ between the two translations are underlined in both panes, and the chip in the second pane's toolbar shows how different the chapter is. Tap the chip to turn it off; Settings > Reading has the same switch.", "compare diff differences percent parallel translations underline", "reading"],
    ["read", "Print a chapter", "More (\u22ee) > Print chapter prints a clean page with section headings, your highlights and notes, or saves it as a PDF. In Compare it prints both translations side by side, verse by verse. Printing works in the browser; the Android app can't print yet.", "print pdf save paper export chapter", ""],
    ["read", "Memory verses", "Tap a verse (or several), then Memorize in the verse bar. More (\u22ee) > Memory verses, or the card on Today, shows what's due: say the verse from memory, tap to check, then tap Again, Hard, Good or Easy. Each button shows when the verse comes back. Switch between Flashcard, First letters, Fill in and Type it at the top. Settings > Study & notes has the switch, a daily goal and which translation to show.", "memory verses memorize memorise flashcards spaced repetition review due first letters fill in the blank type it", "study"],
    ["read", "Your recap", "More (\u22ee) > Recap shows your day, week, month or year: chapters and verses read, time in Bibley, active days, your best streak, most-read books, notes, highlights and saved verses. Use the arrows (or swipe) to look back, tap the date to pick a day, month or year, and tap a day to open it. Play shows it as full-screen cards; Share image makes a picture of it. It only counts what Bibley recorded; time in Bibley is recorded from 7.4 on, Church Fathers time and verse images from 8.6 on. The Recap card on Today has shortcuts too.", "recap daily weekly monthly yearly summary stats history progress time streak share copy week month year wrapped story image", "study"],
    ["read", "Tap any verse", "Tap a verse to highlight it, bookmark it, ask the AI or send it to the Notebook.", "verse tap highlight bookmark note ai", ""],
    ["read", "Listen to a chapter", "Tap Listen on a chapter (or More > Read this chapter aloud) to hear it read aloud in Bibley Voice, a natural voice made on your phone (one-time download), or your device's voice. Pick the reader and speed in Audio.", "audio listen read aloud tts speaker voice speed", "audio"],
    ["read", "Audio Bible", "Tap Listen on a chapter. In the Berean Standard Bible and the World English Bible you hear a recorded human reading (Barry Hays and David Williams) while you're online; turn it off in Settings > Audio > Recorded narration when available. Every other version, and those two offline, is read by one natural voice, Bibley Voice (Heart by default), made right on your device: the first time it downloads once (about 92 MB) and then works offline. If it can't run on your device, your device's best English voice reads instead. The player under the chapter has play/pause, previous/next verse, speed and Voice, and your phone's lock screen shows the same controls.", "dramatized drama audio voice narrator player listen kokoro recorded narration barry hays david williams lock screen", "audio"],
    ["read", "Reading plans & streaks", "Pick a plan, then tap \u201cMark chapter read\u201d at the end of a chapter. When every chapter for the day is read, the day checks itself off and your streak grows.", "plans streak mark read daily", "study"],
    ["read", "Verse feed", "Scroll the verse feed for one verse at a time, like a stream. Like and save the ones that speak to you.", "scroll feed verses like", ""],
    ["read", "Compare translations", "Open two panes on the same chapter to compare Bible versions side by side. Red letters aren't offered: the texts Bibley uses don't mark the words of Jesus.", "compare translations versions parallel kjv web esv red letter", "reading"],
    ["read", "Church Fathers & Summa", "Open the Fathers tab in the Books menu (or More > Church Fathers & Summa) to read 67 complete works by 18 Church Fathers, from Justin Martyr to John of Damascus (49 of them by Augustine, grouped by subject), and all of Aquinas's Summa Theologica (Part > Question > Article) and his Catena Aurea on the four Gospels. Search by name, title, chapter, or a reference like I q2 a3.", "church fathers summa theologica catena aurea golden chain aquinas augustine confessions city of god trinity tractates john psalms expositions letters sermons pelagian grace donatist manichaean athanasius library portraits read search question article", "reading"],
    ["read", "Hebrew and Greek in the verse", "Tap a verse, then Study. Under the verse, In this verse lists its Hebrew (Old Testament) or Greek (New Testament) words in order: the English meaning, the original word, how to say it, its Strong\u2019s number and what it means here. Tap a word for its full dictionary entry; Back takes you to the verse. Each book downloads the first time you use it and then works offline. Works in any translation. Data: STEPBible.org (Tyndale House), CC BY 4.0.", "in this verse hebrew greek original words meaning strongs transliteration interlinear stepbible", "reading"],
    ["read", "Study a word in Greek or Hebrew", "Reading the KJV, tap a verse, then Words in the Study tools row, and tap any underlined word: you get the Greek or Hebrew word, its Strong's number, how to say it, what it means, and every other verse that uses it.", "word study strongs greek hebrew original language kjv", "reading"],
    ["read", "Cross-references, Fathers and commentary", "Tap a verse and use the Study tools row under the verse actions: Cross-refs lists related verses, Fathers shows what the Church Fathers and Aquinas said about it, and Commentary opens Matthew Henry at that verse. More > Commentary opens the whole chapter.", "cross references fathers commentary matthew henry jfb study tools", "reading"],
    ["read", "Turn the libraries off", "Settings > Reading > Libraries has separate switches for Church Fathers and Summa Theologica. The Summa switch also covers Aquinas's Catena Aurea (in the library and at the top of Fathers on this verse). A switched-off library disappears from the Books menu, More, library search and Fathers on this verse until you turn it back on.", "hide turn off switch church fathers summa libraries", "reading"],
    ["read", "Bible maps", "More (\u22ee) > Bible maps shows the Bible lands with 1,262 places and the routes of Abraham, the Exodus, Jesus' ministry and Paul's journeys. Pinch to zoom, drag to move, tap a pin for the verses that name it. More > Places in this chapter maps the places in the chapter you're reading.", "maps map places routes exodus paul abraham journeys pins zoom places in this chapter", "explore"],
    ["read", "Timelines", "More (\u22ee) > Timelines: patriarchs, judges, the kings of Israel and Judah (green did right, red did evil, amber mixed), prophets, Jesus' life and the early church. Tap any item to read its passage.", "timeline timelines kings judges prophets patriarchs dates history chronology", "explore"],
    ["read", "Friends & reading groups", "More (\u22ee) > Friends & groups (or Friends in the Writings tab): add friends by username, send encouragement, share a note, and read together in a group with a daily reading, Done ticks and a discussion for each day. Your reading is shared only if you turn on Share my reading with friends.", "friends friend group groups reading plan encourage share feed discussion together", "explore"],
    ["lb", "157 Lost Books", "Lost Books holds 118 full public-domain texts (Apocrypha, Pseudepigrapha, Apostolic Fathers, New Testament Apocrypha, Gnostic texts) plus 39 Lost to History reference guides.", "lost books apocrypha enoch gnostic pseudepigrapha count", ""],
    ["lb", "Lost to History entries", "Books with an orange Lost to History badge no longer survive: they are reference guides (where they're cited and what's known), not ancient text.", "lost to history reference badge cited", ""],
    ["lb", "Find a book fast", "Use the shelf filters and search inside Lost Books to find any title, group or translator.", "shelf filter search lost books", ""],
    ["acct", "Sync across devices", "Sign in with a username and password to sync highlights, notes, bookmarks, the Study Notebook, plans, streaks, memory verses and settings across the web and the Android app. Chats stay on the device.", "account sync cloud sign in login android web devices", "account"],
    ["acct", "Signing in is safe", "Notes already on your device are merged into your account, never wiped. Your password is scrambled on your device before it is sent (10.2.1), and the server keeps only a salted hash of that. Usernames are 3-24 letters, numbers, _ or -.", "merge safe password hash username", "account"],
    ["acct", "Backup files", "Data & backup exports everything to a file and imports it again, handy for moving to a new phone without an account.", "backup export import restore file json new phone", "data"],
    ["look", "Themes, fonts & text", "The Potter\u2019s Wheel (Settings > Look & feel) has every way to shape Bibley in one place: themes, accent colours, fonts, text size, spacing, corners, verse numbers, the bottom bar, Today cards, with a live preview.", "theme dark light sepia font size accent appearance potter potters wheel customize", "appearance"],
    ["look", "Modes", "One tap changes the whole app (Focus, Night, Simple, Study, Prayer, Low data, Accessibility). Turn a mode off and everything goes back. Night can start at sunset, worked out from your time zone.", "modes night focus simple study prayer accessibility sunset schedule", "modes"],
    ["look", "Offline Bibles", "Settings > Reading > Offline Bibles shows what is really saved on this phone. The 30 whole-Bible files (15 English and 15 in other languages: Spanish, Portuguese, French, German, Italian, Russian, Chinese, Korean, Arabic, Latin, Tagalog, Vietnamese and Hindi; public domain or openly licensed) save whole with Save for offline; 79 more Bibles, one in each of 79 more languages (Swahili, Japanese, Hebrew, Persian, Dutch, Polish and more), download the first time you pick them, show a progress bar, stay on the phone for offline reading and can be removed here or with the bin icon in the translation picker; copyrighted translations (NKJV, NLT and more) keep only the chapters you open, and the NET is never kept on the phone. On-device AI models work offline once downloaded too.", "offline download bible translations no internet save for offline", "offline"],
    ["look", "Widgets", "In the Android app, add Verse of the Day or Bibley Quick from Settings, or long-press your home screen, tap Widgets and drag Bibley out.", "widgets home screen android", NAT ? "widgets" : ""],
    ["read", "How Recap counts", "Recaps count what Bibley recorded on your devices: chapters marked read, your streak days, plan days and when notes, highlights and verses were saved. Time in Bibley is recorded from version 7.4 on, while Bibley is on screen and in use. Days with no records stay empty; nothing is estimated.", "recap counts recorded how honest time in bibley", "study"],
    ["read", "How progress is counted", "Reading progress counts verses in the 66 books (KJV verse numbers): chapters marked read in Bibley, finished plan days, reading-group days you marked done, and what you add in Mark what I've read.", "reading progress counted percent verses chapters", "study"],
    ["ten", "The Progress tab", "Progress in the bottom bar shows your week, month, year or all time: time in Bibley, chapters and verses read, active days, streaks, books finished, a 12-month heatmap (tap a day for its recap) and how much of each kind of book you've read.", "progress stats statistics heatmap streak time chapters books genre testament", "layout"],
    ["ten", "Name your highlight colours", "Tap a verse: the names under the colour dots are yours to change. Tap them (or More > Highlight colours) to rename the colours, like Promise or Prayer. In My Bible > Highlights tap a colour to see only those verses.", "highlight colours colors legend label name filter", ""],
    ["ten", "Read with your notes beside you", "Open a note, then tap Bible next to the editor view buttons to read a chapter beside it. On phones the Bible sits above your notes. Older split-screen chapter notes are in Chapter notes in the Notebook.", "split screen notes reader chapter side", ""],
    ["ten", "Calendar and church seasons", "More > Calendar shows the church year (Advent, Christmas, Lent, Holy Week, Easter, Pentecost and the seasons between, with their colours), your reading plan's reading for each date and your own events. Tap a day for its season, feast and readings.", "calendar church year seasons advent lent easter pentecost feast plan events", ""],
    ["ten", "Getting reminders on time", "Calendar reminders show as notifications when you allow them. A web app can't wake itself at an exact time, so reminders come while Bibley is open or running in the background; one missed while it was closed shows the next time you open Bibley. For the most reliable reminders, install Bibley to your home screen and keep notifications allowed.", "reminders notifications alarm calendar on time install", "device"],
    ["ten", "Fasting", "More > Fasting starts a timer with a goal and what you're praying about. End it with a note and it joins your history. A card on Today shows a fast while it runs, and Bibley tells you when you reach your goal.", "fasting fast timer prayer goal history", ""],
    ["ten", "Bible dictionary", "More > Bible dictionary has about 4,000 entries on the people, places and customs of the Bible. Type in Search and matching entries show above the verses. Every reference in an entry opens the verse.", "dictionary eastons people places words meaning", ""],
    ["ten", "Hebrew & Greek", "More > Hebrew & Greek finds the original word behind an English one (love, shepherd), a Hebrew or Greek word, or a Strong's number like H7462. The Alphabet tab teaches the Hebrew and Greek letters with a quiz that brings each letter back just before you'd forget it.", "hebrew greek strongs lexicon original word alphabet letters quiz", ""],
    ["ten", "Family tree", "More > Family tree goes from Adam to Jesus through Genesis, Ruth, Matthew 1 and Luke 3. Drag and pinch to explore, tap a person for their verses and dictionary entry.", "family tree genealogy adam jesus lineage", ""],
    ["ten", "Verse wallpapers", "More > Verse wallpaper (or Wallpaper in Image Maker) makes a picture sized for your screen, with room left for the clock. Choose Lock screen or Home screen, then Save or Share. To use it: Android, open the picture in Photos or Gallery, tap the menu and Set as wallpaper; iPhone, open it in Photos, tap Share, then Use as Wallpaper. A web app can't set the wallpaper itself.", "wallpaper lock screen home screen background phone verse image", ""],
    ["ten", "Read aloud on the lock screen", "While a chapter is read aloud, your phone's lock screen and notification area show it with play, pause and next or previous chapter, where your browser supports it. Some browsers pause speech when the screen locks; Bibley Voice keeps going longer than the device voice.", "lock screen media controls background audio read aloud", "audio"],
    ["ten", "Music on Recap", "Open Recap and tap play for calm hymn music while you look back. The hymn tunes are hundreds of years old (public domain) and played by Bibley itself, so nothing downloads.", "music hymns recap play", ""],
    ["ten", "More cards on Today", "Today can show Church season, This week and a running fast besides the verse of the day, plan and memory verses. Reorder or hide them in The Potter\u2019s Wheel > Home & navigation.", "today cards widgets dashboard reorder", "layout"],
    ["look", "Time with God", "A calm screen with today's verse and a prayer timer. In the Android app your phone's Do Not Disturb can switch on for the session.", "time with god prayer timer do not disturb focus", "device"]
  ];
  let tipCat = "all", tipQ = "";
  TIPS.forEach(t => { if (t[4] && PAGE_ALIAS[t[4]]) { if (t[4] !== "appearance") t[5] = PAGE_ALIAS[t[4]]; t[4] = "potter"; } });
  PAGES.tips = { title: "Tips", render(el) {
    el.innerHTML = guideHtml() + '<div class="bs-search">' + IC.search + '<input type="search" placeholder="Search tips and features" aria-label="Search tips" value="' + esc(tipQ) + '"><button type="button" class="bs-tclr" aria-label="Clear search"' + (tipQ ? "" : " hidden") + ">" + IC.close + '</button></div><div class="bs-tchips" role="tablist">' +
      TIP_CATS.map(c => '<button type="button" class="bs-tchip' + (tipCat === c[0] ? " on" : "") + '" data-cat="' + c[0] + '">' + esc(c[1]) + "</button>").join("") + '</div><div class="bs-tcount" aria-live="polite"></div><div class="bs-tips"></div>';
    const inp = el.querySelector("input"), clr = el.querySelector(".bs-tclr"), box = el.querySelector(".bs-tips"), cnt = el.querySelector(".bs-tcount");
    const mark = (t, ws) => { let h = esc(t); ws.forEach(w => { if (w.length > 1) h = h.replace(new RegExp("(" + esc(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![^<]*>)", "gi"), "<mark>$1</mark>"); }); return h; };
    const draw = () => {
      const ws = tipQ.toLowerCase().split(/\s+/).filter(Boolean), cn = c => (TIP_CATS.find(x => x[0] === c) || [])[1];
      const hits = TIPS.filter(t => (tipCat === "all" || t[0] === tipCat) && ws.every(w => (t[1] + " " + t[2] + " " + t[3] + " " + cn(t[0])).toLowerCase().includes(w)));
      cnt.textContent = hits.length + (hits.length === 1 ? " tip" : " tips");
      box.innerHTML = hits.length ? hits.map(t => '<article class="bs-tip"><div class="bs-tip-h"><b>' + mark(t[1], ws) + '</b><span class="bs-tip-c">' + esc(cn(t[0])) + "</span></div><p>" + mark(t[2], ws) + "</p>" + (t[4] ? '<button type="button" class="bs-tip-go" data-go="' + t[4] + '"' + (t[5] ? ' data-ga="' + t[5] + '"' : "") + '>Open ' + esc(t[5] ? pwName(t[5]) : PG_NAMES[t[4]] || PAGES[t[4]].title) + IC.chev + "</button>" : "") + "</article>").join("")
        : '<div class="bs-empty">No tips match \u201c' + esc(tipQ) + "\u201d</div>";
      box.querySelectorAll("[data-go]").forEach(b => b.onclick = () => nav(b.dataset.go));
    };
    inp.oninput = () => { tipQ = inp.value; clr.hidden = !tipQ; draw(); };
    clr.onclick = () => { tipQ = ""; inp.value = ""; clr.hidden = true; draw(); inp.focus(); };
    el.querySelectorAll("[data-cat]").forEach(b => b.onclick = () => { tipCat = b.dataset.cat; el.querySelectorAll("[data-cat]").forEach(x => x.classList.toggle("on", x === b)); draw(); });
    draw();
    wireGuide(el);
  } };
  // 2026-12-31 (Oliver): the same device-matched options as the "Get the Bibley app" card (bibley-getapp.js)
  PAGES.getapp = { title: "Get the Bibley app", render(el) {
    el.innerHTML = '<div class="bs-getapp"></div>';
    if (window.BibleyGetApp) window.BibleyGetApp.renderInto(el.querySelector(".bs-getapp"));
    else el.querySelector(".bs-getapp").innerHTML = group("", '<div class="bs-row bs-static"><span class="bs-t">Downloads aren\'t available here.</span></div>');
  } };
  // 2026-12-31 (Oliver): "Bibley \u2014 The settings guide" video in Tips. Streams on demand (never precached by the
  // service worker, not bundled in Bibley Desktop, which streams it from the website); hidden while offline.
  const GUIDE_SITE = "https://olivercraftboycompany-design.github.io/Bibley-/";
  function guideBase() { return (window.BibleyGetApp && window.BibleyGetApp.inDesktopApp()) || location.protocol === "file:" ? GUIDE_SITE : ""; }
  function guideHtml() {
    const b = guideBase();
    return '<section class="bs-guide" data-anchor="guide"' + (navigator.onLine ? "" : " hidden") + '><div class="bs-guide-h"><b>Settings guide</b><span>Video \u00b7 13 min</span></div>' +
      '<div class="bs-guide-v"><img src="' + b + 'media/bibley-settings-guide.jpg" alt="" loading="lazy"><button type="button" class="bs-guide-play" aria-label="Play the Settings guide video (13 minutes)"><i><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg></i><em>Watch the tour</em></button></div>' +
      "<p>Everything you can customize in Bibley, and how it all combines.</p></section>";
  }
  function wireGuide(el) {
    const box = el.querySelector(".bs-guide"); if (!box) return;
    const sync = () => { if (!box.isConnected) { removeEventListener("online", sync); removeEventListener("offline", sync); return; } if (!box.dataset.failed) box.hidden = !navigator.onLine; };
    addEventListener("online", sync); addEventListener("offline", sync);
    const img = box.querySelector("img"); if (img) img.onerror = () => { box.hidden = true; box.dataset.failed = "1"; };
    box.querySelector(".bs-guide-play").onclick = () => {
      const v = document.createElement("video");
      v.src = guideBase() + "media/bibley-settings-guide.mp4"; v.poster = guideBase() + "media/bibley-settings-guide.jpg";
      v.controls = true; v.playsInline = true; v.preload = "metadata"; v.setAttribute("playsinline", ""); v.setAttribute("aria-label", "Bibley \u2014 The settings guide");
      v.onerror = () => { box.hidden = true; box.dataset.failed = "1"; try { toast("The video needs an internet connection"); } catch (e) {} };
      const wrap = box.querySelector(".bs-guide-v"); wrap.innerHTML = ""; wrap.appendChild(v);
      const p = v.play(); if (p && p.catch) p.catch(() => {});
    };
  }
  PAGES.data = { title: "Data & backup", render(el) {
    const total = storageRows().reduce((a, r) => a + r[1], 0);
    el.innerHTML = ''+
      group("", row({ ic: IC.data, t: "Export backup", s: "Highlights, notes, notebook, plans, settings", act: "export", anchor: "export" }) +
        row({ ic: IC.refresh, t: "Import backup", s: "Restore from a Bibley backup file", act: "import", anchor: "import" }) +
        '<div class="bs-row bs-static" data-anchor="usage"><span class="bs-ic">' + IC.info + '</span><span class="bs-t">Storage used<small>' + kb(total) + " on this phone</small></span></div>") +
      '<input type="file" accept="application/json,.json" hidden>';
    const file = el.querySelector("input[type=file]");
    file.onchange = () => { const f = file.files && file.files[0]; if (f) f.text().then(t => { FX.backup.importText(t); rerender(); }); };
    wire(el, { act: a => { if (a === "export") FX.backup.exportFile(); if (a === "import") file.click(); } });
  } };


  function mvSub() { const M = window.BibleyMemVerse; if (!M || !M.enabled()) return "Practise the verses you're memorizing"; try { const st = M.stats(); return !st.total ? "Flashcards that come back before you forget" : st.due ? st.due + " due today \u00b7 " + st.mastered + " mastered" : "All caught up \u00b7 " + st.mastered + " mastered"; } catch { return "Flashcards with spaced repetition"; } }
  const M = () => window.BibleyMemory;
  const CDB = () => window.BibleyCore && window.BibleyCore.chatDB;
  function memSub() { const m = M(); const n = m ? m.lines().length : 0; return n ? n + (n === 1 ? " thing" : " things") + " about you" : "Nothing yet"; }
  function when(ts) { const d = new Date(ts), now = new Date(); const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); if (d.toDateString() === now.toDateString()) return "Today, " + t; const y = new Date(now - 864e5); if (d.toDateString() === y.toDateString()) return "Yesterday, " + t; return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + t; }
  let viewId = null;
  PAGES.history = { title: "Chat history", render(el) {
    el.innerHTML = '<div class="bs-hist"><div class="bs-card"><div class="bs-row bs-static"><span class="bs-t">Loading\u2026</span></div></div></div>';
    const D = CDB(); if (!D) { el.querySelector(".bs-hist").innerHTML = group("", '<div class="bs-row bs-static"><span class="bs-t">Chat history isn\'t available here.</span></div>'); return; }
    D.listConversations().then(async all => {
      const rows = [];
      for (const c of all) {
        const msgs = await D.getMessages(c.id);
        if (!msgs.length) continue;
        const last = msgs[msgs.length - 1];
        const snip = String(last.text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 70);
        rows.push('<div class="bs-row bs-hrow" data-id="' + esc(c.id) + '"><button type="button" class="bs-hopen" data-open="' + esc(c.id) + '"><span class="bs-ic">' + (c.kind === "call" ? IC.callic : IC.chat) + '</span><span class="bs-t">' + esc(c.title || "Chat") + "<small>" + esc(when(c.updatedAt)) + " \u00b7 " + esc(snip) + '</small></span></button><button type="button" class="bs-hdel" data-del="' + esc(c.id) + '" aria-label="Delete chat">' + IC.trash + "</button></div>");
      }
      const box = el.querySelector(".bs-hist"); if (!box) return;
      box.innerHTML = rows.length ? '<div class="bs-group"><div class="bs-card">' + rows.join("") + "</div></div>" : group("", '<div class="bs-row bs-static"><span class="bs-t">No chats yet<small>Ask the Study Assistant something or tap Call.</small></span></div>');
      box.querySelectorAll("[data-open]").forEach(b => b.onclick = () => { viewId = b.dataset.open; nav("chatview"); });
      box.querySelectorAll("[data-del]").forEach(b => b.onclick = async () => {
        if (!(await bConfirm("This can't be undone.", { title: "Delete this chat?", okLabel: "Delete", danger: true }))) return;
        await D.deleteConversation(b.dataset.del);
        if (window.BibleyCore.resetChats) await window.BibleyCore.resetChats();
        rerender();
      });
    });
  } };
  PAGES.chatview = { title: "Chat", render(el) {
    const D = CDB(); if (!D || !viewId) { el.innerHTML = ""; return; }
    el.innerHTML = '<div class="bs-chat"></div>';
    Promise.all([D.getConversation(viewId), D.getMessages(viewId)]).then(([c, msgs]) => {
      const box = el.querySelector(".bs-chat"); if (!box || !c) return;
      root.querySelector(".bs-title").textContent = c.title || "Chat";
      box.innerHTML = '<p class="bs-note">' + (c.kind === "call" ? "Call" : "Chat") + " \u00b7 " + esc(when(c.createdAt)) + "</p>" +
        (c.summary ? '<div class="bs-cmsg ai"><small>Earlier in this chat</small>' + esc(c.summary) + "</div>" : "") +
        msgs.map(m => '<div class="bs-cmsg ' + (m.role === "user" ? "me" : "ai") + '">' + (m.role === "user" ? esc(String(m.text || "").trim()) : esc(String(m.text || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim())) + "</div>").join("") +
        '<button type="button" class="fx-btn primary block" data-act="cont">' + IC.chat + (c.kind === "call" ? "Continue in chat" : "Open in Study Assistant") + "</button>" +
        '<button type="button" class="fx-btn danger block" data-act="del">' + IC.trash + "Delete this chat</button>";
      wire(box, { act: async a => {
        if (a === "cont") { const id = viewId; close(() => window.BibleyCore.openConvo(id)); }
        if (a === "del") { if (!(await bConfirm("This can't be undone.", { title: "Delete this chat?", okLabel: "Delete", danger: true }))) return; await D.deleteConversation(viewId); if (window.BibleyCore.resetChats) await window.BibleyCore.resetChats(); history.back(); }
      } });
    });
  } };
  PAGES.memory = { title: "What Bibley remembers", render(el) {
    const m = M(); const l = m ? m.lines() : [];
    const memOn = !!(m && m.enabled && m.enabled());
    el.innerHTML = group("", swRow("memOn", "Remember things about me", "When this is on, Bibley keeps a short list about you on this phone and sends it with your questions to Bibley API and Call Bibley. After a chat, the chat goes to Bibley API (or Bibley on this device) to update the list. Never to the public backup services.", memOn, "memon")) +
      (l.length ? group("", l.map((x, i) => '<div class="bs-row bs-static bs-mline"><span class="bs-t">' + esc(x) + '</span><button type="button" class="bs-hdel" data-rm="' + i + '" aria-label="Forget this">' + IC.close + "</button></div>").join(""))
        : group("", '<div class="bs-row bs-static"><span class="bs-t">Nothing yet<small>Chat or call with Bibley and it will remember things like your name and favourite verses.</small></span></div>')) +
      '<div class="bs-gl">Edit</div><textarea class="fx-input bs-memedit" rows="7" aria-label="What Bibley remembers, one per line" placeholder="One thing per line, like: Name is Sam">' + esc(l.join("\n")) + "</textarea>" +
      '<button type="button" class="fx-btn primary block" data-act="save">Save</button>' +
      '<button type="button" class="fx-btn danger block" data-act="clear"' + (l.length ? "" : " disabled") + ">" + IC.trash + "Clear memory</button>";
    el.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { const cur = m.lines(); cur.splice(Number(b.dataset.rm), 1); m.set(cur.join("\n")); rerender(); });
    wire(el, { sw: (k, on) => { if (k === "memOn" && m && m.setEnabled) { m.setEnabled(on); toast(on ? "Bibley will remember things about you" : "Memory is off. Nothing about you is sent with your questions"); rerender(); } }, act: async a => {
      if (!m) return;
      if (a === "save") { m.set(el.querySelector(".bs-memedit").value); rerender(); toast("Saved"); }
      if (a === "clear") { if (await bConfirm("Clear everything Bibley remembers about you? Your chat history stays.", { title: "Clear memory?", okLabel: "Clear", danger: true })) { m.clear(); rerender(); toast("Memory cleared"); } }
    } });
  } };

  PAGES.privacy = { title: "Privacy", render(el) {
    const M_ = M(), memOn = !!(M_ && M_.enabled && M_.enabled());
    const sec = (t, body) => '<p class="u-mt-16px"><b class="u-fs-15px">' + t + "</b></p>" + body;
    el.innerHTML = '<div class="bs-card bs-prose">' +
      "<p><b>The short version.</b> Bibley has no ads, no tracking and no analytics, and never sells anything about you. What you save (highlights, notes, chats, and data from older versions) is kept on this phone. Some things have to go over the internet to work, like loading a Bible or asking the AI. Here is exactly what goes where.</p>" +
      sec("Reading the Bible",
        "<p>The app itself comes from <b>olivercraftboycompany-design.github.io</b> (GitHub Pages). In a browser (not in the Bibley apps), Bibley asks <b>api.github.com</b> for the newest Bibley app downloads, at most every few hours, sending nothing about you. Bible chapters load from <b>bible-api.com</b>, <b>bible.helloao.org</b>, <b>labs.bible.org</b> (the NET) and <b>bolls.life</b> (the NKJV, NLT, NASB and other copyrighted translations). Bibles in other languages download once, when you pick one, from <b>bibley-bibles.bibley.workers.dev</b> (Bibley's own Cloudflare Worker; no account or cookie is sent) and then stay on this device. Recorded narration streams from <b>github.com</b>. Fonts come from <b>fonts.googleapis.com</b> and <b>fonts.gstatic.com</b> (Google). These see your internet address (IP) and which chapter you open, like any website.</p>") +
      sec("Asking the AI",
        "<p><b>Bibley on this device (3.0 / 4.0):</b> your questions stay on this phone. Its files download once from <b>huggingface.co</b>, <b>cdn.jsdelivr.net</b> and GitHub, which only see your IP.</p>" +
        "<p><b>Offline AI (Gemma):</b> when the chat is set to On-device, your questions, the open passage and the answers stay on this device and nothing is sent to any server. The Gemma model you pick downloads once from <b>huggingface.co</b> (or <b>modelscope.cn</b> for models from MobiInfer\u2019s list; they only see your IP) and is kept in this browser's private storage until you delete it in the Model Manager. Gemma's licence terms are at <b>ai.google.dev</b>.</p>" +
        "<p><b>Bibley API</b> (the usual pick when you're signed out): your question, the chapter you're reading, the last few messages of this chat, a short summary of older messages and, if memory is on, what Bibley remembers about you go to Bibley's server <b>bibley-ai-proxy.vercel.app</b> (Vercel), which asks <b>Groq</b> or <b>Google Gemini</b> to write the answer.</p>" +
        "<p><b>Backups:</b> if that server is down, the free public AI services <b>Pollinations</b> (<b>gen.pollinations.ai</b>, <b>text.pollinations.ai</b>) and <b>LLM7</b> (<b>api.llm7.io</b>) may answer. They only ever get your current question and the Bible passage it's about: never your memory, your chat history or summaries.</p>" +
        "<p><b>Bibley Cloud 3.0 / 4.0</b> (signed in): your question, the last few messages and the chapter and verse you have open go to Bibley's server <b>bibley-api.bibley.workers.dev</b> (Cloudflare Workers AI). When its free daily budget runs out, <b>Groq</b> (api.groq.com) or a small AI server Bibley runs on <b>Lightning AI</b> (reached through a Cloudflare tunnel) may answer instead.</p>" +
        "<p><b>Bibley Xeon</b> (signed in): the same things go to <b>bibley-api.bibley.workers.dev</b>, which passes them to Bibley's own small AI server on <b>Lightning AI</b> through a Cloudflare tunnel. If that server is busy or down, Bibley Cloud 3.0 answers instead, as above.</p>" +
        "<p><b>The ESV's words are never sent to any AI</b>, as Crossway asks. Messages about being in danger are never sent to any AI: Bibley shows help straight away.</p>") +
      sec("What Bibley remembers about you",
        "<p>Memory is <b>" + (memOn ? "on" : "off") + "</b>. When it's on, Bibley keeps a short list (like your name or favourite psalm) on this phone. After a chat or call, the conversation is sent to Bibley API (bibley-ai-proxy.vercel.app, then Groq or Gemini) to update the list, unless you use Bibley on this device, which does it on the phone. The list goes with your questions to Bibley API and Call Bibley (not to Bibley Cloud, and never to the public backups). It starts off when you're signed out. You can turn it off, edit it or clear it in Settings &gt; What Bibley remembers.</p>") +
      sec("Call Bibley and read-aloud",
        "<p>When you call Bibley, each thing you say is recorded as a short clip and sent to <b>bibley-ai-proxy.vercel.app</b> or its backup <b>bibley-ai.sites.tab.bot</b>, which turn it into text with Whisper on <b>Groq</b>. Bibley doesn't keep the recording. The answer works like Asking the AI above, and its natural voice is made from the answer's text by the same server. The words of the call are saved as a chat on this phone. Dramatized reading sends the chapter's text to <b>bibley-ai-proxy.vercel.app</b> (Google Gemini) to choose who speaks each line, and Studio voices are made there too. Bibley Voice reads on this phone.</p>") +
      sec("Your account (when you sign in)",
        "<p>Your username, a scrambled key made from your password on this phone (the server never stores your password), and what you choose to sync (highlights, notes, plans, settings, prayer entries, and data synced by older versions) are stored on Bibley's server <b>bibley-api.bibley.workers.dev</b> (Cloudflare). They're stored as you wrote them, not end-to-end encrypted. Your Writings live there too. Accounts that haven't moved yet use the old server <b>bibley.sites.tab.bot</b> until December 20, 2026.</p>") +
      sec("Friends and share links",
        "<p>Friends, reading groups, notes you choose to share, your reading (only if you turn sharing on) and share-link copies of your Writings are kept by <b>uofemjzghwmyaewsonbl.supabase.co</b> (Supabase). To know it's you, Bibley sends your account's sign-in token there. Only friends you accept see your activity.</p>") +
      sec("Daily verse notifications",
        "<p>If you turn them on, your phone's notification address goes to <b>bibley-push.sites.tab.bot</b> so it can send the daily verse.</p>") +
      sec("Links you tap",
        "<p>These open only when you tap them: <b>netbible.org</b> and <b>netbible.com</b> (Bible credits), <b>www.openbible.info</b> and <b>www.naturalearthdata.com</b> (map credits), <b>github.com</b> (the Bibley app downloads for Android, Windows, Mac and Linux, from Bibley's GitHub releases), and <b>discord.gg</b> (the official Bibley Discord, in a new tab).</p>") +
      sec("Deleting things",
        "<p>Clear chats, memory and saved data in Settings anytime, or export everything first. Deleting your account removes what Bibley's server holds for it.</p>") +
      "</div>" +
      group("", row({ ic: IC.data, t: "What Bibley remembers", s: memOn ? "On \u00b7 tap to turn off, edit or clear" : "Off \u00b7 tap to choose", go: "memory" }) + row({ ic: IC.data, t: "Data & backup", s: "Export everything as a file", go: "data" }));
    wire(el, {});
  } };

  let taps = 0, tapT = 0;
  PAGES.about = { title: "About", render(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-about"><div class="bs-logo">' + IC.book + "</div><b>Bibley</b><small>Read, study and pray</small></div>" +
      group("", '<button type="button" class="bs-row" data-act="ver" data-anchor="ver"><span class="bs-ic">' + IC.info + '</span><span class="bs-t">Version<small>App ' + APP_VER + " \u00b7 web " + WEB_VER + "</small></span>" + (fl.unlocked ? '<span class="bs-tag">Tester on</span>' : "") + "</button>" +
        (canCheckUpdate() ? row({ ic: IC.refresh, t: "Check for updates", s: "Get the newest Bibley app", act: "upd", anchor: "upd" }) : "") +
        row({ ic: IC.star, t: "What's new", s: "Bibley 10.10: Hebrew and Greek in the verse", act: "wn", anchor: "wn" }) +
        row({ ic: IC.shield, t: "Privacy", s: "What stays on this phone", go: "privacy" })) +
      group("Community", discordRow()) +
      '<p class="bs-note bs-credits" data-anchor="creditswords"><b>In this verse (Bibley 10.10):</b> Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0. The Hebrew and Greek words of each verse with their English glosses, transliterations and Strong\u2019s numbers come from STEPBible\u2019s Translators Amalgamated Hebrew OT and Greek NT (TAHOT, TAGNT) and brief lexicons (TBESH, TBESG), github.com/STEPBible/STEPBible-Data.</p>' +
      '<p class="bs-note bs-credits" data-anchor="credits10"><b>Bibley 10.0 sources:</b> Bible dictionary: Easton\'s Bible Dictionary (1897, public domain), entries and verse links as prepared by Theographic Bible Metadata (Robert Rouse, CC BY-SA 4.0). Hebrew &amp; Greek: Strong\'s dictionaries (public domain) from Open Scriptures (CC BY-SA). ASV: American Standard Version 1901 (public domain, eBible.org). Recorded narration (Bibley 10.7): Berean Standard Bible read by Barry Hays (CC0, via openbible.com); World English Bible read by David Williams (public domain, via audiotreasure.com). Recap music: public-domain hymn tunes (Old Hundredth, 1551; New Britain, 1829; Hymn to Joy, 1824), arranged and played in the app by Bibley (CC0). Church year dates are computed in the app.</p>' +
      '<p class="bs-note bs-credits" data-anchor="credits"><b>Bibley Agents are built on open models:</b> Bibley 4.0 is built on Qwen3 1.7B and Bibley 3.0 on Qwen3 0.6B, both by Alibaba Qwen (Apache License 2.0). It runs in your browser through llama.cpp via wllama (MIT License), WebLLM and Transformers.js (Apache License 2.0). Bibley Search (Smart verse search) is built on Snowflake Arctic Embed XS by Snowflake (Apache License 2.0); section headings from the Berean Standard Bible (public domain).</p>' +
      '<p class="bs-note">Bibley 3.0 also uses: Strong\u2019s Hebrew and Greek dictionaries (1890, public domain; JSON by Open Scriptures, CC BY-SA); the Open Scriptures Hebrew Bible, based on the Westminster Leningrad Codex (CC BY 4.0); the Robinson\u2013Pierpont Byzantine Textform Greek New Testament 2018 with Strong\u2019s numbers (public domain); the King James Version with Strong\u2019s numbers (eBible.org KJV2006, public domain); and Webster\u2019s Revised Unabridged Dictionary, 1913 (public domain, Project Gutenberg).</p>' +
      '<p class="bs-note bs-credits" data-anchor="creditscloud"><b>Bibley Cloud and Bibley API are built on these models:</b> Bibley Cloud 4.0 is built on Llama 3.2 3B Instruct by Meta (Llama 3.2 Community License; Built with Llama) and Bibley Cloud 3.0 on Granite 4.0 H Micro by IBM (Apache License 2.0), both running on Cloudflare Workers AI; their follow-up questions are written by Granite 4.0 H Micro. Bibley Xeon is Gemma 4 E2B by Google (Apache License 2.0) on Lightning AI. Bibley API: Bibley Pro is GPT-OSS 120B by OpenAI (Apache License 2.0) on Groq, Bibley Flash is Gemini 3 Flash by Google, and Bibley Plus is Qwen 3.8 27B by Alibaba Qwen on Groq. Phones on Bibley 10.1 still get Gemma 4 26B by Google (Apache License 2.0) until they update. The welcome music is made in the app by Bibley (CC0).</p>' +
      '<p class="bs-note bs-credits" data-anchor="creditsgemma"><b>Offline AI (Gemma):</b> Gemma is provided under and subject to the Gemma Terms of Use found at <a href="https://ai.google.dev/gemma/terms" target="_blank" rel="noopener">ai.google.dev/gemma/terms</a> (Prohibited Use Policy: ai.google.dev/gemma/prohibited_use_policy). Models: Google Gemma 3 270M, Gemma 3 1B, Gemma 2 2B and Gemma 3 4B instruction-tuned, as 4-bit GGUF files sharded by Felladrin on Hugging Face. Engine: llama.cpp (MIT, the ggml authors) compiled to WebAssembly by wllama 4.0.0 (MIT, Xuan Son Nguyen). The Model Manager is inspired by MobiInfer-Android by Erhu Feng (Apache License 2.0 with additional commercial-use terms); Bibley wrote its own code and copied none of MobiInfer\u2019s.</p>' +
      '<p class="bs-note bs-credits" data-anchor="creditsphone"><b>Phone AI and Big model (Bibley for Android):</b> Phone AI uses the MobiInfer engine, \u00a9 2026 Erhu Feng, Apache License 2.0 with additional terms for commercial use; Bibley is free and uses it non-commercially (prebuilt libraries from MobiInfer-Android v0.5.14; Bibley\u2019s JNI layer is new code). Big model uses the Bibley Big-Model Engine, Bibley\u2019s own code built on llama.cpp and ggml (MIT, the ggml authors). Models: Bibley Big Max is Qwen3.5-35B-A3B and Bibley Medium is Qwen3-VL-4B by the Qwen team (Apache License 2.0, from ModelScope); Bibley Big and Bibley Big Lite are Qwen3-30B-A3B by the Qwen team (Apache License 2.0, GGUF files by Unsloth); Bibley Compact is Granite 3.1 3B-A800M by IBM (Apache License 2.0, GGUF files by bartowski), from Hugging Face. App fonts: Fraunces and Source Serif 4 (SIL Open Font License 1.1).</p>' +
      '<p class="bs-note">Bible people data: Theographic (viz.bible), CC BY-SA 4.0</p>' +
      '<p class="bs-note bs-center">Made with care by Oliver Apps.</p>';
    wire(el, { act: a => {
      if (a === "wn") { close(() => { if (window.BibleyStudio) window.BibleyStudio.whatsNew(); }, 150); }
      if (a === "upd" && canCheckUpdate()) { toast("Checking for updates\u2026"); try { window.AndroidApp.checkForUpdate(); } catch (e) { toast("Couldn't check for updates"); } }
      if (a === "ver") {
        const now = Date.now(); if (now - tapT > 2500) taps = 0; tapT = now; taps++;
        if (flagsState().unlocked) { if (taps === 1) toast("Tester menu is already on"); return; }
        if (taps >= 7) { const f = flagsState(); f.unlocked = true; save(K_FLAGS, f); toast("Tester menu unlocked"); logp("info", "tester unlocked"); taps = 0; if (window.BibleyAppBg) window.BibleyAppBg.apply(); rerender(); }
        else if (taps >= 3) toast((7 - taps) + (7 - taps === 1 ? " more tap" : " more taps") + " to unlock the Tester menu", 1200);
      }
    } });
  } };


  function appbgSub() { const A = window.BibleyAppBg; if (!A) return ""; const v = A.get(); return v.id === "none" ? "Off \u00b7 gradients, colours or your own photo" : (A.PRESETS.find(p => p.id === v.id) || {}).name + " \u00b7 " + Math.round(v.dim * 100) + "% overlay"; }
  function pwAppBg(el) {
    const A = window.BibleyAppBg;
    if (!A || !flagsState().unlocked) { el.innerHTML = ""; return; }
    const v = A.get();
    el.innerHTML = '<p class="bs-note bs-pw-note">App background: a picture or colour behind the whole app. A see-through layer in your theme\'s colour keeps text readable. Your photo stays on this phone and is never uploaded.</p>' +
      field("App background", '<div class="bwl-grads bs-bgs">' + A.PRESETS.map(p => '<button type="button" class="bwl-gb' + (p.id === v.id ? " on" : "") + '" data-bg="' + p.id + '" aria-pressed="' + (p.id === v.id) + '"><i class="bs-bgth" data-th="' + p.id + '" style="' + (p.css ? "background:" + p.css.replace(/"/g, "'") : p.id === "none" ? "background:repeating-linear-gradient(45deg,#ffffff10 0 6px,transparent 6px 12px)" : "background:#ffffff10") + '"></i><span>' + esc(p.name) + "</span></button>").join("") + "</div>", "bgpick") +
      '<input type="file" accept="image/*" hidden data-bgfile>' +
      '<button type="button" class="fx-btn block" data-act="bgphoto">' + IC.palette + "Choose a photo from this device</button>" +
      '<button type="button" class="fx-btn block bs-quiet" data-act="bgrm" hidden>' + IC.trash + "Remove my photo</button>" +
      field("Overlay", '<input class="fx-range bs-range" data-bgdim type="range" min="40" max="92" step="2" value="' + Math.round(v.dim * 100) + '" aria-label="Overlay strength">', "bgdim", '<span class="v-bgdim">' + Math.round(v.dim * 100) + "%</span>") +
      '<p class="bs-note bs-bgst" aria-live="polite"></p>';
    const file = el.querySelector("[data-bgfile]"), stEl = el.querySelector(".bs-bgst"), rm = el.querySelector('[data-act="bgrm"]');
    const custTh = () => A.hasPhoto().then(h => { if (!el.isConnected) return; rm.hidden = !h; const th = el.querySelector('[data-th="custom"]'); if (th) { if (h && A.get().id === "custom" && A.photoUrl()) th.style.background = 'center/cover url("' + A.photoUrl() + '")'; } stEl.textContent = h ? "Your photo is saved on this phone." : ""; });
    custTh();
    el.querySelectorAll("[data-bg]").forEach(b => b.onclick = async () => {
      const id = b.dataset.bg;
      if (id === "custom" && !(await A.hasPhoto())) { file.click(); return; }
      A.set({ id }); await A.apply(); el.querySelectorAll("[data-bg]").forEach(x => { const on = x === b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); }); custTh();
    });
    file.onchange = async () => { const f = file.files && file.files[0]; if (!f) return; stEl.textContent = "Shrinking your photo\u2026";
      try { const i = await A.setPhoto(f); await A.apply(); toast("Background set"); rerender(); setTimeout(() => { const s2 = root && root.querySelector(".bs-bgst"); if (s2) s2.textContent = "Your photo is saved on this phone (" + i.w + "\u00d7" + i.h + ", " + Math.round(i.bytes / 1024) + " KB)."; }, 60); }
      catch (e) { stEl.textContent = ""; await bAlert(String(e && e.message || e), { title: "Couldn't use that picture" }); } };
    const r = el.querySelector("[data-bgdim]"); r.oninput = () => { el.querySelector(".v-bgdim").textContent = r.value + "%"; A.set({ dim: +r.value / 100 }); };
    wire(el, { act: async a => {
      if (a === "bgphoto") file.click();
      if (a === "bgrm") { if (!(await bConfirm("Remove your photo from this phone? The background goes back to none.", { title: "Remove photo?", okLabel: "Remove", danger: true }))) return; await A.removePhoto(); toast("Photo removed"); rerender(); }
    } });
  }

  function pwTester(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> Test versions of new designs. Each can be turned back off, and none of them touch your notes or highlights.</span></div>" +
      group("Test UI updates", FLAGS.map(f => swRow("flag:" + f[0], f[1], f[2], !!fl.flags[f[0]])).join(""), "flags") +
      (window.BibleyAppBg ? '<div class="bs-pw-appbg" data-anchor="appbg"></div>' : "");
    wire(el, { sw: (k, on) => { if (k.startsWith("flag:")) setFlag(k.slice(5), on); } });
    const ab = el.querySelector(".bs-pw-appbg"); if (ab) pwAppBg(ab);
  }
  function pwBgs(el) {
    el.innerHTML = group("", row({ ic: IC.phone, t: "Verse wallpaper", s: "Make a lock-screen or home-screen picture from a verse, sized for your phone", act: "wallpaper", anchor: "wallpaper" }) +
      (flagsState().unlocked && window.BibleyAppBg ? row({ ic: IC.palette, t: "App background", s: appbgSub() + " \u00b7 in the Tester group", act: "appbg" }) : ""));
    wire(el, { act: a => {
      if (a === "wallpaper") { if (window.BibleyWallpaper) close(() => window.BibleyWallpaper.open("lock")); else toast("Verse wallpaper is still loading"); }
      if (a === "appbg") pwJump("pw-tester");
    } });
  }
  function pwSecs(el, parts) {
    const many = parts.length > 1;
    el.innerHTML = parts.map(p => '<section class="bs-pw-sec" data-anchor="pw-' + p[0] + '" data-pw="' + p[0] + '"' + (p[1] ? ' aria-label="' + esc(p[1]) + '"' : "") + ">" + (many && p[1] ? '<div class="bs-pw-h"><h3>' + esc(p[1]) + "</h3>" + (p[2] ? "<small>" + esc(p[2]) + "</small>" : "") + "</div>" : "") + '<div class="bs-pw-b"></div></section>').join("");
    parts.forEach(p => { const b = el.querySelector('[data-pw="' + p[0] + '"] .bs-pw-b'); try { p[3](b); } catch (e) { logp("error", "potter " + p[0] + ": " + (e && e.message)); b.innerHTML = '<p class="bs-note">This part is still loading.</p>'; } });
  }
  function pwSumLook() { const s = S(), th = currentTheme(); return [themeLabel(th), (ACCENTS.find(a => a[0] === s.accent) || ACCENTS[0])[1], ({ square: "Square", soft: "Soft", round: "Round" }[s.radius] || "Soft") + " corners"].concat(s.mode ? [modeName()] : []).join(" \u00b7 "); }
  function pwSumText() { const s = S(), p = prefs(); return p.size + "px \u00b7 " + (FACES.find(f => f[0] === s.face) || (p.font === "sans" ? FACES[3] : FACES[0]))[1] + " \u00b7 " + (s.layout === "verse" ? "Verse per line" : "Paragraphs"); }
  function pwSumHome() { const s = S(); const tabs = s.dock.filter(k => DOCK_NAMES[k] && k !== "aa" && !s.dockHidden.includes(k)).length + 1, tn = TN(), cards = s.today.filter(k => tn[k] && !(s.todayHidden || []).includes(k) && (NAT || k !== "widgets")).length;
    return tabs + " tabs" + (s.labels ? " with labels" : "") + " \u00b7 " + cards + " Today card" + (cards === 1 ? "" : "s"); }
  function pwSumTester() { const f = flagsState(), n = FLAGS.filter(x => f.flags[x[0]]).length; return n + " of " + FLAGS.length + " tests on" + (window.BibleyAppBg ? " \u00b7 app background" : ""); }
  const PW = [
    ["look", "Colours & theme", "palette", pwSumLook, el => pwSecs(el, [["look", "", "", b => pwAppearance(b, "look")]])],
    ["text", "Text & reading", "book", pwSumText, el => pwSecs(el, [["text", "Text", "Font, size, line spacing, width and margins", b => pwAppearance(b, "text")], ["readview", "Reading view", "Verse numbers, layout, headings and red letters", pwReadView]])],
    ["home", "Home screen", "grid", pwSumHome, el => pwSecs(el, [["homenav", "", "", pwHomeNav]])],
    ["open", "Wallpaper", "star", () => "Verse wallpaper", el => pwSecs(el, [["bgs", "Wallpaper", "A verse for your phone\u2019s lock screen", pwBgs]])],
    ["tester", "Tester", "flask", pwSumTester, el => pwSecs(el, [["tester", "", "", pwTester]]), () => flagsState().unlocked]
  ];
  const PW_AT = { theme: "look", palettes: "look", customtheme: "look", accent: "look", radius: "look", density: "look", motion: "look", pwmodes: "look",
    preview: "text", font: "text", size: "text", lh: "text", width: "text", margin: "text", classic: "text", vnum: "text", layout: "text", sections: "text", sectionctx: "text", stred: "text",
    dock: "home", labels: "home", today: "home", wallpaper: "open",
    flags: "tester", appbg: "tester", bgpick: "tester", bgdim: "tester",
    "pw-look": "look", "pw-text": "text", "pw-readview": "text", "pw-homenav": "home", "pw-home": "home", "pw-welcome": "open", "pw-bgs": "open", "pw-open": "open", "pw-tester": "tester" };
  const pwGroup = anchor => { const g = PW.find(x => x[0] === PW_AT[anchor]); return g && (!g[5] || g[5]()) ? g : null; };
  const pwName = anchor => { const g = PW.find(x => x[0] === PW_AT[anchor]); return "The Potter\u2019s Wheel" + (g ? " \u00b7 " + g[1] : ""); };
  function pwJump(anchor) { nav("potter", anchor); }
  PAGES.potter = { title: "The Potter\u2019s Wheel", render(el) {
    const secs = PW.filter(g => !g[5] || g[5]()), main = secs.filter(g => g[0] !== "tester"), sum = g => { try { return g[3](); } catch (e) { return ""; } };
    const prow = g => row({ ic: IC[g[2]] || IC.wheel, t: g[1], s: sum(g), go: "potter:" + g[0], anchor: "pw-" + g[0] });
    el.innerHTML = '<div class="bs-pw-intro"><span class="bs-pw-mark">' + IC.wheel + '</span><span class="bs-t"><b>Shape Bibley your way</b><small>\u201cWe are the clay, and thou our potter.\u201d Isaiah 64:8</small></span></div>' +
      '<div class="bs-pw-hub">' + group("", main.map(prow).join("")) + (secs.length > main.length ? group("Labs", secs.filter(g => g[0] === "tester").map(prow).join("")) : "") + "</div>" +
      '<div class="bs-pw-reset"></div>';
    wire(el, {});
    const rs = el.querySelector(".bs-pw-reset"); try { pwAppearance(rs, "reset"); } catch (e) { rs.innerHTML = ""; }
  } };
  PW.forEach(g => { PAGES["potter:" + g[0]] = { title: g[1], render(el) { if (g[5] && !g[5]()) { el.innerHTML = '<p class="bs-note">Turn on the Tester menu to see this group.</p>'; return; } g[4](el); } }; });

  PAGES.tester = { title: "Tester", render(el) {
    const fl = flagsState();
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> These are test versions of new designs and tools. Each switch can be turned back off, and none of them touch your notes or highlights.</span></div>" +
      group("Look", row({ ic: IC.wheel, t: "Test UI updates & App background", s: "Now in The Potter\u2019s Wheel \u00b7 Tester", go: "potter", ga: "pw-tester" })) +
      group("Tools", row({ ic: IC.palette, t: "UI playground", s: "Every component in the current theme", go: "playground" }) +
        row({ ic: IC.star, t: "Show What's new again", act: "wn" }) +
        row({ ic: IC.data, t: "Storage keys", s: "Read-only list with sizes", go: "keys" }) +
        row({ ic: IC.notes, t: "Export debug log", s: "Build info, flags and recent errors", act: "log" }) +
        row({ ic: IC.refresh, t: "Clear cache and reload", s: "Cached app files only, not your data", act: "cache" })) +
      group("Build", buildInfo().map(([k, v]) => '<div class="bs-kv"><span>' + esc(k) + "</span><b>" + esc(v) + "</b></div>").join("")) +
      '<button type="button" class="fx-btn block" data-act="resetflags">' + IC.refresh + 'Reset all tester flags</button><button type="button" class="fx-btn block bs-quiet" data-act="hide">Hide the Tester menu</button>';
    wire(el, {
      act: a => {
        if (a === "wn") { close(() => { if (window.BibleyStudio) window.BibleyStudio.whatsNew(); }, 150); }
        if (a === "log") exportLog();
        if (a === "cache") clearCache();
        if (a === "resetflags") { const f = flagsState(); f.flags = {}; save(K_FLAGS, f); if (window.BibleyAppBg) window.BibleyAppBg.set({ id: "none" }); applyAll(); rerender(); toast("All tester flags reset"); }
        if (a === "hide") { const f = flagsState(); f.flags = {}; f.unlocked = false; save(K_FLAGS, f); applyAll(); if (window.BibleyAppBg) window.BibleyAppBg.apply(); toast("Tester menu hidden. Tap the version 7 times to bring it back"); close(); }
      }
    });
  } };
  function buildInfo() {
    let vc = "10", vn = APP_VER, sdk = "", model = "";
    try { if (NAT && NAT.buildInfo) { const b = JSON.parse(NAT.buildInfo()); vc = String(b.versionCode); vn = b.versionName; sdk = "Android " + b.release + " (API " + b.sdk + ")"; model = b.model; } } catch {}
    let app = ""; try { app = window.AndroidApp && AndroidApp.appVersion ? AndroidApp.appVersion() : ""; } catch {}
    const wv = (navigator.userAgent.match(/Chrome\/([\d.]+)/) || [])[1] || "";
    return [["App version", (app || vn) + (window.AndroidApp ? "" : " (website)")], ["versionCode", window.AndroidApp ? vc : "n/a on the website"], ["Web version", WEB_VER], ["Device", model || (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "unknown"],
      ["Android", sdk || ((navigator.userAgent.match(/Android [\d.]+/) || [""])[0] || "not Android")], ["WebView / Chrome", wv || "unknown"], ["Screen", innerWidth + "\u00d7" + innerHeight + " @" + (devicePixelRatio || 1) + "x"], ["Device bridge", NAT ? "connected" : "none"]];
  }
  function exportLog() {
    const fl = flagsState(), s = S();
    const txt = ["Bibley debug log", new Date().toString(), ""].concat(buildInfo().map(r => r[0] + ": " + r[1]), ["", "Mode: " + (s.mode || "none"), "Flags: " + JSON.stringify(fl.flags), "Theme: " + currentTheme() + " / accent " + s.accent, "",
      "Storage keys (sizes only, no contents):"], storageRows().map(r => "  " + r[0] + "  " + kb(r[1])), ["", "Recent log:"], LOG.map(l => "  " + l)).join("\n");
    try { const blob = new Blob([txt], { type: "text/plain" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "bibley-debug-" + new Date().toISOString().slice(0, 10) + ".txt"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); } catch {}
    ui.copyText(txt).then(ok => toast(ok ? "Debug log saved and copied" : "Debug log saved"));
    return txt;
  }
  async function clearCache() {
    if (!(await bConfirm("Clear Bibley's cached app files and reload? Your notes, highlights, plans, settings and saved offline chapters stay.", { title: "Clear cache?", okLabel: "Clear and reload" }))) return;
    let n = 0;
    try { if (window.caches) { const ks = await caches.keys(); for (const k of ks) { if (/^bibley-shell-/.test(k)) { await caches.delete(k); n++; } } } } catch {}
    toast("Cleared " + n + " cache" + (n === 1 ? "" : "s") + ". Reloading");
    setTimeout(() => location.reload(), 700);
  }
  PAGES.keys = { title: "Storage keys", render(el) {
    const rows = storageRows();
    el.innerHTML = '<p class="bs-lead">Read-only. ' + rows.length + " keys, " + kb(rows.reduce((a, r) => a + r[1], 0)) + " in total.</p>" + '<div class="bs-card">' + rows.map(r => '<div class="bs-kv mono"><span>' + esc(r[0]) + "</span><b>" + kb(r[1]) + "</b></div>").join("") + "</div>";
  } };
  PAGES.playground = { title: "UI playground", render(el) {
    el.innerHTML = '<div class="bs-exp">' + IC.flask + "<span><b>Experimental</b> Every building block in the current theme, accent and flags.</span></div>" +
      '<div class="bs-gl">Buttons</div><div class="fx-row bs-pg-row"><button type="button" class="fx-btn primary">Primary</button><button type="button" class="fx-btn">Default</button><button type="button" class="fx-btn small">' + IC.star + 'Small</button><button type="button" class="fx-btn" disabled>Disabled</button></div>' +
      '<div class="bs-gl">Card</div><div class="fx-card"><div class="fx-eyebrow">' + IC.sun + 'Eyebrow</div><p class="u-m-8px-0-0">A flat card with a hairline border. <span class="fx-muted">Muted text.</span></p></div>' +
      '<div class="bs-gl">Segmented and switches</div>' + seg("pgseg", "b", [["a", "One"], ["b", "Two"], ["c", "Three"]]) + '<div class="u-h-10px"></div>' + group("", swRow("pg1", "Switch on", "With a subtitle", true) + swRow("pg2", "Switch off", "", false)) +
      '<div class="bs-gl">List rows</div>' + group("", row({ ic: IC.book, t: "Row with chevron", s: "Subtitle", act: "noop" }) + row({ ic: IC.notes, t: "Row with tag", right: '<span class="bs-tag">New</span>', act: "noop" })) +
      '<div class="bs-gl">Input and slider</div><input class="fx-input" placeholder="Text input"><div class="u-h-10px"></div><input class="fx-range bs-range" type="range" min="0" max="10" value="6">' +
      '<div class="bs-gl">Highlights</div><p class="bs-pv-t bs-hls"><span class="hl-yellow">yellow</span> <span class="hl-green">green</span> <span class="hl-blue">blue</span> <span class="hl-pink">pink</span> <span class="hl-purple">purple</span></p>' +
      '<div class="bs-gl">Overlays</div><div class="fx-row bs-pg-row"><button type="button" class="fx-btn small" data-act="toast">Show a toast</button><button type="button" class="fx-btn small" data-act="sheet">Open a sheet</button></div>';
    wire(el, { act: a => {
      if (a === "toast") toast("This is a toast");
      if (a === "sheet") { ui.openSheet("pg", "Sample sheet", b => { b.innerHTML = '<div class="fx-card"><div class="fx-eyebrow">Sheet</div><p>Swipe down, tap outside or press back to close.</p></div><button type="button" class="fx-btn primary block">Primary action</button>'; }); }
    } });
  } };

  applyAll(); syncSystemTheme(); nightTick();
  setTimeout(pushPlanToWidgets, 1500);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pushPlanToWidgets(); else nightTick(); });

  function setTheme(t) {
    if (S().mode === "night" || S().mode === "prayer") setMode("");
    if (t === "custom" || PALETTES.some(x => x[0] === t)) { setPalette(t); return; }
    clearPalette();
    if (t === "black") { setS({ themeMode: "black" }); FX.prefs.set("theme", "dark"); }
    else if (t === "system") { setS({ themeMode: "system" }); syncSystemTheme(); }
    else { setS({ themeMode: "" }); FX.prefs.set("theme", t); }
    applyAll();
  }
  const isOpen = () => !!(root && root.classList.contains("open"));
  function openTip(qs) { tipQ = String(qs || ""); tipCat = "all"; open("tips"); }
  window.BibleySettings = { open, close, isOpen, openTip, setTheme, currentTheme, clearPalette, palettes: PALETTES.map(x => x[0]), contrast: btCon, deriveTheme: btDerive, afterPrefs, apply: applyAll, setMode, ttsRate: () => S().tts || 0.95, modes: MODES.map(m => m.id), _test: { S, flagsState, setFlag, exportLog, buildInfo, storageRows, sunsetMin, nightWindow, pages: () => Object.keys(PAGES).filter(k => PAGES[k]) } };
  logp("info", "ready");
})();

(() => {
  "use strict";
  const T = window.BibleyTen, FX = window.BibleyFX, C = window.BibleyCore;
  if (!T || !FX || !C) return;
  async function open(format) {
    const ST = window.BibleyStudio; if (!ST || !ST.imageMaker) { T.toast("Image Maker is still loading"); return; }
    let d = null; const t = FX.selection && FX.selection();
    if (t && t.text) d = { text: t.text, ref: t.ref, version: t.version };
    else { try { const v = await FX.votd(); if (v) d = { text: v.text, ref: v.ref, version: v.version, votd: true }; } catch (e) {} }
    if (!d) { T.toast("Tap a verse first, then More > Verse wallpaper"); return; }
    T.closeAll(() => ST.imageMaker(d, { format: format || "lock" }));
  }
  T.addMenu({ k: "wallpaper", ic: T.IC.phone, label: "Verse wallpaper", go: () => open("lock") });
  window.BibleyWallpaper = { open };
})();
