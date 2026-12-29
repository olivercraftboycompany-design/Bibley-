(function () {
  "use strict";
  var MS = "\uE000", ME = "\uE001", ZW = /[\u200B\uE000\uE001]/g, MARKS = /[\uE000\uE001]/g;
  var CALL = { NOTE: "Note", TIP: "Insight", PRAYER: "Prayer", KEY: "Key truth", WARNING: "Caution", QUESTION: "Question" };
  var RX = {
    fence: /^\s*```/, fenceEnd: /^\s*```\s*$/,
    quote: /^\s*>\s?(.*)$/, callout: /^\[!(\w+)\]\s*(.*)$/,
    cl: /^\s*([-*])\s\[( |x|X)\]\s?(.*)$/, hr: /^\s*(-{3,}|\*{3,}|_{3,})\s*$/,
    ul: /^\s*([-*\u2022])\s+(.*)$/, ol: /^\s*(\d+)([.)])\s+(.*)$/, h: /^(#{1,3})\s+(.*)$/,
    prefix: /^(\s*(?:#{1,3}\s+|>\s?(?:\[!\w+\]\s*)?|[-*]\s\[[ xX]\]\s?|[-*\u2022]\s+|\d+[.)]\s+))/
  };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  var COLORS = { red: '#e66b74', orange: '#cf8b38', green: '#42aa80', blue: '#5b9de4', violet: '#ae80db' };
  // 2026-12-25 highlighter colours: ==text== is yellow, <hl:green>text</hl> the others
  var HL = { yellow: '#f3d35b', green: '#86d7a6', blue: '#93c5fd', pink: '#f6a8cb', orange: '#f8b878', gold: '#e9c46f', purple: '#c9a6f2' };
  // 2026-12-28 the selection popover offers gold, green, blue, pink and purple; yellow (==text==) and orange stay for older notes.
  var own = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  // 2026-12-28 text size + fonts: <size:small|large|huge>text</size> (larger kept for older notes) and <font:key>text</font>.
  // Only these keys render; anything else stays plain text. Fonts load from Google Fonts (display=swap) the first time a note uses one.
  var SIZES = { small: 'Small', large: 'Large', larger: 'Extra large', huge: 'Huge' };
  var FONTS = {
    fraunces: ['Fraunces', "'Fraunces', Georgia, serif", 'Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,400'],
    playfair: ['Playfair Display', "'Playfair Display', Georgia, serif", 'Playfair+Display:ital,wght@0,400;0,700;1,400'],
    cormorant: ['Cormorant Garamond', "'Cormorant Garamond', Garamond, Georgia, serif", 'Cormorant+Garamond:ital,wght@0,400;0,700;1,400'],
    garamond: ['EB Garamond', "'EB Garamond', Garamond, Georgia, serif", 'EB+Garamond:ital,wght@0,400;0,700;1,400'],
    cinzel: ['Cinzel', "'Cinzel', 'Trajan Pro', Georgia, serif", 'Cinzel:wght@400;700'],
    baskerville: ['Libre Baskerville', "'Libre Baskerville', Baskerville, Georgia, serif", 'Libre+Baskerville:ital,wght@0,400;0,700;1,400'],
    lora: ['Lora', "'Lora', Georgia, serif", 'Lora:ital,wght@0,400;0,700;1,400'],
    vibes: ['Great Vibes', "'Great Vibes', 'Snell Roundhand', cursive", 'Great+Vibes'],
    dancing: ['Dancing Script', "'Dancing Script', 'Brush Script MT', cursive", 'Dancing+Script:wght@400;700'],
    caveat: ['Caveat', "'Caveat', 'Bradley Hand', cursive", 'Caveat:wght@400;700'],
    merriweather: ['Merriweather', "'Merriweather', Georgia, serif", 'Merriweather:ital,wght@0,400;0,700;1,400']
  };
  var fontLinks = {};
  function addCss(href) {
    if (typeof document === 'undefined' || fontLinks[href]) return; fontLinks[href] = 1;
    try { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-mde-font', ''); (document.head || document.documentElement).appendChild(l); } catch (_) {}
  }
  function loadFont(k) { if (own(FONTS, k)) addCss('https://fonts.googleapis.com/css2?family=' + FONTS[k][2] + '&display=swap'); }
  // Picker previews fetch only the letters of the font's own name (&text=), so opening the menu stays light.
  // The subset is registered under its own family ("Bibley Preview <name>") so it never stands in for the full
  // font inside a note. Without the FontFace API the full font loads instead.
  var previews = {};
  function previewFont(k) {
    if (!own(FONTS, k) || previews[k] || typeof document === 'undefined') return; previews[k] = 1;
    if (!document.fonts || typeof FontFace === 'undefined' || typeof fetch === 'undefined') { loadFont(k); return; }
    fetch('https://fonts.googleapis.com/css2?family=' + FONTS[k][2].split(':')[0] + '&text=' + encodeURIComponent(FONTS[k][0]) + '&display=swap')
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (css) { var m = /url\((https:\/\/fonts\.gstatic\.com\/[^)\s]+)\)/.exec(css || ''); if (!m) return; var f = new FontFace('Bibley Preview ' + FONTS[k][0], 'url(' + m[1] + ')', { display: 'swap' }); document.fonts.add(f); return f.load(); })
      .catch(function () { previews[k] = 0; });
  }
  // [[note-id|title when linked]] or [[Title]]: a link to another note. The page sets BibleyMdEditor.noteLinks(ref, label)
  // to { id, title, state } (state: ok | trash | locked | missing | gone | unresolved) so the chip shows the current title.
  function noteChip(ref, label) {
    var api = window.BibleyMdEditor, r = null;
    try { r = api && typeof api.noteLinks === 'function' ? api.noteLinks(ref, label) : null; } catch (_) { r = null; }
    r = r || { title: label || ref, state: 'plain' };
    var st = /^[a-z]+$/.test(r.state || '') ? r.state : 'plain';
    var tip = st === 'trash' ? 'In Trash: tap to restore' : st === 'unresolved' ? 'No note with this title yet: tap to create it' : st === 'gone' ? 'This note was deleted' : st === 'missing' ? 'This note isn\u2019t in your notebook' : st === 'locked' ? 'Locked note' : 'Open note';
    return '<span class="mde-nlink is-' + st + '" contenteditable="false" role="link" tabindex="0" data-nlink="' + esc(ref) + '"' + (label === undefined ? '' : ' data-nlabel="' + esc(label) + '"') + ' title="' + esc(tip) + '">' + esc(r.title || label || ref) + '</span>';
  }
  function safeLink(s) {
    try { var u = new URL(s); return /^(https?:|mailto:)$/.test(u.protocol) ? u.href : ''; } catch (_) { return ''; }
  }
  function inl(t, leaf, depth) {
    depth = depth || 0; leaf = leaf || esc;
    var rx = /\*\*([^*\n]+)\*\*|(?<![\w*])\*([^*\n]+)\*(?!\w)|(?<!\w)_([^_\n]+)_(?!\w)|==([^\n]+?)==|~~([^\n]+?)~~|<u>([^\n]+?)<\/u>|<(color|size|hl|font):([a-z]+)>([^\n]+?)<\/\7>|\[([^\]\n]+)\]\(([^\s)]+)\)|\[\[([^\[\]\n|]{1,120})(?:\|([^\[\]\n]{0,200}))?\]\]/g;
    if (depth > 16) return leaf(t);
    var out = '', m, i = 0;
    while ((m = rx.exec(t))) {
      if (m[12] !== undefined) { out += leaf(t.slice(i, m.index)); i = rx.lastIndex; out += noteChip(m[12].replace(MARKS, ''), m[13] === undefined ? undefined : m[13].replace(MARKS, '')); continue; }
      var body = m.slice(1,7).find(function (x) { return x !== undefined; }) || m[9] || m[10], inner;
      var tags = ['b','i','i','mark','s','u'], k = m.slice(1,7).findIndex(function (x) { return x !== undefined; });
      var token = m[8], field = m[7], href = safeLink((m[11] || '').replace(MARKS, ''));
      var allowed = field === 'color' ? own(COLORS, token) : field === 'hl' ? own(HL, token) : field === 'font' ? own(FONTS, token) : own(SIZES, token || '');
      if (k === -1 && !href && !(field && allowed)) continue;
      out += leaf(t.slice(i, m.index)); i = rx.lastIndex;
      inner = inl(body, href ? esc : leaf, depth + 1);
      if (k >= 0) out += '<' + tags[k] + (k === 2 ? ' data-u="1"' : '') + '>' + inner + '</' + tags[k] + '>';
      else if (href) out += '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>';
      else if (field === 'hl') out += '<mark data-md-hl="' + token + '">' + inner + '</mark>';
      else { if (field === 'font') loadFont(token); out += '<span data-md-' + field + '="' + token + '">' + inner + '</span>'; }
    }
    return out + leaf(t.slice(i));
  }
  function stripInline(t) {
    return t.replace(/\*\*([^*\n]+)\*\*|(?<![\w*])\*([^*\n]+)\*(?!\w)|(?<!\w)_([^_\n]+)_(?!\w)|==([^\n]+?)==|~~([^\n]+?)~~|<u>([^\n]+?)<\/u>|<(color|size|hl|font):([a-z]+)>([^\n]+?)<\/\7>|\[([^\]\n]+)\]\(([^\s)]+)\)|\[\[([^\[\]\n|]{1,120})(?:\|([^\[\]\n]{0,200}))?\]\]/g,
      function (m, b, i, u, h, s, ul, k, v, x, label, href, nref, nlabel) {
        if (nref !== undefined) { var api = window.BibleyMdEditor, r = null; try { r = api && typeof api.noteLinks === 'function' ? api.noteLinks(nref, nlabel) : null; } catch (_) {} return (r && r.title) || nlabel || nref; }
        return stripInline(b || i || u || h || s || ul || x || label); });
  }
  function tableCells(line) {
    var v = line.trim(); if (!/^\|.*\|$/.test(v)) return null;
    var a = v.slice(1, -1).split(/(?<!\\)\|(?![^\[\]\n]*\]\])/).map(function (x) { return x.trim().replace(/\\\|/g, '|'); });
    return a.length <= 12 ? a : null;
  }
  function tableAt(lines, i) {
    var head = tableCells(lines[i]), div = lines[i+1] != null && tableCells(lines[i+1].replace(MARKS, ''));
    if (!head || !div || div.length !== head.length || !div.every(function (x) { return /^:?-{3,}:?$/.test(x); })) return null;
    var j = i+2, rows = [], r;
    while (j < lines.length && (r = tableCells(lines[j])) && r.length === head.length) { rows.push(r); j++; }
    return { head: head, rows: rows, end: j };
  }
  function tableHtml(t, f) {
    function row(r, tag) { return '<tr>' + r.map(function (x) { return '<' + tag + '>' + f(x) + '</' + tag + '>'; }).join('') + '</tr>'; }
    return '<table class="snb-table"><thead>' + row(t.head, 'th') + '</thead><tbody>' + t.rows.map(function (r) { return row(r,'td'); }).join('') + '</tbody></table>';
  }
  function ind(line) { return Math.min(8, Math.floor(line.match(/^\s*/)[0].replace(/\t/g, '  ').length / 2)); }
  function indAttrs(line) { var d = ind(line); return d ? ' data-depth="' + d + '" style="--md-depth:' + d + '"' : ''; }
  function cell(t) { return inl(t) + (String(t).replace(MARKS, "") === "" ? "<br>" : ""); }
  function mdToHtml(md) {
    var lines = String(md == null ? "" : md).replace(/\r\n?/g, "\n").split("\n"), out = "", i = 0, m;
    while (i < lines.length) {
      var ln = lines[i];
      if (RX.fence.test(ln)) {
        var lang = ln.replace(/^\s*```/, "").replace(MARKS, "").trim(), body = [], mk = (ln.match(MARKS) || []).join("");
        i++;
        while (i < lines.length && !RX.fenceEnd.test(lines[i].replace(MARKS, ""))) body.push(lines[i++]);
        if (i < lines.length) { mk += (lines[i].match(MARKS) || []).join(""); i++; }
        var txt = body.join("\n") + mk;
        out += '<pre class="mde-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : "") + ">" + esc(txt) + (txt.replace(MARKS, "") === "" || /\n[\uE000\uE001]*$/.test(txt) ? "<br>" : "") + "</pre>";
        continue;
      }
      var table = tableAt(lines, i); if (table) { out += tableHtml(table, cell); i = table.end; continue; }
      if (RX.quote.test(ln)) {
        var rows = [];
        while (i < lines.length && (m = RX.quote.exec(lines[i]))) { rows.push(m[1]); i++; }
        var c = RX.callout.exec(rows[0]);
        if (c) rows[0] = c[2];
        out += (c ? '<blockquote class="mde-callout" data-callout="' + esc(c[1]) + '" data-label="' + esc(CALL[c[1].toUpperCase()] || c[1]) + '">' : '<blockquote class="mde-quote">') +
          rows.map(function (r) { return "<p>" + cell(r) + "</p>"; }).join("") + "</blockquote>";
        continue;
      }
      if (RX.cl.test(ln)) {
        out += '<ul class="snb-cl mde-cl">';
        while (i < lines.length && (m = RX.cl.exec(lines[i]))) { out += '<li data-done="' + (m[2] !== " " ? "1" : "0") + '"' + indAttrs(lines[i]) + ">" + cell(m[3]) + "</li>"; i++; }
        out += "</ul>"; continue;
      }
      if (RX.hr.test(ln)) { out += '<hr contenteditable="false" data-md="' + esc(ln.trim()) + '">'; i++; continue; }
      if (RX.ul.test(ln) && !RX.cl.test(ln)) {
        out += "<ul>";
        while (i < lines.length && !RX.cl.test(lines[i]) && !RX.hr.test(lines[i]) && (m = RX.ul.exec(lines[i]))) { out += '<li' + (m[1] !== "-" ? ' data-b="' + esc(m[1]) + '"' : '') + indAttrs(lines[i]) + '>' + cell(m[2]) + "</li>"; i++; }
        out += "</ul>"; continue;
      }
      if ((m = RX.ol.exec(ln))) {
        out += "<ol" + (+m[1] !== 1 ? ' start="' + (+m[1]) + '"' : "") + (m[2] === ")" ? ' data-d=")"' : "") + ">";
        while (i < lines.length && (m = RX.ol.exec(lines[i]))) { out += '<li data-num="' + (+m[1]) + '" value="' + (+m[1]) + '" data-d="' + m[2] + '"' + indAttrs(lines[i]) + '>' + cell(m[3]) + "</li>"; i++; }
        out += "</ol>"; continue;
      }
      if ((m = RX.h.exec(ln))) { var n = m[1].length; out += "<h" + (n + 1) + ' class="snb-h' + n + '">' + cell(m[2]) + "</h" + (n + 1) + ">"; i++; continue; }
      out += "<p>" + (ln.replace(MARKS, "").trim() ? cell(ln) : (ln.match(MARKS) || []).join("") + "<br>") + "</p>";
      i++;
    }
    return out || "<p><br></p>";
  }

  var BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|HR|TABLE|THEAD|TBODY|TFOOT|TR|TD|TH|SECTION|ARTICLE|HEADER|FOOTER|ASIDE|NAV|FIGURE|FIGCAPTION|DL|DT|DD|ADDRESS|MAIN|CENTER)$/;
  function isBlock(n) { return n.nodeType === 1 && BLOCK.test(n.tagName); }
  function isBold(el) { if (/^(B|STRONG)$/.test(el.tagName)) return true; var w = el.style && el.style.fontWeight; return w === "bold" || +w >= 600; }
  function isItal(el) { return /^(I|EM)$/.test(el.tagName) || (el.style && el.style.fontStyle === "italic"); }
  function wrap(mark, s) {
    if (!s.replace(MARKS, "").trim()) return s;
    return s.split("\n").map(function (part) {
      if (!part.replace(MARKS, "").trim()) return part;
      var lead = part.match(/^\s*/)[0], trail = part.match(/\s*$/)[0];
      return lead + mark + part.trim() + mark + trail;
    }).join("\n");
  }
  function inline(node, st) {
    st = st || {};
    if (node.nodeType === 3) return node.data.replace(/\u200B/g, "").replace(/\u00A0/g, " ").replace(/\n/g, " ");
    if (node.nodeType !== 1) return "";
    var tag = node.tagName;
    if (node.hasAttribute && node.hasAttribute("data-nlink")) { var nl = node.getAttribute("data-nlabel"); return "[[" + node.getAttribute("data-nlink") + (nl === null ? "" : "|" + nl) + "]]"; }
    if (tag === "BR") return "\n";
    if (/^(IMG|SCRIPT|STYLE|TEMPLATE|INPUT|BUTTON|SELECT|TEXTAREA|SVG|svg)$/.test(tag)) return "";
    var b = !st.b && isBold(node), it = !st.i && isItal(node), sub = { b: st.b || b, i: st.i || it }, s = "";
    for (var c = node.firstChild; c; c = c.nextSibling) s += isBlock(c) ? "\n" + inline(c, sub) + "\n" : inline(c, sub);
    if (it) s = wrap(node.getAttribute && node.getAttribute("data-u") ? "_" : "*", s);
    if (b) s = wrap("**", s);
    var attr = function (k) { return node.getAttribute(k); }, core = function (a, z) { s = s.split('\n').map(function (x) { return x.trim() ? a + x + z : x; }).join('\n'); };
    if (tag === 'MARK') { var hl = attr('data-md-hl'); if (own(HL, hl) && hl !== 'yellow') core('<hl:' + hl + '>', '</hl>'); else s = wrap('==', s); }
    if (/^(S|STRIKE|DEL)$/.test(tag)) s = wrap('~~', s);
    if (tag === 'U') core('<u>', '</u>');
    if (Object.prototype.hasOwnProperty.call(COLORS, attr('data-md-color'))) core('<color:' + attr('data-md-color') + '>', '</color>');
    if (own(SIZES, attr('data-md-size') || '')) core('<size:' + attr('data-md-size') + '>', '</size>');
    if (own(FONTS, attr('data-md-font') || '')) core('<font:' + attr('data-md-font') + '>', '</font>');
    var href = tag === 'A' && safeLink(attr('href')); if (href) core('[', '](' + href.replace(/\)/g, '%29') + ')');
    return s;
  }
  function lineOf(el) { var s = inline(el); return s.replace(/\n$/, ""); }
  function pushLines(s, out, pre) { s.split("\n").forEach(function (l) { out.push((pre || "") + l); }); }
  function listMd(el, out, depth) {
    depth = depth || 0;
    var cl = el.tagName === "UL" && (el.classList.contains("snb-cl") || el.hasAttribute("data-cl")), ol = el.tagName === "OL";
    var n = ol ? (parseInt(el.getAttribute("start"), 10) || 1) : 0, d = ol ? (el.getAttribute("data-d") || ".") : "";
    for (var c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3 && !c.data.replace(ZW, "").trim()) continue;
      if (c.nodeType === 1 && (c.tagName === "UL" || c.tagName === "OL")) { listMd(c, out, depth + 1); continue; }
      var nested = [], text = "";
      if (c.nodeType === 1 && c.tagName === "LI") {
        for (var k = c.firstChild; k; k = k.nextSibling) { if (k.nodeType === 1 && (k.tagName === "UL" || k.tagName === "OL")) nested.push(k); else text += isBlock(k) ? " " + lineOf(k) + " " : inline(k); }
        text = text.replace(/\n$/, "").replace(/\s*\n\s*/g, " ");
        if (nested.length) text = text.replace(/^ +| +$/g, "");
      } else text = lineOf(c).replace(/\s*\n\s*/g, " ");
      var done = c.nodeType === 1 && (c.getAttribute("data-done") === "1" || c.classList.contains("done"));
      var dd = Math.min(8, depth + (parseInt(c.getAttribute && c.getAttribute("data-depth"), 10) || 0));
      out.push("  ".repeat(dd) + (cl ? "- [" + (done ? "x" : " ") + "] " : ol ? (parseInt(c.getAttribute && c.getAttribute("data-num"), 10) || n++) + ((c.getAttribute && c.getAttribute("data-d")) || d) + " " : ((c.nodeType === 1 && c.getAttribute("data-b")) || "-") + " ") + text);
      nested.forEach(function (x) { listMd(x, out, dd + 1); });
    }
  }
  function blockMd(el, out) {
    var tag = el.tagName, s, m;
    if (tag === 'TABLE') {
      var rows = Array.from(el.rows), n = rows[0] && rows[0].cells.length;
      if (!n) return;
      rows.forEach(function (r, i) {
        out.push('| ' + Array.from(r.cells, function (c) { return lineOf(c).replace(/\s*\n\s*/g, ' ').replace(/\[\[[^\[\]\n]*\]\]|\|/g, function (x) { return x === '|' ? '\\|' : x; }).trim(); }).join(' | ') + ' |');
        if (!i) out.push('| ' + Array(n).fill('---').join(' | ') + ' |');
      }); return;
    }
    if (tag === "HR") { out.push(el.getAttribute("data-md") || "---"); return; }
    if (/^H[1-6]$/.test(tag)) {
      var hashes = tag === "H1" || tag === "H2" ? "#" : tag === "H3" ? "##" : "###";
      s = lineOf(el).split("\n");
      out.push(hashes + " " + s[0]); s.slice(1).forEach(function (l) { out.push(l); }); return;
    }
    if (tag === "UL" || tag === "OL") { listMd(el, out); return; }
    if (tag === "BLOCKQUOTE") {
      var sub = []; blocks(el, sub); if (!sub.length) sub = [""];
      var key = el.getAttribute("data-callout");
      sub.forEach(function (l, i) {
        if (i === 0 && key) out.push("> [!" + key + "]" + (l.replace(MARKS, "") || l ? " " + l : ""));
        else out.push(l ? "> " + l : ">");
      });
      return;
    }
    if (tag === "PRE") {
      var t = "";
      for (var c = el.firstChild; c; c = c.nextSibling) t += c.nodeType === 1 && c.tagName === "BR" ? (c.nextSibling ? "\n" : "") : (c.nodeType === 3 ? c.data : c.textContent);
      t = t.replace(/\u200B/g, "").replace(/\u00A0/g, " ");
      out.push("```" + (el.getAttribute("data-lang") || ""));
      if (t !== "") pushLines(t, out);
      out.push("```"); return;
    }
    if (tag === "LI") { out.push((el.getAttribute("data-b") || "-") + " " + lineOf(el).replace(/\s*\n\s*/g, " ")); return; }
    for (var k = el.firstChild; k; k = k.nextSibling) if (isBlock(k)) { blocks(el, out); return; }
    pushLines(lineOf(el), out);
  }
  function blocks(container, out) {
    var line = null;
    var flush = function () { if (line !== null) { pushLines(line.replace(/\n$/, ""), out); line = null; } };
    for (var n = container.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && line === null && !n.data.replace(/[\s\u200B]/g, "")) continue;
      if (isBlock(n)) { flush(); blockMd(n, out); }
      else line = (line || "") + inline(n);
    }
    flush();
  }
  function domToMd(root) { var out = []; blocks(root, out); return out.join("\n"); }

  function clampPos(md, pos) {
    pos = Math.max(0, Math.min(md.length, pos | 0));
    for (var guard = 0; guard < 3; guard++) {
      var ls = md.lastIndexOf("\n", pos - 1) + 1, le = md.indexOf("\n", pos); if (le < 0) le = md.length;
      var line = md.slice(ls, le);
      if (RX.hr.test(line) || RX.fence.test(line) || /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(line)) {
        var fencesBefore = (md.slice(0, ls).match(/^\s*```/gm) || []).length;
        if (RX.fence.test(line) && fencesBefore % 2 === 1) { pos = ls > 0 ? ls - 1 : 0; continue; }
        if (le < md.length) { pos = le + 1; continue; }
        pos = ls > 0 ? ls - 1 : 0; break;
      }
      var p = RX.prefix.exec(line);
      if (p && pos - ls < p[1].length) pos = ls + p[1].length;
      if (tableCells(line)) { if (pos === ls) pos = ls + 1; if (pos === le) pos = le - 1; }
      break;
    }
    while (pos > 0 && pos < md.length && /[*_]/.test(md[pos - 1]) && /[*_]/.test(md[pos])) pos++;
    return pos;
  }
  function withMarkers(md, s, e) {
    if (s == null) return md;
    if (e == null || e < s) e = s;
    s = clampPos(md, s); e = Math.max(s, clampPos(md, e));
    return e > s ? md.slice(0, s) + MS + md.slice(s, e) + ME + md.slice(e) : md.slice(0, s) + MS + md.slice(s);
  }

  function create(el, opts) {
    opts = opts || {};
    var last = "", lastRange = null, composing = false, stateT = null;
    el.setAttribute("contenteditable", "true"); el.setAttribute("spellcheck", "true"); el.setAttribute("role", "textbox"); el.setAttribute("aria-multiline", "true");
    el.classList.add("mde");
    if (opts.placeholder) el.setAttribute("data-ph", opts.placeholder);

    function emptyCheck() { el.classList.toggle("mde-empty", !last); }
    function emit() { var md = domToMd(el).replace(MARKS, ""); if (md === last) return; last = md; emptyCheck(); if (opts.onChange) opts.onChange(md); }
    function inEl(node) { return !!node && (node === el || el.contains(node)); }
    function curRange() {
      var sel = window.getSelection && window.getSelection();
      if (sel && sel.rangeCount && inEl(sel.getRangeAt(0).startContainer)) return sel.getRangeAt(0);
      return null;
    }
    function lineEl(node) {
      for (var n = node && node.nodeType === 3 ? node.parentNode : node; n && n !== el; n = n.parentNode) {
        if (n.nodeType === 1 && /^(P|DIV|H[1-6]|LI|PRE)$/.test(n.tagName)) return n;
      }
      return null;
    }
    function fixRange(r) {
      var nr = r.cloneRange(), kids = el.childNodes;
      function boundary(off, end) {
        var k = end ? (kids[off - 1] || kids[off]) : (kids[off] || kids[off - 1]);
        var atEnd = end ? !!kids[off - 1] : !kids[off];
        while (k && k.nodeType === 1 && k.tagName === "HR") k = atEnd ? k.previousSibling : k.nextSibling;
        if (!k) return null;
        var a = document.createRange(); a.selectNodeContents(k); a.collapse(!atEnd); return a;
      }
      if (r.startContainer === el) { var a = boundary(r.startOffset, false); if (a) nr.setStart(a.startContainer, a.startOffset); }
      if (r.collapsed) nr.collapse(true);
      else if (r.endContainer === el) { var z = boundary(r.endOffset, true); if (z) nr.setEnd(z.startContainer, z.startOffset); }
      return nr;
    }
    function insertMarkers(r) {
      r = fixRange(r);
      var e = r.cloneRange(); e.collapse(false);
      var s = r.cloneRange(); s.collapse(true);
      var nodes = [];
      if (!r.collapsed) { var te = document.createTextNode(ME); e.insertNode(te); nodes.push(te); }
      var ts = document.createTextNode(MS); s.insertNode(ts); nodes.push(ts);
      return nodes;
    }
    function markedMd(useLast) {
      var r = curRange() || (useLast && lastRange && inEl(lastRange.startContainer) ? lastRange : null);
      if (!r) return null;
      var nodes = insertMarkers(r), md = domToMd(el), range = document.createRange();
      range.setStartBefore(nodes[nodes.length - 1]);
      if (nodes.length > 1) range.setEndBefore(nodes[0]); else range.collapse(true);
      var parents = new Set(nodes.map(function (n) { return n.parentNode; }));
      nodes.forEach(function (n) { n.remove(); }); parents.forEach(function (p) { p.normalize(); });
      lastRange = range;
      if (document.activeElement === el) { var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); }
      return md;
    }
    function selectionMd() {
      var md = markedMd(true); if (md == null) return null;
      var s = md.indexOf(MS), e = md.indexOf(ME), clean = md.replace(MARKS, "");
      if (s < 0) return null;
      if (e < 0) return { s: s, e: s, md: clean };
      if (e < s) { var x = s; s = e; e = x - 1; } else e = e - 1;
      return { s: s, e: e, md: clean };
    }
    function restoreCaret(focus) {
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, sPos = null, ePos = null, hits = [];
      while ((n = w.nextNode())) if (n.data.indexOf(MS) >= 0 || n.data.indexOf(ME) >= 0) hits.push(n);
      hits.forEach(function (t) {
        var i;
        while ((i = t.data.search(MARKS)) >= 0) {
          var ch = t.data[i]; t.deleteData(i, 1);
          var pos = { node: t, off: i };
          if (ch === MS) sPos = pos; else ePos = pos;
        }
      });
      if (!sPos) return false;
      var fix = function (p) {
        if (p.node.data === "" && p.node.parentNode) { var par = p.node.parentNode, idx = Array.prototype.indexOf.call(par.childNodes, p.node); par.removeChild(p.node); return { node: par, off: idx }; }
        return p;
      };
      var range = document.createRange(), same = ePos && ePos.node === sPos.node;
      if (same && sPos.node.data === "") ePos = null;
      sPos = fix(sPos); if (ePos && !same) ePos = fix(ePos);
      range.setStart(sPos.node, Math.min(sPos.off, sPos.node.nodeType === 3 ? sPos.node.data.length : sPos.node.childNodes.length));
      if (ePos) { try { range.setEnd(ePos.node, Math.min(ePos.off, ePos.node.nodeType === 3 ? ePos.node.data.length : ePos.node.childNodes.length)); } catch (e) {} }
      if (focus !== false) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); lastRange = range.cloneRange();
      try { var b = (sPos.node.nodeType === 3 ? sPos.node.parentNode : sPos.node); if (b && b.scrollIntoView && b.getBoundingClientRect) { var rc = b.getBoundingClientRect(); if (rc.bottom > innerHeight - 60 || rc.top < 60) b.scrollIntoView({ block: "nearest" }); } } catch (e) {}
      return true;
    }
    function render(mdMarked, focus) {
      el.innerHTML = mdToHtml(mdMarked);
      restoreCaret(focus);
      var clean = String(mdMarked).replace(MARKS, "");
      if (clean !== last) { last = clean; emptyCheck(); if (opts.onChange) opts.onChange(clean); }
      else emptyCheck();
      pushState();
    }
    function setMd(md, caret, caretEnd) {
      md = String(md == null ? "" : md).replace(MARKS, "");
      last = md;
      el.innerHTML = mdToHtml(caret == null ? md : withMarkers(md, caret, caretEnd));
      if (caret != null) restoreCaret(true);
      emptyCheck(); pushState();
    }
    function editLines(fn) {
      var md = markedMd(false); if (md == null) return false;
      var lines = md.split("\n"), idx = -1;
      for (var i = 0; i < lines.length; i++) if (lines[i].indexOf(MS) >= 0) { idx = i; break; }
      if (idx < 0) return false;
      if (fn(lines, idx) === false) return false;
      render(lines.join("\n"), true);
      return true;
    }

    function state() {
      var r = curRange(), s = {};
      if (!r) return s;
      try { s.b = document.queryCommandState("bold"); s.i = document.queryCommandState("italic"); } catch (e) {}
      for (var n = r.startContainer; n && n !== el; n = n.parentNode) {
        if (n.nodeType !== 1) continue;
        var t = n.tagName;
        if (t === "H2") s.h1 = true; else if (t === "H3") s.h2 = true; else if (t === "H4") s.h3 = true;
        else if (t === "PRE") s.code = true;
        else if (t === "BLOCKQUOTE") { if (n.getAttribute("data-callout")) s.callout = true; else s.quote = true; }
        else if (t === "OL") s.ol = true;
        else if (t === "UL") { if (n.classList.contains("snb-cl")) s.cl = true; else s.ul = true; }
        else if ((t === "B" || t === "STRONG") && !("b" in s)) s.b = true;
        else if (t === "TABLE") s.table = true;
        else if (t === "U") s.u = true; else if (t === "S" || t === "DEL" || t === "STRIKE") s.strike = true;
      }
      return s;
    }
    function pushState() { if (!opts.onState) return; clearTimeout(stateT); stateT = setTimeout(function () { opts.onState(state()); }, 30); }
    function onSel() {
      if (!el.isConnected) { document.removeEventListener("selectionchange", onSel); return; }
      var r = curRange(); if (r) { lastRange = r.cloneRange(); pushState(); }
    }
    document.addEventListener("selectionchange", onSel);

    function stepSize(dir) {
      var cur = inlineAt('size'), order = ['small', null, 'large', 'huge'];
      var i = cur === 'larger' ? (dir > 0 ? 2 : 3) : Math.max(0, order.indexOf(cur));
      var j = Math.max(0, Math.min(order.length - 1, i + dir));
      if (j === i && cur !== 'larger') return false;
      return format('size', order[j]);
    }
    var execing = false;
    function exec(cmd) {
      if (execing) return; execing = true;
      try { execNow(cmd); } finally { execing = false; }
    }
    function execNow(cmd) {
      if (!curRange()) {
        try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
        if (lastRange && inEl(lastRange.startContainer)) { var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(lastRange); }
      }
      try { document.execCommand("styleWithCSS", false, false); } catch (e) {}
      document.execCommand(cmd === "b" ? "bold" : "italic", false, null);
      emit(); pushState();
    }

    // Text size / font on the selection, done on the DOM so it nests cleanly with bold, links and lines:
    // every selected text piece is lifted out of any span of the same kind and, unless token is null
    // (Normal / Default), wrapped in its own span. With no selection the style applies to what is typed next.
    function format(field, token) {
      var attr = 'data-md-' + field;
      if (token != null && !(field === 'size' ? own(SIZES, token) : field === 'font' ? own(FONTS, token) : field === 'hl' ? own(HL, token) : false)) return false;
      var isMine = function (p) { return p.nodeType === 1 && (p.hasAttribute(attr) || (field === 'hl' && p.tagName === 'MARK')); }, tagFor = field === 'hl' ? 'mark' : 'span';
      if (!curRange()) {
        try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
        if (lastRange && inEl(lastRange.startContainer)) { var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(lastRange); }
      }
      var r0 = curRange(); if (!r0) return false;
      var r = fixRange(r0), pieces = [], collapsed = r.collapsed;
      var skip = function (n) { for (var p = n.parentNode; p && p !== el; p = p.parentNode) if (p.nodeType === 1 && (p.tagName === 'PRE' || p.getAttribute('contenteditable') === 'false')) return true; return false; };
      if (collapsed) {
        var zw = document.createTextNode('\u200B'); r.insertNode(zw); pieces.push(zw);
      } else {
        var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n, list = [];
        while ((n = w.nextNode())) if (r.intersectsNode(n) && !skip(n)) list.push(n);
        list.forEach(function (t) {
          var a = t === r.startContainer ? r.startOffset : 0, b = t === r.endContainer ? r.endOffset : t.data.length;
          if (b <= a || !t.data.slice(a, b).replace(ZW, '')) return;
          if (b < t.data.length) t.splitText(b);
          if (a > 0) t = t.splitText(a);
          pieces.push(t);
        });
      }
      if (!pieces.length) return false;
      var hasText = function (x) { return !!(x.textContent || '').replace(ZW, ''); };
      pieces.forEach(function (t) {
        var anc = null;
        for (var p = t.parentNode; p && p !== el; p = p.parentNode) if (isMine(p)) anc = p;
        if (anc) {
          var after = document.createRange(); after.setStartAfter(t); after.setEnd(anc, anc.childNodes.length);
          var tail = after.extractContents(), mid = document.createRange(); mid.setStartBefore(t); mid.setEnd(anc, anc.childNodes.length);
          var body = mid.extractContents(), nxt = anc.nextSibling;
          anc.parentNode.insertBefore(body, nxt);
          if (hasText(tail)) { var cl = anc.cloneNode(false); cl.appendChild(tail); anc.parentNode.insertBefore(cl, nxt); }
          if (!hasText(anc)) anc.parentNode.removeChild(anc);
        }
        if (token != null) {
          var prev = t.previousSibling, sp;
          if (!collapsed && prev && prev.nodeType === 1 && prev.tagName === tagFor.toUpperCase() && prev.getAttribute(attr) === token) sp = prev;
          else { sp = document.createElement(tagFor); sp.setAttribute(attr, token); t.parentNode.insertBefore(sp, t); }
          sp.appendChild(t);
        }
      });
      if (field === 'font' && token) loadFont(token);
      var nr = document.createRange(), first = pieces[0], lastP = pieces[pieces.length - 1];
      if (collapsed) { nr.setStart(first, 1); nr.collapse(true); }
      else { nr.setStart(first, 0); nr.setEnd(lastP, lastP.data.length); }
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr); lastRange = nr.cloneRange();
      emit(); pushState();
      return true;
    }
    // The size or font at the caret (null = Normal / Default).
    function inlineAt(field) {
      var r = curRange() || (lastRange && inEl(lastRange.startContainer) ? lastRange : null); if (!r) return null;
      var attr = 'data-md-' + field;
      for (var n = r.startContainer; n && n !== el; n = n.parentNode) {
        if (n.nodeType !== 1) continue;
        if (n.hasAttribute(attr)) return n.getAttribute(attr);
        if (field === 'hl' && n.tagName === 'MARK') return 'yellow';
      }
      return null;
    }

    function blockShortcut() {
      var r = curRange(); if (!r || !r.collapsed) return false;
      var p = lineEl(r.startContainer); if (!p || p.tagName !== "P" || p.parentNode !== el) return false;
      var pre = document.createRange(); pre.selectNodeContents(p); pre.setEnd(r.startContainer, r.startOffset);
      var before = pre.toString().replace(/\u200B/g, "").replace(/\u00A0/g, " ");
      if (!/^(#{1,3} |[-*] |\d+[.)] |> |\[ ?\] |[-*] \[[ xX]\] )$/.test(before)) return false;
      return editLines(function (lines, i) {
        if (/^\[ ?\] /.test(lines[i])) lines[i] = lines[i].replace(/^\[ ?\] /, "- [ ] ");
      });
    }
    function inlineShortcut() {
      var r = curRange(); if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return false;
      var t = r.startContainer, upto = t.data.slice(0, r.startOffset), m, tag, inner, len;
      if (lineEl(t) && lineEl(t).tagName === "PRE") return false;
      if ((m = /\*\*([^*\n]*[^*\s\n])\*\*$/.exec(upto)) && m[1].trim()) { tag = "b"; inner = m[1]; len = m[0].length; }
      else if ((m = /(^|[^*\w])\*([^*\s\n](?:[^*\n]*[^*\s\n])?)\*$/.exec(upto))) { tag = "i"; inner = m[2]; len = m[2].length + 2; }
      else if ((m = /(^|[^\w])_([^_\s\n](?:[^_\n]*[^_\s\n])?)_$/.exec(upto))) { tag = "i"; inner = m[2]; len = m[2].length + 2; }
      else return false;
      var start = r.startOffset - len, rest = t.splitText(r.startOffset);
      t.deleteData(start, len);
      var node = document.createElement(tag); node.textContent = inner; if (m && upto.slice(-1) === "_") node.setAttribute("data-u", "1");
      var zw = document.createTextNode("\u200B");
      rest.parentNode.insertBefore(node, rest); rest.parentNode.insertBefore(zw, rest);
      var nr = document.createRange(); nr.setStart(zw, 1); nr.collapse(true);
      var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(nr);
      return true;
    }

    el.addEventListener("compositionstart", function () { composing = true; });
    el.addEventListener("compositionend", function () { composing = false; setTimeout(function () { if (!composing) { emit(); } }, 0); });
    el.addEventListener("input", function (e) {
      if (!el.firstChild) el.innerHTML = "<p><br></p>";
      if (!e.isComposing && !composing && e.inputType === "insertText" && e.data) {
        if (/ $/.test(e.data) && blockShortcut()) return;
        if (/[*_]$/.test(e.data) && inlineShortcut()) { emit(); return; }
      }
      if (e.inputType === "insertParagraph") {
        var r = curRange(), li = r && lineEl(r.startContainer);
        if (li && li.tagName === "LI" && li.getAttribute("data-done") === "1" && !li.textContent.replace(ZW, "").trim()) li.setAttribute("data-done", "0");
      }
      emit(); pushState();
    });
    el.addEventListener("beforeinput", function (e) {
      var t = e.inputType;
      if (t === "historyUndo" || t === "historyRedo") { e.preventDefault(); if (t === "historyUndo") { if (opts.onUndo) opts.onUndo(); } else if (opts.onRedo) opts.onRedo(); return; }
      if (t === "formatBold" || t === "formatItalic") { e.preventDefault(); exec(t === "formatBold" ? "b" : "i"); return; }
      if (t === "insertFromDrop") { e.preventDefault(); return; }
      if (t !== "insertParagraph" || composing) return;
      var r = curRange(); if (!r) return;
      var ln = lineEl(r.startContainer), text = ln ? ln.textContent.replace(ZW, "").replace(/\u00A0/g, " ") : "";
      if (!ln) return;
      if (ln.tagName === "PRE") {
        e.preventDefault();
        editLines(function (lines, i) {
          var line = lines[i], k = line.indexOf(MS);
          if (!line.replace(MARKS, "") && i + 1 < lines.length && RX.fenceEnd.test(lines[i + 1])) {
            lines.splice(i, 1); lines.splice(i + 1, 0, MS); return;
          }
          lines[i] = line.slice(0, k); lines.splice(i + 1, 0, line.slice(k));
        });
        return;
      }
      if (ln.tagName === "LI" && !text.trim()) { e.preventDefault(); editLines(function (lines, i) { lines[i] = MS; }); return; }
      if (ln.tagName === "P" && ln.parentNode && ln.parentNode.tagName === "BLOCKQUOTE" && !text.trim()) {
        e.preventDefault(); editLines(function (lines, i) { lines[i] = MS; }); return;
      }
      if (ln.tagName === "P" && ln.parentNode === el && (/^```[\w+-]*$/.test(text.trim()) || RX.hr.test(text))) {
        e.preventDefault();
        editLines(function (lines, i) {
          var clean = lines[i].replace(MARKS, "").trim();
          if (/^```/.test(clean)) { lines.splice(i, 1, clean, MS, "```"); }
          else { lines.splice(i, 1, clean, MS); }
        });
      }
    });
    el.addEventListener("keydown", function (e) {
      var mod = e.ctrlKey || e.metaKey, k = (e.key || "").toLowerCase();
      if (mod && !e.altKey && k === "z") { e.preventDefault(); if (e.shiftKey) { if (opts.onRedo) opts.onRedo(); } else if (opts.onUndo) opts.onUndo(); return; }
      if (mod && !e.altKey && k === "y") { e.preventDefault(); if (opts.onRedo) opts.onRedo(); return; }
      if (mod && !e.altKey && (k === "b" || k === "i")) { e.preventDefault(); exec(k); return; }
      // Ctrl/Cmd+Shift+< smaller, Ctrl/Cmd+Shift+> bigger
      if (mod && e.shiftKey && !e.altKey && (k === "<" || k === ">" || e.code === "Comma" || e.code === "Period")) {
        e.preventDefault(); var dir = (k === ">" || e.code === "Period") ? 1 : -1;
        if (opts.onSize) opts.onSize(dir); else stepSize(dir); return;
      }
      if (e.key === "Tab" && !mod) {
        var r = curRange(), ln = r && lineEl(r.startContainer);
        if (ln && ln.tagName === "PRE") { e.preventDefault(); document.execCommand("insertText", false, "  "); }
      }
    });
    el.addEventListener("paste", function (e) {
      var cd = e.clipboardData || window.clipboardData; if (!cd) return;
      e.preventDefault();
      var text = String(cd.getData("text/plain") || "").replace(/\r\n?/g, "\n").replace(MARKS, "").replace(/\u00A0/g, " ");
      if (!text) return;
      var r = curRange(); if (!r) return;
      if (text.indexOf("\n") < 0) { document.execCommand("insertText", false, text); return; }
      if (!r.collapsed) { r.deleteContents(); }
      editLines(function (lines, i) {
        var line = lines[i].replace(ME, ""), k = line.indexOf(MS);
        var parts = (line.slice(0, k) + text + MS + line.slice(k + 1)).split("\n");
        lines.splice.apply(lines, [i, 1].concat(parts));
      });
    });
    el.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('a')) e.preventDefault(); });
    el.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest('[data-nlink]')) e.preventDefault(); });
    el.addEventListener("drop", function (e) { e.preventDefault(); });
    function boxHit(e) {
      var li = e.target && e.target.closest ? e.target.closest("ul.snb-cl > li") : null;
      if (!li || !inEl(li)) return null;
      var rc = li.getBoundingClientRect(), x = (e.clientX != null ? e.clientX : 0) - rc.left;
      return x >= -4 && x < 30 ? li : null;
    }
    el.addEventListener("mousedown", function (e) { if (boxHit(e)) e.preventDefault(); });
    el.addEventListener("click", function (e) {
      var li = boxHit(e); if (!li) return;
      e.preventDefault();
      li.setAttribute("data-done", li.getAttribute("data-done") === "1" ? "0" : "1");
      emit();
    });
    el.addEventListener("focus", function () { try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch (e) {} });

    setMd(opts.md || "");
    return {
      el: el,
      getMd: function () { return last; },
      setMd: setMd,
      sync: function () { emit(); return last; },
      selectionMd: selectionMd,
      exec: exec,
      format: format,
      inlineAt: inlineAt,
      stepSize: stepSize,
      editLines: editLines,
      state: state,
      focus: function () { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } },
      hasFocus: function () { return document.activeElement === el || !!curRange(); },
      connected: function () { return el.isConnected; }
    };
  }

  window.BibleyMdEditor = { version: "7.7", hl: HL, sizes: SIZES, fonts: FONTS, loadFont: loadFont, previewFont: previewFont, tableCells: tableCells, noteLinks: (window.BibleyMdEditor && window.BibleyMdEditor.noteLinks) || null, mdToHtml: mdToHtml, domToMd: domToMd, inl: inl, stripInline: stripInline, safeLink: safeLink, tableAt: tableAt, tableHtml: tableHtml, indAttrs: indAttrs, colors: COLORS, create: create, withMarkers: withMarkers, clampPos: clampPos, MS: MS, ME: ME };
})();
