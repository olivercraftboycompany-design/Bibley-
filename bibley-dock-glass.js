/* Bottom-bar optics adapted from @dazecoop/liquid-glass 0.1.3.
 * Copyright (c) 2026 David Cooper, MIT; see vendor/liquid-glass-LICENSE.
 * Uses the real backdrop rather than cloning Bibley's interactive DOM.
 */
(() => {
  "use strict";
  const phone = matchMedia("(max-width: 899px)");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const contrast = matchMedia("(prefers-contrast: more), (forced-colors: active)");
  const NS = "http://www.w3.org/2000/svg";
  // Reference lens; dimensions, radius, bevel and bend scale to the 60px bar.
  const look = { height: 130, radius: 48, refraction: 40, frost: 2,
    chroma: .4, zoom: 1.08, bevel: 35, specular: .35, fresnel: .3, rim: 1 };
  let bar, svg, filter, frame = 0, key = "";
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
  function draw() {
    frame = 0;
    if (!bar || !phone.matches || contrast.matches || reduce.matches) {
      bar?.classList.remove("blg-optics");
      return;
    }
    const w = bar.clientWidth, h = bar.clientHeight;
    if (!w || !h) return;
    const next = w + ":" + h;
    if (key === next) { bar.classList.add("blg-optics"); return; }
    try {
      const ratio = Math.min(h, 64) / look.height;
      const r = Math.min(look.radius * ratio, h / 2), bevel = look.bevel * ratio;
      const bend = look.refraction * ratio;
      // Leave enough range for both the curved rim and the 1.08x central zoom.
      const scale = 2 * (bend + w * (1 - 1 / look.zoom) / 2) + 1;
      const map = document.createElement("canvas"), rim = document.createElement("canvas");
      map.width = rim.width = w; map.height = rim.height = h;
      const ctx = map.getContext("2d"), light = rim.getContext("2d");
      if (!ctx || !light) return;
      const md = ctx.createImageData(w, h), rd = light.createImageData(w, h);
      const sdf = (x, y) => {
        const qx = Math.abs(x) - w / 2 + r, qy = Math.abs(y) - h / 2 + r;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      };
      const angle = -123.5 * Math.PI / 180, lx = Math.cos(angle), ly = Math.sin(angle);
      const half = [lx * Math.sqrt(.75), ly * Math.sqrt(.75), 1.5];
      const len = Math.hypot(...half), [hx, hy, hz] = half.map(n => n / len);
      const arc = .94, drop = 1 - Math.sqrt(1 - arc * arc);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const px = x + .5 - w / 2, py = y + .5 - h / 2, d = sdf(px, py);
        let ox = px * (1 - 1 / look.zoom), oy = py * (1 - 1 / look.zoom);
        let alpha = .06 + (1 - y / h) * .05;
        if (d < 0 && d > -bevel) {
          const nx = sdf(px + .5, py) - sdf(px - .5, py);
          const ny = sdf(px, py + .5) - sdf(px, py - .5);
          const n = Math.hypot(nx, ny) || 1, ux = nx / n, uy = ny / n;
          const amt = 1 + d / bevel, arcAmt = amt * arc;
          const shift = (1 - Math.sqrt(1 - arcAmt * arcAmt)) / drop * bend;
          ox += ux * shift; oy += uy * shift;
          const facing = ux * lx + uy * ly, nz = Math.sqrt(1 - amt * amt);
          const edge = amt ** 3 * (.55 * Math.max(facing, 0) + .22 * Math.max(-facing, 0));
          const hairline = (1 - Math.min(-d / 1.5, 1)) * .35;
          const spec = Math.max(ux * amt * hx + uy * amt * hy + nz * hz, 0) ** 48;
          alpha += (edge + hairline) * look.rim + look.specular * spec * 1.4 + look.fresnel * (1 - nz) ** 3 * .5;
        }
        const i = (y * w + x) * 4;
        md.data[i] = (0.5 - ox / scale) * 255;
        md.data[i + 1] = (0.5 - oy / scale) * 255; md.data[i + 3] = 255;
        rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = 255;
        rd.data[i + 3] = d > 0 ? 0 : Math.min(alpha, 1) * 255;
      }
      ctx.putImageData(md, 0, 0); light.putImageData(rd, 0, 0);
      if (!svg) {
        svg = document.createElementNS(NS, "svg");
        svg.setAttribute("aria-hidden", "true"); svg.classList.add("blg-defs");
        filter = document.createElementNS(NS, "filter");
        filter.id = "bibley-dock-optics";
        filter.setAttribute("x", "0"); filter.setAttribute("y", "0");
        filter.setAttribute("width", "100%"); filter.setAttribute("height", "100%");
        filter.setAttribute("color-interpolation-filters", "sRGB");
        svg.append(filter); document.body.append(svg);
      }
      const displace = (factor, out) => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale * factor}" xChannelSelector="R" yChannelSelector="G" result="${out}"/>`;
      const c = look.chroma * .35;
      filter.innerHTML = `<feImage href="${map.toDataURL()}" result="map" preserveAspectRatio="none"/>` +
        displace(1 + c, "dr") + displace(1, "dg") + displace(1 - c, "db") +
        '<feColorMatrix in="dr" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>' +
        '<feColorMatrix in="dg" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>' +
        '<feColorMatrix in="db" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>' +
        '<feComposite in="r" in2="g" operator="arithmetic" k2="1" k3="1" result="rg"/>' +
        '<feComposite in="rg" in2="b" operator="arithmetic" k2="1" k3="1"/>' +
        `<feGaussianBlur stdDeviation="${look.frost / 2 / look.zoom}"/>`;
      bar.style.setProperty("--blg-rim", `url("${rim.toDataURL()}")`);
      bar.style.setProperty("--blg-radius", r + "px");
      key = next; bar.classList.add("blg-optics");
    } catch { bar.classList.remove("blg-optics"); }
  }
  function attach() {
    const el = document.querySelector('.pane[data-pane="a"] .pager.fx-has-dock');
    if (!el || el === bar) return;
    bar = el;
    new ResizeObserver(schedule).observe(bar);
    schedule();
  }
  // The existing dock is inserted asynchronously. No changes to its buttons/events.
  const observer = new MutationObserver(() => { attach(); if (bar) observer.disconnect(); });
  observer.observe(document.body, { childList: true, subtree: true }); attach();
  [phone, reduce, contrast].forEach(m => m.addEventListener("change", schedule));
})();
