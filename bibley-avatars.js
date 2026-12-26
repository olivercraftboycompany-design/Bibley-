// 2026-12-26 Premade profile pictures. A person's picture is stored as a short preset id ("preset:dove"), never as image data:
// the Worker accepts only ids from this same list (AVATAR_PRESETS in cloudflare/worker.js) and sends `avatar` with every person
// it returns. The pictures are hand-drawn SVG files in avatars/ (tools/avatars-build.py), precached by the service worker.
// Everything that draws a person asks BibleyAvatars: html() gives the picture when the person has one, or "" for the initials.
// learn() reads any Fellowship answer and remembers each username's picture (kept in localStorage so lists draw at once).
(() => {
  "use strict";
  if (window.BibleyAvatars) return;
  const PRESETS = [
    ["dove", "Dove"], ["lamb", "Lamb"], ["lion", "Lion of Judah"], ["fish", "Ichthys"], ["cross", "Cross"], ["crown-of-thorns", "Crown of thorns"],
    ["olive-branch", "Olive branch"], ["ark", "Noah's ark"], ["burning-bush", "Burning bush"], ["scroll", "Open scroll"], ["lamp", "Oil lamp"], ["shepherds-staff", "Shepherd's staff"],
    ["wheat", "Wheat"], ["grapevine", "Grapevine"], ["star", "Star of Bethlehem"], ["anchor", "Anchor"], ["tablets", "Tablets of the Law"], ["harp", "Harp of David"],
    ["loaves-and-fish", "Loaves and fish"], ["mustard-tree", "Mustard seed tree"], ["empty-tomb", "Empty tomb"], ["alpha-omega", "Alpha and Omega"], ["praying-hands", "Praying hands"], ["sunrise", "Sunrise"]
  ].map(([id, name]) => ({ id, name, value: "preset:" + id, src: "avatars/" + id + ".svg" }));
  const BY = new Map(PRESETS.map(p => [p.value, p]));
  const KEY = "bibley_avatars_v1", MAX = 600;
  let map = {};
  try { map = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) { map = {}; }
  let saveT = 0;
  const save = () => { if (saveT) return; saveT = setTimeout(() => { saveT = 0; try { const ks = Object.keys(map); if (ks.length > MAX) ks.slice(0, ks.length - MAX).forEach(k => delete map[k]); localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} }, 400); };
  const norm = v => (typeof v === "string" && BY.has(v)) ? v : "";
  const preset = v => BY.get(norm(v)) || null;
  // the picture a username is known to have ("" = initials); undefined when we have never heard
  const get = username => { const k = String(username || "").replace(/^@/, "").toLowerCase(); return k && Object.prototype.hasOwnProperty.call(map, k) ? map[k] : undefined; };
  function set(username, v) {
    const k = String(username || "").replace(/^@/, "").toLowerCase(); if (!k) return false;
    const n = norm(v); if (map[k] === n) return false;
    delete map[k]; map[k] = n; save(); return true;
  }
  // walks any answer from the Worker: every object with a username and an avatar field teaches us that person's picture
  function learn(j) {
    let changed = false, seen = 0;
    const walk = (o, d) => {
      if (!o || typeof o !== "object" || d > 7 || ++seen > 5000) return;
      if (Array.isArray(o)) { for (const x of o) walk(x, d + 1); return; }
      if (typeof o.username === "string" && Object.prototype.hasOwnProperty.call(o, "avatar")) { if (set(o.username, o.avatar)) changed = true; }
      for (const k in o) { const v = o[k]; if (v && typeof v === "object") walk(v, d + 1); }
    };
    try { walk(j, 0); } catch (e) {}
    if (changed) try { window.dispatchEvent(new CustomEvent("bibley-avatars")); } catch (e) {}
    return changed;
  }
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // the <img> for a value (or for a username we have learned), "" when there is none so the caller keeps its initials
  function img(v, username) {
    const p = preset(v != null && v !== "" ? v : get(username));
    return p ? '<img class="bav-img" src="' + esc(p.src) + '" alt="" draggable="false" decoding="async">' : "";
  }
  window.BibleyAvatars = { PRESETS, preset, norm, get, set, learn, img, url: v => { const p = preset(v); return p ? p.src : ""; } };
})();
