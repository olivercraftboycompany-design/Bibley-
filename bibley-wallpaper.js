/* bibley-wallpaper.js - Bibley 10.0 (2026-12-05): verse wallpapers for the lock screen and home screen (window.BibleyWallpaper).
   More > Verse wallpaper opens Image Maker (bibley-studio.js) on Lock screen, sized for this phone's screen in real pixels,
   with the verses you have selected or else today's verse. Image Maker shows where the clock, status bar, app icons and
   dock go (only in the preview), keeps the words clear of them, and saves or shares the picture. A web app can't change
   the phone's wallpaper itself, so Settings > Tips > Verse wallpapers explains how to set it (Android: Photos / Gallery >
   Set as wallpaper; iPhone: Photos > Share > Use as Wallpaper). A future Android app build that offers
   BibleyDeviceNative.setWallpaper gets a "Set as wallpaper" button. Nothing is stored here. ASCII only. */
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
