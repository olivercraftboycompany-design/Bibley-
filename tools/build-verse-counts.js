// Bibley 10.10.7: verses per chapter for bibley-scripture.js, read from the Bibles bundled in bibles/ (KJV, BSB, WEB; the largest
// count of the three, so a verse that exists in any of them counts). Run: node tools/build-verse-counts.js  (prints the table)
const zlib = require("zlib"), fs = require("fs"), path = require("path");
const R = path.join(__dirname, "..");
const vs = ["kjv", "bsb", "web"].map(v => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(R, "bibles", v + ".json.gz")))));
const out = [];
for (let b = 0; b < 66; b++) {
  const nch = Math.max(...vs.map(d => d.b[b].length)), row = [];
  for (let c = 0; c < nch; c++) row.push(Math.max(...vs.map(d => { const a = d.b[b][c] || []; let n = a.length; while (n > 0 && !a[n - 1]) n--; return n; })));
  out.push(row);
}
const s = out.map(r => r.join(",")).join("|");
if (require.main === module) console.log(s);
module.exports = { counts: out, packed: s };
