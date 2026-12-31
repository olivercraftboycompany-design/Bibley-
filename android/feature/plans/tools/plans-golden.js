const fs = require("fs"); const root = process.argv[2];
const app = fs.readFileSync(root + "/bibley-app.js", "utf8");
const bStart = app.indexOf("const BOOKS = ["); const bEnd = app.indexOf("];", bStart) + 2;
const feat = fs.readFileSync(root + "/bibley-features.js", "utf8");
const cut = (a, b) => { const i = feat.indexOf(a); const j = feat.indexOf(b, i); if (i < 0 || j < 0) throw new Error("cut " + a); return feat.slice(i, j); };
const pad = n => String(n).padStart(2, "0");
const dayStr = (d = new Date()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const src = app.slice(bStart, bEnd) + "\n" + cut("const range =", "const PEN_IC") + "\n" + cut("function summarize(", "const stash =") + "\n" + cut("const VOTD = [", "async function getVotd") +
  "\nreturn { BOOKS, PLANS, summarize, adventStart, adventDayIdx, votdRef };";
const M = new Function("dayStr", src)(dayStr);
const plans = {}; Object.entries(M.PLANS).forEach(([id, p]) => { plans[id] = { name: p.name, blurb: p.blurb, icon: p.icon, days: p.days(), titles: p.titles || null, labels: p.labels || null }; });
const days = ["2026-11-29", "2026-12-25", "2027-01-06", "2027-01-07", "2026-11-28", "2025-12-01", "2026-12-31"];
const out = { plans, summarize: Object.values(plans).flatMap(p => p.days.slice(0, 40).map(d => ({ d, s: M.summarize(d) }))),
  advent: days.map(d => ({ d, start: M.adventStart(d), idx: M.adventDayIdx(d) })),
  votd: Array.from({ length: 120 }, (_, i) => { const t = new Date(2026, 0, 1 + i * 3); const d = dayStr(t); return { d, ref: M.votdRef(d) }; }) };
console.log(JSON.stringify(out));
