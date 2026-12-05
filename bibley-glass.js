/* bibley-glass.js - Bibley 9.8 "Liquid glass look" (ported from the Tempo player's lens.js / glass.js).
   - A soft scenic backdrop drawn by Bibley itself (sky, light, clouds, rolling hills; stars at night), matched to the theme
     (Dark, True black, Night mode, Light, Sepia). It sits behind the app chrome; the Bible text sits on a near-solid "paper" card.
   - One full-screen WebGL canvas (z-index -1, behind the app) draws that backdrop and, inside the rounded rect of each glass
     control (top bar, bottom bar, compare toolbars, the docked Books sidebar on wide screens; cap 8), refracts it like a lens:
     rim bending, slight magnification, red/blue split, frost, a theme tint, a thin top-left rim highlight and a soft shadow.
     Rects are re-read only while something changes (resize, bars appearing, a press); otherwise nothing is drawn, so reading
     and scrolling cost nothing.
   - Sheets, dialogs, menus and side panels float over content, so they use CSS frosted glass (bibley-glass.css), never the lens.
   - No WebGL (or a lost context): the same backdrop is shown as a CSS image and the bars use CSS glass (html.lg-css).
   - Settings > Appearance > Glass: "Liquid glass" (on by default) and "Reduce transparency". Stored in bibley_settings_v2 as
     glass:false / glassSolid:true (so they sync and back up with the other appearance settings). The device's
     prefers-reduced-transparency and Accessibility mode's high contrast also turn on Reduce transparency;
     prefers-reduced-motion / Animations off stop the scene fade and the press squish.
   Classes on <html>: lg-on (glass look), lg-solid (reduce transparency), lg-lens (WebGL lens drawing), lg-css (CSS fallback),
   lg-still (no motion). None start with bs-/mode-/flag-/theme-, so bibley-settings.js never strips them. */
