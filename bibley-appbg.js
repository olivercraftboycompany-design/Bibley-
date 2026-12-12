/* bibley-appbg.js - Bibley 10.2 (2026-12-06): app backgrounds, a Tester experiment (window.BibleyAppBg).
   Settings > The Potter's Wheel > Tester (10.9.1; was Settings > Tester > App background) (the Tester menu appears after tapping the version in About 7 times).
   Picks a background drawn behind the whole app: a few built-in gradients and colours, or a photo from this device.
   A photo is scaled down on the phone (longest side 1600 px, JPEG) and kept only on this device in IndexedDB
   ("bibley_appbg", store "img"); it is never uploaded or synced. A see-through layer in the theme's colour (dark themes:
   deep navy, light / sepia: paper) sits over it so text stays readable; its strength is adjustable (40-92%).
   Only while the Tester menu is on: hiding the Tester menu (or "Reset all tester flags") turns the background off.
   Stored (device-only): "bibley_appbg_v1" {id, dim}. Public: window.BibleyAppBg = { PRESETS, get(), set(patch), setPhoto(file),
   removePhoto(), hasPhoto(), apply(), active(), thumb(id) } */
(() => {
  "use strict";
  if (window.BibleyAppBg) return;
  const K = "bibley_appbg_v1", K_FLAGS = "bibley_flags_v1", DB = "bibley_appbg", STORE = "img", MAX = 1600;
  const PRESETS = [
    { id: "none", name: "None", css: "" },
    { id: "dawn", name: "Dawn", css: "linear-gradient(165deg,#f6c28b 0%,#e48a76 34%,#7d5a8c 68%,#2c3561 100%)" },
    { id: "galilee", name: "Galilee", css: "linear-gradient(180deg,#9fd3e0 0%,#4f9db8 40%,#1f5f84 72%,#0e2f4c 100%)" },
    { id: "olive", name: "Olive grove", css: "radial-gradient(120% 80% at 20% 10%,#c8cf8e 0%,#7c8a4a 40%,#3d4a2a 75%,#1d2416 100%)" },
    { id: "desert", name: "Desert night", css: "radial-gradient(90% 60% at 70% 15%,#f1d9a0 0%,#a0603e 25%,#3b2140 60%,#100c1f 100%)" },
    { id: "glass", name: "Stained glass", css: "radial-gradient(40% 35% at 20% 25%,#c0392b 0%,transparent 70%),radial-gradient(40% 35% at 80% 30%,#2e6fb5 0%,transparent 70%),radial-gradient(45% 40% at 35% 80%,#d4a017 0%,transparent 70%),radial-gradient(40% 40% at 80% 80%,#2a8a5a 0%,transparent 70%),#1a1430" },
    { id: "parchment", name: "Parchment", css: "radial-gradient(120% 90% at 50% 0%,#fbf3df 0%,#ecdcb4 55%,#cdb37f 100%)" },
    { id: "slate", name: "Slate", css: "#2b3444" },
    { id: "sage", name: "Sage", css: "#8fa58a" },
    { id: "custom", name: "Your photo", css: "" }
  ];
  const load = () => { try { const v = JSON.parse(localStorage.getItem(K)); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
  function get() { const v = load(); return { id: PRESETS.some(p => p.id === v.id) ? v.id : "none", dim: typeof v.dim === "number" ? Math.max(0.4, Math.min(0.92, v.dim)) : 0.72 }; }
  function set(patch) { const v = Object.assign(get(), patch || {}); try { localStorage.setItem(K, JSON.stringify(v)); } catch {} apply(); return get(); }
  const tester = () => { try { return !!(JSON.parse(localStorage.getItem(K_FLAGS)) || {}).unlocked; } catch { return false; } };
  const active = () => tester() && get().id !== "none";

  /* ---------- the photo (IndexedDB, this device only) ---------- */
  let dbP = null;
  function db() { if (dbP) return dbP; dbP = new Promise((ok, no) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } }); return dbP; }
  async function idb(mode, fn) { const d = await db(); return new Promise((ok, no) => { const tx = d.transaction(STORE, mode), st = tx.objectStore(STORE), r = fn(st); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); }); }
  const getPhoto = () => idb("readonly", st => st.get("custom")).catch(() => null);
  let photoUrl = "", photoInfo = null;
  async function hasPhoto() { const b = await getPhoto(); return !!b; }
  // scale on the device: longest side 1600 px, JPEG 0.85 (a 12 MP phone photo becomes about 200-400 KB)
  async function setPhoto(file) {
    if (!file || !/^image\//.test(file.type || "")) throw new Error("Pick a picture (JPEG, PNG, WebP or HEIC)");
    let bmp; try { bmp = await createImageBitmap(file); } catch { throw new Error("Couldn't open that picture"); }
    const sc = Math.min(1, MAX / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * sc)), h = Math.max(1, Math.round(bmp.height * sc));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h; cv.getContext("2d").drawImage(bmp, 0, 0, w, h); try { bmp.close(); } catch {}
    const blob = await new Promise(ok => cv.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) throw new Error("Couldn't shrink that picture");
    await idb("readwrite", st => st.put(blob, "custom"));
    photoInfo = { w, h, bytes: blob.size };
    set({ id: "custom" });
    return photoInfo;
  }
  async function removePhoto() { await idb("readwrite", st => st.delete("custom")).catch(() => {}); if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = ""; } if (get().id === "custom") set({ id: "none" }); else apply(); }

  /* ---------- drawing it behind the app ---------- */
  let layer = null, css = null, seq = 0;
  function ensure() {
    if (!css) { css = document.createElement("style"); css.id = "bbgCss"; css.textContent =
      "#bibleyAppBg{position:fixed;inset:0;z-index:-1;pointer-events:none;background:#0a0f1d}#bibleyAppBg i{position:absolute;inset:0;background-size:cover;background-position:center}" +
      "#bibleyAppBg .bbg-scrim{background:rgba(12,17,32,var(--bbg-dim,.72))}html.theme-light #bibleyAppBg .bbg-scrim,html.theme-sepia #bibleyAppBg .bbg-scrim{background:rgba(250,247,240,var(--bbg-dim,.72))}" +
      // let the picture show through the page itself; panels, sheets, bars and cards keep their own colour for contrast
      "html.bbg-on,html.bbg-on body,html.bbg-on .pane,html.bbg-on .pager,html.bbg-on .reader,html.bbg-on .chapter,html.bbg-on main,html.bbg-on .app,html.bbg-on #app,html.bbg-on .panes{background:transparent!important;background-color:transparent!important}";
      document.head.appendChild(css); }
    if (!layer) { layer = document.createElement("div"); layer.id = "bibleyAppBg"; layer.setAttribute("aria-hidden", "true"); layer.innerHTML = '<i class="bbg-img"></i><i class="bbg-scrim"></i>'; document.body.prepend(layer); }
  }
  async function apply() {
    const my = ++seq, de = document.documentElement;
    if (!document.body) return;
    if (!active()) { de.classList.remove("bbg-on"); if (layer) layer.hidden = true; return; }
    const v = get(); let bg = "";
    if (v.id === "custom") { const b = await getPhoto(); if (my !== seq) return; if (!b) { de.classList.remove("bbg-on"); if (layer) layer.hidden = true; return; }
      if (photoUrl) URL.revokeObjectURL(photoUrl); photoUrl = URL.createObjectURL(b); bg = 'url("' + photoUrl + '")'; }
    else bg = (PRESETS.find(p => p.id === v.id) || {}).css || "";
    ensure(); layer.hidden = false; layer.querySelector(".bbg-img").style.background = bg; layer.querySelector(".bbg-img").style.backgroundSize = "cover"; layer.querySelector(".bbg-img").style.backgroundPosition = "center";
    layer.style.setProperty("--bbg-dim", String(v.dim)); de.classList.add("bbg-on"); de.dataset.appbg = v.id;
  }
  const thumb = id => { const p = PRESETS.find(x => x.id === id); return p ? p.css : ""; };
  window.addEventListener("storage", e => { if (e.key === K || e.key === K_FLAGS) apply(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply); else apply();
  window.BibleyAppBg = { PRESETS, get, set, setPhoto, removePhoto, hasPhoto, apply, active, thumb, photoUrl: () => photoUrl, photoInfo: () => photoInfo };
})();
