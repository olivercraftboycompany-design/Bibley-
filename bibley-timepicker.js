/* bibley-timepicker.js (Bibley 10.10.12): Bibley's own time picker for every <input type="time">.
   In the Android app a time field opened the phone's grey clock dialog (navy CLEAR / CANCEL / SET), which didn't look
   like Bibley. Every time field (in the page now or added later) is made read-only, so the system picker never opens,
   and a tap / Enter / Space opens this sheet instead: the sheet surface and Fraunces type of the translation picker
   (bibley-vpicker.css), two scroll wheels for hours and minutes, AM / PM as the app's .fx-seg, the real .fx-btn buttons.
   The input keeps its "HH:MM" (24-hour) value, so existing code works unchanged: Set writes the value and fires
   `input` + `change` (bubbling), Cancel / Esc / Back / tap outside leave it as it was.
   Clear shows only on fields that may be empty: data-tp-clear on the input, or "optional" in its label.
   12 / 24 hour follows the device locale (override: BibleyTimePicker.use24 = true | false).
   Keyboard: wheels are spinbuttons (arrows +-1, Page Up / Down +-5 minutes or +-3 hours, wrapping), A / P switch AM / PM,
   Enter sets, Esc cancels; the keyboard button swaps the wheels for typed hour / minute fields.
   API: BibleyTimePicker.open(input) -> Promise<boolean>, .pick(value, {title, clear}) -> Promise<"HH:MM" | "" | null>. */
