#!/usr/bin/env python3
"""b3-people-build.py - builds b3-people.json (Bibley 9.0 people facts) from Theographic Bible Metadata.

Source:  https://github.com/robertrouse/theographic-bible-metadata  (json/people.json, json/verses.json, json/events.json,
         json/places.json, data-quality/issues.yaml), pinned to SHA below. Licence: CC BY-SA 4.0.
         The output file is a derived work and is CC BY-SA 4.0 too (stated in its header and in CREDITS.md).
Also:    the 91 hand-written people notes from Bibley 9.0 (tools/b3-people-curated.json, every relation with a KJV verse that
         names it); they win over Theographic where both say something (nicer "who" lines, chosen key verses, in-law kinds).

Usage:   python3 tools/b3-people-build.py <dir with the Theographic files> [out=b3-people.json]
         (download the six files from raw.githubusercontent.com/robertrouse/theographic-bible-metadata/<SHA>/...)

Output (one flat JSON object, keys kept short so it stays well under 2 MB and gzips well):
  v: 2, src, sha, license, note
  people: [{ id, n (name), g ("m"|"f"), t (label when the name is shared, e.g. "Mary (Mother of Jesus)"), who, e (Easton's
            dictionary, first sentence or two), book (main book), refs (key KJV verses, first mention first), f (first
            mention), l (last mention), vc (verses that name them), d ([ref] the KJV records their death; dn: a note),
            bp / dp (birth / death place), aka (other names), kjv ([]), a (how many people share the name),
            rel: { father|mother|son|daughter|brother|sister|husband|wife|grandfather|grandmother|grandson|granddaughter|
                   father-in-law|mother-in-law|son-in-law|daughter-in-law|brother-in-law|sister-in-law|uncle|aunt|nephew|niece|...:
                   [[name, proof ref, id], ...] } }]
  amb: { name: { q, opts } }  (asked when a name is ambiguous), bookperson: { name: [book index, id] }
"""
import json, re, sys, os, collections

SHA = "4886c5adb73e2237463cc35d3e97cb4a8614fabd"
SRC = "https://github.com/robertrouse/theographic-bible-metadata"
HERE = os.path.dirname(os.path.abspath(__file__))
D = sys.argv[1] if len(sys.argv) > 1 else "theo"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, "..", "b3-people.json")

BOOKS = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",")

def load(n): return json.load(open(os.path.join(D, n)))
people = load("people.json"); verses = load("verses.json"); events = load("events.json"); places = load("places.json")

# ---- verses: rec id -> (order, "Book c:v", text) ----
osis_books = []
for v in verses:
    b = v["fields"]["osisRef"].split(".")[0]
    if b not in osis_books: osis_books.append(b)
assert len(osis_books) == 66, len(osis_books)
VR = {}
for i, v in enumerate(verses):
    f = v["fields"]; b, c, n = f["osisRef"].split(".")
    VR[v["id"]] = (i, "%s %s:%s" % (BOOKS[osis_books.index(b)], c, n), f.get("verseText", ""))
OSIS2REC = {v["fields"]["osisRef"]: v["id"] for v in verses}
PLACE = {p["id"]: p["fields"].get("displayTitle") or p["fields"].get("kjvName") or "" for p in places}

R = {p["id"]: dict(p["fields"]) for p in people}
def rid(lookup): return next(k for k, f in R.items() if f["personLookup"] == lookup)

