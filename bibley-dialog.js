/* bibley-dialog.js (Bibley 10.0.2): in-app dialogs instead of the browser's native confirm / alert / prompt.
   The native ones show a gray "The page at https://appassets.androidplatform.net says:" box in the Android app,
   which doesn't look like Bibley. These use the app's own sheet colours, fonts and .fx-btn buttons (bibley-dialog.css),
   so they follow all four themes, accents, corner and density settings.

     await bConfirm(msg, { title, okLabel, cancelLabel, danger })  -> true | false
     await bAlert(msg, { title, okLabel })                         -> undefined
     await bPrompt(msg, default, { title, okLabel, cancelLabel, placeholder, type }) -> string | null

   Like the native ones: Cancel, Esc, the Android back button and tapping outside all count as Cancel
   (null for bPrompt). Only one dialog shows at a time; a second call waits for the first to close.
   Focus stays inside the dialog while it is open and goes back where it was afterwards. */
(function () {
  "use strict";
  if (window.bConfirm) return;
  let queue = Promise.resolve();
  let active = null;          // { cancel, popPending }
  let swallowPop = 0;         // popstate events caused by our own history.back()

  // Capture-phase popstate so our own history entries never reach other listeners (the sheet would close).
  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); if (active && active.onPop) active.onPop(); return; }
    if (active && active.pushed) { active.pushed = false; e.stopImmediatePropagation(); active.cancel(); }
  }, true);

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function show(kind, msg, o) {
    o = o || {};
    return new Promise(resolve => {
      const prevFocus = document.activeElement;
      const id = "bdlg" + Date.now().toString(36);
      const wrap = document.createElement("div");
      wrap.className = "bdlg-scrim";
      const title = o.title || (kind === "alert" ? "Bibley" : kind === "prompt" ? "Bibley" : "Are you sure?");
      const okLabel = o.okLabel || "OK";
      const cancelLabel = o.cancelLabel || "Cancel";
      wrap.innerHTML =
        '<div class="bdlg" role="' + (kind === "alert" ? "alertdialog" : "dialog") + '" aria-modal="true" aria-labelledby="' + id + 't" aria-describedby="' + id + 'm">' +
          '<h2 class="bdlg-title" id="' + id + 't">' + esc(title) + '</h2>' +
          (msg ? '<p class="bdlg-msg" id="' + id + 'm">' + esc(msg) + '</p>' : '') +
          (kind === "prompt" ? '<input class="fx-input bdlg-input" type="' + (o.type === "password" ? "password" : "text") + '" autocomplete="' + (o.type === "password" ? "current-password" : "off") + '" aria-labelledby="' + id + 'm"' + (o.placeholder ? ' placeholder="' + esc(o.placeholder) + '"' : '') + '>' : '') +
          '<div class="bdlg-actions">' +
            (kind !== "alert" ? '<button type="button" class="fx-btn bdlg-cancel" data-b="cancel">' + esc(cancelLabel) + '</button>' : '') +
            '<button type="button" class="fx-btn ' + (o.danger ? "danger bdlg-danger" : "primary") + ' bdlg-ok" data-b="ok">' + esc(okLabel) + '</button>' +
          '</div>' +
        '</div>';
      const box = wrap.firstElementChild;
      const input = box.querySelector(".bdlg-input");
      if (input && o.defaultValue != null) input.value = String(o.defaultValue);
      document.body.appendChild(wrap);

      let done = false;
      const st = { pushed: false, onPop: null };
      function finish(val, fromPop) {
        if (done) return; done = true;
        document.removeEventListener("keydown", onKey, true);
        wrap.classList.remove("open"); wrap.classList.add("closing");
        const end = () => {
          wrap.remove();
          active = null;
          try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch {}
          resolve(val);
        };
        if (st.pushed && !fromPop) {
          // drop our history entry first, then resolve, so a dialog opened right after doesn't race the back()
          st.pushed = false; swallowPop++;
          let t = setTimeout(() => { st.onPop = null; end(); }, 400);
          st.onPop = () => { clearTimeout(t); st.onPop = null; end(); };
          try { history.back(); } catch { clearTimeout(t); swallowPop--; end(); }
        } else setTimeout(end, 0);
      }
      const ok = () => finish(kind === "confirm" ? true : kind === "prompt" ? input.value : undefined);
      const cancel = () => finish(kind === "confirm" ? false : kind === "prompt" ? null : undefined);
      st.cancel = () => finish(kind === "confirm" ? false : kind === "prompt" ? null : undefined, true);
      active = st;

      box.querySelector('[data-b="ok"]').onclick = ok;
      const cb = box.querySelector('[data-b="cancel"]'); if (cb) cb.onclick = cancel;
      wrap.addEventListener("click", e => { e.stopPropagation(); if (e.target === wrap) cancel(); });
      // keep taps from reaching the page behind
      ["pointerdown", "touchstart", "mousedown"].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));
      if (input) input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ok(); } });

      function focusables() { return [...box.querySelectorAll("button, input")].filter(el => !el.disabled); }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cancel(); return; }
        if (e.key === "Tab") {
          const f = focusables(); if (!f.length) return;
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
        // keys typed in the dialog still reach it (Enter in the text field); the page behind never sees them (wrap listener below)
        if (!wrap.contains(e.target)) e.stopPropagation();
      }
      document.addEventListener("keydown", onKey, true);
      wrap.addEventListener("keydown", e => e.stopPropagation());
      // focusin trap (screen readers / taps moving focus behind the dialog)
      wrap.addEventListener("focusout", () => setTimeout(() => { if (!done && !box.contains(document.activeElement)) (input || box.querySelector('[data-b="ok"]')).focus(); }, 0));

      try { history.pushState({ bibleyDlg: 1 }, ""); st.pushed = true; } catch {}
      requestAnimationFrame(() => {
        wrap.classList.add("open");
        if (input) { input.focus(); try { input.select(); } catch {} }
        else box.querySelector('[data-b="ok"]').focus({ preventScroll: true });
      });
    });
  }
  function enqueue(kind, msg, o) {
    const p = queue.then(() => show(kind, msg, o));
    queue = p.catch(() => {});
    return p;
  }
  window.bConfirm = (msg, o) => enqueue("confirm", msg, o);
  window.bAlert = (msg, o) => enqueue("alert", msg, o);
  window.bPrompt = (msg, def, o) => enqueue("prompt", msg, Object.assign({}, o || {}, { defaultValue: def == null ? "" : def }));
  window.BibleyDialog = { confirm: window.bConfirm, alert: window.bAlert, prompt: window.bPrompt, isOpen: () => !!active };
})();