(function () {
  'use strict';
  const H = document.documentElement;
  const K_SET = 'bibley_settings_v2';
  const MAX = 8;
  const setCls = (n, on) => { if (H.classList.contains(n) !== !!on) H.classList.toggle(n, !!on); };
  const mm = (q) => { try { return window.matchMedia ? matchMedia(q) : null; } catch (e) { return null; } };
  const mqMotion = mm('(prefers-reduced-motion: reduce)');
  const mqTransp = mm('(prefers-reduced-transparency: reduce)');

  /* ---------- settings ---------- */
  function readSet() { try { return JSON.parse(localStorage.getItem(K_SET) || '{}') || {}; } catch (e) { return {}; } }
  function prefs() { const s = readSet(); return { on: s.glass !== false, solid: !!s.glassSolid }; }
  function savePrefs(patch) {
    const s = readSet();
    if ('on' in patch) { if (patch.on === false) s.glass = false; else delete s.glass; }
    if ('solid' in patch) { if (patch.solid) s.glassSolid = true; else delete s.glassSolid; }
    try { localStorage.setItem(K_SET, JSON.stringify(s)); } catch (e) { }
  }
  const sysSolid = () => !!(mqTransp && mqTransp.matches) || H.classList.contains('bs-contrast');
  const still = () => !!(mqMotion && mqMotion.matches) || H.classList.contains('bs-motion-off') || H.classList.contains('bs-motion-reduced');

  /* applied right away (this file loads in <head>) so the first paint already has the right layout */
  function applyClasses() {
    const p = prefs();
    setCls('lg-on', p.on);
    setCls('lg-solid', p.on && (p.solid || sysSolid()));
    setCls('lg-still', still());
  }
  applyClasses();

  /* ---------- the scene ---------- */
  const THEMES = {
    dark:  { sky: [['#0b1330', 0], ['#1a2750', .28], ['#3b4c7c', .5], ['#8d7c74', .6], ['#b89470', .64]], glow: 'rgba(236,190,132,.34)', cloud: 'rgba(170,186,230,.13)',
             hills: ['rgba(46,60,92,.92)', 'rgba(31,43,70,.96)', 'rgba(20,28,48,1)'], stars: .55,
             tint: [0.075, 0.105, 0.20], tintA: .40, milk: .07, shadow: .34, edge: 0, rim: .9 },
    black: { sky: [['#000000', 0], ['#04060c', .3], ['#111829', .52], ['#2e2a26', .62], ['#3a3128', .66]], glow: 'rgba(200,160,110,.16)', cloud: 'rgba(120,130,160,.06)',
             hills: ['rgba(14,18,27,.95)', 'rgba(8,11,17,.98)', 'rgba(2,3,5,1)'], stars: .45,
             tint: [0.02, 0.022, 0.03], tintA: .52, milk: .05, shadow: .45, edge: 0, rim: .65 },
    night: { sky: [['#0e0906', 0], ['#22170f', .3], ['#4a3220', .52], ['#8a5c34', .62], ['#a06a3a', .66]], glow: 'rgba(230,150,80,.22)', cloud: 'rgba(200,150,110,.07)',
             hills: ['rgba(48,34,24,.94)', 'rgba(32,22,15,.97)', 'rgba(16,11,7,1)'], stars: .4,
             tint: [0.08, 0.06, 0.04], tintA: .46, milk: .05, shadow: .42, edge: 0, rim: .7 },
    light: { sky: [['#7aa6d6', 0], ['#a9c9ea', .26], ['#dbe8f3', .48], ['#f4e6cb', .6], ['#f7dcb0', .65]], glow: 'rgba(255,238,205,.62)', cloud: 'rgba(255,255,255,.58)',
             hills: ['rgba(170,192,152,.92)', 'rgba(138,166,122,.96)', 'rgba(104,134,96,1)'], stars: 0,
             tint: [0.985, 0.982, 0.972], tintA: .55, milk: .05, shadow: .17, edge: .16, rim: 1 },
    sepia: { sky: [['#b99f74', 0], ['#d8c096', .28], ['#ecd9b2', .48], ['#f2cf98', .6], ['#eebd7e', .65]], glow: 'rgba(255,222,165,.6)', cloud: 'rgba(255,247,228,.45)',
             hills: ['rgba(188,163,114,.92)', 'rgba(162,137,93,.96)', 'rgba(130,107,70,1)'], stars: 0,
             tint: [0.965, 0.93, 0.85], tintA: .54, milk: .04, shadow: .18, edge: .16, rim: .95 }
  };
  function themeKey() {
    if (H.classList.contains('theme-light')) return 'light';
    if (H.classList.contains('theme-sepia')) return 'sepia';
    if (H.classList.contains('mode-night')) return 'night';
    if (H.classList.contains('theme-black')) return 'black';
    return 'dark';
  }
  /* a fixed pseudo-random sequence, so the clouds and stars never jump around between draws */
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function paintScene(key, w, h) {
    const T = THEMES[key] || THEMES.dark;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, h * 0.68);
    T.sky.forEach(([col, at]) => sky.addColorStop(at / 0.68 > 1 ? 1 : at / 0.68, col));
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const R = Math.max(w, h);
    const sun = g.createRadialGradient(w * 0.68, h * 0.6, 0, w * 0.68, h * 0.6, R * 0.62);
    sun.addColorStop(0, T.glow); sun.addColorStop(1, T.glow.replace(/[\d.]+\)$/, '0)'));
    g.fillStyle = sun; g.fillRect(0, 0, w, h);
    const r = rnd(7);
    g.fillStyle = T.cloud;
    for (let i = 0; i < 7; i++) {
      const cx = r() * w, cy = h * (0.12 + r() * 0.34), rw = w * (0.18 + r() * 0.22), rh = rw * (0.16 + r() * 0.1);
      g.beginPath(); g.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(cx + rw * 0.35, cy - rh * 0.4, rw * 0.55, rh * 0.9, 0, 0, Math.PI * 2); g.fill();
    }
    const hill = (y0, ph, amp, col) => {
      g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, y0 + Math.sin(x / w * 3.1 + ph) * h * amp + Math.sin(x / w * 7.3 + ph * 2) * h * 0.011);
      g.lineTo(w, h); g.closePath(); g.fillStyle = col; g.fill();
    };
    hill(h * 0.64, 0.4, 0.035, T.hills[0]); hill(h * 0.74, 2.1, 0.04, T.hills[1]); hill(h * 0.87, 4.0, 0.03, T.hills[2]);
    const out = soften(c, Math.max(2, Math.min(w, h) / 70));
    if (T.stars) {   /* a few small stars, drawn after the blur so they stay points of light */
      const o = out.getContext('2d'), s = rnd(11);
      for (let i = 0; i < 46; i++) {
        const x = s() * w, y = h * (0.12 + s() * 0.3), a = T.stars * (0.25 + s() * 0.75) * (1 - y / (h * 0.5));   /* below the top bar, which would smear them */
        o.fillStyle = 'rgba(255,248,230,' + a.toFixed(3) + ')'; o.beginPath(); o.arc(x, y, 0.4 + s() * 0.5, 0, Math.PI * 2); o.fill();
      }
    }
    return out;
  }
  function soften(src, px) {
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    if ('filter' in g) { g.filter = 'blur(' + px + 'px)'; g.drawImage(src, -px * 2, -px * 2, src.width + px * 4, src.height + px * 4); g.filter = 'none'; }
    else {
      const t = document.createElement('canvas'); t.width = Math.max(8, src.width >> 3); t.height = Math.max(8, src.height >> 3);
      t.getContext('2d').drawImage(src, 0, 0, t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, c.width, c.height);
    }
    return c;
  }
  /* the scene is painted at the window's shape (portrait phone or landscape DeX), small: it is soft anyway */
  function sceneSize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), k = 300 / Math.max(w, h) * 1.6;
    return [Math.max(60, Math.round(w * Math.min(k, 1))), Math.max(60, Math.round(h * Math.min(k, 1)))];
  }

  /* ---------- CSS backdrop (used when the lens is not drawing) ---------- */
  let cssEl = null, cssKey = '';
  function cssScene() {
    if (!document.body) return;
    const want = H.classList.contains('lg-on') && !H.classList.contains('lg-lens');
    if (!want) { if (cssEl) cssEl.style.display = 'none'; return; }
    if (!cssEl) { cssEl = document.createElement('div'); cssEl.id = 'lgScene'; cssEl.setAttribute('aria-hidden', 'true'); document.body.insertBefore(cssEl, document.body.firstChild); }
    cssEl.style.display = '';
    const [w, h] = sceneSize(), key = themeKey() + '|' + (w > h ? 'l' : 'p');
    if (key === cssKey) return;
    cssKey = key;
    try { cssEl.style.backgroundImage = 'url("' + paintScene(themeKey(), w, h).toDataURL('image/png') + '")'; } catch (e) { cssEl.style.backgroundImage = ''; }
  }

  /* ---------- WebGL lens ---------- */
  /* glass controls that sit over the backdrop. k: rim bend, frost: blur px, w: extra tint (more for text-heavy surfaces) */
  const TARGETS = [
    { sel: '#app > header', k: 1.0, frost: 2.4, w: 0 },
    { sel: '#panes > .pane > .pager', k: 1.0, frost: 2.4, w: 0 },
    { sel: '#panes > .pane > .pane-toolbar', k: 0.8, frost: 2.2, w: 0.05 },
    { sel: 'html.bd-dock #drawer', k: 0.7, frost: 3.0, w: 0.22 }
  ];
  const WATCH = '#app > header, #panes > .pane > .pager, #panes > .pane > .pane-toolbar, #drawer';
  const VS = 'attribute vec2 aPos; uniform vec2 uRes; varying vec2 vP;' +
    'void main() { vP = vec2((aPos.x * 0.5 + 0.5) * uRes.x, (0.5 - aPos.y * 0.5) * uRes.y); gl_Position = vec4(aPos, 0.0, 1.0); }';
  const FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uA; uniform sampler2D uB; uniform float uMix;
    uniform vec2 uRes; uniform float uDpr; uniform float uSolid;
    uniform vec3 uTint; uniform float uTintA; uniform float uMilk; uniform float uShadow; uniform float uEdge; uniform float uRim;
    uniform int uN; uniform vec4 uRect[${MAX}]; uniform vec4 uShape[${MAX}];
    varying vec2 vP;
    vec3 bg(vec2 p) {
      vec2 q = clamp(p / uRes, 0.0, 1.0);
      return mix(texture2D(uA, q).rgb, texture2D(uB, q).rgb, uMix);
    }
    float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r; }
    void main() {
      vec2 p = vP;
      vec3 col = bg(p);
      float shadow = 0.0;
      for (int i = 0; i < ${MAX}; i++) {
        if (i >= uN) break;
        vec4 R = uRect[i]; vec4 S = uShape[i];
        vec2 c = R.xy; vec2 h = R.zw; float r = min(S.x, min(h.x, h.y));
        vec2 lp = p - c;
        float d = sdRR(lp, h, r);
        float ds = sdRR(lp - vec2(0.0, 6.0 * uDpr), h, r);
        shadow = max(shadow, (1.0 - smoothstep(-6.0 * uDpr, 18.0 * uDpr, ds)) * step(0.0, d) * uShadow);
        if (d < 0.0) {
          float depth = -d;
          float band = min(min(h.x, h.y) * 0.9, 30.0 * uDpr);
          vec2 n = vec2(sdRR(lp + vec2(1.0, 0.0), h, r) - sdRR(lp - vec2(1.0, 0.0), h, r),
                        sdRR(lp + vec2(0.0, 1.0), h, r) - sdRR(lp - vec2(0.0, 1.0), h, r));
          n = normalize(n + vec2(1e-5));
          float t = clamp(depth / band, 0.0, 1.0);
          float u = 1.0 - t;
          float bend = u * u * (3.0 - 2.0 * u) * u;                     /* rim-heavy, zero in the middle */
          vec2 off = -n * bend * band * 0.6 * S.y * (1.0 - uSolid * 0.6);  /* sample from further inside: a thick lens edge */
          vec2 base = c + lp * 0.93 + off;                                /* slight magnification */
          float fr = S.z;
          vec3 acc = vec3(0.0);
          for (int k = 0; k < 9; k++) {
            float fx = float(k - (k / 3) * 3) - 1.0; float fy = float(k / 3) - 1.0;
            vec2 o = vec2(fx, fy) * fr;
            acc.r += bg(base + off * 0.12 + o).r;                         /* red bends a little more ... */
            acc.g += bg(base + o).g;
            acc.b += bg(base - off * 0.12 + o).b;                         /* ... blue a little less */
          }
          vec3 g = acc / 9.0;
          g = mix(g, uTint, clamp(uTintA + S.w + uSolid * 0.5, 0.0, 0.97));   /* theme tint keeps the labels legible */
          g = mix(g, vec3(1.0), uMilk * (1.0 - uSolid));                     /* milky frost */
          float glow = exp(-depth / (band * 0.55)) * 0.07 * (1.0 - uSolid * 0.5);
          vec2 L = normalize(vec2(-0.6, -0.8));
          float f = dot(n, L);
          float lit = pow(max(f, 0.0), 1.5) * 0.95 + pow(max(-f, 0.0), 2.0) * 0.30 + 0.07;
          float line = exp(-depth / (1.1 * uDpr));                         /* thin bright rim, lit from the top left */
          float edge = exp(-depth / (0.8 * uDpr)) * uEdge * (1.0 - max(f, 0.0));  /* light themes: a faint darker outline */
          float aa = smoothstep(0.0, 1.3 * uDpr, depth);
          vec3 lens = g + vec3(glow) + vec3(line * lit * 0.85 * uRim);
          lens *= 1.0 - edge;
          col = mix(col, lens, aa);
        }
      }
      col *= 1.0 - shadow;
      gl_FragColor = vec4(col, 1.0);
    }`;

  let canvas = null, gl = null, prog = null, U = {}, ok = false, failed = '';
  let texA = null, texB = null, mix = 1, fadeFrom = 0, sceneKeyNow = '', solid = false, active = false, draws = 0;
  let lenses = [], lastSig = '', raf = 0, stable = 0, pumpUntil = 0, dpr = 1, T = THEMES.dark;

  function compile(type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
    return s;
  }
  function upload(tex, src) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function init() {
    if (canvas) return ok;
    canvas = document.createElement('canvas');
    canvas.id = 'lgLens'; canvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(canvas, document.body.firstChild);
    try {
      const opts = { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false };
      gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
      if (!gl) throw new Error('no WebGL');
      prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
      gl.useProgram(prog);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uA', 'uB', 'uMix', 'uRes', 'uDpr', 'uSolid', 'uTint', 'uTintA', 'uMilk', 'uShadow', 'uEdge', 'uRim', 'uN', 'uRect', 'uShape'].forEach(n => { U[n] = gl.getUniformLocation(prog, n); });
      texA = gl.createTexture(); texB = gl.createTexture();
      gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1);
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; failed = 'context lost'; sync(); });
      ok = true;
      resize();
      sceneKeyNow = ''; scene(true);
    } catch (e) {
      ok = false; failed = String(e && e.message || e);
      gl = null; if (canvas) canvas.remove(); canvas = null; canvas = 'failed';
    }
    return ok;
  }
  function resize() {
    if (!ok) return;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);   /* the backdrop is soft; 1.5x keeps the rim crisp and the cost low */
    const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; lastSig = ''; scene(); }
  }
  /* (re)paint the backdrop when the theme or the window's shape changes; cross-fades unless motion is off */
  function scene(force) {
    if (!ok) return;
    const [w, h] = sceneSize(), k = themeKey(), key = k + '|' + (w > h ? 'l' : 'p') + '|' + Math.round(w / h * 10);
    if (!force && key === sceneKeyNow) return;
    const first = !sceneKeyNow;
    sceneKeyNow = key; T = THEMES[k] || THEMES.dark;
    const src = paintScene(k, w, h);
    const t = texA; texA = texB; texB = t;
    upload(texB, src);
    if (first) upload(texA, src);
    if (first || still() || !draws) { mix = 1; fadeFrom = 0; } else { mix = 0; fadeFrom = performance.now(); }
    lastSig = ''; pump(700);
  }

  function measure() {
    const out = [];
    for (const t of TARGETS) {
      for (const e of document.querySelectorAll(t.sel)) {
        if (out.length >= MAX) break;
        if (e.closest('[hidden]')) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) continue;
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) continue;
        const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        out.push({ e, t, x: r.left, y: r.top, w: r.width, h: r.height, r: rad });
      }
    }
    return out;
  }
  function draw() {
    if (!ok) return;
    resize();
    const now = performance.now();
    if (fadeFrom) { mix = Math.min(1, (now - fadeFrom) / 600); if (mix >= 1) fadeFrom = 0; }
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.uniform1f(U.uMix, mix);
    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform1f(U.uSolid, solid ? 1 : 0);
    gl.uniform3fv(U.uTint, T.tint); gl.uniform1f(U.uTintA, T.tintA); gl.uniform1f(U.uMilk, T.milk);
    gl.uniform1f(U.uShadow, T.shadow); gl.uniform1f(U.uEdge, T.edge); gl.uniform1f(U.uRim, T.rim);
    const rect = new Float32Array(MAX * 4), shape = new Float32Array(MAX * 4);
    lenses.forEach((l, i) => {
      rect.set([(l.x + l.w / 2) * dpr, (l.y + l.h / 2) * dpr, l.w / 2 * dpr, l.h / 2 * dpr], i * 4);
      shape.set([l.r * dpr, l.t.k, l.t.frost * dpr, l.t.w], i * 4);
    });
    gl.uniform1i(U.uN, lenses.length);
    gl.uniform4fv(U.uRect, rect); gl.uniform4fv(U.uShape, shape);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    draws++;
  }
  /* one frame: re-read the rects; draw only if something changed (or a fade runs) */
  function frame() {
    raf = 0;
    if (!active || document.hidden) return;
    lenses = measure();
    const sig = [canvas.width, canvas.height, solid, sceneKeyNow].concat(lenses.map(l => [l.x, l.y, l.w, l.h, l.r].map(v => Math.round(v * 2)).join(','))).join('|');
    if (sig !== lastSig || fadeFrom) { lastSig = sig; draw(); stable = 0; } else stable++;
    if (performance.now() < pumpUntil || stable < 6 || fadeFrom) raf = requestAnimationFrame(frame);
  }
  function pump(ms) {
    if (!active) return;
    pumpUntil = Math.max(pumpUntil, performance.now() + (ms || 0));
    stable = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  /* ---------- on / off ---------- */
  let syncing = false;
  function sync() {
    if (syncing) return;
    syncing = true;
    try {
      applyClasses();
      const want = H.classList.contains('lg-on');
      if (want && !canvas && document.body) init();
      active = want && ok;
      solid = H.classList.contains('lg-solid');
      setCls('lg-lens', active);
      setCls('lg-css', want && !active);
      if (canvas && canvas !== 'failed') canvas.style.display = active ? '' : 'none';
      cssScene();
      if (active) { scene(); lastSig = ''; pump(300); }
    } finally { syncing = false; }
  }

  function start() {
    sync();
    /* <html>/<body> class changes: theme, modes, glass settings, compare mode, fullscreen */
    const moH = new MutationObserver(() => { if (!syncing) sync(); });
    moH.observe(H, { attributes: true, attributeFilter: ['class'] });
    const moB = new MutationObserver(() => pump(400));
    moB.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    ['#offlineBar', '#drawer', '.pane[data-pane="b"]', '#app > header'].forEach(sel => { const e = document.querySelector(sel); if (e) moB.observe(e, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => pump(250));
      document.querySelectorAll(WATCH + ', #panes, #body').forEach(e => ro.observe(e));
    }
    addEventListener('resize', () => { pump(400); if (!active) cssScene(); });
    addEventListener('orientationchange', () => pump(600));
    document.addEventListener('fullscreenchange', () => pump(600));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { lastSig = ''; pump(300); } });
    /* only transitions / animations on the glass bars themselves move a lens */
    const near = (ev) => { const t = ev.target; return t && t.closest && t.closest(WATCH) && t.matches && t.matches(WATCH); };
    document.addEventListener('transitionrun', (ev) => { if (near(ev)) pump(600); }, true);
    document.addEventListener('animationstart', (ev) => { if (near(ev)) pump(700); }, true);
    /* a soft jelly squish when a glass bar is pressed (not with reduced motion) */
    document.addEventListener('pointerdown', (ev) => {
      if (!H.classList.contains('lg-on') || still() || !ev.target.closest) return;
      const bar = ev.target.closest('#panes > .pane > .pager, #app > header'); if (!bar || !bar.animate) return;
      bar.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.012, .97)' }, { transform: 'scale(.997, 1.008)' }, { transform: 'scale(1)' }],
        { duration: 420, easing: 'cubic-bezier(.25,.8,.3,1)' });
      pump(520);
    }, { capture: true, passive: true });
    [mqMotion, mqTransp].forEach(q => { if (q && q.addEventListener) q.addEventListener('change', sync); });
    addEventListener('storage', (e) => { if (e.key === K_SET) sync(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.BibleyGlass = {
    max: MAX,
    prefs,
    /* Settings: set({ on }) / set({ solid }) */
    set(patch) { savePrefs(patch || {}); sync(); },
    apply: sync,
    systemSolid: sysSolid,
    refresh: () => pump(300),
    active: () => active,
    state: () => ({
      on: H.classList.contains('lg-on'), solid, lens: active, css: H.classList.contains('lg-css'), webgl: ok, failed, draws, theme: themeKey(), scene: sceneKeyNow,
      canvas: canvas && canvas !== 'failed' ? { w: canvas.width, h: canvas.height, dpr } : null,
      lenses: lenses.map(l => ({ el: l.e.id || l.e.tagName.toLowerCase() + '.' + String(l.e.className).split(' ')[0], x: Math.round(l.x), y: Math.round(l.y), w: Math.round(l.w), h: Math.round(l.h), r: Math.round(l.r) }))
    }),
    /* test hook: the colour the lens canvas draws at a css-pixel point */
    pixel(x, y) {
      if (!ok || !active) return null;
      lenses = measure(); draw();
      const px = new Uint8Array(4);
      gl.readPixels(Math.round(x * dpr), canvas.height - 1 - Math.round(y * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return Array.from(px);
    }
  };
})();