# ---- data-quality/issues.yaml (open people issues at this SHA) ----
fixes = []
# DQ-0014: Jesus' / God's alsoCalled include common words. God is not a person record here at all; Jesus keeps name-like titles.
del R[rid("god_1324")]; fixes.append("DQ-0014: god_1324 left out; jesus_905 alsoCalled cut to Christ, Emmanuel, Immanuel, Messiah")
R[rid("jesus_905")]["alsoCalled"] = "Christ,Emmanuel,Immanuel,Messiah"
# DQ-0103: Jethro absorbs Deuel the Gadite (Num 1:14 ...). Take Deuel off Jethro; Eliasaph's father becomes "Deuel" (no record).
j, el = rid("jethro_2431"), rid("eliasaph_1091")
R[j]["alsoCalled"] = ",".join(a for a in (R[j].get("alsoCalled") or "").split(",") if a.strip() != "Deuel")
R[j]["children"] = [c for c in R[j].get("children", []) if c != el]
bad = {OSIS2REC[o] for o in ["Num.1.14", "Num.2.14", "Num.7.42", "Num.7.47", "Num.10.20"]}
R[j]["verses"] = [x for x in R[j]["verses"] if x not in bad]
R[el]["father"] = []; R[el]["_fatherName"] = ["Deuel", "Numbers 1:14"]
fixes.append("DQ-0103: Deuel removed from jethro_2431 (alias, child eliasaph_1091, 5 Numbers verses); Eliasaph's father = Deuel")
# DQ-0106: Portius -> Porcius; carchemish_925 is a city, not a person
R[rid("portius_2367")]["name"] = "Porcius"; R[rid("portius_2367")]["displayTitle"] = "Porcius Festus"
cc = rid("carchemish_925"); del R[cc]
fixes.append("DQ-0106: portius_2367 renamed Porcius (Porcius Festus); carchemish_925 left out (a city)")
# DQ-0104: one person split across two records (only the pairs Easton/ISBE support; Zibeon left as is, needs research)
MERGE = [("harbonah_1411", "harbona_1410"), ("jerubbesheth_881", "gideon_1314"), ("abimelech_42", "abimelech_41"),
         ("huram_1575", "hiram_1533"), ("rachab_2385", "rahab_2388"), ("ehi_1038", "ahiram_158")]
alias_of = {}
for a, b in MERGE:
    ra, rb = rid(a), rid(b); fa, fb = R[ra], R[rb]
    fb["verses"] = list(dict.fromkeys(fb.get("verses", []) + fa.get("verses", [])))
    for k in ["father", "mother", "children", "siblings", "partners", "halfSiblingsSameFather", "halfSiblingsSameMother"]:
        fb[k] = list(dict.fromkeys(fb.get(k, []) + fa.get(k, [])))
    akas = [x for x in (fb.get("alsoCalled") or "").split(",") if x] + [fa["name"]]
    fb["alsoCalled"] = ",".join(dict.fromkeys(x for x in akas if x != fb["name"]))
    alias_of[ra] = rb; del R[ra]
fixes.append("DQ-0104: merged " + ", ".join(a + " -> " + b for a, b in MERGE))
# DQ-0105: marriages the KJV states but the partner links miss
PAIRS = [("eleazar_1062", "daughter_of_putiel_990"), ("judah_1751", "daughter_of_shuah_993"), ("ezekiel_1237", "wife_of_ezekiel_2940"),
         ("hadad_1339", "sister_of_tahpenes_2759"), ("son_of_abinadab_2763", "taphath_2825"), ("johanan_1675", "daughter_of_meshullam_987"),
         ("salmon_2463", "rahab_2388")]
for a, b in PAIRS:
    ra, rb = rid(a), rid(b)
    R[ra].setdefault("partners", []); R[rb].setdefault("partners", [])
    if rb not in R[ra]["partners"]: R[ra]["partners"].append(rb)
    if ra not in R[rb]["partners"]: R[rb]["partners"].append(ra)
fixes.append("DQ-0105: partner links added for " + ", ".join(a + " + " + b for a, b in PAIRS))
# any link to a removed / merged record
for f in R.values():
    for k in ["father", "mother", "children", "siblings", "partners", "halfSiblingsSameFather", "halfSiblingsSameMother"]:
        f[k] = list(dict.fromkeys(alias_of.get(x, x) for x in f.get(k, []) if alias_of.get(x, x) in R and alias_of.get(x, x) != None))