(function () {
  "use strict";
  if (window.BibleyTimePicker) return;
  const SEL = 'input[type="time"]';
  const ITEM = 44;              // wheel row height (px); keep in step with .btp-wheel li in the CSS
  const pad = n => String(n).padStart(2, "0");
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const reduced = () => document.documentElement.classList.contains("bs-motion-off") || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  function localeIs24() {
    try { const o = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions(); if (o.hourCycle) return o.hourCycle === "h23" || o.hourCycle === "h24"; return o.hour12 === false; } catch { return false; }
  }
  const KB = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M6 14h.01M18 14h.01M9 14h6"/></svg>';
  const CLOCK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';

  /* ---------------- enhancing the time fields ---------------- */
  function enhance(inp) {
    if (!inp || inp.dataset.btp) return;
    inp.dataset.btp = "1";
    inp.readOnly = true;                       // no system picker, no on-screen keyboard
    inp.classList.add("btp-field");
    inp.setAttribute("aria-haspopup", "dialog");
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(SEL)) enhance(root);
    if (root.getElementsByTagName("input").length) root.querySelectorAll(SEL).forEach(enhance);
  }
  function start() {
    scan(document.body);
    new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);

  const timeTarget = e => { const t = e.target; return t && t.matches && t.matches(SEL) ? t : null; };
  // a field that slipped past the observer is still caught before the browser acts on it
  ["pointerdown", "mousedown", "touchstart", "focusin"].forEach(t => document.addEventListener(t, e => { const i = timeTarget(e); if (i) enhance(i); }, true));
  document.addEventListener("click", e => {
    const i = timeTarget(e); if (!i) return;
    enhance(i); e.preventDefault();
    if (!i.disabled && !i.dataset.btpNative) open(i);
  }, true);
  document.addEventListener("keydown", e => {
    const i = timeTarget(e); if (!i || i.disabled || i.dataset.btpNative) return;
    if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown" && e.altKey) { e.preventDefault(); enhance(i); open(i); }
  }, true);

  function labelOf(inp) {
    if (inp.dataset.tpTitle) return inp.dataset.tpTitle;
    if (inp.getAttribute("aria-label")) return inp.getAttribute("aria-label");
    const lab = inp.closest("label") || (inp.id && document.querySelector('label[for="' + CSS.escape(inp.id) + '"]'));
    if (lab) { const c = lab.cloneNode(true); c.querySelectorAll("input,select,textarea,button").forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, " ").trim(); if (t) return t; }
    return "Time";
  }

  let active = null;
  async function open(inp) {
    if (active) return false;
    const title = labelOf(inp);
    const clear = inp.hasAttribute("data-tp-clear") || /optional/i.test(title);
    const v = await pick(inp.value, { title: title.replace(/\s*\(optional\)\s*/i, "").trim() || "Time", clear, returnFocus: inp });
    if (v == null || v === inp.value) return false;
    inp.value = v;
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  /* ---------------- history: Back closes the picker only (same idea as bibley-dialog.js) ---------------- */
  let swallowPop = 0;
  window.addEventListener("popstate", e => {
    if (swallowPop > 0) { swallowPop--; e.stopImmediatePropagation(); if (active && active.onPop) active.onPop(); return; }
    if (active && active.pushed) { active.pushed = false; e.stopImmediatePropagation(); active.cancel(true); }
  }, true);

  /* ---------------- the picker ---------------- */
  function pick(value, o) {
    o = o || {};
    if (active) return Promise.resolve(null);
    return new Promise(resolve => {
      const use24 = typeof api.use24 === "boolean" ? api.use24 : localeIs24();
      let h, m;
      const mm = /^(\d{1,2}):(\d{2})/.exec(value || "");
      if (mm) { h = Math.min(23, +mm[1]); m = Math.min(59, +mm[2]); }
      else { const d = new Date(Date.now() + 5 * 60000); h = d.getHours(); m = Math.ceil(d.getMinutes() / 5) * 5; if (m === 60) { m = 0; h = (h + 1) % 24; } }
      const prevFocus = o.returnFocus || document.activeElement;
      const id = "btp" + Date.now().toString(36);
      const hours = use24 ? Array.from({ length: 24 }, (_, i) => i) : [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
      const mins = Array.from({ length: 60 }, (_, i) => i);
      const hourLabel = x => use24 ? pad(x) : String(x);
      const wrap = document.createElement("div");
      wrap.className = "btp-wrap";
      wrap.innerHTML =
        '<div class="btp-scrim"></div>' +
        '<div class="btp-sheet" role="dialog" aria-modal="true" aria-labelledby="' + id + 't">' +
          '<div class="btp-head"><h2 class="btp-title" id="' + id + 't">' + esc(o.title || "Time") + '</h2>' +
            '<button type="button" class="btp-mode" aria-pressed="false" aria-label="Type the time" title="Type the time">' + KB + '</button></div>' +
          '<div class="btp-read" aria-hidden="true"><button type="button" tabindex="-1" class="btp-rh"></button><span class="btp-colon">:</span><button type="button" tabindex="-1" class="btp-rm"></button>' +
            (use24 ? "" : '<span class="btp-rap"></span>') + '</div>' +
          '<div class="btp-body">' +
            '<div class="btp-wheels">' +
              '<div class="btp-band" aria-hidden="true"></div>' +
              '<ul class="btp-wheel" data-w="h" role="spinbutton" tabindex="0" aria-label="Hour">' + hours.map((x, i) => '<li data-i="' + i + '">' + hourLabel(x) + "</li>").join("") + "</ul>" +
              '<span class="btp-wcolon" aria-hidden="true">:</span>' +
              '<ul class="btp-wheel" data-w="m" role="spinbutton" tabindex="0" aria-label="Minutes">' + mins.map(i => '<li data-i="' + i + '">' + pad(i) + "</li>").join("") + "</ul>" +
            "</div>" +
            '<div class="btp-type" hidden>' +
              '<label><span>Hour</span><input class="fx-input" data-k="h" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Hour, ' + (use24 ? "0 to 23" : "1 to 12") + '"></label>' +
              '<span class="btp-tcolon" aria-hidden="true">:</span>' +
              '<label><span>Minutes</span><input class="fx-input" data-k="m" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="Minutes, 0 to 59"></label>' +
            "</div>" +
            (use24 ? "" : '<div class="fx-seg btp-ampm" role="radiogroup" aria-label="AM or PM"><button type="button" role="radio" data-ap="am">AM</button><button type="button" role="radio" data-ap="pm">PM</button></div>') +
          "</div>" +
          '<div class="btp-actions">' +
            (o.clear ? '<button type="button" class="fx-btn btp-clear" data-b="clear">Clear</button>' : "") +
            '<span class="btp-sp"></span><button type="button" class="fx-btn" data-b="cancel">Cancel</button><button type="button" class="fx-btn primary" data-b="ok">Set</button>' +
          "</div>" +
        "</div>";
      const sheet = wrap.querySelector(".btp-sheet");
      const wh = wrap.querySelector('[data-w="h"]'), wm = wrap.querySelector('[data-w="m"]');
      const typeBox = wrap.querySelector(".btp-type"), wheels = wrap.querySelector(".btp-wheels");
      const tH = typeBox.querySelector('[data-k="h"]'), tM = typeBox.querySelector('[data-k="m"]');
      const modeBtn = wrap.querySelector(".btp-mode");
      let typing = false;
      document.body.appendChild(wrap);

      const hIndex = () => use24 ? h : (h % 12);              // index into hours[] (12 is index 0)
      const isPM = () => h >= 12;
      function paint(skipWheels) {
        const hh = use24 ? pad(h) : String(h % 12 || 12);
        wrap.querySelector(".btp-rh").textContent = hh;
        wrap.querySelector(".btp-rm").textContent = pad(m);
        const ap = wrap.querySelector(".btp-rap"); if (ap) ap.textContent = isPM() ? "PM" : "AM";
        wrap.querySelectorAll("[data-ap]").forEach(b => { const on = (b.dataset.ap === "pm") === isPM(); b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
        wh.setAttribute("aria-valuenow", use24 ? h : (h % 12 || 12)); wh.setAttribute("aria-valuetext", hh + (use24 ? "" : isPM() ? " PM" : " AM"));
        wh.setAttribute("aria-valuemin", use24 ? 0 : 1); wh.setAttribute("aria-valuemax", use24 ? 23 : 12);
        wm.setAttribute("aria-valuenow", m); wm.setAttribute("aria-valuetext", pad(m)); wm.setAttribute("aria-valuemin", 0); wm.setAttribute("aria-valuemax", 59);
        mark(wh, hIndex()); mark(wm, m);
        if (!skipWheels) { toIndex(wh, hIndex(), false); toIndex(wm, m, false); }
        if (!typing) { tH.value = hh; tM.value = pad(m); }
      }
      function mark(w, i) { w.querySelectorAll("li.on").forEach(li => li.classList.remove("on")); const li = w.children[i]; if (li) li.classList.add("on"); }
      function toIndex(w, i, smooth) {
        w._prog = true; clearTimeout(w._pt); w._pt = setTimeout(() => { w._prog = false; }, smooth && !reduced() ? 450 : 60);
        try { w.scrollTo({ top: i * ITEM, behavior: smooth && !reduced() ? "smooth" : "auto" }); } catch { w.scrollTop = i * ITEM; }
      }
      function setFromWheel(w, i) {
        if (w === wh) { i = Math.max(0, Math.min(hours.length - 1, i)); h = use24 ? i : (i % 12) + (isPM() ? 12 : 0); }
        else m = Math.max(0, Math.min(59, i));
        paint(true);
      }
      // wheels: live highlight while scrolling, value settles when the scroll stops
      [wh, wm].forEach(w => {
        let raf = 0;
        const settle = () => { if (w._prog) return; setFromWheel(w, Math.round(w.scrollTop / ITEM)); };
        w.addEventListener("scroll", () => {
          if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!w._prog) mark(w, Math.round(w.scrollTop / ITEM)); });
          clearTimeout(w._st); w._st = setTimeout(settle, 110);
        }, { passive: true });
        w.addEventListener("scrollend", settle);
        w.addEventListener("click", e => { const li = e.target.closest("li"); if (!li) return; const i = +li.dataset.i; setFromWheel(w, i); toIndex(w, i, true); });
        w.addEventListener("keydown", e => {
          const n = w === wh ? hours.length : 60, big = w === wh ? 3 : 5;
          let i = w === wh ? hIndex() : m, d = 0;
          if (e.key === "ArrowUp") d = -1; else if (e.key === "ArrowDown") d = 1;
          else if (e.key === "PageUp") d = -big; else if (e.key === "PageDown") d = big;
          else if (e.key === "Home") { d = -i; } else if (e.key === "End") { d = n - 1 - i; }
          else return;
          e.preventDefault(); i = ((i + d) % n + n) % n; setFromWheel(w, i); toIndex(w, i, true);
        });
      });
      function setPM(pm) { if (pm !== isPM()) { h = (h + 12) % 24; paint(true); } }
      wrap.querySelectorAll("[data-ap]").forEach(b => b.onclick = () => setPM(b.dataset.ap === "pm"));
      wrap.querySelector(".btp-rh").onclick = () => (typing ? tH : wh).focus();
      wrap.querySelector(".btp-rm").onclick = () => (typing ? tM : wm).focus();
      const rap = wrap.querySelector(".btp-rap"); if (rap) rap.onclick = () => setPM(!isPM());

      // typed entry
      function readTyped() {
        const a = tH.value.replace(/\D/g, ""), b = tM.value.replace(/\D/g, "");
        let ok = true;
        if (a !== "") { let x = +a; if (use24) { if (x > 23) ok = false; else h = x; } else { if (x < 1 || x > 12) ok = false; else h = (x % 12) + (isPM() ? 12 : 0); } } else ok = false;
        if (b !== "") { const y = +b; if (y > 59) ok = false; else m = y; } else ok = false;
        tH.classList.toggle("bad", a === "" || (use24 ? +a > 23 : (+a < 1 || +a > 12)));
        tM.classList.toggle("bad", b === "" || +b > 59);
        paint(true);
        return ok;
      }
      [tH, tM].forEach(t => {
        t.addEventListener("input", () => { readTyped(); if (t === tH && t.value.length === 2 && !t.classList.contains("bad")) { tM.focus(); tM.select(); } });
        t.addEventListener("focus", () => { try { t.select(); } catch {} });
        t.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); ok(); } });
      });
      function setTyping(on) {
        typing = on; typeBox.hidden = !on; wheels.hidden = on;
        sheet.classList.toggle("typing", on);
        modeBtn.setAttribute("aria-pressed", on ? "true" : "false");
        modeBtn.setAttribute("aria-label", on ? "Use the wheels" : "Type the time"); modeBtn.title = modeBtn.getAttribute("aria-label");
        modeBtn.innerHTML = on ? CLOCK : KB;
        if (on) { tH.value = use24 ? pad(h) : String(h % 12 || 12); tM.value = pad(m); tH.classList.remove("bad"); tM.classList.remove("bad"); tH.focus(); }
        else { paint(); wh.focus({ preventScroll: true }); }
      }
      modeBtn.onclick = () => setTyping(!typing);

      // closing
      let done = false;
      const st = { pushed: false, onPop: null };
      function finish(val, fromPop) {
        if (done) return; done = true;
        document.removeEventListener("keydown", onKey, true);
        wrap.classList.remove("open"); wrap.classList.add("closing");
        const end = () => {
          setTimeout(() => wrap.remove(), reduced() ? 0 : 260);
          active = null;
          try { if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus({ preventScroll: true }); } catch {}
          resolve(val);
        };
        if (st.pushed && !fromPop) {
          st.pushed = false; swallowPop++;
          const t = setTimeout(() => { st.onPop = null; end(); }, 400);
          st.onPop = () => { clearTimeout(t); st.onPop = null; end(); };
          try { history.back(); } catch { clearTimeout(t); swallowPop--; end(); }
        } else setTimeout(end, 0);
      }
      function ok() {
        if (typing && !readTyped()) { (tH.classList.contains("bad") ? tH : tM).focus(); return; }
        finish(pad(h) + ":" + pad(m));
      }
      const cancel = () => finish(null);
      st.cancel = fromPop => finish(null, fromPop);
      active = st;
      wrap.querySelector('[data-b="ok"]').onclick = ok;
      wrap.querySelector('[data-b="cancel"]').onclick = cancel;
      const cb = wrap.querySelector('[data-b="clear"]'); if (cb) cb.onclick = () => finish("");
      wrap.querySelector(".btp-scrim").onclick = cancel;
      ["pointerdown", "touchstart", "mousedown", "click"].forEach(t => wrap.addEventListener(t, e => e.stopPropagation()));

      const focusables = () => [...sheet.querySelectorAll("button, input, [tabindex='0']")].filter(el => !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null);
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); cancel(); return; }
        if (e.key === "Enter" && !e.isComposing && (e.target.classList && e.target.classList.contains("btp-wheel"))) { e.preventDefault(); ok(); return; }
        if (!use24 && !typing && (e.key === "a" || e.key === "A" || e.key === "p" || e.key === "P") && !(e.target && e.target.tagName === "INPUT")) { setPM(/p/i.test(e.key)); e.preventDefault(); }
        if (!use24 && typing && /^[apAP]$/.test(e.key)) { setPM(/p/i.test(e.key)); e.preventDefault(); }
        if (e.key === "Tab") {
          const f = focusables(); if (!f.length) return;
          const i = f.indexOf(document.activeElement);
          if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
        }
      }
      document.addEventListener("keydown", onKey, true);
      wrap.addEventListener("keydown", e => e.stopPropagation());

      try { history.pushState(Object.assign({}, history.state || {}, { bibleyTime: 1 }), ""); st.pushed = true; } catch {}
      paint();
      requestAnimationFrame(() => {
        paint();                                   // layout is ready: put both wheels on the value
        wrap.classList.add("open");
        wh.focus({ preventScroll: true });
      });
    });
  }

  const api = { open, pick, enhance, isOpen: () => !!active, use24: undefined };
  window.BibleyTimePicker = api;
})();
