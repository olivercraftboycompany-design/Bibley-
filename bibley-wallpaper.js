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
