const { SCHED, TXT } = require(process.argv[2]);
const out = { sched: [], labels: [], txt: {} };
const t0 = Date.UTC(2026, 2, 7, 15, 30); // around a DST change in America/Chicago
const seqs = [[3,3,3,3,3,3], [4,4,4,4], [1,3,3,2,1,3,4,3], [2,2,2,2,2,2,2], [3,1,1,3,3,4,4,4,4,4,4], [4,1,3,4,2,3,1,4]];
seqs.forEach((seq, si) => {
  let now = t0 + si * 3600e3;
  let c = SCHED.fresh(now, "Psalms-119-" + (11 + si));
  const steps = [];
  seq.forEach((g, k) => {
    // review the card when it is due, sometimes late or early
    const late = [0, 2, -1, 5, 0, 1][k % 6] * 86400e3;
    now = Math.max(now + 60e3, c.state === "review" ? c.due + late : c.due);
    const opts = SCHED.options(c, now);
    steps.push({ now, g, card: JSON.parse(JSON.stringify(c)), opts, labels: SCHED.labels(c, now), due: SCHED.isDueToday(c, now), kind: SCHED.kind(c) });
    c = opts[g - 1];
  });
  out.sched.push(steps);
});
const verses = ["Thy word have I hid in mine heart, that I might not sin against thee.", "For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.", "“Don’t be afraid—I am with you,” says the Lord; café & naïve  O’Brien's 7 loaves."];
const typed = ["thy word have i hidden in my heart that i might not sin against thee", "for god so loved world that he gave his begotten son whosoever believes in him shall not perish but have life", "dont be afraid i am with you says the lord cafe and naive obriens 7 loaves extra words here", ""];
out.txt.compare = []; verses.forEach(v => typed.forEach(t => out.txt.compare.push({ v, t, r: Object.assign({}, TXT.compare(v, t)) })));
out.txt.first = verses.map(v => ({ v, r: TXT.firstLetters(v) }));
out.txt.hidden = []; verses.forEach(v => [0.25, 0.5, 0.75, 1].forEach(f => out.txt.hidden.push({ v, f, seed: "John-3-16", r: Object.keys(TXT.hiddenSet(v, f, "John-3-16")).map(Number) })));
out.txt.order = [0, 1, 5, 17].map(n => ({ n, seed: "Romans-8-28.29", r: TXT.hideOrder(n, "Romans-8-28.29") }));
out.txt.norm = ["Naïve", "O’Brien's", "—", "ÀÉÎ", "Hello,"].map(w => ({ w, r: TXT.norm(w) }));
console.log(JSON.stringify(out));