# ---- curated notes (Bibley 9.0) and their Theographic records ----
CUR = json.load(open(os.path.join(HERE, "b3-people-curated.json")))
cur_people = CUR["people"]
CMAP = {   # curated id -> Theographic personLookup where the name alone is not enough
    "joseph-ot": "joseph_1710", "joseph-nt": "joseph_1715", "mary-mother": "mary_1938", "mary-bethany": "mary_1939", "mary-magdalene": "mary_1943",
    "john-baptist": "john_1676", "john-apostle": "john_1677", "james-zebedee": "james_717", "james-brother": "james_719", "saul-king": "saul_2478",
    "judas-iscariot": "judas_1760", "jacob": "israel_682", "melchizedek": "melchisedec_1991", "peter": "peter_2745", "timothy": "timotheus_2863", "jesus": "jesus_905", "mark": "mark_1679", "paul": "paul_2479", "enoch": None, "lot": None}
by_name = collections.defaultdict(list)
for k, f in R.items(): by_name[f["name"].lower()].append(k)
def tg_for(c):
    if c["id"] in CMAP and CMAP[c["id"]]: return rid(CMAP[c["id"]])
    names = {c["n"].lower(), c["n"].split(" ")[0].lower()}
    cands = [k for n in names for k in by_name.get(n, [])]
    if not cands: return None
    relnames = {x[0].lower() for v in c.get("rel", {}).values() for x in v}
    def score(k):
        f = R[k]; fam = [R[x]["name"].lower() for kk in ["father", "mother", "children", "siblings", "partners"] for x in f.get(kk, []) if x in R]
        return (len(relnames & set(fam)), f.get("verseCount", 0))
    return max(cands, key=score)
cur2tg = {}
for c in cur_people:
    k = tg_for(c)
    if c["id"] in ("enoch", "lot"):   # pick by family (two Enochs, Lot the nephew of Abraham)
        k = tg_for(dict(c, id="x"))
    cur2tg[c["id"]] = k
tg2cur = {v: k for k, v in cur2tg.items() if v}
cur_by_id0 = {c['id']: c for c in cur_people}
for tk, ck in tg2cur.items():
    cn = cur_by_id0[ck]['n'].split(' the ')[0]
    if cn != R[tk]['name'] and ' ' not in cn:
        R[tk]['alsoCalled'] = ','.join(dict.fromkeys([R[tk]['name']] + [a for a in (R[tk].get('alsoCalled') or '').split(',') if a]))
        R[tk]['name'] = cn

# ---- ids ----
def pid(k): return tg2cur.get(k) or R[k]["personLookup"]
G = {k: ("f" if R[k].get("gender") == "Female" else "m") for k in R}
def vlist(k): return sorted({VR[x][0] for x in R[k].get("verses", []) if x in VR})
VSETS = {k: set(vlist(k)) for k in R}
def ref(i): return VR[verses[i]["id"]][1]

def proof(a, b):   # first verse naming both, else the first verse naming the relative, else the person's own first verse
    s = VSETS[a] & VSETS[b]
    if s: return ref(min(s))
    if VSETS[b]: return ref(min(VSETS[b]))
    return ref(min(VSETS[a])) if VSETS[a] else ""

# ---- direct relations ----
def kids(k): return R[k].get("children", [])
def parents(k): return R[k].get("father", []) + R[k].get("mother", [])
def sibs(k): return list(dict.fromkeys(R[k].get("siblings", []) + R[k].get("halfSiblingsSameFather", []) + R[k].get("halfSiblingsSameMother", [])))
def spouses(k): return R[k].get("partners", [])
# make links symmetric (a child lists its father; the father may not list the child)
for k in list(R):
    for p in R[k].get("father", []) + R[k].get("mother", []):
        if p in R and k not in R[p].setdefault("children", []): R[p]["children"].append(k)
    for c in list(R[k].get("children", [])):
        if c in R and k not in parents(c): R[c].setdefault("father" if G[k] == "m" else "mother", []).append(k)
    for s in R[k].get("partners", []):
        if s in R and k not in R[s].setdefault("partners", []): R[s]["partners"].append(k)
    for s in R[k].get("siblings", []):
        if s in R and k not in R[s].setdefault("siblings", []): R[s]["siblings"].append(k)

