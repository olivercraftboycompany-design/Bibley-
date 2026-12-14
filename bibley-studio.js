/* bibley-studio.js - Bibley v4 extras (2026-10-14):
   1. Verse Image Maker: turn any verse into a phone wallpaper (1080x1920) or a square post
      (1080x1080). 21 built-in backgrounds drawn on the device (v4.1: classic Night/Dawn/Parchment + 6 new scenes) (no downloaded images, works
      offline), 4 fonts, alignment, text size. Download or Share.
   2. Memorize mode: hide words step by step, peek by tapping, then a "type it from memory" test
      with a score. Your memory verses are listed with progress.
   3. (Page turn animation: removed in v4.2.)
   4. What's new: an updates log shown once per version (X closes it for good until the next update).
   Stored on the device only: "bibley_memorize_v1", "bibley_imagemaker_v1", "bibley_seen_version".
   No notifications. ASCII only in this file (symbols are written as escapes). */
(() => {
  "use strict";
  const FX = window.BibleyFX, C = window.BibleyCore;
  if (!FX || !FX.ui || !C) { console.warn("Bibley studio: features bridge missing"); return; }
  const { openSheet, closeSheet, toast, h, esc, vname } = FX.ui;
  const BOOKS = C.BOOKS;
  const K_MEM = "bibley_memorize_v1", K_IMG = "bibley_imagemaker_v1";
  const LQ = "\u201C", RQ = "\u201D", DOT = "\u00B7";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { toast("Couldn't save: storage is full"); return false; } };
  const ICON = {
    image: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/></svg>',
    brain: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 0 0-5.6-1.5A3 3 0 0 0 4 8a3 3 0 0 0 0 5 3 3 0 0 0 3 4.5A3 3 0 0 0 12 19z"/><path d="M12 5a3 3 0 0 1 5.6-1.5A3 3 0 0 1 20 8a3 3 0 0 1 0 5 3 3 0 0 1-3 4.5A3 3 0 0 1 12 19z"/><path d="M12 5v14"/></svg>',
    download: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7 8l5-4 5 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  // small deterministic random so a background looks the same every time
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  /* ===================================================================
     1. VERSE IMAGE MAKER
     =================================================================== */
  const lin = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  const rad = (ctx, x, y, r0, r1, stops) => { const g = ctx.createRadialGradient(x, y, r0, x, y, r1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
  function fill(ctx, W, H, style) { ctx.fillStyle = style; ctx.fillRect(0, 0, W, H); }
  function stars(ctx, W, H, n, seed, maxR, alpha) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, s = r() * maxR + .4; ctx.globalAlpha = (r() * .7 + .3) * alpha; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; }
  function ridge(ctx, W, H, baseY, amp, seed, color, steps) {
    const r = rng(seed); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, baseY);
    const n = steps || 9; let prev = baseY;
    for (let i = 1; i <= n; i++) { const x = W * i / n; const y = baseY - r() * amp + amp * .35; ctx.quadraticCurveTo(x - W / n / 2, Math.min(prev, y) - r() * amp * .5, x, y); prev = y; }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  function vignette(ctx, W, H, a) { fill(ctx, W, H, rad(ctx, W / 2, H / 2, Math.min(W, H) * .35, Math.max(W, H) * .8, [[0, "rgba(0,0,0,0)"], [1, "rgba(0,0,0," + a + ")"]])); }

  // Each background: draw(ctx,W,H), ink (verse colour), accent (reference colour), shade (text panel strength)
  const OLD_BGS = {
    midnight: { name: "Midnight", ink: "#f3ecda", accent: "#e2c07e", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W * .3, H, [[0, "#1d2747"], [1, "#070b17"]])); fill(c, W, H, rad(c, W * .82, H * .12, 10, W * .9, [[0, "rgba(226,192,126,.30)"], [1, "rgba(226,192,126,0)"]])); stars(c, W, H * .55, 90, 7, 1.6, .7); } },
    sunrise: { name: "Sunrise", ink: "#fffaf0", accent: "#fff0c8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#2b1f4f"], [.45, "#b2486b"], [.75, "#f08a4b"], [1, "#ffd27a"]])); fill(c, W, H, rad(c, W * .5, H * .78, 10, W * .55, [[0, "rgba(255,240,200,.95)"], [.25, "rgba(255,210,140,.55)"], [1, "rgba(255,180,120,0)"]])); ridge(c, W, H, H * .86, H * .05, 3, "rgba(60,20,50,.55)", 7); ridge(c, W, H, H * .92, H * .04, 9, "rgba(35,12,35,.75)", 6); } },
    ocean: { name: "Ocean", ink: "#f2fbff", accent: "#bfefff", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#0b3d5c"], [.55, "#0e6f8e"], [1, "#062a3f"]])); for (let i = 0; i < 7; i++) { const y = H * (.62 + i * .06); c.strokeStyle = "rgba(255,255,255," + (.10 - i * .01) + ")"; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= W; x += 20) { const yy = y + Math.sin(x / 90 + i) * 14; x ? c.lineTo(x, yy) : c.moveTo(x, yy); } c.stroke(); } fill(c, W, H, rad(c, W * .3, H * .18, 10, W * .7, [[0, "rgba(190,240,255,.22)"], [1, "rgba(190,240,255,0)"]])); } },
    forest: { name: "Forest", ink: "#f4f7ee", accent: "#d8e8b0", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#c9d9b4"], [.35, "#6f9a76"], [1, "#16301f"]])); ridge(c, W, H, H * .55, H * .1, 11, "rgba(60,100,75,.55)", 8); ridge(c, W, H, H * .66, H * .1, 21, "rgba(35,70,50,.75)", 10); const r = rng(5); c.fillStyle = "#0f2418"; for (let i = 0; i < 26; i++) { const x = r() * W, b = H * (.78 + r() * .1), th = H * (.12 + r() * .1), tw = th * .28; c.beginPath(); c.moveTo(x, b - th); c.lineTo(x - tw, b); c.lineTo(x + tw, b); c.closePath(); c.fill(); } c.fillRect(0, H * .86, W, H); } },
    galaxy: { name: "Galaxy", ink: "#f6f0ff", accent: "#d9c2ff", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#140b2e"], [1, "#05030e"]])); fill(c, W, H, rad(c, W * .25, H * .3, 10, W * .8, [[0, "rgba(140,80,220,.45)"], [1, "rgba(140,80,220,0)"]])); fill(c, W, H, rad(c, W * .8, H * .7, 10, W * .7, [[0, "rgba(60,120,230,.35)"], [1, "rgba(60,120,230,0)"]])); stars(c, W, H, 260, 42, 1.8, .9); } },
    dusk: { name: "Desert", ink: "#fff7ee", accent: "#ffe0b3", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#3c2f6b"], [.5, "#c56b6b"], [1, "#f2b26b"]])); fill(c, W, H, rad(c, W * .7, H * .62, 10, W * .25, [[0, "rgba(255,236,190,1)"], [.5, "rgba(255,220,160,.5)"], [1, "rgba(255,200,150,0)"]])); ridge(c, W, H, H * .74, H * .04, 13, "#a8584f", 4); ridge(c, W, H, H * .82, H * .05, 17, "#7a3c3f", 3); ridge(c, W, H, H * .9, H * .04, 19, "#4f2533", 3); } },
    mountains: { name: "Mountains", ink: "#ffffff", accent: "#ffe7b8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#f7c59f"], [.35, "#9fb7d9"], [1, "#2c3e63"]])); ridge(c, W, H, H * .55, H * .16, 31, "rgba(110,135,175,.85)", 6); ridge(c, W, H, H * .66, H * .14, 37, "rgba(70,92,135,.9)", 7); ridge(c, W, H, H * .78, H * .1, 41, "rgba(40,55,90,.95)", 8); ridge(c, W, H, H * .9, H * .06, 47, "#1b2540", 9); } },
    parchment: { name: "Scroll", ink: "#3a2d1f", accent: "#8a6420", light: true, draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#f8f0dc"], [1, "#e6d5b0"]])); const r = rng(77); for (let i = 0; i < 1400; i++) { c.fillStyle = "rgba(120,90,40," + (r() * .06) + ")"; c.fillRect(r() * W, r() * H, 2, 2); } fill(c, W, H, rad(c, W / 2, H / 2, Math.min(W, H) * .3, Math.max(W, H) * .75, [[0, "rgba(120,80,20,0)"], [1, "rgba(120,80,20,.28)"]])); } },
    bokeh: { name: "Glow", ink: "#fff9ef", accent: "#ffd79a", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#2a1a10"], [1, "#0d0a14"]])); const r = rng(99); const cols = ["255,200,120", "255,150,90", "255,230,170", "200,160,255"]; for (let i = 0; i < 34; i++) { const x = r() * W, y = r() * H, rr = 30 + r() * 120, col = cols[i % 4]; fill(c, W, H, rad(c, x, y, 0, rr, [[0, "rgba(" + col + "," + (.18 + r() * .25) + ")"], [.7, "rgba(" + col + ",.08)"], [1, "rgba(" + col + ",0)"]])); } } },
    aurora: { name: "Aurora", ink: "#f0fff8", accent: "#a8ffd8", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#04121c"], [1, "#0a1f2c"]])); stars(c, W, H * .7, 120, 3, 1.4, .8); [["60,230,160", .30, 0], ["120,120,255", .55, 1.7], ["40,200,220", .42, 3.1]].forEach(([col, y0, ph]) => { for (let k = 0; k < 18; k++) { c.strokeStyle = "rgba(" + col + "," + (.05) + ")"; c.lineWidth = 40 - k * 1.5; c.beginPath(); for (let x = -20; x <= W + 20; x += 24) { const y = H * y0 + Math.sin(x / 160 + ph) * 70 + Math.sin(x / 57 + ph) * 18 + k * 6; x > -20 ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } }); ridge(c, W, H, H * .9, H * .04, 5, "#020a10", 10); } },
    light: { name: "Clean", ink: "#1d2230", accent: "#8a6420", light: true, draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#ffffff"], [1, "#efe9dc"]])); c.strokeStyle = "rgba(138,100,32,.35)"; c.lineWidth = 3; c.strokeRect(54, 54, W - 108, H - 108); } },
    cross: { name: "Cross", ink: "#fbf5e6", accent: "#f0cf8a", draw(c, W, H) { fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#0d1222"], [1, "#1c1630"]])); const cx = W / 2, cy = H * .2; for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; c.fillStyle = "rgba(240,207,138," + (i % 2 ? .035 : .06) + ")"; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * W * 2, cy + Math.sin(a) * W * 2); c.lineTo(cx + Math.cos(a + .13) * W * 2, cy + Math.sin(a + .13) * W * 2); c.closePath(); c.fill(); } fill(c, W, H, rad(c, cx, cy, 5, W * .5, [[0, "rgba(255,230,170,.55)"], [1, "rgba(255,230,170,0)"]])); const s = Math.min(W, H) * .07; c.fillStyle = "rgba(255,240,210,.9)"; c.fillRect(cx - s * .13, cy - s, s * .26, s * 2.1); c.fillRect(cx - s * .65, cy - s * .45, s * 1.3, s * .26); } }
  };

  // ---- v4.1 backgrounds (2026-10-14): the 3 classic share-card styles + 6 new scenes ----
  let _grain = null;
  function grain(ctx, W, H, a) {
    try {
      if (!_grain) { _grain = document.createElement("canvas"); _grain.width = _grain.height = 192; const g = _grain.getContext("2d"), id = g.createImageData(192, 192), r = rng(1234); for (let i = 0; i < id.data.length; i += 4) { const v = r() * 255 | 0; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; } g.putImageData(id, 0, 0); }
      ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = "overlay"; ctx.fillStyle = ctx.createPattern(_grain, "repeat"); ctx.fillRect(0, 0, W, H); ctx.restore();
    } catch {}
  }
  // classic card look (the old "share as image" styles): diagonal gradient, corner glow, double gold frame
  function classic(s) {
    return function (c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W * .4, H, [[0, s.bg[0]], [1, s.bg[1]]]));
      const R = 700 * Math.max(1, H / 1350);
      fill(c, W, H, rad(c, W * .8, H * .15, 20, R, [[0, s.glow], [1, "rgba(0,0,0,0)"]]));
      c.strokeStyle = s.gold; c.globalAlpha = .55; c.lineWidth = 3; c.strokeRect(46, 46, W - 92, H - 92);
      c.globalAlpha = .25; c.lineWidth = 1.5; c.strokeRect(62, 62, W - 124, H - 124); c.globalAlpha = 1;
    };
  }
  function glowStars(c, W, H, n, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const x = r() * W, y = r() * H, s = 2 + r() * 2.5; c.fillStyle = rad(c, x, y, 0, s * 7, [[0, "rgba(255,255,255,.9)"], [.15, "rgba(220,230,255,.35)"], [1, "rgba(220,230,255,0)"]]); c.fillRect(x - s * 7, y - s * 7, s * 14, s * 14); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - s * 5, y); c.lineTo(x + s * 5, y); c.moveTo(x, y - s * 5); c.lineTo(x, y + s * 5); c.stroke(); } }
  function hill(c, W, H, baseY, amp, f, ph, color) { c.fillStyle = color; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, baseY - Math.sin(x / W * Math.PI * f + ph) * amp - Math.sin(x / W * Math.PI * f * 3.1 + ph * 2) * amp * .18); c.lineTo(W, H); c.closePath(); c.fill(); }
  function pine(c, x, b, h, color) { c.fillStyle = color; const w = h * .32; c.beginPath(); c.moveTo(x, b - h); for (let k = 0; k < 4; k++) { const yy = b - h + h * (k + 1) / 4.3, ww = w * (k + 1) / 4; c.lineTo(x + ww, yy); c.lineTo(x + ww * .45, yy); } c.lineTo(x + w * .12, b); c.lineTo(x - w * .12, b); for (let k = 3; k >= 0; k--) { const yy = b - h + h * (k + 1) / 4.3, ww = w * (k + 1) / 4; c.lineTo(x - ww * .45, yy); c.lineTo(x - ww, yy); } c.closePath(); c.fill(); }
  function cloud(c, x, y, s, col, a, seed) { const r = rng(seed); for (let i = 0; i < 9; i++) { const cx = x + (r() - .5) * s * 2.2, cy = y + (r() - .6) * s * .55, rr = s * (.35 + r() * .45); c.fillStyle = rad(c, cx, cy, 0, rr, [[0, "rgba(" + col + "," + a + ")"], [.6, "rgba(" + col + "," + (a * .75) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.arc(cx, cy, rr, 0, Math.PI * 2); c.fill(); } }
  function rays(c, cx, cy, n, len, col, seed) { const r = rng(seed); for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, w = .02 + r() * .05; c.fillStyle = lin(c, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, [[0, "rgba(" + col + "," + (.10 + r() * .1) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a - w) * len, cy + Math.sin(a - w) * len); c.lineTo(cx + Math.cos(a + w) * len, cy + Math.sin(a + w) * len); c.closePath(); c.fill(); } }

  function streak(c, x, y, w, h, col, a) { c.save(); c.translate(x, y); c.scale(w / h, 1); c.fillStyle = rad(c, 0, 0, 0, h, [[0, "rgba(" + col + "," + a + ")"], [.5, "rgba(" + col + "," + (a * .5) + ")"], [1, "rgba(" + col + ",0)"]]); c.beginPath(); c.arc(0, 0, h, 0, Math.PI * 2); c.fill(); c.restore(); }
  function peaks(c, W, baseY, amp, seed, n, color) { const r = rng(seed); c.fillStyle = color; c.beginPath(); c.moveTo(0, baseY + 2); let x = 0; c.lineTo(0, baseY - r() * amp * .5); while (x < W) { const step = W / n * (.5 + r()); x += step / 2; c.lineTo(x, baseY - amp * (.45 + r() * .55)); x += step / 2; c.lineTo(x, baseY - amp * (.1 + r() * .35)); } c.lineTo(W + 10, baseY + 2); c.closePath(); c.fill(); }
  const NEW_BGS = {
    night: { name: "Night", classic: true, scrim: .3, ink: "#efe7d4", accent: "#d8b673", draw: classic({ bg: ["#1b2440", "#0b1020"], gold: "#d8b673", glow: "#c9a86733" }) },
    dawn: { name: "Dawn", classic: true, scrim: .45, ink: "#fff7ec", accent: "#ffe2a8", draw: classic({ bg: ["#3a2a5e", "#e08a5b"], gold: "#ffe2a8", glow: "#ffd9a044" }) },
    paper: { name: "Parchment", classic: true, light: true, scrim: .5, ink: "#3b2f22", accent: "#8a6420", draw: classic({ bg: ["#f7efdc", "#e9dcbc"], gold: "#8a6420", glow: "#8a642022" }) },
    moonlight: { name: "Moonlight", isNew: true, ink: "#f4f1ff", accent: "#e9dcaa", draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#03061a"], [.45, "#0d1b40"], [.8, "#25386a"], [1, "#3b4a7a"]]));
      fill(c, W, H, rad(c, W * .5, H * 1.05, 10, H * .7, [[0, "rgba(120,140,220,.35)"], [1, "rgba(120,140,220,0)"]]));
      stars(c, W, H * .8, 320, 61, 1.5, .85); glowStars(c, W, H * .6, 9, 62);
      const mx = W * .72, my = H * .15, mr = Math.min(W, H) * .1;
      fill(c, W, H, rad(c, mx, my, mr * .8, mr * 5, [[0, "rgba(240,230,190,.38)"], [.3, "rgba(200,200,240,.12)"], [1, "rgba(200,200,240,0)"]]));
      c.save(); c.beginPath(); c.arc(mx, my, mr, 0, Math.PI * 2); c.clip();
      fill(c, W, H, rad(c, mx - mr * .3, my - mr * .3, 2, mr * 1.3, [[0, "#fffbe8"], [1, "#e6dcb6"]]));
      const cr = rng(8); for (let i = 0; i < 9; i++) { c.fillStyle = "rgba(170,160,130," + (.12 + cr() * .12) + ")"; c.beginPath(); c.arc(mx + (cr() - .5) * mr * 1.6, my + (cr() - .5) * mr * 1.6, mr * (.06 + cr() * .14), 0, Math.PI * 2); c.fill(); }
      c.fillStyle = "rgba(12,22,56,.9)"; c.beginPath(); c.arc(mx - mr * .45, my - mr * .2, mr * .95, 0, Math.PI * 2); c.fill(); c.restore();
      fill(c, W, H, lin(c, 0, H * .72, 0, H * .86, [[0, "rgba(150,170,230,0)"], [.6, "rgba(150,170,230,.18)"], [1, "rgba(150,170,230,0)"]]));
      hill(c, W, H, H * .84, H * .035, 1.6, .4, "#141c3c"); hill(c, W, H, H * .9, H * .03, 2.3, 2.1, "#0a1028");
      const pr = rng(19); for (let i = 0; i < 14; i++) { const x = pr() * W, b = H * (.885 + pr() * .02); pine(c, x, b, H * (.05 + pr() * .05), "#060a1c"); }
      c.fillStyle = lin(c, 0, H * .93, 0, H, [[0, "#060a1c"], [1, "#03050f"]]); c.fillRect(0, H * .93, W, H * .07); grain(c, W, H, .06);
    } },
    lakeside: { name: "Lakeside", isNew: true, ink: "#fff8f0", accent: "#ffd9a0", scrim: .5, draw(c, W, H) {
      const hy = H * .7;
      const scene = () => {
        fill(c, W, H, lin(c, 0, 0, 0, hy, [[0, "#1c1846"], [.35, "#5a2d6e"], [.65, "#c8506a"], [.85, "#f5875a"], [1, "#ffc978"]]));
        fill(c, W, H, rad(c, W * .5, hy, 10, W * .75, [[0, "rgba(255,236,190,.95)"], [.18, "rgba(255,200,130,.55)"], [1, "rgba(255,170,120,0)"]]));
        c.fillStyle = "#fff3d6"; c.beginPath(); c.arc(W * .5, hy - 4, Math.min(W, H) * .07, Math.PI, 0); c.fill();
        streak(c, W * .25, hy * .5, W * .5, H * .012, "255,180,160", .35); streak(c, W * .7, hy * .36, W * .6, H * .016, "255,160,170", .3); streak(c, W * .6, hy * .66, W * .45, H * .01, "255,215,170", .4); streak(c, W * .15, hy * .78, W * .4, H * .008, "255,220,180", .35);
        peaks(c, W, hy, H * .09, 23, 7, "#6b3a62"); peaks(c, W, hy, H * .05, 29, 11, "#3f2148");
        c.fillStyle = "#2a1636"; c.fillRect(0, hy - 6, W, H);
      };
      c.save(); c.beginPath(); c.rect(0, 0, W, hy); c.clip(); scene(); c.restore();
      c.save(); c.beginPath(); c.rect(0, hy, W, H - hy); c.clip(); c.translate(0, hy * 2); c.scale(1, -1); scene(); c.restore();
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "rgba(30,16,50,.35)"], [1, "rgba(14,8,28,.9)"]]); c.fillRect(0, hy, W, H - hy);
      const r = rng(31); for (let i = 0; i < 70; i++) { const y = hy + 8 + Math.pow(r(), 1.6) * (H - hy), w = (20 + r() * 160) * (1 + (y - hy) / (H - hy)), x = W * .5 + (r() - .5) * W * .5 * (1 + (y - hy) / (H - hy)); c.fillStyle = "rgba(255,220,170," + (.08 + r() * .25) * (1 - (y - hy) / (H - hy) * .6) + ")"; c.fillRect(x - w / 2, y, w, 2 + r() * 2); }
      fill(c, W, H, lin(c, 0, hy - 3, 0, hy + 3, [[0, "rgba(255,230,190,0)"], [.5, "rgba(255,230,190,.45)"], [1, "rgba(255,230,190,0)"]])); grain(c, W, H, .05);
    } },
    field: { name: "Golden Field", isNew: true, ink: "#fffaf0", accent: "#fff0c2", scrim: .5, draw(c, W, H) {
      const hy = H * .72, sx = W * .5, sy = hy - H * .015;
      fill(c, W, H, lin(c, 0, 0, 0, hy, [[0, "#3e5f8a"], [.4, "#9c8db0"], [.75, "#f2a65a"], [1, "#ffd892"]]));
      rays(c, sx, sy, 26, H * .9, "255,236,180", 12);
      fill(c, W, H, rad(c, sx, sy, 4, W * .9, [[0, "rgba(255,250,225,1)"], [.06, "rgba(255,240,190,.9)"], [.25, "rgba(255,200,120,.35)"], [1, "rgba(255,190,110,0)"]]));
      streak(c, W * .75, hy * .22, W * .55, H * .014, "255,230,205", .45); streak(c, W * .2, hy * .12, W * .45, H * .011, "255,240,220", .4); streak(c, W * .4, hy * .4, W * .6, H * .01, "255,215,170", .35);
      ridge(c, W, H, hy, H * .02, 51, "rgba(120,90,80,.55)", 12);
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "#d9a24a"], [.35, "#b07524"], [1, "#4a2a0c"]]); c.fillRect(0, hy, W, H - hy);
      fill(c, W, H, rad(c, sx, hy, 4, W * .8, [[0, "rgba(255,230,160,.55)"], [1, "rgba(255,230,160,0)"]]));
      const r = rng(77);
      for (let L = 0; L < 3; L++) { const n = [220, 150, 70][L], y0 = hy + (H - hy) * [.15, .45, .75][L], len = (H - hy) * [.18, .32, .55][L], lw = [1.5, 2.5, 4][L];
        for (let i = 0; i < n; i++) { const x = r() * W, b = y0 + r() * (H - y0), l = len * (.6 + r() * .6), bend = (r() - .4) * l * .35; const lit = r() < .35;
          c.strokeStyle = lit ? "rgba(255,214,130," + (.5 + L * .15) + ")" : "rgba(" + (60 - L * 15) + "," + (35 - L * 10) + ",10," + (.55 + L * .15) + ")"; c.lineWidth = lw; c.beginPath(); c.moveTo(x, b); c.quadraticCurveTo(x + bend * .3, b - l * .6, x + bend, b - l); c.stroke();
          if (L > 0 && r() < .5) { c.fillStyle = lit ? "rgba(255,220,140,.85)" : "rgba(70,40,12,.85)"; c.beginPath(); c.ellipse(x + bend, b - l, lw * 1.6, lw * 5, Math.atan2(bend, l) * .8, 0, Math.PI * 2); c.fill(); } } }
      fill(c, W, H, lin(c, 0, H * .9, 0, H, [[0, "rgba(30,15,5,0)"], [1, "rgba(30,15,5,.7)"]])); grain(c, W, H, .06);
    } },
    neon: { name: "Neon", isNew: true, ink: "#ffffff", accent: "#7ff3ff", scrim: .38, draw(c, W, H) {
      const hy = H * .62;
      const sky = lin(c, 0, 0, 0, hy, [[0, "#0a0220"], [.5, "#2c0b52"], [.85, "#8a1a7a"], [1, "#ff3d8b"]]); fill(c, W, H, sky);
      stars(c, W, hy * .7, 160, 91, 1.4, .8);
      const sr = Math.min(W, H) * .2, scy = hy - sr * .45;
      fill(c, W, H, rad(c, W / 2, scy, sr * .5, sr * 2.6, [[0, "rgba(255,80,160,.45)"], [1, "rgba(255,80,160,0)"]]));
      c.save(); c.beginPath(); c.arc(W / 2, scy, sr, 0, Math.PI * 2); c.clip();
      fill(c, W, H, lin(c, 0, scy - sr, 0, scy + sr, [[0, "#ffe66d"], [.5, "#ff9a3d"], [1, "#ff2e88"]]));
      c.fillStyle = sky; for (let k = 0; k < 7; k++) { const y = scy + sr * (.05 + k * .14), th = 3 + k * 3.2; c.fillRect(W / 2 - sr, y, sr * 2, th); }
      c.restore();
      hill(c, W, H, hy, H * .05, 2.2, 1.2, "#1a0633");
      c.strokeStyle = "rgba(255,90,200,.8)"; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= W + 10; x += 10) { const y = hy - Math.sin(x / W * Math.PI * 2.2 + 1.2) * H * .05 - Math.sin(x / W * Math.PI * 2.2 * 3.1 + 2.4) * H * .009; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      c.fillStyle = lin(c, 0, hy, 0, H, [[0, "#1a0436"], [1, "#05010f"]]); c.fillRect(0, hy, W, H - hy);
      c.save(); c.beginPath(); c.rect(0, hy, W, H - hy); c.clip(); c.strokeStyle = "rgba(255,60,200,.7)"; c.lineWidth = 2.5; c.shadowColor = "rgba(255,60,200,.9)"; c.shadowBlur = 12;
      for (let k = -14; k <= 14; k++) { c.beginPath(); c.moveTo(W / 2 + k * W * .02, hy); c.lineTo(W / 2 + k * W * .32, H); c.stroke(); }
      for (let k = 0; k < 14; k++) { const t = Math.pow(k / 13, 2.1), y = hy + t * (H - hy); c.globalAlpha = .35 + t * .65; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.restore(); c.globalAlpha = 1;
      fill(c, W, H, lin(c, 0, hy - H * .02, 0, hy + H * .06, [[0, "rgba(255,80,180,0)"], [.4, "rgba(255,80,180,.35)"], [1, "rgba(255,80,180,0)"]])); grain(c, W, H, .05);
    } },
    marble: { name: "Marble", isNew: true, light: true, ink: "#26221e", accent: "#9a7230", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#fbfaf7"], [.5, "#efece6"], [1, "#e4e0d8"]]));
      const r = rng(2024);
      const vein = (x, y, ang, len, steps, col, lw, blur) => { c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = "round"; c.shadowColor = col; c.shadowBlur = blur; c.beginPath(); c.moveTo(x, y); for (let i = 0; i < steps; i++) { ang += (r() - .5) * .38; const d = len / steps; const nx = x + Math.cos(ang) * d, ny = y + Math.sin(ang) * d; c.quadraticCurveTo(x + Math.cos(ang + (r() - .5)) * d * .5, y + Math.sin(ang + (r() - .5)) * d * .5, nx, ny); x = nx; y = ny; } c.stroke(); c.restore(); };
      for (let i = 0; i < 10; i++) { const x = r() * W, y = r() * H, rr = W * (.2 + r() * .35); fill(c, W, H, rad(c, x, y, 0, rr, [[0, "rgba(150,148,160," + (.04 + r() * .05) + ")"], [1, "rgba(150,148,160,0)"]])); }
      for (let i = 0; i < 16; i++) vein(r() * W, r() * H, .6 + (r() - .5) * .8, H * (.4 + r() * .5), 22, "rgba(110,108,118," + (.07 + r() * .1) + ")", 3 + r() * 14, 24);
      for (let i = 0; i < 22; i++) vein(r() * W, r() * H, .8 + (r() - .5) * 1.2, H * (.15 + r() * .3), 14, "rgba(90,88,96," + (.08 + r() * .1) + ")", .8 + r() * 1.5, 2);
      for (let i = 0; i < 3; i++) { const x = W * (.1 + i * .38), y = H * (.05 + r() * .2); vein(x, y, 1.1 + (r() - .5) * .5, H * .9, 30, "rgba(196,150,62,.35)", 7, 10); }
      for (let i = 0; i < 3; i++) { const x = W * (.1 + i * .38) + 3, y = H * (.05 + rng(7 + i)() * .2); vein(x, y, 1.1, H * .9, 30, "rgba(176,128,40,.55)", 2, 3); }
      fill(c, W, H, rad(c, W * .5, H * .45, 10, Math.max(W, H) * .7, [[0, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]])); grain(c, W, H, .05);
    } },
    clouds: { name: "Heaven", isNew: true, light: true, ink: "#2e2450", accent: "#7a4f9e", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#7fb6f2"], [.4, "#b9b4f0"], [.7, "#f0c4e4"], [1, "#ffe1d0"]]));
      rays(c, W * .5, -H * .05, 30, H * 1.2, "255,255,240", 5);
      fill(c, W, H, rad(c, W * .5, 0, 10, W * .9, [[0, "rgba(255,252,235,.85)"], [1, "rgba(255,252,235,0)"]]));
      [[.15, .16, .2, 1], [.85, .24, .24, 2], [.5, .08, .15, 3], [.1, .9, .35, 4], [.6, .95, .4, 5], [.95, .85, .3, 6], [.35, .82, .25, 7], [.8, .7, .16, 8]].forEach(([x, y, s, sd]) => { cloud(c, W * x + 6, H * y + 14, W * s, "180,150,200", .25, sd); cloud(c, W * x, H * y, W * s, "255,255,255", .8, sd); });
      grain(c, W, H, .04);
    } }
  };
  // ---- v8.1 backgrounds: two patterns drawn on the canvas (nothing downloaded) ----
  const PATTERN_BGS = {
    tiles: { name: "Tiles", isNew: true, ink: "#fbf4e2", accent: "#e8c987", scrim: .5, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, W, H, [[0, "#13304a"], [1, "#0a1a2c"]]));
      const s = 120; c.save(); c.strokeStyle = "rgba(232,201,135,.22)"; c.lineWidth = 3;
      for (let y = -s; y < H + s; y += s) for (let x = -s; x < W + s; x += s) {
        const cx = x + ((y / s) % 2 ? s / 2 : 0), cy = y;
        c.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? s * .2 : s * .45; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } c.closePath(); c.stroke();
        c.beginPath(); c.arc(cx, cy, s * .09, 0, Math.PI * 2); c.stroke();
      }
      c.restore(); vignette(c, W, H, .55); grain(c, W, H, .05);
    } },
    olive: { name: "Olive", isNew: true, light: true, ink: "#2c3220", accent: "#5f6b2c", scrim: .6, draw(c, W, H) {
      fill(c, W, H, lin(c, 0, 0, 0, H, [[0, "#f4f1e4"], [1, "#e4e0c8"]]));
      const r = rng(4242), leaf = (x, y, a, L) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .22, L, 0); c.quadraticCurveTo(L * .5, L * .22, 0, 0); c.fill(); c.restore(); };
      for (let i = 0; i < 26; i++) {
        const x0 = r() * W, y0 = r() * H, a0 = r() * Math.PI * 2, len = 160 + r() * 140;
        c.strokeStyle = "rgba(95,107,44,.28)"; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); const x1 = x0 + Math.cos(a0) * len, y1 = y0 + Math.sin(a0) * len; c.lineTo(x1, y1); c.stroke();
        for (let k = 1; k < 7; k++) { const t = k / 7, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t; c.fillStyle = "rgba(" + (95 + (r() * 30 | 0)) + ",107,44," + (.16 + r() * .14) + ")"; leaf(px, py, a0 + (k % 2 ? .9 : -.9), 38 + r() * 20); }
        if (r() < .4) { c.fillStyle = "rgba(60,64,30,.3)"; c.beginPath(); c.ellipse(x1, y1, 9, 12, a0, 0, Math.PI * 2); c.fill(); }
      }
      fill(c, W, H, rad(c, W / 2, H / 2, 10, Math.max(W, H) * .6, [[0, "rgba(255,255,248,.55)"], [1, "rgba(255,255,248,0)"]])); grain(c, W, H, .04);
    } }
  };
  const BGS = Object.assign({}, NEW_BGS, PATTERN_BGS, OLD_BGS);
  const FONTS = {
    classic: { name: "Classic", css: (px) => "600 " + px + "px Fraunces, Georgia, serif", load: "600 60px Fraunces" },
    book: { name: "Book", css: (px) => "400 " + px + "px 'Source Serif 4', Georgia, serif", load: "400 60px 'Source Serif 4'" },
    italic: { name: "Italic", css: (px) => "italic 400 " + px + "px 'Source Serif 4', Georgia, serif", load: "italic 400 60px 'Source Serif 4'" },
    modern: { name: "Modern", css: (px) => "700 " + px + "px system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif", load: null }
  };
  const SIZES = { wall: { name: "Wallpaper", w: 1080, h: 1920 }, square: { name: "Square", w: 1080, h: 1080 } };
  // 10.0: lock-screen and home-screen wallpapers sized for this phone's screen (physical pixels), with clock-safe zones
  function phoneSize() {
    const dpr = Math.min(4, window.devicePixelRatio || 1), sw = (screen && screen.width) || innerWidth, sh = (screen && screen.height) || innerHeight;
    let w = Math.round(Math.min(sw, sh) * dpr), hh = Math.round(Math.max(sw, sh) * dpr);
    // a computer or tablet: use a common phone size (20:9, 1080 x 2400)
    if (hh / w < 1.6 || w < 640 || Math.min(sw, sh) > 600) { w = 1080; hh = 2400; }
    const k = Math.min(1, 3200 / hh); return { w: Math.round(w * k), h: Math.round(hh * k) };
  }
  SIZES.lock = { name: "Lock screen", get w() { return phoneSize().w; }, get h() { return phoneSize().h; }, phone: true };
  SIZES.home = { name: "Home screen", get w() { return phoneSize().w; }, get h() { return phoneSize().h; }, phone: true };
  // the text area as fractions of the height: lock keeps the clock (top) and shortcuts (bottom) clear; home keeps the status bar
  // and the app grid / dock clear by sitting in the upper middle
  const ZONES = { wall: [.30, .76], square: [.14, .74], lock: [.36, .80], home: [.10, .46] };
  const IMG_DEF = { bg: "midnight", font: "classic", align: "center", size: 100, format: "wall", mark: true, shadow: true, text: "auto" };
  const imgPrefs = () => { const p = Object.assign({}, IMG_DEF, load(K_IMG, {})); if (!BGS[p.bg]) p.bg = IMG_DEF.bg; if (!FONTS[p.font]) p.font = IMG_DEF.font; if (!SIZES[p.format]) p.format = IMG_DEF.format; if (!/^(left|center|right)$/.test(p.align)) p.align = "center"; if (!/^(auto|light|dark)$/.test(p.text)) p.text = "auto"; p.size = Math.max(70, Math.min(140, +p.size || 100)); return p; };

  function wrapLines(ctx, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  async function fontsReady(fontKey) {
    const f = FONTS[fontKey]; const list = ["600 40px Fraunces"]; if (f && f.load) list.push(f.load);
    try { await Promise.race([Promise.all(list.map(x => document.fonts.load(x))), new Promise(r => setTimeout(r, 1500))]); } catch {}
  }
  // Renders verse d = {text, ref, version} onto canvas with options o. Returns the canvas.
  async function renderImage(canvas, d, o) {
    o = Object.assign({}, imgPrefs(), o || {});
    const S = SIZES[o.format], font = FONTS[o.font];
    // 10.0: draw on a 1080-wide layout and scale to the real size (phone wallpapers can be 1440 x 3200)
    const scale = (o.scale || 1) * S.w / 1080, W = 1080, H = S.h * 1080 / S.w;
    // 8.1: Text colour Auto (the background's own) / Light / Dark; the readability panel follows the text colour
    const bg0 = BGS[o.bg], tc = o.text === "light" || o.text === "dark" ? o.text : "auto";
    const bg = tc === "auto" ? bg0 : Object.assign({}, bg0, tc === "dark" ? { light: true, ink: "#1f1a14", accent: "#7a5418" } : { light: false, ink: "#fffaf2", accent: "#f3d8a0" });
    if (tc !== "auto" && !!bg0.light !== !!bg.light) bg.scrim = Math.max(bg0.scrim != null ? bg0.scrim : .5, .55);
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    await fontsReady(o.font);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save(); bg0.draw(ctx, W, H); ctx.restore(); ctx.globalAlpha = 1;
    // text box: on a wallpaper keep clear of the lock-screen clock (top) and the home bar (bottom)
    const Z = ZONES[o.format] || ZONES.wall, padX = 110, top = H * Z[0], bottom = H * Z[1];
    const maxW = W - padX * 2;
    const text = LQ + String(d.text || "").trim().replace(/^["\u201C]+|["\u201D]+$/g, "") + RQ;
    const maxPx = Math.round((o.format === "square" ? 70 : o.format === "home" ? 74 : 84) * o.size / 100), minPx = 26;
    let px = maxPx, lines = [], lh = 0;
    for (; px >= minPx; px -= 2) { ctx.font = font.css(px); lines = wrapLines(ctx, text, maxW); lh = px * 1.38; if (lines.length * lh <= bottom - top) break; }
    const blockH = lines.length * lh;
    const x = o.align === "left" ? padX : o.align === "right" ? W - padX : W / 2;
    ctx.textAlign = o.align; ctx.textBaseline = "alphabetic";
    // soft panel behind the words for readability on busy backgrounds
    const y0 = top + (bottom - top - blockH) / 2;
    const sa = bg.scrim != null ? bg.scrim : bg.light ? .55 : .42;
    const panel = rad(ctx, W / 2, y0 + blockH / 2, 10, Math.max(maxW, blockH) * .75, bg.light ? [[0, "rgba(255,255,255," + sa + ")"], [1, "rgba(255,255,255,0)"]] : [[0, "rgba(0,0,0," + sa + ")"], [1, "rgba(0,0,0,0)"]]);
    ctx.fillStyle = panel; ctx.fillRect(0, 0, W, H);
    if (bg.classic && o.mark) { ctx.save(); ctx.fillStyle = bg.accent; ctx.textAlign = "center"; ctx.font = "600 30px Fraunces, Georgia, serif"; const hs = String.fromCharCode(8202); ctx.fillText(("\u2726  BIBLEY  \u2726").split("").join(hs), W / 2, Math.max(150, y0 - Math.max(70, px * 1.1))); ctx.restore(); }
    ctx.fillStyle = bg.ink; ctx.font = font.css(px);
    const sh = o.shadow !== false;
    ctx.shadowColor = bg.light ? "rgba(255,255,255,.6)" : "rgba(0,0,0,.45)"; ctx.shadowBlur = sh ? 18 : 0; ctx.shadowOffsetY = sh ? 2 : 0;
    let y = y0 + px;
    for (const l of lines) { ctx.fillText(l, x, y); y += lh; }
    // reference
    const refY = y0 + blockH + Math.max(70, px * .9);
    ctx.shadowBlur = sh ? 10 : 0; ctx.fillStyle = bg.accent;
    const lineX = o.align === "left" ? padX : o.align === "right" ? W - padX - 90 : W / 2 - 45;
    ctx.fillRect(lineX, refY - Math.max(46, px * .7), 90, 4);
    ctx.font = "600 " + Math.round(Math.max(40, px * .62)) + "px Fraunces, Georgia, serif";
    ctx.fillText(String(d.ref || ""), x, refY + 12);
    if (d.version) { ctx.globalAlpha = .82; ctx.fillStyle = bg.ink; ctx.font = "400 " + Math.round(Math.max(28, px * .4)) + "px 'Source Serif 4', Georgia, serif"; ctx.fillText(vname(d.version), x, refY + 12 + Math.max(50, px * .62)); ctx.globalAlpha = 1; }
    if (o.mark && !bg.classic) { ctx.shadowBlur = 0; ctx.globalAlpha = .6; ctx.fillStyle = bg.accent; ctx.textAlign = "center"; ctx.font = "600 28px Fraunces, Georgia, serif"; ctx.fillText("B I B L E Y", W / 2, o.format === "home" ? H * .52 : H - (o.format === "square" ? 70 : o.format === "lock" ? H * .14 : 150)); ctx.globalAlpha = 1; }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // 10.0: preview only, the areas the phone covers (clock, status bar, app icons and dock), never in the saved picture
    if (o.zones && SIZES[o.format].phone) {
      ctx.save(); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3; ctx.setLineDash([14, 12]);
      const box = (y, hh, label) => { ctx.fillRect(0, y, W, hh); ctx.strokeRect(24, y + 12, W - 48, hh - 24); ctx.setLineDash([]); ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = "500 34px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillText(label, W / 2, y + hh / 2 + 12); ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.setLineDash([14, 12]); };
      if (o.format === "lock") { box(H * .06, H * .24, "Clock"); box(H * .86, H * .12, "Shortcuts"); }
      else { box(0, H * .07, "Status bar"); box(H * .54, H * .30, "App icons"); box(H * .86, H * .14, "Dock"); }
      ctx.restore();
    }
    return canvas;
  }
  const fileName = (d, o) => (String(d.ref || "verse").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "verse") + "-" + ({ wall: "wallpaper", lock: "lock-screen", home: "home-screen" }[o.format] || "square") + ".png";
  const toBlob = cv => new Promise((res, rej) => cv.toBlob(b => b ? res(b) : rej(new Error("no-blob")), "image/png"));
  async function downloadBlob(b, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  function imageMaker(d, init) {
    if (!d || !d.text) { toast("Pick a verse first"); return; }
    let o = Object.assign(imgPrefs(), init || {});   // 10.0: init.format opens on Lock screen / Home screen
    openSheet("image", "Make a verse image", body => {
      const seg = (k, opts) => '<div class="fx-seg st-seg" data-k="' + k + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '" class="' + (String(o[k]) === String(v) ? "on" : "") + '">' + l + "</button>").join("") + "</div>";
      const el = h('<div class="st-maker">' +
        '<div class="st-preview" data-format="' + o.format + '"><canvas aria-label="Verse image preview"></canvas></div>' +
        '<div class="fx-set"><label class="h">Size</label>' + seg("format", [["lock", "Lock screen"], ["home", "Home screen"], ["wall", "9:16"], ["square", "Square"]]) + "</div>" +
        '<label class="st-check st-zones"' + (SIZES[o.format].phone ? "" : " hidden") + '><input type="checkbox" data-z="1" checked> Show where the clock and icons go</label>' +
        '<div class="fx-set"><label class="h">Background</label><div class="st-bgs" role="group" aria-label="Background">' + Object.keys(BGS).map(k => '<button type="button" class="st-bg ' + (k === o.bg ? "on" : "") + '" data-bg="' + k + '" aria-label="' + BGS[k].name + '" title="' + BGS[k].name + '"><canvas width="90" height="120"></canvas>' + (BGS[k].isNew ? '<i class="st-new">NEW</i>' : "") + "<span>" + BGS[k].name + "</span></button>").join("") + "</div></div>" +
        '<div class="fx-set"><label class="h">Font</label>' + seg("font", Object.keys(FONTS).map(k => [k, FONTS[k].name])) + "</div>" +
        '<div class="fx-set"><label class="h">Align</label>' + seg("align", [["left", "Left"], ["center", "Center"], ["right", "Right"]]) + "</div>" +
        '<div class="fx-set"><label class="h">Text colour</label>' + seg("text", [["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]]) + "</div>" +
        '<div class="fx-set"><label class="h"><span>Text size</span><span class="st-sz">' + o.size + '%</span></label><input class="fx-range" type="range" min="70" max="140" step="5" value="' + o.size + '" aria-label="Text size"></div>' +
        '<label class="st-check"><input type="checkbox" data-o="mark" ' + (o.mark ? "checked" : "") + '> Show the Bibley mark</label>' +
        '<label class="st-check"><input type="checkbox" data-o="shadow" ' + (o.shadow !== false ? "checked" : "") + '> Text shadow</label>' +
        '<p class="st-wphow" ' + (SIZES[o.format].phone ? "" : "hidden ") + 'style="margin:4px 2px 10px"><button type="button" data-a="how" style="border:0;background:none;color:var(--gold);text-decoration:underline;cursor:pointer;font:inherit;padding:0">How to set it as your wallpaper</button></p>' +
        '<div class="fx-row st-actions"><button class="fx-btn primary" data-a="share" type="button" style="flex:1">' + ICON.share + " Share</button>" +
        '<button class="fx-btn" data-a="dl" type="button" style="flex:1">' + ICON.download + " Download</button></div></div>");
      body.append(el);
      const cv = el.querySelector(".st-preview canvas"), pv = el.querySelector(".st-preview");
      // thumbnails
      el.querySelectorAll(".st-bg canvas").forEach((t, n) => setTimeout(() => { const k = t.closest(".st-bg").dataset.bg; const big = document.createElement("canvas"); big.width = 270; big.height = 360; const bc = big.getContext("2d"); bc.save(); bc.scale(.25, .1875); BGS[k].draw(bc, 1080, 1920); bc.restore(); t.getContext("2d").drawImage(big, 0, 0, 90, 120); }, 40 + n * 12));   // 10.0: one thumbnail per task, so opening Image Maker never blocks
      let busy = null, again = false, zones = true;
      // 10.0: the preview draws at half size (fast); Share / Download draw the full-size picture without the zone guides
      const redraw = async () => { if (busy) { again = true; return busy; } busy = renderImage(cv, d, Object.assign({}, o, { scale: .5, zones })).catch(e => console.warn(e)); await busy; busy = null; if (again) { again = false; redraw(); } };
      const full = async () => { const c = document.createElement("canvas"); await renderImage(c, d, Object.assign({}, o, { scale: 1, zones: false })); return c; };
      const zi = el.querySelector("[data-z]"); zi.onchange = () => { zones = zi.checked; redraw(); };
      const persist = () => save(K_IMG, o);
      let made = false; const madeOne = () => { if (made) return; made = true; try { document.dispatchEvent(new CustomEvent("bibley:image-made", { detail: { ref: d.ref } })); } catch (e) {} };   // 8.6: counted in the Recap
      el.querySelectorAll(".st-seg").forEach(s => s.querySelectorAll("button").forEach(b => b.onclick = () => {
        o[s.dataset.k] = b.dataset.v; s.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        if (s.dataset.k === "format") { pv.dataset.format = o.format; el.querySelector(".st-zones").hidden = !SIZES[o.format].phone; } persist(); redraw();
      }));
      el.querySelectorAll(".st-bg").forEach(b => b.onclick = () => { o.bg = b.dataset.bg; el.querySelectorAll(".st-bg").forEach(x => x.classList.toggle("on", x === b)); persist(); redraw(); });
      const r = el.querySelector(".fx-range"); r.oninput = () => { o.size = +r.value; el.querySelector(".st-sz").textContent = r.value + "%"; persist(); redraw(); };
      el.querySelectorAll(".st-check input[data-o]").forEach(i => i.onchange = e => { o[i.dataset.o] = e.target.checked; persist(); redraw(); });
      el.querySelector('[data-a="dl"]').onclick = async () => { const b = await toBlob(await full()); api._lastBlob = b; madeOne(); await downloadBlob(b, fileName(d, o)); toast("Image saved to Downloads"); };
      el.querySelector('[data-a="share"]').onclick = async () => {
        const b = await toBlob(await full()); api._lastBlob = b; madeOne(); const name = fileName(d, o);
        const file = new File([b], name, { type: "image/png" });
        if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file], title: d.ref, text: d.ref + (d.version ? " (" + vname(d.version) + ")" : "") }); }
          catch (e) { if (e && e.name !== "AbortError") { await downloadBlob(b, name); toast("Sharing isn't available, so it was downloaded"); } }
        } else { await downloadBlob(b, name); toast("Sharing isn't available here, so it was downloaded"); }
      };
      el.querySelector('[data-a="how"]').onclick = () => { if (window.BibleySettings && window.BibleySettings.openTip) window.BibleySettings.openTip("Verse wallpapers"); };
      el.querySelectorAll(".st-seg[data-k=format] button").forEach(b => b.addEventListener("click", () => { el.querySelector(".st-wphow").hidden = !SIZES[o.format].phone; }));
      // the Android app (a future build) can set the wallpaper directly; the website saves or shares the picture
      const NATW = window.BibleyDeviceNative && typeof window.BibleyDeviceNative.setWallpaper === "function" ? window.BibleyDeviceNative : null;
      if (NATW) { const sb = h('<button class="fx-btn" data-a="setwp" type="button" style="flex:1">Set as wallpaper</button>'); el.querySelector(".st-actions").appendChild(sb);
        sb.onclick = async () => { const c = await full(); madeOne(); let r = ""; try { r = NATW.setWallpaper(c.toDataURL("image/png"), o.format === "home" ? "home" : o.format === "lock" ? "lock" : "both"); } catch (e) { r = "error"; } toast(r === "ok" ? "Wallpaper set" : "Couldn't set it here; use Download instead"); }; }
      redraw();
    });
  }

  /* ===================================================================
     2. MEMORIZE MODE
     =================================================================== */
  const LEVELS = ["Read it", "A few hidden", "Half hidden", "Most hidden", "First letters", "All hidden"];
  const memAll = () => { const d = load(K_MEM, {}); return d && typeof d === "object" && d.verses && typeof d.verses === "object" ? d : { v: 1, verses: {} }; };
  const memKey = d => d.key || ("ref:" + String(d.ref || "").replace(/\s+/g, "_"));
  function memGet(d) { return memAll().verses[memKey(d)] || null; }
  function memPut(d, patch) {
    const all = memAll(), k = memKey(d); const cur = all.verses[k] || { ref: d.ref, text: d.text, version: d.version || "", bookIdx: d.bookIdx, chapter: d.chapter, verseNum: d.verseNum, added: Date.now(), level: 0, best: 0, tries: 0 };
    all.verses[k] = Object.assign(cur, { text: d.text || cur.text, ref: d.ref || cur.ref }, patch || {}); all.v = 1; save(K_MEM, all); return all.verses[k];
  }
  function memDel(k) { const all = memAll(); delete all.verses[k]; save(K_MEM, all); }
  const words = t => String(t || "").trim().split(/\s+/).filter(Boolean);
  const norm = w => String(w).toLowerCase().replace(/[\u2019']/g, "").replace(/[^a-z0-9]/g, "");
  // order in which words disappear (same every time for a verse, each level hides more)
  function hideOrder(n, seedStr) { let s = 0; for (const ch of seedStr) s = (s * 31 + ch.charCodeAt(0)) >>> 0; const r = rng(s || 1); const idx = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; }
  function maskedHtml(text, level, seed) {
    const ws = words(text), n = ws.length, ord = hideOrder(n, seed);
    const frac = [0, .25, .5, .75, 1, 1][level]; const hidden = new Set(ord.slice(0, Math.round(n * frac)));
    return ws.map((w, i) => {
      if (!hidden.has(i)) return '<span class="st-w">' + esc(w) + "</span>";
      const m = w.match(/^([^A-Za-z0-9]*)([A-Za-z0-9][\s\S]*?)([^A-Za-z0-9]*)$/) || ["", "", w, ""];
      const core = m[2] || w;
      const shown = level === 4 ? esc(core[0]) + '<i>' + "_".repeat(Math.max(1, Math.min(8, core.length - 1))) + "</i>" : '<i>' + "_".repeat(Math.max(2, Math.min(10, core.length))) + "</i>";
      return '<span class="st-w">' + esc(m[1]) + '<button type="button" class="st-blank" data-w="' + esc(core) + '" aria-label="Hidden word, tap to peek">' + shown + "</button>" + esc(m[3]) + "</span>";
    }).join(" ");
  }
  function score(target, typed) {
    const T = words(target).map(norm).filter(Boolean), Y = words(typed).map(norm).filter(Boolean);
    // longest common subsequence: words in the right order count as correct
    const m = T.length, n = Y.length, dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) dp[i][j] = T[i] === Y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    const ok = new Array(m).fill(false); let i = 0, j = 0;
    while (i < m && j < n) { if (T[i] === Y[j]) { ok[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
    const hit = ok.filter(Boolean).length, extra = Math.max(0, n - hit);
    const pct = m ? Math.max(0, Math.round(100 * (hit - extra * .5) / m)) : 0;
    return { pct: Math.min(100, pct), ok, hit, total: m };
  }
  function memorize(d, startLevel) {
    if (!d || !d.text) { toast("Pick a verse first"); return; }
    const rec = memPut(d, {}); let level = typeof startLevel === "number" ? startLevel : Math.min(rec.level || 0, 5);
    const seed = memKey(d);
    openSheet("memorize", "Memorize " + DOT + " " + d.ref, body => {
      const el = h('<div class="st-mem">' +
        '<div class="st-levels" role="group" aria-label="Level">' + LEVELS.map((l, i) => '<button type="button" class="st-lv" data-l="' + i + '" aria-label="Level ' + (i + 1) + ": " + l + '"></button>').join("") + "</div>" +
        '<div class="st-lvname"></div><div class="fx-vtext st-text" aria-live="polite"></div>' +
        '<p class="fx-muted st-hint">Say it out loud. Tap a blank to peek.</p>' +
        '<div class="fx-row"><button class="fx-btn" data-a="less" type="button" style="flex:1">Show more</button><button class="fx-btn primary" data-a="more" type="button" style="flex:1">Hide more</button></div>' +
        '<div style="height:10px"></div><button class="fx-btn block" data-a="test" type="button">' + ICON.check + " Test me: type it from memory</button>" +
        '<div class="st-test" hidden><textarea class="fx-textarea" rows="4" placeholder="Type the verse from memory..." aria-label="Type the verse from memory" autocapitalize="sentences"></textarea>' +
        '<div class="fx-row" style="margin-top:8px"><button class="fx-btn primary" data-a="check" type="button" style="flex:1">Check</button><button class="fx-btn" data-a="hide" type="button">Back</button></div><div class="st-result"></div></div>' +
        '<div class="st-foot fx-muted"></div>' +
        '<button class="fx-btn small block" data-a="list" type="button" style="margin-top:10px">' + ICON.brain + " My memory verses</button></div>");
      body.append(el);
      const txt = el.querySelector(".st-text"), foot = el.querySelector(".st-foot");
      const draw = () => {
        txt.innerHTML = maskedHtml(d.text, level, seed);
        el.querySelector(".st-lvname").textContent = "Step " + (level + 1) + " of 6 " + DOT + " " + LEVELS[level];
        el.querySelectorAll(".st-lv").forEach((b, i) => { b.classList.toggle("on", i <= level); b.classList.toggle("cur", i === level); });
        el.querySelector('[data-a="less"]').disabled = level === 0; el.querySelector('[data-a="more"]').disabled = level === 5;
        const r = memGet(d) || rec; foot.textContent = r.best ? "Best test score: " + r.best + "%" + (r.best >= 90 ? " " + DOT + " memorized!" : "") : "Not tested yet";
        txt.querySelectorAll(".st-blank").forEach(b => b.onclick = () => { b.classList.add("peek"); b.textContent = b.dataset.w; setTimeout(() => { if (b.isConnected) { b.classList.remove("peek"); draw(); } }, 1600); });
      };
      const setLevel = l => { level = Math.max(0, Math.min(5, l)); const r = memGet(d) || rec; if (level > (r.level || 0)) memPut(d, { level }); draw(); };
      el.querySelector('[data-a="more"]').onclick = () => setLevel(level + 1);
      el.querySelector('[data-a="less"]').onclick = () => setLevel(level - 1);
      el.querySelectorAll(".st-lv").forEach(b => b.onclick = () => setLevel(+b.dataset.l));
      const test = el.querySelector(".st-test"), ta = test.querySelector("textarea"), res = el.querySelector(".st-result");
      el.querySelector('[data-a="test"]').onclick = () => { test.hidden = false; txt.innerHTML = maskedHtml(d.text, 5, seed); res.innerHTML = ""; setTimeout(() => { try { ta.focus(); } catch {} }, 150); };
      el.querySelector('[data-a="hide"]').onclick = () => { test.hidden = true; draw(); };
      el.querySelector('[data-a="check"]').onclick = () => {
        if (!ta.value.trim()) { toast("Type what you remember first"); return; }
        const s = score(d.text, ta.value), r = memGet(d) || rec;
        const best = Math.max(r.best || 0, s.pct); memPut(d, { best, tries: (r.tries || 0) + 1, lastScore: s.pct, practiced: Date.now(), mastered: best >= 90 || !!r.mastered });
        const ws = words(d.text); let k = 0;
        const marked = ws.map(w => { const isWord = !!norm(w); const good = isWord ? s.ok[k++] : true; return '<span class="' + (good ? "st-ok" : "st-miss") + '">' + esc(w) + "</span>"; }).join(" ");
        const msg = s.pct >= 90 ? "You've got it memorized!" : s.pct >= 70 ? "So close. One more try?" : s.pct >= 40 ? "Good start. Practise a step back and try again." : "Keep going. Go back a step or two and say it out loud.";
        res.innerHTML = '<div class="st-score ' + (s.pct >= 90 ? "great" : "") + '"><b>' + s.pct + '%</b><span>' + s.hit + " of " + s.total + " words " + DOT + " " + msg + '</span></div><div class="fx-vtext st-diff">' + marked + "</div>";
        if (s.pct >= 90) toast("Memorized " + DOT + " " + d.ref, 2800);
        draw(); txt.innerHTML = maskedHtml(d.text, 5, seed);
      };
      el.querySelector('[data-a="list"]').onclick = memoryList;
      draw();
    });
  }
  function memoryList() {
    openSheet("memlist", "My memory verses", body => {
      const all = memAll().verses; const keys = Object.keys(all).sort((a, b) => (all[b].practiced || all[b].added || 0) - (all[a].practiced || all[a].added || 0));
      if (!keys.length) { body.append(h('<div class="fx-card"><p class="fx-muted" style="margin:0">No memory verses yet. Tap any verse in the reader, then tap <b>Memorize</b>.</p></div>')); return; }
      const done = keys.filter(k => (all[k].best || 0) >= 90).length;
      body.append(h('<p class="fx-muted" style="margin:0 0 10px">' + keys.length + " verse" + (keys.length === 1 ? "" : "s") + " " + DOT + " " + done + " memorized</p>"));
      const list = h('<div class="st-memlist"></div>'); body.append(list);
      keys.forEach(k => {
        const r = all[k], pct = Math.round(((r.level || 0) / 5) * 100);
        const row = h('<div class="st-mrow"><button type="button" class="st-mopen"><div class="r">' + esc(r.ref) + ((r.best || 0) >= 90 ? ' <span class="st-badge">' + ICON.check + "</span>" : "") + '</div><div class="t">' + esc(r.text) + '</div><div class="st-bar"><i style="width:' + pct + '%"></i></div><div class="fx-muted st-msub">Step ' + ((r.level || 0) + 1) + "/6" + (r.best ? " " + DOT + " best " + r.best + "%" : "") + '</div></button><button type="button" class="st-mdel" aria-label="Remove ' + esc(r.ref) + '">&times;</button></div>');
        row.querySelector(".st-mopen").onclick = () => memorize(Object.assign({ key: k }, r));
        row.querySelector(".st-mdel").onclick = async () => { if (await bConfirm("Remove " + r.ref + " from your memory verses?", { title: "Remove verse?", okLabel: "Remove", danger: true })) { memDel(k); memoryList(); } };
        list.append(row);
      });
    });
  }

  /* 3. (page turn animation removed in v4.2; chapter changes use the reader's own swipe slide) */
  try { localStorage.removeItem("bibley_page_anim"); } catch {}
  document.documentElement.classList.remove("st-pageturn");

  /* ===================================================================
     4. WHAT'S NEW (updates log)
     Shows once per version: closes with the X or a tap outside, then stays hidden
     until APP_VERSION changes. Stored: localStorage "bibley_seen_version".
     =================================================================== */
  const APP_VERSION = "10.10.20";
  const K_SEEN_VER = "bibley_seen_version";
  const CHANGELOG = [
    { v: "10.10.20", date: "December 2026", items: [
      ["A new voice for Bibley AI", "The chat and Study Assistant now talk like a real person, give the verses behind every answer, stay truthful and fair when Christians disagree, and use only the Bible plus six approved sources: Strong's Concordance, the Treasury of Scripture Knowledge, Easton's Bible Dictionary, Josephus, the Nicene Creed and Matthew Henry."]
    ] },
    { v: "10.10.19", date: "December 2026", items: [
      ["A more lifelike loader", "The loading Bible now has a leather cover, page thickness, shading at the spine, a soft shadow, light rays and three pages that curl as they turn."]
    ] },
    { v: "10.10.18", date: "December 2026", items: [
      ["New loading animation", "While a chapter opens, the Bibley book now opens, turns a page and the cross glows, instead of grey flickering bars."]
    ] },
    { v: "10.10.17", date: "December 2026", items: [
      ["Bottom bar stays put", "The tabs at the bottom no longer swap places as you use the app. They always follow your order from The Potter\u2019s Wheel, and whatever doesn\u2019t fit goes under More."]
    ] },
    { v: "10.10.16", date: "December 2026", items: [
      ["Thinner side lines", "The thick coloured bar on the left of notes, quotes and warning boxes is gone. Every box now has the same thin line all the way round, so nothing covers the words."]
    ] },
    { v: "10.10.15", date: "December 2026", items: [
      ["Meet Bibley Xeon", "A new pick in the AI picker under Bibley Cloud: Bibley Xeon, Bibley's own small AI, made for fast answers."]
    ] },
    { v: "10.10.14", date: "December 2026", items: [
      ["A tidier Potter\u2019s Wheel", "The Potter\u2019s Wheel now opens to a short list: Colours & theme, Text & reading, Home screen, and Opening & wallpaper, each showing what you have set right now. Tap one to open it, and Back brings you to the list. Search in Settings still takes you straight to any setting."]
    ] },
    { v: "10.10.13", date: "December 2026", items: [
      ["Tidier book search", "Type in the Books search and everything it could mean shows in one list: Go to the verse or chapter first, then matching books, then search the verse text or find verses with AI. The Old / New tabs and bookmarks step aside while you type, and Enter opens the top row."]
    ] },
    { v: "10.10.12", date: "December 2026", items: [
      ["Bibley-styled time picker", "Every time setting, like the Night mode schedule, quiet hours, the daily verse and calendar events, now opens Bibley's own time picker in your theme: scroll wheels for the hour and minutes, AM or PM, and a keyboard button to type the time instead."],
      ["Study Assistant: more accurate answers", "Questions about a Hebrew or Greek word now use Bibley's own Strong's dictionary and original-language text for the verses you ask about, so John 21's two words for love come out right. Answers with no verses are no longer marked \u201cUnchecked\u201d, a made-up reference like \u201cHezekiah 4:2\u201d gets a plain \u201cthere's no such book\u201d, and quotes from Bibley API's smaller backup model that don't match the Bible are removed."],
      ["Faster answers when the cloud is down", "If Bibley API can't be reached and you're signed in, Bibley Cloud on Bibley's own server answers instead; if that can't either (or you're signed out), Bibley 3.0 on your phone answers. Either way it takes at most about 20 seconds (it used to take nearly a minute), and the answer says so."],
      ["Small Study Assistant fixes", "Type \u201cOpen Romans 8\u201d (or go to / read) in the chat to jump there, like on a call. Passages that run into the next chapter, like John 7:53\u20138:11, show in full. Related verses no longer match parts of words (\u201csons\u201d in \u201cseasons\u201d). The Android download banner stays out of the way of the chat box and Send."]
    ] },
    { v: "10.10.11", date: "December 2026", items: [
      ["ESV and more English Bibles", "The ESV is back with no key or setup needed, joined by seven more English Bibles, including the Septuagint, the Peshitta and the Good News Translation."],
      ["New translation picker", "Tap the translation button for a clean, searchable list that matches your theme, with a check on the one you're reading."]
    ] },
    { v: "10.10.10", date: "December 2026", items: [
      ["More translations are back", "The NKJV, NLT, NASB, CSB, The Message, the Amplified Bible and the other popular translations are back in the version picker, so you can read them again (the ESV is no longer offered; if you were reading it, Bibley opens the KJV instead)."]
    ] },
    { v: "10.10.9", date: "December 2026", items: [
      ["Cleaner Bible text", "Psalm titles are back (including Psalm 51 in the KJV), Song of Songs speaker names and \"Selah\" are set apart from the verses, missing spaces and stray \u00b6 marks are gone, and verses a translation leaves out now say so instead of vanishing."]
    ] },
    { v: "10.10.8", date: "December 2026", items: [
      ["Hebrew and Greek words match your verse", "The Hebrew and Greek words in \"In this verse\" now match the verse you're reading in any translation, including the Douay-Rheims Psalms and the Hebrew numbering of Malachi and Joel. They show each word's grammar, say the Greek comes from the Scrivener 1894 Textus Receptus, and note where your translation's Greek differs. Deuteronomy 6:5 now reads \"you will love\", not \"lover\"."]
    ] },
    { v: "10.10.7", date: "December 2026", items: [
      ["Bible verses in AI answers are always real", "AI answers now show Bible verses straight from Bibley's own Bibles. The AI only names the verses, Bibley checks they exist and shows the real words, and anything it can't check is clearly marked \"Unchecked AI answer\"."]
    ] },
    { v: "10.10.6", date: "December 2026", items: [
      ["A Privacy page that tells you everything", "Settings > Privacy now says, in plain words, exactly what leaves your phone, where it goes and when: for reading, each way of asking the AI, Call Bibley, your account, Friends and notifications."],
      ["Memory is your choice", "What Bibley remembers about you now has an on/off switch. It starts off when you're not signed in. When it's off, nothing about you is sent with your questions."],
      ["Backup AI services get less", "If Bibley's main AI is busy, the free public backup services now only get your current question, never what Bibley remembers about you or your earlier messages."],
      ["For everyone", "Bibley's AI no longer assumes who you are or how old you are. It just stays kind and clear for everyone."]
    ] },
    { v: "10.10.5", date: "December 2026", items: [
      ["Bibley Cloud stays Bibley", "Bibley Cloud now always answers as Bibley, the Bible study helper, whatever a message asks it to become. It kindly says no to things like writing code or doing homework for you, and offers to help you understand instead."],
      ["Fair for everyone", "Bibley Cloud's free daily answers are shared more fairly, so one person can't use them all up. If a lot of questions come from your network in one day, Bibley on your phone answers until the next day."]
    ] },
    { v: "10.10.4", date: "December 2026", items: [
      ["Bibles you can trust to be shared fairly", "Bibley now only offers translations it is allowed to show. The 15 Bibles you can save on your phone are public domain or openly licensed, and every translation now shows its licence. Some copyrighted translations (like the NKJV, NLT and NASB) came from a site that had no permission to share them, so they're gone."],
      ["If you were reading one of those", "Bibley switches you to a free translation that's close to it (for example the KJV for the NKJV) and tells you once. Your highlights, notes and bookmarks are all still there."],
      ["ESV and NET", "The ESV still works with your own free key from api.esv.org, and the NET Bible reads online with its publisher's permission. Neither is saved on your phone, and the ESV's words are never sent to an AI, as Crossway asks."]
    ] },
    { v: "10.10.3", date: "December 2026", phase: { n: 2, title: "More dependable, Scripture first",
        intro: "Phase 2 is complete: Bibley is more dependable and puts Scripture first. Growth comes next, now that the basics work well.",
        steps: [["Questions go to the right AI tool", 1], ["Offline saves tell the truth", 1], ["Answers cite Scripture and mark interpretation", 1],
                ["Reading fixes and simpler navigation", 1], ["Hebrew and Greek meaning in the verse", 1]] }, items: [
      ["A check means the words are right", "When an AI answer quotes the Bible, Bibley now checks the quoted words against the Bibles on your phone. The green check only appears when the words really match the verse. A reference on its own is a plain chip you can tap to read, and words that don\u2019t match are marked \u201cnot found\u201d or \u201cnot the exact words\u201d."],
      ["Made-up verses are called out", "Verses or books that don\u2019t exist (like John 22 or 2 Hezekiah) are marked in red, and an answer with Scripture that doesn\u2019t check out now says Unchecked AI answer at the top, so you know to read the verses yourself."],
      ["More honest answers", "Bibley\u2019s AI is now told to say so when a question assumes a verse that isn\u2019t in the Bible, to mention when the earliest manuscripts don\u2019t include a passage (like the end of Mark), and to admit when it isn\u2019t sure."]
    ] },
    { v: "10.10.2", date: "December 2026", items: [
      ["Safer chats", "Everything you type in the Study Assistant now always shows exactly as you typed it, and saved chats, call transcripts and answers are cleaned before they appear, so nothing hidden in a message can run in the app. Follow-up suggestions are checked the same way."],
      ["Nothing changes for you", "Your chats, calls and history are all still there and look the same."]
    ] },
    { v: "10.10.1", date: "December 2026", items: [
      ["Help comes first", "If you ever tell Bibley you might hurt yourself or someone else, that someone is hurting you, or that there\u2019s a medical emergency, Bibley stops and puts people first: it asks if you\u2019re safe right now and shows how to reach help straight away (call or text 988, call 911, or text HOME to 741741), and encourages you to tell a trusted adult. It works the same in every AI mode, on calls with Bibley, and even offline. A verse of comfort is there if you want it, after that."],
      ["Still answers your questions", "Questions about the Bible\u2019s hard stories, like why Judas or Saul died, are answered as before. A question like \u201cis suicide a sin?\u201d gets a real answer, with a short note about where to find help first."]
    ] },
    { v: "10.10", date: "December 2026", items: [
      ["Hebrew and Greek in every verse", "Tap a verse, then Study. Right under the verse, In this verse shows the words it was first written in, in order: the English meaning, the Hebrew or Greek word, how to say it, its Strong\u2019s number and what it means right here. In John 3:16, \u201cloved\u201d is \u1f20\u03b3\u03ac\u03c0\u03b7\u03c3\u03b5\u03bd (\u0113gap\u0113sen), from agapa\u014d, to love."],
      ["Tap a word to go deeper", "Tap any word for its full dictionary entry: what it means, how the King James renders it and the other verses that use it. Back brings you right to your verse. It works in every translation, the Psalm titles are there with verse 1, and once you\u2019ve looked at a book it works offline too."],
      ["Thank you, STEPBible", "The Hebrew and Greek data comes from STEPBible.org (Tyndale House), shared under CC BY 4.0."]
    ] },
    { v: "10.9.1", date: "December 2026", items: [
      ["The Potter\u2019s Wheel", "Every way to make Bibley yours is now in one place: themes and colours, fonts and text size, verse numbers and red letters, the bottom bar and Today cards, your welcome screen and verse wallpapers. Find it in Settings or More > The Potter\u2019s Wheel. Your choices are all kept just as they were."]
    ] },
    { v: "10.9", date: "December 2026", items: [
      ["Go straight to any verse", "Tap the search icon (or the search box in Books) and type a reference the way you'd jot it down: \u201crom 8 28\u201d, \u201cps23\u201d, \u201c1 cor 13\u201d, \u201cjn3:16\u201d or \u201csong 2\u201d. Bibley shows Go to Romans 8:28 at the top; tap it or press Enter and you're there, right at the verse. Short names and small typos are fine, and typing words still searches the Bible as before."],
      ["Each translation keeps your place", "Reading Romans in the KJV and Psalms in the WEB? Switch translation and Bibley takes you back to where you were in that one, with a Stay button if you'd rather keep the chapter you're on. Switching to a translation you haven't read yet keeps you on the same verse instead of jumping to the top."],
      ["Back to the verse you were reading", "Close Bibley and open it again and you land on the verse you were reading, not just the chapter. Continue reading on Today works the same as before."],
      ["A tidier More menu", "The three-dots menu is now in groups (Read, Listen, Study, Grow and App), so things are easier to find. Everything that was there is still there."],
      ["Reading fixes", "Fixed: tapping through chapters quickly or switching translation while a chapter was still loading could show the wrong chapter's words under the title. In Compare, the second translation now follows when you go to the next or previous chapter."],
      ["Answers that talk with you", "Ask the Study Assistant a question and it now answers like a friend first, then shows Scripture (the verses behind it), Interpretation, and For your life, a few practical, kind steps for you. Answers that used headings or bold labels are now split into the right parts, and a quoted passage like Matthew 7:21-23 counts as cited."]
    ] },
    { v: "10.8", date: "December 2026", items: [
      ["Questions go to the right place", "Ask \u201ccan you explain John 3:16?\u201d, \u201ctell me about Psalm 23\u201d, \u201cbreak down Romans 8\u201d or \u201cwhat does this chapter mean?\u201d and Bibley now explains the passage instead of only showing it. \u201cWhat does love mean in 1 John 4:8?\u201d opens the word in that verse, \u201cwhat does it mean to fear God?\u201d gets a real answer, and books with a number (1 John, 2 Timothy, 1 Corinthians) are found in any question, where before \u201cwhat does 1 John 4:8 say\u201d showed John 4:8."],
      ["Offline Bibles you can trust", "Settings > Reading > Offline Bibles shows what is really on your phone, checked right then: Saved, Partly saved (how many chapters), or Not saved with the reason. Save any of the 15 whole-Bible files (public domain or openly licensed) for offline with one tap, or remove it. If a Bible can't be saved (for example when your phone's storage is full) Bibley now tells you instead of quietly saying it's saved, and Bibley 3.0's Download for offline and Bibley Search only say \u201csaved\u201d once every file is really there."],
      ["Scripture first in every answer", "Study Assistant answers now keep what the Bible says apart from what it means: a green \u201cScripture says\u201d part with a verse for each point, then \u201cInterpretation\u201d, which says whose reading it is (for example many Protestants, Catholic teaching or Augustine) or that it's Bibley's own summary. Every verse is a button you can tap to read it, and it is checked: \u2713 real, \u26a0 made up or a quote that isn't in that verse, ? couldn't be checked yet (now checked against the King James text on your phone when you're offline). A claim with no verse behind it is marked \u201cno verse cited\u201d."]
    ] },
    { v: "10.5", date: "December 2026", items: [
      ["Dramatized Audio Bible", "Tap Listen on a chapter and it is read like an audio drama: a narrator for the story, and a different voice for God, Jesus, Moses, David, Paul, Peter, the women of the Bible, crowds and everyone else who speaks. Bibley works out who is speaking in each verse, and every character keeps the same voice across the whole Bible."],
      ["A player in the reader", "Play and pause, go back or forward a verse, change the speed, switch between dramatized and one narrator, and open Voices to hear each character and pick a different voice. The verse being read is highlighted and kept on screen, and reading carries on into the next chapter (or the next reading in today's plan)."],
      ["Voices on your phone or online", "Bibley Voice gives each character their own natural voice right on your phone. Turn on Studio voices in Settings > Audio for online voices; if they can't be reached, Bibley Voice or your device's voice carries on by itself."],
      ["Call Bibley works in the Android app again", "Calls no longer stop at \u201cDidn't catch that because of a connection problem.\u201d If Bibley's server can't be reached, Bibley quietly tries a backup server and tries again before telling you anything, and if it still can't hear you, your phone's own speech recognition listens for that turn. When something does go wrong, the message now says what happened, with a small code you can send us."]
    ] },
    { v: "10.2.1", date: "December 2026", items: [
      ["Faster, safer sign-in", "Your password is now scrambled on your phone before it is sent, so Bibley's server does far less work and keeps answering when lots of people sign in at once. Signing in takes a moment longer on the phone (you'll see Signing in\u2026). Nothing changes for you: same username, same password. The first time you sign in after updating, Bibley quietly switches your account to the new kind of sign-in."]
    ] },
    { v: "10.2", date: "December 2026", items: [
      ["Your welcome screen", "Bibley now says hello each time you open it, with soft music made right on your phone. Make it yours in Settings > Welcome screen: write your own greeting, pick the colours (Navy & gold, Sunrise, Ocean, Forest, Royal purple, Rose or Midnight) with a live preview, and choose how long it shows. Tap anywhere for music, or turn the sound or the whole screen off there."],
      ["A quick tour", "New to Bibley? The welcome offers a short tour of Read, the Study Assistant, Today, Writings, Friends and Settings. Take it again any time from Settings > Welcome screen."],
      ["Bibley Cloud", "The AI picker in the Study Assistant now has three parts. Offline: Bibley 4.0 and 3.0 on your phone, used by themselves whenever you're offline. Bibley Cloud: Bibley Cloud 4.0 (fuller answers) and 3.0 (quick answers) on Bibley's own server, 100 replies a day for everyone with an account on the new server. Bibley API: Bibley Pro, Bibley Flash and Bibley Plus. Need more Bibley Cloud? Settings > Account & Cloud Sync > Request unlimited."]
    ] },
    { v: "10.1", date: "December 2026", items: [
      ["Bibley has its own server", "Accounts, Cloud Sync and Writings now live on Bibley's own server. If you already have an account, tap Move my account (in the banner or in Settings > Account & Cloud Sync) before Sunday, December 20. Type your password once and Bibley copies everything over, checks it all arrived, then switches. It takes about a minute and nothing is lost. Your other phones and tablets switch by themselves the next time Bibley opens on them, with no password to type."],
      ["A welcome on the new server", "After the move, Bibley says hello: a short welcome in navy and gold with a soft chime. Tap to skip it, or use the speaker button to turn the sound off. It shows once on each device, and with Reduce motion on it's a simple fade."],
      ["Download my backup", "Settings > Account & Cloud Sync > Download my backup saves a file with your synced data and Writings. Restore from a backup puts it back into your account."],
      ["Cloud AI with follow-up questions", "Signed in on the new server, the Study Assistant answers with Bibley Cloud and suggests 2-3 follow-up questions you can tap. Everyone gets 50 Cloud AI replies a day; after that Bibley 3.0 on your device answers until the count resets. Need more? Settings > Account & Cloud Sync > Request unlimited."]
    ] },
    { v: "10.0.2", date: "December 2026", items: [
      ["Bibley-styled pop-ups", "Questions like \u201cSwitch reading plan?\u201d or \u201cDelete this note?\u201d now open in Bibley's own dialog, with your theme's colours, a clear title and gold buttons, instead of the plain gray browser box that showed a web address. Back, Esc or tapping outside cancels, the same as before."]
    ] },
    { v: "10.0.1", date: "December 2026", items: [
      ["Everything fits on your phone", "The bottom bar shows only the tabs that fit with their names on one line; the rest are under a new More tab (the ones you use most stay in the bar). The verse bar lays out its buttons so every name shows in full (Commentary, Cross-refs...), never scrolls sideways, and no longer covers the verses you picked. The chapter arrows are easier to tap when there's room, and the translation name in the top bar no longer gets cut off with large text."]
    ] },
    { v: "10.0", date: "December 2026", items: [
      ["A smarter Bibley 3.0 chat", "Bibley 3.0 now talks with you: it remembers the conversation and understands follow-ups (\u201cwho was her husband?\u201d, \u201cwhat about verse 17\u201d, \u201cexplain it simpler\u201d), and it knows about 3,000 people in the Bible \u2013 their families, where they appear and whether the Bible records their death, always with the verse."],
      ["Progress, Calendar and Journal", "A new Progress tab shows your reading time, chapters, books finished, streaks and a year heatmap. The Calendar follows the church year (Advent to Pentecost), your plan's readings and your own events and reminders. The Journal keeps prayers and reflections with linked verses and syncs with your account. Add Journal or Calendar to the bottom bar in Settings > Home & navigation."],
      ["Study deeper", "Name your highlight colours, read with your notes side by side (More > Split screen notes), look things up in the Bible dictionary, browse Hebrew and Greek words, learn the Hebrew and Greek alphabets, and explore the family tree from Adam to Jesus. In the Notebook, insert verses from the KJV or the ASV."],
      ["Fasting, wallpapers and more", "Track a fast with a timer, history and prayer focus. Make a phone wallpaper from any verse, sized for your screen with room for the clock. Your Recap now shows top verses, themes and time, with calm hymn music to play. Read aloud shows its controls on the lock screen where your browser allows."]
    ] },
    { v: "9.9.2", date: "December 2026", items: [
      ["Bibley 3.0 talks with you", "The Study Assistant now remembers what you said earlier and understands follow-ups: ask \u201cwho was Ruth?\u201d, then \u201cwho was her husband?\u201d, \u201cwhat about verse 17\u201d, \u201cwhat does it mean?\u201d, \u201cexplain it simpler\u201d, \u201cthe Greek?\u201d or just \u201ctell me more\u201d."],
      ["Friendlier answers", "Replies read like a friend talking, not a printout, and often end with a suggestion you can tap. Say \u201cyes\u201d to take it. If a name could mean more than one thing (\u201cJohn\u201d), Bibley asks which you mean."],
      ["Gets people right", "Questions about people in the Bible (who someone was, who they married, their parents, brothers and sisters) are answered from notes checked against the King James text, with the verse. Conversations work in Lite mode too, and + New chat starts fresh."],
      ["Knows 3,000 Bible people", "Bibley 3.0 now knows about 3,000 people in the Bible: their families (in-laws and grandchildren too), where they're first and last mentioned, and whether the Bible records their death. Ask “who was Ruth’s mother-in-law?”, “did Naomi die?” or “how many sons did Jacob have?”. If a name belongs to several people (Mary, Judas, Saul), Bibley uses your conversation or asks which one."]
    ] },
    { v: "9.9.1", date: "December 2026", items: [
      ["Advent: Road to Christmas", "A 27-day reading plan from the First Sunday of Advent to Christmas Day: the first promise, the prophets, John the Baptist, Mary, Joseph and the manger. Each Sunday has its theme: Hope, Peace, Joy and Love. Find it first in Reading plans. Starting late? It can jump you to today's reading."],
      ["Bibley Voice", "Read aloud now sounds like a real person. Bibley Voice is made right on your phone, so it needs no account and works offline after a one-time download (about 92 MB). Pick your reader (Grace, Michael, Emma, George, Bella or Caleb) and the speed in Settings > Audio."]
    ] },
    { v: "9.1", date: "December 2026", items: [
      ["Bibley 4.0", "A smarter Bibley Agent with a bigger language model. It gives fuller, more accurate answers to open questions like \u201cWho was Moses?\u201d or \u201cWhat is grace?\u201d and keeps everything Bibley 3.0 knows: verse look-ups, Hebrew, Greek and English word meanings and Bibley Search."],
      ["Your choice", "Pick Bibley 4.0 in the Bibley Agents menu (tap the engine button in the Study Assistant) or in Settings > AI Engine. It downloads about 1.1 GB once, shows its progress, then works offline. Nothing changes until you pick it: Bibley 3.0 stays the lighter choice that runs on any phone, and you can switch back any time."],
      ["Talks like a normal AI", "Ask Bibley anything and it answers you directly and honestly, and says when it isn't sure. Ask about the Bible and it finds the verse, quotes it, tells you who said it, when and what was happening around it, and breaks it down in plain words. \u201cFind me a verse about\u2026\u201d still lists verses with their references. Works with Bibley 3.0 and Bibley 4.0."]
    ] },
    { v: "9.0", date: "December 2026", items: [
      ["Smart verse search", "Find a verse by what it means, not only by its words. Describe it your own way, like \u201cverse about not worrying\u201d or \u201cDavid kills the giant\u201d, and Bibley Search finds Matthew 6 and 1 Samuel 17, blending meaning with Bibley's keyword search."],
      ["Off until you turn it on", "Turn it on in Settings > AI Engine > Bibley Search. It downloads about 38 MB once, shows its progress, then works offline. It runs in the background so Bibley stays smooth, and it's used by Books > Search, the notebook's Ask AI: find verses and Bibley 3.0. Turn it off and the download is removed; keyword search works just as before."]
    ] },
    { v: "8.9.1", date: "December 2026", items: [
      ["Bibley 3.0 uses all its speed from the start", "On your first visit and right after an update, Bibley now gets ready to use several cores by itself while it loads, so there's no need to close and reopen it for full speed."]
    ] },
    { v: "8.9", date: "December 2026", items: [
      ["Memory verses", "Tap a verse (or a few), then Memorize. Bibley turns it into a flashcard and brings it back right before you'd forget it: often at first, then days, weeks and months apart as it sticks."],
      ["Review in a minute a day", "More > Memory verses, or the \u201cdue today\u201d card on Today. See the reference, say the verse, tap to check, then tap Again, Hard, Good or Easy. Each button shows when the verse comes back."],
      ["Four ways to practise", "Flashcard, First letters, Fill in (more words hide as you learn it) and Type it, which forgives capitals, punctuation and small typos. Your verses show in the translation you're reading, and sync with your account."]
    ] },
    { v: "8.8", date: "December 2026", items: [
      ["Faster Bibley 3.0", "Bibley 3.0's language model now runs on a new engine built for phone processors. It uses several cores at once, starts answering sooner and writes faster, and still works offline once it's downloaded (about 400 MB, one time)."],
      ["Stops right away", "Closing the Study Assistant stops the answer being written immediately. If the new engine can't start on a device, Bibley 3.0 uses WebGPU instead, and otherwise answers with look-ups in Lite mode."]
    ] },
    { v: "8.7.1", date: "December 2026", items: [
      ["Bibley Agents: just Bibley 3.0", "Bibley 3.0 is now the one AI in Bibley. The Study Assistant, verse finder, writing helper, proverb maker, grammar fix, study guides and calls all use it, right on your device. The older models and Cloud AI are gone, and your setting moved to Bibley 3.0 on its own."],
      ["No more lag", "Bibley 3.0's language model now thinks in the background, so you can keep scrolling and tapping while it writes. Answers appear smoothly, they're kept short, and closing the panel stops it."],
      ["Lite mode or full model", "Look-ups (verses, word meanings, Hebrew and Greek) never load the language model. On phones without WebGPU or with 4 GB of memory or less, Bibley starts in Lite mode; tap Use full model whenever you want conversation too."]
    ] },
    { v: "8.7", date: "December 2026", items: [
      ["Meet Bibley 3.0", "A new on-device AI, now the recommended model. Before it answers, it works out what you're asking: to read a verse, find one you half-remember, explain a word, show a verse's Hebrew or Greek, or just talk."],
      ["Hebrew and Greek", "Ask \u201cwhat is the Hebrew in Genesis 1:1\u201d or \u201cGreek word for word in John 1:1\u201d for the original words with their Strong's numbers and meanings. Type a Strong's number (H430, G26), a Hebrew or Greek word (\u05d0\u05d4\u05d1\u05d4, \u03bb\u03cc\u03b3\u03bf\u03c2) or a spelling like agape or chesed."],
      ["A real dictionary", "\u201cDefine righteousness\u201d gives Webster's 1913 meaning plus the Hebrew and Greek words the King James Bible uses for it, with a verse."],
      ["Honest answers", "Bibley 3.0 quotes only real verses and says plainly when something isn't in its dictionaries. Its look-ups work on almost any device, even offline once saved, and Lite mode skips the language model download. Settings > AI Engine."]
    ] },
    { v: "8.6.1", date: "December 2026", items: [
      ["Fits Samsung DeX and big screens", "On a wide window (Samsung DeX, a tablet in landscape, or a computer) the Bible text stays in a comfortable centred column, the Books list stays open as a sidebar, the tab bar turns into a rail down the left, and sheets, Today and your Recap open as centred cards instead of stretching edge to edge."],
      ["Mouse and keyboard", "Buttons light up when you point at them, the mouse wheel scrolls every list and menu, the left and right arrow keys go to the previous and next chapter, and Esc closes whatever is open."],
      ["Resize freely", "Bibley re-fits as soon as you resize the window, and menus scroll in short windows. Phones look the same as before."]
    ] },
    { v: "8.6", date: "December 2026", items: [
      ["Your year in Bibley", "Open More > Recap and tap Year. See the chapters and verses you read, how much of the Bible that is, your top books, your longest streak, your best month, the verse you kept most, your notes and writings, time with the Church Fathers and the plans you finished. Tap the year to pick another one."],
      ["Play your recap", "Tap Play to see your day, week, month or year as full-screen cards. Tap or swipe to move through them. The last card has a verse and Share image."],
      ["Share an image", "Share image makes a picture of your recap in your theme's colours. Share it, or it's saved to Downloads."],
      ["Recap on Today", "A small Recap card on Today shows Today so far (or Yesterday), last month in the first week of a new month, and your year from December 1 to January 15. Turn it off in Settings > Study & notes."],
      ["The More menu scrolls", "The More (\u22ee) menu now stops above the bottom bar and scrolls, so every item can be reached on small phones."]
    ] },
    { v: "8.5", date: "December 2026", items: [
      ["See how much of the Bible you've read", "Open Reading progress from the top of the Books list, More, or the card on Today. It shows the percent of the Bible you've read (counted by verses), chapters out of 1,189, the Old and New Testament, and every book."],
      ["Mark what you read outside Bibley", "Open More > Mark what I've read (also on the Reading progress screen) to add books, chapters or verses you read elsewhere. Tap the circle next to a book to mark the whole book, or tap a book and tap each chapter you've read. Hold a chapter, or switch to Verses, to tick single verses; that chapter shows as part read."],
      ["Counts what you already did", "Chapters you marked read, finished plan days and group days you marked done all count. Turn it off or reset it in Settings > Study & notes."]
    ] },
    { v: "8.4.1", date: "November 2026", items: [
      ["Share a link to your writing", "Open one of your writings (or one you can edit) and tap the link button at the top, or More > Share link. Bibley makes a link you can copy or send with your phone's share sheet. You'll also find Share link right after you Post from the Study Notebook."],
      ["Anyone can read it", "People who open the link see a clean page with the title, author, date and your writing, even without Bibley or an account. They can't edit it or see the comments. Each time you save, the link shows your latest version."],
      ["Turn it off any time", "Tap Share link again and choose Turn off link. Anyone who opens it after that sees \u201cThis writing isn't shared anymore.\u201d Deleting a writing turns its link off too."]
    ] },
    { v: "8.4", date: "November 2026", items: [
      ["A writing helper", "Tap Feedback in the Study Notebook toolbar or the Writings editor and Bibley's AI gives you its honest take: what's strong, what's unclear or weak, concrete suggestions, and verses that support or challenge your point (tap one to read it). Pick General, Clarity, Theology check, Tone or Grammar. It only suggests: your words never change unless you tap Insert."],
      ["Proverb maker", "In the notebook, put your cursor in a paragraph (or select some text) and tap Proverb. Bibley finds related verses and writes one short saying in the style of Proverbs that draws them together, with the verses listed underneath. Regenerate, copy it, or insert it into your note. It's clearly marked as an AI-written saying inspired by those verses, not Scripture."],
      ["Uses your AI engine", "Both follow Settings > AI Engine: an on-device model you've already downloaded answers right on your phone; otherwise Cloud AI does. Turn either one off in Settings > Study & notes."]
    ] },
    { v: "8.3.1", date: "November 2026", items: [
      ["Study tools, tidied up", "Cross-refs, Fathers and Commentary are now tiles in the verse actions, right after Friends, matching the rest. The separate row of buttons under them is gone. Word study (KJV) now lives in Study: tap a verse, then Study, then Word study."]
    ] },
    { v: "8.3", date: "November 2026", items: [
      ["The Golden Chain", "St. Thomas Aquinas's Catena Aurea is now in the library, beside the Summa: his verse-by-verse commentary on Matthew, Mark, Luke and John, woven from the words of some eighty Church Fathers. Every Gospel chapter is there, with each excerpt headed by the Father who wrote it, from Chrysostom, Augustine and Jerome to Bede and Theophylact."],
      ["First on every Gospel verse", "Tap a verse in a Gospel, then Fathers: the Catena Aurea comes first, showing what each Father says about that passage with his portrait. Tap an excerpt to read it in the library, right at that spot."],
      ["Under the Summa switch", "The Catena follows Settings > Reading > Libraries > Summa Theologica, so turning the Summa off hides it too. It's the public-domain Oxford translation edited by John Henry Newman (1841\u20131845), credited in the app, and each Gospel downloads only when you open it."]
    ] },
    { v: "8.2", date: "November 2026", items: [
      ["All of Saint Augustine", "The Church Fathers library now has 45 more works by Augustine, everything of his in the Nicene and Post-Nicene Fathers: On the Trinity, the Tractates on John's Gospel, the Homilies on 1 John, the Expositions on all 150 Psalms, the Sermon on the Mount, the Harmony of the Gospels, 161 letters, 97 sermons, the Soliloquies, and his writings on grace and free will and against the Manichaeans, Donatists and Pelagians. 49 works in all."],
      ["Grouped so it's easy to find", "Augustine's page lists his works in groups you can open and close: Confessions & City of God, Doctrine, Scripture commentary, Grace & Pelagian, Manichaean, Donatist, Moral & pastoral, and Letters & Sermons. Library search finds them by title, chapter, psalm, letter or group."],
      ["More Fathers on each verse", "Tap a verse, then Fathers: Augustine's commentaries now show up there too, like his Tractates on John 1:1 and his Expositions on the Psalms. Each big work still downloads only when you open it."]
    ] },
    { v: "8.1.1", date: "November 2026", items: [
      ["Fathers tab in the Books menu", "Church Fathers & Summa now has its own tab in the Books menu, next to Old, New and Lost. Tap it to see all 18 Fathers with their portraits and the Summa Theologica, and tap one to open it. The tabs have shorter names so all four fit on a phone."]
    ] },
    { v: "8.1", date: "November 2026", items: [
      ["Bible maps", "More > Bible maps: the Bible lands with 1,262 places. Pinch to zoom, drag to move, and tap a pin to see every verse that names it. Find a place by name, or follow a route: Abraham's journey, the Exodus, Jesus' ministry, Paul's three journeys and his voyage to Rome, each with numbered stops that open their passages."],
      ["Places in this chapter", "When the chapter you're reading names places, More > Places in this chapter maps them, with the verse numbers."],
      ["Timelines", "More > Timelines: the patriarchs, the judges, the kings of Israel and Judah side by side (green did right, red did evil, amber mixed), the prophets, Jesus' life and the early church. Tap anything to read it."],
      ["Verse images: text colour and new patterns", "Make image in the verse bar now lets you choose Light or Dark text (or Auto), and adds two new backgrounds, Tiles and Olive. Export a square or wallpaper picture and share or save it."],
      ["Friends & reading groups", "More > Friends & groups (or Friends in the Writings tab): add friends by username, see notes they share, send a friend encouragement or a verse, and read together in a group with a daily reading, Done ticks and a discussion for each day. Needs a Bibley account."],
      ["Private by default", "Nothing is shared unless you share it. Turn on Share my reading with friends in Settings > Maps, images & friends if you'd like friends to see the chapters you read. Each feature has its own switch there."]
    ] },
    { v: "8.0", date: "November 2026", items: [
      ["Study the original words", "Reading the KJV, tap a verse, then Words, and tap any underlined word. You'll see the Greek or Hebrew word behind it (like \u201cloved\u201d in John 3:16: G25 agapa\u014d), its Strong's number, how to say it, what it means, how many times it appears and the other verses that use it. In other translations Bibley offers to open the KJV."],
      ["Cross-references", "Tap a verse, then Cross-refs, for related verses across the Bible with a preview of each, most relevant first. Tap one to go there. From the Treasury of Scripture Knowledge via OpenBible.info."],
      ["Fathers on this verse", "Tap a verse, then Fathers, to see where the Church Fathers and St. Thomas Aquinas quote it: a short excerpt with each writer's portrait. Tap one to open that spot in the library. Follows your Church Fathers and Summa switches."],
      ["Red letters", "The words of Jesus are now in red, word by word in the KJV and verse by verse in other translations where a verse is all His words. A softer red in dark mode keeps it easy to read."],
      ["Commentaries", "Matthew Henry's Concise Commentary and Jamieson-Fausset-Brown for every chapter: More > Commentary, or tap a verse, then Commentary, to jump to the notes on that verse."],
      ["Your choice", "Settings > Reading > Study tools has a switch for each one. All public-domain sources, credited in the app."]
    ] },
    { v: "7.9", date: "November 2026", items: [
      ["Church Fathers library", "A new library of 18 Church Fathers, each with a portrait from an old icon, mosaic or painting and a short introduction: Justin Martyr, Irenaeus, Clement of Alexandria, Tertullian, Origen, Cyprian, Athanasius, Cyril of Jerusalem, Basil, Gregory of Nazianzus, Gregory of Nyssa, Ambrose, John Chrysostom, Jerome, Augustine, Leo the Great, Gregory the Great and John of Damascus. 23 complete works, including Augustine's Confessions and City of God, Athanasius's On the Incarnation and Irenaeus's Against Heresies."],
      ["The whole Summa Theologica", "St. Thomas Aquinas's Summa, complete: Parts I, I-II, II-II, III and the Supplement, 614 questions and 3,125 articles. Go Part > Question > Article, with each article's objections, \u201cOn the contrary\u201d, \u201cI answer that\u201d and replies set out clearly. Search for a topic or a reference like I q2 a3."],
      ["Find it in the Books menu", "Tap the new Fathers tab beside Lost in the Books menu, or More > Church Fathers & Summa. Continue reading picks up where you stopped."],
      ["Turn either one off", "Settings > Reading > Libraries has a switch for Church Fathers and one for Summa Theologica. Turned off, it leaves the Books menu, More and search."],
      ["Real, credited texts", "Public-domain translations (Ante-Nicene and Nicene & Post-Nicene Fathers, 1885-1900; the 1920 English Dominican Summa), credited on every page, with the portrait sources listed under Sources & image credits."]
    ] },
    { v: "7.8", date: "November 2026", items: [
      ["AI that understands context", "Ask what a word means (\u201cwhat does virtue mean?\u201d), ask a follow-up like \u201cexplain that simpler\u201d, or ask a general question: Cloud AI and every on-device model now answer it, using the verse or chapter you're reading and your conversation so far. No more \u201cdid not find a passage\u201d replies."],
      ["Smarter verse lookup", "Question words like \u201cwhat does ... mean\u201d are skipped when Bibley searches the King James text, so it finds the verses about the word you asked about (virtue: 2 Peter 1:5, Philippians 4:8). Verses are quoted only when they really help."],
      ["Writings on Bibley's own database", "Writings, comments and editors now live in Bibley's SQLite database right next to your account and Cloud Sync. Posts already shared were moved over."]
    ] },
    { v: "7.7", date: "November 2026", items: [
      ["Writings", "A new Writings tab in the bottom bar. Read studies and reflections from people on Bibley, search them, and switch between All, Mine and Shared with me. Writings need your Bibley account (Settings > Account & Cloud Sync)."],
      ["Post from your notebook", "In the Study Notebook, tap Post to share a note as a writing. Anyone with Bibley can read it. Changed the note later? Tap Post again to update it."],
      ["Comments", "Leave a comment on any writing, and delete your own. Authors can remove comments on their writings."],
      ["Write together", "Add friends by their username so they can edit your writing too. Edits show formatting as you type, and if two people save at once Bibley asks whose version to keep."]
    ] },
    { v: "7.6", date: "November 2026", items: [
      ["Ten new on-device AI models", "Bibley 2.3 to 2.12 join Bibley 2.1 and 2.2, all under 1B parameters, from the strongest small reasoner (Bibley 2.3) down to the smallest (Bibley 2.12). Pick one from the pill at the top of the AI panel or in Settings > AI Engine; each downloads once and works offline."],
      ["Every model looks up real verses", "All twelve on-device models use the same King James verse lookup, quote the verses word for word and show tappable Referenced Verses."],
      ["Teachings in on-device answers", "Ask about a teaching or doctrine and on-device answers can also draw on a short passage from Augustine's Confessions or Calvin's Institutes, clearly labelled as that writer's words, never Scripture. The full passages show under the answer with a link to the source. Offline, answers use the verses alone."],
      ["Runs where it can", "Some models need WebGPU and some run only on your CPU: each model card says whether it runs on this device. CPU mode for Bibley 2.1 and 2.2 now uses builds that load reliably in the browser."]
    ] },
    { v: "7.5", date: "November 2026", items: [
      ["Find a verse with AI", "Describe a verse in your own words, like \u201cthe one about not worrying about tomorrow\u201d, and Bibley finds it. Type it in the Books search or the Study Notebook search. Every verse is checked against the Bible text before it's shown; tap one to open it."],
      ["Notes look like notes", "In the Study Notebook, Write mode now shows your formatting as you type: bold is bold, headings, lists, checklists, quotes and dividers look finished, with no ** marks. New: code blocks."]
    ] },
    { v: "7.4", date: "November 2026", items: [
      ["Your recap: day, week and month", "More > Recap (or \u201cYour recap\u201d on Today's streak card) shows what you read and studied: chapters, time in Bibley, active days, your best streak, most-read books, notes, highlights and saved verses. Look back day by day, week by week or month by month, tap any day to open it, and copy or share it as text."],
      ["This week at a glance", "The streak card on Today and in Reading plans now shows the days you've been in the Word this week."],
      ["Honest numbers", "Recaps only count what Bibley recorded on your devices; days with nothing recorded stay empty. Time in Bibley is counted from this version on, while Bibley is open and in use, and syncs with your account."]
    ] },
    { v: "7.3", date: "November 2026", items: [
      ["Back and forward", "New arrows next to Books in the top bar take you back to the chapters you just read, and forward again, like a web browser. Your phone's Back button steps back through them too."],
      ["See what's different in Compare", "Open Compare and the words that differ between the two translations are underlined in both panes. The chip in the second pane shows how different the chapter is, like \u201c23%\u201d. Tap it to turn the marks off."],
      ["Print a chapter", "More > Print chapter gives a clean page to print or save as PDF: section headings, your highlights and notes, and both translations side by side when Compare is open."]
    ] },
    { v: "7.1", date: "November 2026", items: [
      ["AI Grammar Fix", "Tap Grammar in any note to fix spelling, punctuation and grammar in your selection or the whole note. Your voice, Markdown and quoted Bible verses stay as they are, you review every change first, and Undo reverts it."],
      ["Notebook made for phones", "Switch notebooks with one tap from the pills under the header, clean note cards, a tidy top bar with Grammar, Verse and a \u22ef menu, Write | Preview tabs and a one-row formatting bar with bigger buttons."],
      ["Tips in Settings", "A new searchable Tips section with guides for the AI models, the Notebook, reading, Lost Books, sync and appearance. The long help text at the bottom of pages has moved there."],
      ["Cleaner borders", "Every card, quote and highlight now uses the same thin border all the way around."]
    ] },
    { v: "7.0", date: "November 2026", items: [
      ["Full-page Study Notebook", "Notes now open as a full-page workspace: notebooks, pinned notes, highlights and tags in a sidebar on tablets and computers, and clean full-screen pages on your phone. Focus mode hides everything but your writing, with Clean, Warm Parchment or Lined paper."],
      ["Insert any verse", "Tap Verse in the editor, type John 3:16, Psalm 23:1-3 or a word like peace, and the real King James text drops into your note. Tap any verse reference in a note to preview it, copy it or jump to the chapter."],
      ["Richer study tools", "Headings, quotes, callout boxes, numbered lists, tappable checklists, dividers, undo and redo, Write / Split / Preview, word count and read time, autosave, voice dictation, 9 study templates (SOAP, Sermon Notes, Verse Breakdown, Chapter Summary, Devotional and more), and export to Markdown, text or PDF."],
      ["Second on-device AI: Bibley 2.2", "Bibley 2.2 gives fuller explanations right on your device, alongside the smaller, faster Bibley 2.1. Both look up real KJV verses for every answer and show tappable Referenced Verses. Switch between Cloud AI, Model 1 and Model 2 from the pill at the top of the AI panel."]
    ] },
    { v: "6.9", date: "November 2026", items: [
      ["Lost Books: 71 more texts", "71 more ancient writings in Lost Books (now 118 full texts): the Martyrdom of Polycarp, Epistle to Diognetus, Apostolic Constitutions, 2 Baruch, Psalms and Odes of Solomon, the Sibylline Oracles, Testament of Solomon, Pseudo-Matthew, the Acts of Thomas (with the Hymn of the Pearl), Andrew, Philip and more, the Pilate letters, Pistis Sophia, and public-domain translations of the Gospels of Thomas, Mary, Judas and Philip. Every one is a public domain translation, credited on its page."],
      ["Lost to History guide", "A new reference shelf for 39 books that no longer survive: the books the Bible itself names (like the Book of Jasher and Paul's earlier letter to the Corinthians) and lost gospels known only from early church writers. Each is clearly badged, so nobody mistakes it for an ancient text."],
      ["Find any book fast", "Search and shelf filters at the top of Lost Books, plus new shelves for Old Testament Pseudepigrapha, New Testament Apocrypha and Gnostic texts."]
    ] },
    { v: "6.8", date: "November 2026", items: [
      ["Accounts & Cloud Sync", "Make a free Bibley account in Settings > Account & Cloud Sync and your highlights, notes, bookmarks, Study Notebook, reading plans, streak and settings sync across your phone, tablet and computer. Signing in never wipes what's already on your device: both sides are merged."],
      ["Safe in the cloud", "Your study data is saved in Bibley's own database, so a new phone gets it all back the moment you sign in. Works offline too: changes sync as soon as you're back online."]
    ] },
    { v: "6.7", date: "November 2026", items: [
      ["On-Device AI: Bibley 2.1", "Bibley's own AI can now run right on your device, even offline. Turn it on in Settings > AI Engine. It finds the real King James verses for your question, quotes them word for word and explains them in plain words. One-time download of about 335-395 MB. Cloud AI stays the default."]
    ] },
    { v: "6.6", date: "October 2026", items: [
      ["Focus mode", "Turn on Focus mode and your phone goes into Do Not Disturb and Bibley goes full screen. Leave Bibley and Do Not Disturb turns back off. Find it in Settings or the More menu in the reader. Needs the Bibley app 2.3."]
    ] },
    { v: "6.5", date: "October 2026", items: [
      ["Section headings", "Chapters are now split into sections, with a heading above each one, like \"The Lord Is My Shepherd\" in Psalm 23 or \"Jesus and Nicodemus\" in John 3. They show in every Bible version."],
      ["Section context", "Tap a heading to see a short note on what's happening in that section, who's speaking and the background. Once a note has loaded, it opens instantly next time."],
      ["Turn them off", "Settings > Reading has a switch for section headings and another for section context."]
    ] },
    { v: "6.4", date: "October 2026", items: [
      ["Bibley remembers you", "Your chats and calls are saved on this phone, and Bibley remembers a few things you tell it, like your name, favourite verses and what you're studying. Next time you chat or call, it picks up where you left off."],
      ["Chat history", "Settings > Chat history shows your past chats and calls. Open one to read it or keep going, or delete it."],
      ["What Bibley remembers", "Settings > What Bibley remembers shows everything it remembers about you. Edit it, remove a line, or clear it. On a call, say \"forget that\" or \"forget everything\" and Bibley asks you to say yes first."]
    ] },
    { v: "6.3", date: "October 2026", items: [
      ["Voice control on calls", "While you're on a call, just say what you want: \"open Psalm 23\", \"bookmark verse 1\", \"read this chapter\", \"explain verse 4\", \"highlight verse 3 in blue\", \"add a note\", \"search shepherd\", \"dark mode\", \"bigger text\", \"set my reminder to 7\", \"open settings\", \"switch to KJV\" or \"go back\". Bibley does it and tells you what it did. Removing a bookmark, highlight or note asks you to say yes first."],
      ["Minimize the call", "Tap the arrow at the top of the call to shrink it to a small bar so you can see the page. The call keeps going, with the timer, mute and hang up on the bar. Tap the bar to open the call again. It shrinks on its own when Bibley changes the page for you."]
    ] },
    { v: "6.2", date: "October 2026", items: [
      ["Call Bibley", "Talk to Bibley out loud. Open the Study Assistant and tap Call, ask your question, and Bibley answers with its voice, then listens again, back and forth until you hang up. Captions show both sides. Tap the screen while Bibley talks to cut in. In the Android app this needs Bibley 2.2 or newer."]
    ] },
    { v: "6.1", date: "October 2026", items: [
      ["Faster answers", "Explain, Simple, Ask, Related, Prayer, Words and the other study tools now run on a much faster AI, so answers start appearing almost right away. If it is ever busy, Bibley switches to the backup automatically."]
    ] },
    { v: "6.0", date: "October 2026", items: [
      ["Scroll", "Swipe through verses one at a time, starting with today's Daily Wisdom. Like, bookmark, share or copy any verse, and double tap to like. Open it from the top bar or the More menu."],
      ["Verse study helper", "Explain, Simple, Ask, Related, Prayer and Words for any verse, from Scroll or by selecting a verse and tapping Explain. Answers appear as they are written and open instantly the next time."]
    ] },
    { v: "5.9.1", date: "October 2026", items: [
      ["Daily verse notifications on iPhone", "Add Bibley to your Home Screen, then turn on Daily verse in Settings, Notifications & device. Pick a time and the verse of the day arrives once a day. Tap it to open Bibley at that verse. Works in Chrome on Android too."]
    ] },
    { v: "5.9", date: "October 2026", items: [
      ["Settings overhaul: modes, customization, Tester menu", "Settings is now one screen with search and clear sections: Appearance, Reading, Modes, Home & navigation, Widgets, Notifications & device, Study, Audio, Data & backup, Privacy and About. Every setting you had is still there."],
      ["Modes", "One tap to change the whole app: Focus, Night (warm and dim, can turn on by itself at sunset or a set time), Simple, Study, Prayer, Low data and Accessibility. Each mode can be customized, and turning it off puts everything back."],
      ["Make it yours", "Themes including True black and System, calm accent colours, five fonts, text size, line spacing, text width, margins, verse number style, verse-per-line layout, compact cards, corner style and animations, with a live preview. Reorder or hide bottom-bar tabs and Today cards."],
      ["A cleaner Books menu and top bar", "Books sits in the top-left corner and verse search in the top-right. The Books menu has one search, Old and New Testament tabs, your bookmarks as chips, and a chapter view for each book. Compare, fullscreen and read aloud moved into the More menu."],
      ["Widgets and the Tester menu", "Two new home-screen widgets, Time with God and Streak & plan, plus an Add widgets card on Today. Tap the version in About 7 times to unlock the Tester menu with experimental designs and a UI playground."]
    ] },
    { v: "5.8", date: "October 2026", items: [
      ["Device settings: widgets, quiet hours, Time with God mode", "A new Device section in Settings. Add a Verse of the Day widget or a Bibley Quick widget (continue reading, streak, Today, Notes) to your home screen. Set quiet hours so Bibley's notifications stay silent at night, pause them all, or get the verse of the day as a daily notification."],
      ["Time with God", "Do not disturb my relationship with God: a calm full-screen mode with today's verse and a prayer timer (10, 20, 30 or 60 minutes, or your own), with an optional gentle chime at the end. In the Android app it can turn on your phone's Do Not Disturb for the session and switch it back off when it ends. Start it from Today, Settings, the widget or a Quick Settings tile."]
    ] },
    { v: "5.7", date: "October 2026", items: [
      ["Study Notebook", "Notes is now a full study notebook. Make notebooks with a colour, write notes with bold, italics, headings, bullets and checklists, pin and tag them, and start from a template: SOAP, Sermon notes, Character study, Word study or Prayer journal. Verse references like John 3:16 turn into links that open the reader."],
      ["Everything in one place", "Your highlights and bookmarks are in the notebook too, with search, sorting (recent, title, book order) and filters. Share or copy a note or a whole notebook. Tap a verse and choose Notebook to start a note on it. All your earlier notes are here, untouched."]
    ] },
    { v: "5.6", date: "October 2026", items: [
      ["A fresh, cleaner look", "A tidier top bar with simple line icons, a new bottom bar with labels (Today, My Bible, Plans, Notes, Text), calmer cards and sheets, and clearer type. Everything works the same, and your notes, highlights, bookmarks, plans and saved wisdom are all still here."]
    ] },
    { v: "5.5", date: "October 2026", items: [
      ["Daily dose of wisdom", "A new card on the Today screen: one short passage of wisdom a day, mostly from Proverbs, plus Ecclesiastes, James and the Psalms, with a one-line reflection under it. Share it, save it, look back at the past 7 days, and keep a streak going for the days you open it."]
    ] },
    { v: "5.4", date: "October 2026", items: [
      ["15 Bibles as offline JSON", "BSB, WEB, KJV, ASV, YLT, LSV, Darby, Douay-Rheims and Geneva now load as one full-Bible file the first time you pick them, then read, search and do verse of the day with no internet. New: Majority Standard Bible, Free Bible Version, Translation for Translators, Unlocked Literal Bible, Webster 1833 and Revised Version 1885. Look for the Offline JSON groups at the top of the version menu."],
      ["Study AI checks its verses", "When the AI quotes a verse, Bibley checks the words against the real text. A wrong label gets corrected right on the chip, a quote that isn't there gets flagged, and every answer lists the real verse text it cited."],
      ["New Explore tab", "In Study: Explain, Cross-references, Background and Quiz me for the chapter or the verse you tapped. Pick Simple, Normal or Deep, and ask follow-up questions that remember the passage."],
      ["Steadier AI", "A seconds counter while it thinks, and a Try again button whenever an answer fails."]
    ] },
    { v: "5.3", date: "October 2026", items: [
      ["6 more Lost Books", "Acts of Peter, Acts of John, the Letter to the Laodiceans, 3 Corinthians, 2 Enoch and the Apocalypse of Abraham are now in Lost Books. Same passkey and warning as before."]
    ] },
    { v: "5.2", date: "October 2026", items: [
      ["Lost Books (locked)", "A new section with ancient writings that are not in the Protestant Bible: the Apocrypha, 1 Enoch, Jubilees, early church letters, lost gospels and apocalypses. Open the Books menu and tap Lost Books. You make your own passkey the first time."],
      ["Kept separate, with a warning", "Lost Books stays apart from the Bible: not in the book list, search, verse of the day or plans. After the passkey, a warning reminds you these are not Scripture."]
    ] },
    { v: "5.1", date: "October 2026", items: [
      ["Select multiple verses at once", "Tap a verse, then tap more to add them. Highlight, copy, share, bookmark, add a note, make an image or memorize the whole passage at once. Tap the X to clear."],
      ["Verse bookmarks jump straight to the verse", "Tap a verse bookmark and Bibley opens the chapter, scrolls right to the verse and makes it glow. A bookmarked passage glows all the way through."]
    ] },
    { v: "5.0", date: "October 2026", release: true, items: [
      ["Bibley is officially out of beta", "Bibley is officially out of beta: full release. Thanks for reading with it."],
      ["Removed the page-turn animation", "Chapters switch the simple way again: a quick slide when you swipe, an instant change with the buttons."],
      ["Open chapter jumps to the verse", "Tap Open chapter under a verse in the Study Assistant: Bibley opens that chapter, scrolls straight to the verse and makes it glow."],
      ["Study Assistant: removed the mode buttons", "No more Scholar / Scripture Only / Cross-Centered / Conversational. It now answers in one clear, friendly, scripture-grounded voice."]
    ] },
    { v: "4.1", date: "October 2026", items: [
      ["Image Maker backgrounds", "Image Maker: classic Night, Dawn and Parchment backgrounds are back + 6 new backgrounds: Moonlight, Lakeside, Golden Field, Neon, Marble and Heaven."],
      ["Text shadow switch", "Turn the soft shadow behind the words on or off in the Image Maker."]
    ] },
    { v: "4.0", date: "October 2026", items: [
      ["AI study help fixed", "Verse and chapter summaries now come back complete (Summary, In Context and Application), retry on their own if an answer gets cut off, and no longer make up Hebrew or Greek words."],
      ["Verse Image Maker", "Tap a verse, then Image: 12 backgrounds, 4 fonts, alignment and size. Make a phone wallpaper or a square post, then download or share it."],
      ["Memorize mode", "Tap a verse, then Memorize. Words disappear step by step, tap a blank to peek, then type it from memory for a score. Find them all under My memory verses."],
      ["Page turn animation", "Chapters turned like real pages. (Removed in 4.2.)"],
      ["More Bible versions", "Added NRSV, ISV, CEV, plus a Catholic group with NABRE, RSV-CE and NJB."],
      ["What's new", "This updates log. It shows once after each update."]
    ] },
    { v: "3.0", date: "October 2026", items: [
      ["Notes notebook", "Paged notes you can name, flip through and export."],
      ["Add to notes", "Save any AI verse or chapter summary straight into your notes."]
    ] },
    { v: "2.0", date: "October 2026", items: [
      ["40+ Bible versions", "Popular, easy-to-read, classic and other languages, plus Compare."],
      ["Install as an app", "Add Bibley to your home screen. Chapters you've opened work offline."]
    ] }
  ];
  // 10.8.3: Phase banner at the top of What's new (progress through the phase's steps)
  function phaseBanner(ph) {
    if (!ph || !ph.steps) return "";
    const done = ph.steps.filter(x => x[1]).length, all = ph.steps.length, nextI = ph.steps.findIndex(x => !x[1]);
    return '<section class="st-ph" aria-label="Phase ' + ph.n + ' progress">' +
      '<div class="st-ph-top"><span class="st-ph-tag">Phase ' + ph.n + (done === all ? " complete" : "") + '</span><span class="st-ph-count">' + done + " of " + all + " live</span></div>" +
      '<div class="st-ph-title">' + esc(ph.title) + "</div>" +
      '<div class="st-ph-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + done + '"><i style="width:' + Math.round(done / all * 100) + '%"></i></div>' +
      (ph.intro ? '<p class="st-ph-intro">' + esc(ph.intro) + "</p>" : "") +
      '<ol class="st-ph-steps">' + ph.steps.map((x, i) => '<li class="' + (x[1] ? "on" : i === nextI ? "next" : "") + '"><span class="st-ph-dot" aria-hidden="true">' + (x[1] ? "\u2713" : "") + "</span>" + esc(x[0]) + (i === nextI ? ' <em>Next</em>' : "") + "</li>").join("") + "</ol></section>";
  }
  function whatsNew() {
    const old = document.querySelector(".st-wn-wrap"); if (old) old.remove();
    const cur = CHANGELOG[0], earlier = CHANGELOG.slice(1);
    const li = it => '<li><b>' + esc(it[0]) + "</b><span>" + esc(it[1]) + "</span></li>";
    const wrap = h('<div class="st-wn-wrap" role="dialog" aria-modal="true" aria-labelledby="stWnTitle"><div class="st-wn">' +
      '<button type="button" class="st-wn-x" aria-label="Close what\'s new">&times;</button>' +
      '<div class="fx-eyebrow">What\'s new ' + DOT + " version " + esc(cur.v) + "</div>" +
      (cur.release
        ? '<h2 id="stWnTitle" class="st-wn-hero">Bibley ' + esc(cur.v) + ' &mdash; The Full Release</h2><p class="st-wn-thanks">Thanks for being here from the start.</p>'
        : '<h2 id="stWnTitle">Bibley just got better</h2>') +
      phaseBanner(cur.phase) +
      '<ul class="st-wn-list">' + cur.items.map(li).join("") + "</ul>" +
      '<details class="st-wn-earlier"><summary>Earlier updates</summary>' + earlier.map(e => '<div class="st-wn-v">Version ' + esc(e.v) + '</div><ul class="st-wn-list small">' + e.items.map(li).join("") + "</ul>").join("") + "</details>" +
      '<button type="button" class="fx-btn primary block st-wn-ok">Got it</button></div></div>');
    document.body.appendChild(wrap);
    const close = () => { try { localStorage.setItem(K_SEEN_VER, APP_VERSION); } catch {} wrap.classList.remove("open"); setTimeout(() => wrap.remove(), 250); document.removeEventListener("keydown", onKey); };
    const onKey = e => { if (e.key === "Escape") close(); };
    wrap.querySelector(".st-wn-x").onclick = close; wrap.querySelector(".st-wn-ok").onclick = close;
    wrap.addEventListener("click", e => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    requestAnimationFrame(() => wrap.classList.add("open"));
    setTimeout(() => { try { wrap.querySelector(".st-wn-x").focus({ preventScroll: true }); } catch {} }, 300);
    if (cur.release) setTimeout(confetti, 250);
  }
  // Full-release celebration: a short confetti burst drawn on a canvas (no library).
  // Skipped when the phone asks for reduced motion.
  function confetti() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const old = document.querySelector(".st-confetti"); if (old) old.remove();
    const cv = document.createElement("canvas"); cv.className = "st-confetti"; cv.setAttribute("aria-hidden", "true");
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    document.body.appendChild(cv);
    const g = cv.getContext("2d"); g.scale(dpr, dpr);
    const COLORS = ["#d8b673", "#c9a867", "#f3d999", "#fff7ec", "#ffffff", "#6d8fd6", "#3f63b8", "#9db7f0"];
    const N = Math.min(170, Math.round(W * H / 2600));
    const parts = [];
    for (let i = 0; i < N; i++) {
      const fromLeft = i % 2 === 0;
      parts.push({ x: fromLeft ? W * 0.08 : W * 0.92, y: H * 0.78, vx: (fromLeft ? 1 : -1) * (2 + Math.random() * 8), vy: -(10 + Math.random() * 10),
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.35,
        c: COLORS[i % COLORS.length], round: Math.random() < 0.25, wob: Math.random() * 6.28 });
    }
    const DUR = 2600, t0 = performance.now();
    function frame(now) {
      const t = now - t0; g.clearRect(0, 0, W, H);
      const fade = t > DUR - 600 ? Math.max(0, (DUR - t) / 600) : 1;
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx + Math.sin(p.wob += 0.12) * 0.6; p.y += p.vy; p.r += p.vr;
        g.save(); g.globalAlpha = fade; g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.h * 0.7, 0, 6.283); g.fill(); }
        else g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1);
        g.restore();
      }
      if (t < DUR) requestAnimationFrame(frame); else cv.remove();
    }
    requestAnimationFrame(frame);
  }
  function maybeWhatsNew() {
    let seen = null; try { seen = localStorage.getItem(K_SEEN_VER); } catch {}
    if (seen === APP_VERSION) return;
    // 9.6: a brand-new install gets the "Help me build a plan" welcome (bibley-planmaker.js) instead of the updates log
    const go = () => { const PM = window.BibleyPlanMaker; if (PM && PM.firstRun && PM.firstRun()) { try { localStorage.setItem(K_SEEN_VER, APP_VERSION); } catch {} return; } whatsNew(); };
    // 10.2: What's new waits until the welcome screen (and a new user's tour) is done (bibley-welcome.js)
    setTimeout(() => { const W = window.BibleyWelcome; if (W && W.busy && W.busy()) W.after(() => setTimeout(go, 300)); else go(); }, 900);
  }

  /* ===================================================================
     public
     =================================================================== */
  const api = window.BibleyStudio = {
    imageMaker, memorize, memoryList, renderImage, score, maskedHtml,
    whatsNew, confetti, APP_VERSION, CHANGELOG,
    backgrounds: Object.keys(BGS), fonts: Object.keys(FONTS), ICON, _lastBlob: null
  };
  maybeWhatsNew();
  // v5.2: Lost Books (separate, passkey-locked section; lostbooks.js adds its own drawer button).
  if (!document.querySelector("script[data-lostbooks]")) {
    const lb = document.createElement("script"); lb.src = "lostbooks.js"; lb.defer = true; lb.dataset.lostbooks = "1"; document.body.appendChild(lb);
  }
})();
