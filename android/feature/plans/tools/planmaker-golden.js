// Golden file for the native Plan maker: runs the web's own bibley-planmaker.js in Node with the clock fixed
// at 2026-12-31 09:00 (run with TZ=America/Chicago) and records parsing, the scheduler, quizCfg, parseAI and export.
//   TZ=America/Chicago node android/feature/plans/tools/planmaker-golden.js $PWD > android/feature/plans/src/test/resources/plans/planmaker-golden.json
const fs = require("fs"); const root = process.argv[2];
const app = fs.readFileSync(root + "/bibley-app.js", "utf8");
const feat = fs.readFileSync(root + "/bibley-features.js", "utf8");
const pm = fs.readFileSync(root + "/bibley-planmaker.js", "utf8");
const grab = (s, a, b) => { const i = s.indexOf(a); const j = s.indexOf(b, i); if (i < 0 || j < 0) throw new Error("cut " + a); return s.slice(i, j); };
const NOW = new Date(2026, 11, 31, 9, 0, 0).getTime();
class FDate extends Date { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
const pad = n => String(n).padStart(2, "0");
const dayStr = (d = new FDate()) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const core = new Function("dayStr", "Date",
  app.slice(app.indexOf("const BOOKS = ["), app.indexOf("];", app.indexOf("const BOOKS = [")) + 2) + "\n" +
  grab(app, "const BOOK_ALIASES", "\n") + "\n" + grab(app, "function findBookIndex(", "const JSON_BIBLES") + "\n" +
  grab(feat, "const range =", "const PEN_IC") + "\n" + grab(feat, "function summarize(", "const stash =") +
  "\nreturn { BOOKS, findBookIndex, summarize };")(dayStr, FDate);
const store = { bibley_planquiz_v1: JSON.stringify({ seen: "2026-12-01", auto: "existing" }) };
const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const window = {
  BibleyCore: { BOOKS: core.BOOKS, findBookIndex: core.findBookIndex },
  BibleyFX: { plans: { key: "bibley_myplans_v1", activeKey: "bibley_plan_v1", stashKey: "bibley_plan_stash_v1", summarize: core.summarize, refresh: () => {}, stash: () => ({}), dayStr },
    ui: { esc: s => s, h: () => null, toast: () => {} } },
};
new Function("window", "localStorage", "Date", "location", "document", "setTimeout", pm)(window, localStorage, FDate, { hash: "", search: "" }, { querySelector: () => null }, () => {});
const M = window.BibleyPlanMaker;
const unit = u => ({ items: u.items, label: u.label || null, w: u.w });
const day = d => ({ items: d.items, label: d.label || null, title: d.title || "", w: d.w });

const passages = ["John 1-5, Romans 8, Psalm 23", "Genesis 1:1-2:3; Matthew 5:3-12", "Jude 3-4", "Obadiah", "Psalm 119:1-40; 41-80", "John 3:16; 17-18; 4",
  "Romans 8:1-39", "1 Cor 13", "Ps 1; Prov 3:5-6", "Hezekiah 3", "John 22", "Matthew 5:50", "Song of Songs 2", "2 Kgs 5:1-14", "Rev 21-22", "II Timothy 3",
  "Mark 1\u20133; Luke 2:1\u201320", "* Acts 2.", "Philemon 1-25", "John 1:1-1:18", "Isaiah 53:1-12, 55", "Matt 5:3-7:29", "  ", "jas 1; 1jn 4:7-21"];
const daylists = ["DAY 1: Creation | Genesis 1; Genesis 2\nDAY 2: The fall | Genesis 3\nDAY 3: Psalm 8",
  "**Day 1:** Love | 1 Corinthians 13 and John 15:9-17\n- Day 2) Hope | Romans 5:1-5; Hebrews 11\nDay 3 - Hezekiah 4\nday 4: Psalm 23, Psalm 24",
  "<think>planning...</think>NAME: Peace\nDAY 1: Peace with God | Romans 5:1-11\nDAY 2: | Philippians 4:4-9\nDAY 3: Rest | Matthew 11:28-30; John 14:27",
  "Intro line\nDay 10: Mark 1\nDay 11: nothing here\nDay 12: Mark 2:1-12"];
const T = "2026-12-31";
const cfgs = [
  { src: "nt" }, { src: "nt", pace: "cpd", cpd: 3 }, { src: "bible", pace: "days", days: 365 }, { src: "ot", pace: "end", end: "2027-06-30" },
  { src: "gospels", pace: "days", days: 40, weekdays: [1, 2, 3, 4, 5] }, { src: "pp", pace: "cpd", cpd: 2.5 }, { src: "books", books: [44, 0, 18], pace: "days", days: 20 },
  { src: "books", books: [] }, { src: "passages", passages: "John 1-5, Romans 8, Psalm 23; Genesis 1:1-2:3; Matthew 5:3-12", pace: "days", days: 4 },
  { src: "passages", passages: "John 3:16; Psalm 23", pace: "days", days: 10 }, { src: "passages", passages: "", pace: "days", days: 10 },
  { src: "passages", passages: "Hezekiah 3, John 1", pace: "cpd", cpd: 1 },
  { src: "mix", tracks: ["ot", "nt", "ps"], pace: "days", days: 365 }, { src: "mix", tracks: ["ot", "nt"], pace: "cpd", cpd: 3 },
  { src: "mix", tracks: ["nt", "pr", "gos"], pace: "end", end: "2027-03-31", weekdays: [0, 2, 4, 6] }, { src: "mix", tracks: [] },
  { src: "mix", tracks: ["ps", "pr"], pace: "days", days: 200 },
  { src: "daylist", daylist: daylists[1] }, { src: "nt", pace: "end", end: "2026-12-01" }, { src: "nt", pace: "end", end: "" },
  { src: "nt", pace: "days", days: 30, start: "2027-01-04", weekdays: [1, 3, 5] }, { src: "nt", pace: "days", days: 5000 }, { src: "gospels", pace: "days", days: 0 },
].map(c => Object.assign({ start: T }, c));
const built = cfgs.map(cfg => { const b = M.build(cfg); return { cfg, days: b.days.map(day), dates: b.dates, total: b.total, perDay: b.perDay, minutes: b.minutes, end: b.end, start: b.start, weekdays: b.weekdays, errors: b.errors, warn: b.warn }; });
const quiz = [];
for (const goal of ["bible", "nt", "gospels", "pp", "start"]) for (const exp of ["new", "some", "lots"]) for (const [mins, dpw, len] of [[10, 7, 30], [5, 5, 90], [20, 3, 365], [15, 6, 45], [30, 7, 7]])
  quiz.push({ a: { goal, topic: "", exp, mins, dpw, len }, cfg: M.quizCfg({ goal, topic: "", exp, mins, dpw, len }) });
const ai = [daylists[2], "NONE", "  none of that", "**NAME:** Courage\n1. Day 1: Joshua 1\nDAY 2: Be strong | Joshua 1:6-9; Psalm 27"].map(t => { const r = M.parseAI(t); return { t, none: !!r.none, name: r.name || "", days: r.days.map(day), errors: r.errors }; });
const exportsOut = [];
[{ name: "Weekday Gospel", src: "gospels", pace: "days", days: 20, weekdays: [1, 2, 3, 4, 5] }, { name: "Topics", src: "daylist", daylist: daylists[0] },
 { name: "Verses", src: "passages", passages: "Genesis 1:1-2:3; Matthew 5:3-12; John 3", pace: "days", days: 2 }, { name: "", src: "books", books: [7], pace: "days", days: 2, start: "2027-02-01" }]
  .forEach(c => { const cfg = Object.assign({ start: T }, c); const b = M.build(cfg); const rec = M.toRecord(cfg, b, null); M.save(rec);
    exportsOut.push({ cfg, rec: { name: rec.name, days: rec.days, labels: rec.labels, titles: rec.titles, weekdays: rec.weekdays, start: rec.start, blurb: rec.blurb, cfg: rec.cfg, v: rec.v }, text: M.exportText(rec.id) }); });
console.log(JSON.stringify({ today: T, now: NOW, parse: passages.map(t => { const r = M.parsePassages(t); return { t, units: r.units.map(unit), errors: r.errors }; }),
  daylist: daylists.map(t => { const r = M.parseDayList(t); return { t, days: r.days.map(day), errors: r.errors, dropped: r.dropped }; }),
  build: built, quiz, ai, exports: exportsOut }));