def rels(k):
    out = collections.OrderedDict()
    def add(kind, o, pr=None):
        if o == k or o not in R: return
        lst = out.setdefault(kind, [])
        if any(x[2] == pid(o) for x in lst): return
        lst.append([R[o]["name"], pr or proof(k, o), pid(o)])
    for f in R[k].get("father", []): add("father", f)
    if R[k].get("_fatherName"): out.setdefault("father", []).append(R[k]["_fatherName"] + [""])
    for m in R[k].get("mother", []): add("mother", m)
    for s in spouses(k): add("husband" if G[s] == "m" else "wife", s)
    for c in kids(k): add("son" if G[c] == "m" else "daughter", c)
    for s in sibs(k): add("brother" if G[s] == "m" else "sister", s)
    # in-laws (one step further) are stored; grandparents, grandchildren, uncles, aunts, nephews and nieces are worked out in the
    # app from the ids (bibley-v3.js relItems), which keeps the file small
    for s in spouses(k):
        for sp in parents(s): add("father-in-law" if G[sp] == "m" else "mother-in-law", sp, proof(k, sp) if VSETS[k] & VSETS[sp] else proof(s, sp))
        for ss in sibs(s): add("brother-in-law" if G[ss] == "m" else "sister-in-law", ss, proof(s, ss))
    for c in kids(k):
        for cs in spouses(c): add("son-in-law" if G[cs] == "m" else "daughter-in-law", cs, proof(k, cs) if VSETS[k] & VSETS[cs] else proof(c, cs))
    for s in sibs(k):
        for ss in spouses(s): add("brother-in-law" if G[ss] == "m" else "sister-in-law", ss, proof(s, ss))
    for kind in list(out):   # keep lists short; big royal families would bloat the file
        cap = 30 if kind in ("son", "daughter", "brother", "sister", "wife") else 12
        out[kind] = out[kind][:cap]
    return out

# ---- deaths: Theographic "Death of X" events, then the KJV wording of the person's own verses ----
VERB = r"\b(died|is dead|was dead|were dead|be dead|gave up the ghost|yielded up the ghost|was slain|were slain|was killed|was stoned|slept with his fathers|was gathered unto his people|was gathered to his people|was beheaded|hanged himself|fell on his sword)\b"
DEATH_EV = {}
for e in events:
    f = e["fields"]; t = f.get("title", "")
    m = re.match(r"^(?:Death of (.+?)(?:,.*)?|(.+?) dies\b.*)$", t)
    if not m: continue
    nm = (m.group(1) or m.group(2)).strip(); vs = sorted(VR[x][0] for x in f.get("verses", []) if x in VR)
    # the verse of the event that says so (event verse lists can start earlier, or be wrong); none -> not used
    vs = [i for i in vs if re.search(VERB + r"|\bdeath of\b", VR[verses[i]["id"]][2])]
    if not vs: continue
    for p in f.get("participants", []):
        p = alias_of.get(p, p)
        if p in R and R[p]["name"].split(" ")[0] == nm.split(" ")[0]: DEATH_EV[p] = ref(vs[0])
def death_ref(k):
    names = [R[k]["name"].split(" ")[0]] + [a.strip() for a in (R[k].get("alsoCalled") or "").split(",") if a.strip() and a.strip() not in ("Israel", "Judah", "Edom", "Christ", "Messiah")]
    nre = "|".join(re.escape(n) for n in names if len(n) > 1)
    for i in sorted(VSETS[k]):
        t = VR[verses[i]["id"]][2]
        if re.search(r"\b(?:death of|after the death of|died) (?:" + nre + r")\b(?!['\u2019]s)", t): return ref(i)
        if re.search(r"\b(?:slew|killed|beheaded|hanged) (?:" + nre + r")\b(?!['\u2019]s)", t): return ref(i)
        for m in re.finditer(VERB, t):
            before = t[:m.start()]
            before = re.sub(r",\s*(?:who|whom|which)\b[^,]*,", "", before)
            clause = re.split(r"[,;:.?!]|\b(?:that|when|because|which|who|whom|whose|if|lest|until|till|saying|heard|saw|told|knew|said|and the)\b", before)[-1]
            if re.search(r"(?:^|\W)(?:" + nre + r")\b(?!['\u2019]s)", clause) and not re.search(r"\b(?:not|never)\s*$", clause) and not re.search(r"\b(?:shall|should|will|would|must|may|might)\b", clause):
                return ref(i)
    return None

# ---- Easton's dictionary text (first sentence or two, markdown links removed, the name meaning gloss cut) ----
def easton(f):
    t = (f.get("dictText") or [""])[0]
    if not t: return ""
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t).replace("\u2019", "'").replace("\n", " ")
    t = re.sub(r"\s+", " ", t).strip()
    if t.startswith("=") or t.lower().startswith(("see ", "(a.s.")): return ""
    g = re.match(r"^([A-Z][^,;.()]{0,30}?)[,;] (?=[a-z])(.*)$", t)   # "Sickly, the elder of ..." -> "The elder of ..."
    if g and len(g.group(1).split()) <= 3: t = g.group(2)[0].upper() + g.group(2)[1:]
    g = re.match(r"^Or [^,;.]{1,30}[,;] (?=[a-z])(.*)$", t)
    if g: t = g.group(1)[0].upper() + g.group(1)[1:]
    t = re.sub(r"\s*\([^()]*\d[^()]*\)", "", t)   # drop "(Ruth 4:17, 22; Matt. 1:5)"
    s = re.match(r"^(.{20,220}?[a-z)\]]{2}\.)(?:\s|$)", t)
    s = s.group(1) if s else t[:200].rsplit(" ", 1)[0] + "\u2026"
    return s if len(re.findall(r"[a-z]{3,}", s)) >= 4 else ""

# ---- labels for names shared by several people ----
NAMECOUNT = collections.Counter(f["name"].lower() for f in R.values())
def label(k):
    f = R[k]; n = f["name"]; dt = f.get("displayTitle") or n
    if dt != n: return dt
    fa = [R[x]["name"] for x in f.get("father", []) if x in R]
    if fa: return n + (" the daughter of " if G[k] == "f" else " the son of ") + fa[0]
    sp = [R[x]["name"] for x in spouses(k)]
    if sp: return n + (" the wife of " if G[k] == "f" else " the husband of ") + sp[0]
    ch = [R[x]["name"] for x in kids(k)]
    if ch: return n + (" the mother of " if G[k] == "f" else " the father of ") + ch[0]
    v = vlist(k); return n + " (" + ref(v[0]) + ")" if v else n

VC = {}
def who_line(k, r):   # "the son of Elimelech and Naomi and the husband of Ruth"
    bits = []
    fa = [x[0] for x in r.get("father", [])][:1]; mo = [x[0] for x in r.get("mother", [])][:1]
    if fa or mo: bits.append("the " + ("daughter" if G[k] == "f" else "son") + " of " + " and ".join(fa + mo))
    sp = [x[0] for x in r.get("husband", []) + r.get("wife", [])][:2]
    if sp: bits.append("the " + ("wife" if G[k] == "f" else "husband") + " of " + " and ".join(sp))
    ch = [x[0] for x in sorted(r.get("son", []) + r.get("daughter", []), key=lambda x: -VC.get(x[2], 0))]
    if ch: bits.append("the " + ("mother" if G[k] == "f" else "father") + " of " + ((", ".join(ch[:-1]) + " and " + ch[-1]) if 1 < len(ch) <= 3 else ch[0] if len(ch) == 1 else ", ".join(ch[:3]) + " and others"))
    if not bits:
        br = [x[0] for x in r.get("brother", []) + r.get("sister", [])]
        if br: bits.append("the " + ("sister" if G[k] == "f" else "brother") + " of " + br[0])
    if len(bits) > 1: return ", ".join(bits[:-1]) + " and " + bits[-1]
    return bits[0] if bits else ""

def key_refs(k):
    v = vlist(k)
    if len(v) <= 4: return [ref(i) for i in v]
    pick = [v[0], v[len(v) // 3], v[2 * len(v) // 3], v[-1]]
    return [ref(i) for i in dict.fromkeys(pick)]

def main_book(k):
    v = vlist(k)
    if not v: return ""
    c = collections.Counter(ref(i).rsplit(" ", 1)[0] for i in v)
    return c.most_common(1)[0][0]

# ---- build ----
cur_by_id = {c["id"]: c for c in cur_people}
for k in R: VC[pid(k)] = len(VSETS[k])
out = []
used_ids = set()
for k, f in sorted(R.items(), key=lambda kv: (kv[1]["name"], -kv[1].get("verseCount", 0))):
    r = rels(k); v = vlist(k); i = pid(k)
    p = {"id": i, "n": f["name"], "g": G[k]}
    if NAMECOUNT[f["name"].lower()] > 1: p["t"] = label(k); p["a"] = NAMECOUNT[f["name"].lower()]
    elif (f.get("displayTitle") or f["name"]) != f["name"]: p["t"] = f["displayTitle"]
    c = cur_by_id.get(i)
    p["who"] = c["who"] if c else who_line(k, r)
    e = easton(f)
    if e and not c: p["e"] = e
    p["book"] = c["book"] if c and c.get("book") else main_book(k)
    kr = key_refs(k)
    p["refs"] = list(dict.fromkeys((c["refs"] if c else []) + ([ref(v[0])] if v else []) + ([] if c else kr)))[:6]
    if v:
        if p["refs"][0] != ref(v[0]): p["f"] = ref(v[0])
        p["l"] = ref(v[-1])
    p["vc"] = len(v)
    dr = DEATH_EV.get(k) or death_ref(k)
    if dr: p["d"] = dr
    if f.get("birthPlace"): p["bp"] = PLACE.get(f["birthPlace"][0], "")
    if f.get("deathPlace"): p["dp"] = PLACE.get(f["deathPlace"][0], "")
    aka = [a.strip() for a in (f.get("alsoCalled") or "").split(",") if a.strip() and a.strip() != f["name"]]
    if c: aka = list(dict.fromkeys(c.get("aka", []) + aka))
    if aka: p["aka"] = aka
    if c and c.get("kjv"): p["kjv"] = list(c["kjv"])
    # relations: the curated ones (KJV-checked, with their verse) first, then Theographic's for kinds / people they don't have
    rel = collections.OrderedDict()
    if c:
        for kind, lst in c.get("rel", {}).items(): rel[kind] = [list(x) for x in lst]
    for kind, lst in r.items():
        have = {x[0].lower() for x in rel.get(kind, [])}
        if c and kind == "father" and "earthly father" in rel: continue
        for x in lst:
            if x[0].lower() not in have: rel.setdefault(kind, []).append(x); have.add(x[0].lower())
    # curated entries get the Theographic id of each relative when the name matches one of their links
    for kind, lst in rel.items():
        for x in lst:
            if len(x) == 2:
                m = [y for kk, yy in r.items() for y in yy if y[0].lower() == x[0].lower()]
                x.append(m[0][2] if m else "")
    p["rel"] = rel
    out.append(p); used_ids.add(i)

# curated people with no Theographic record (e.g. the angel Gabriel) are kept as they are
for c in cur_people:
    if c["id"] not in used_ids:
        out.append(dict(c, vc=len(c.get("refs", [])))); used_ids.add(c["id"])
# death notes the KJV words its own way
DN = {"jesus": ["Matthew 27:50", "He died on the cross and rose again on the third day (Matthew 28:6)."],
      "lazarus": ["John 11:14", "He died and Jesus raised him from the dead (John 11:44)."],
      "enoch": [None, "He did not die: \u201cGod took him\u201d (Genesis 5:24; Hebrews 11:5)."],
      "elijah": [None, "He did not die: he was taken up by a whirlwind into heaven (2 Kings 2:11)."],
      "abel": ["Genesis 4:8", "His brother Cain killed him (Genesis 4:8)."],
      "goliath": ["1 Samuel 17:51", "David killed him (1 Samuel 17:50\u201351)."],
      "absalom": ["2 Samuel 18:15", "Joab's men killed him after he was caught by his head in an oak (2 Samuel 18:9\u201315)."],
      "judas-iscariot": ["Matthew 27:5", "He hanged himself (Matthew 27:5)."],
      "john-baptist": ["Matthew 14:10", "Herod had him beheaded in prison (Matthew 14:10)."],
      "jezebel": ["2 Kings 9:33", None], "samson": ["Judges 16:30", None], "eli": ["1 Samuel 4:18", None], "ahab": ["1 Kings 22:37", None],
      "peter": [None, "The Bible does not record his death; Jesus told him by what death he would glorify God (John 21:18\u201319)."],
      "paul": [None, "The Bible does not record his death; his last letter says \u201cthe time of my departure is at hand\u201d (2 Timothy 4:6)."],
      "jacob": ["Genesis 49:33", None], "stephen": ["Acts 7:59", "He was stoned to death while praying for those who stoned him (Acts 7:59\u201360)."],
      "naomi": [None, "Her death is not recorded; her husband Elimelech (Ruth 1:3) and her sons Mahlon and Chilion (Ruth 1:5) died in Moab, and she lived to hold her grandson Obed (Ruth 4:16)."]}
for p in out:
    if p["id"] in DN:
        d, note = DN[p["id"]]
        if d: p["d"] = d
        else: p.pop("d", None)
        if note: p["dn"] = note

# ambiguous names: the curated questions, plus Saul and Judas
amb = dict(CUR.get("amb", {}))
amb["saul"] = {"q": "Do you mean King Saul, Israel's first king, or Saul of Tarsus, who became the apostle Paul?",
               "opts": [["King Saul", "person:saul-king", ["king", "kish", "jonathan", "david", "israel", "first"]],
                        ["Saul of Tarsus (Paul)", "person:paul", ["paul", "tarsus", "damascus", "apostle", "conversion", "converted", "road", "letters"]]]}
amb["judas"] = {"q": "Do you mean Judas Iscariot, who betrayed Jesus, or another Judas, such as Judas the brother of James?",
                "opts": [["Judas Iscariot", "person:judas-iscariot", ["iscariot", "betray", "betrayed", "betrayer", "silver", "kiss"]]] +
                        [[p["t"], "person:" + p["id"], [w.lower() for w in re.findall(r"[A-Za-z]+", p["t"]) if w.lower() not in ("judas", "the", "of")]]
                         for p in sorted(out, key=lambda p: -p["vc"]) if p["n"] == "Judas" and p["id"] != "judas-iscariot"][:3]}
doc = {"v": 2, "src": SRC, "sha": SHA, "license": "CC BY-SA 4.0",
       "note": "Bible people data: Theographic Bible Metadata (viz.bible) by Robert Rouse, CC BY-SA 4.0, at commit " + SHA +
               ", with Easton's Bible Dictionary (1897, public domain) excerpts from the same dataset and Bibley's 91 KJV-checked people notes. "
               "This derived file is shared under CC BY-SA 4.0. Built by tools/b3-people-build.py. Data-quality fixes: " + " | ".join(fixes),
       "people": out, "amb": amb, "bookperson": CUR.get("bookperson", {})}
s = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
open(OUT, "w").write(s)
print("people", len(out), "bytes", len(s.encode()), "deaths", sum(1 for p in out if p.get("d")), file=sys.stderr)
print("curated->tg", {k: (R[v]["personLookup"] if v else None) for k, v in cur2tg.items()}, file=sys.stderr)
