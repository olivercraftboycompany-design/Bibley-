#!/usr/bin/env python3
"""build-versemap.py - builds data/words/versemap.json for Bibley's "In this verse" card (Bibley 10.10.7, Phase 3 s8).

Why: data/words/<book>.json (tools/build-words.py) is in KJV verse numbering. Some of Bibley's translations number some
verses differently (the Douay-Rheims follows the Latin Vulgate: Psalm 51 is its Psalm 50 and every titled Psalm has the
title as verse 1; the Geneva Bible differs in a few chapters; several modern texts have 3 John 1:15 and Revelation 12:18).
This file says, for each bundled translation, which KJV verse(s) hold the Hebrew/Greek words of each verse that is numbered
differently, so the card shows the words of the verse the reader is actually looking at.

Source: STEPBible Data "TVTMS - Translators Versification Traditions with Methodology for Standardisation" (Tyndale House,
        Cambridge, CC BY 4.0), file Versification/TVTMS*.txt at the same commit as build-words.py.
        TVTMS lists every place where the English (KJV), Hebrew, Latin (Vulgate) and Greek (LXX) traditions number verses
        differently, with TESTS that tell which tradition a given Bible follows in that place (e.g. "Psa.9:39=Last" means the
        Bible follows the Latin/Greek numbering of Psalms 9-10). This script runs those tests against each bundled Bible
        (bibles/<id>.json.gz) and keeps the mapping rows of the column whose tests pass. Nothing is guessed: a section where no
        column's tests pass keeps KJV numbering and is printed as "unresolved".

Usage:  python3 tools/build-versemap.py <STEPBible-Data checkout> [out file = data/words/versemap.json]

Output: { "v": 1, "src": "...", "m": { "<translation id>": { "<book index 0-65>": { "<c>.<v>": "<c>.<v> <c>.<v>" } } } }
        Key = the verse as that translation numbers it; value = the KJV verse(s) whose words it holds, space separated
        ("<c>.0" = the KJV Psalm title, which data/words keeps under "t"); "" = no KJV verse (text that is not in the
        Hebrew/Greek behind the KJV, e.g. the Vulgate's Greek additions to Esther). Only verses that differ are listed.
"""
import json, os, re, sys, glob, gzip, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
SRC = sys.argv[1] if len(sys.argv) > 1 else "/workspace/work/stepdata/sb"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "data", "words", "versemap.json")

STEP = ["Gen", "Exo", "Lev", "Num", "Deu", "Jos", "Jdg", "Rut", "1Sa", "2Sa", "1Ki", "2Ki", "1Ch", "2Ch", "Ezr", "Neh", "Est", "Job",
        "Psa", "Pro", "Ecc", "Sng", "Isa", "Jer", "Lam", "Ezk", "Dan", "Hos", "Jol", "Amo", "Oba", "Jon", "Mic", "Nam", "Hab", "Zep",
        "Hag", "Zec", "Mal", "Mat", "Mrk", "Luk", "Jhn", "Act", "Rom", "1Co", "2Co", "Gal", "Eph", "Php", "Col", "1Th", "2Th", "1Ti",
        "2Ti", "Tit", "Phm", "Heb", "Jas", "1Pe", "2Pe", "1Jn", "2Jn", "3Jn", "Jud", "Rev"]
BIDX = {s.lower(): i for i, s in enumerate(STEP)}
BIDX.update({"esg": 16, "1sam": 8, "2sam": 9})   # Greek Esther: Bibley's 66-book Bibles have one Esther (index 16)

# Bundled Bibles (bibles/<id>.json.gz) - versification is tested on their own text.
BUNDLED = ["kjv", "bsb", "web", "msb", "fbv", "t4t", "ulb", "lsv", "asv", "ylt", "darby", "gnv", "dra", "webster", "rv"]
# Live translations whose text is not bundled: their tradition is fixed by what they are, not tested.
#   clementine = the Clementine Latin Vulgate -> TVTMS "Latin" column (TVTMS: "Latin by Vulgate")
#   hbomas     = Hebrew Masoretic Old Testament -> TVTMS "Hebrew" column (TVTMS: "Hebrew by MT")
DECLARED = {"clementine": "Latin", "hbomas": "Hebrew"}

def load_bibles():
    out = {}
    for vid in BUNDLED:
        out[vid] = json.load(gzip.open(os.path.join(ROOT, "bibles", vid + ".json.gz")))["b"]
    return out

# ---------- references ----------
REFRX = re.compile(r"^([1-4]?[A-Za-z]{2,4})\.(\d+|Title|[A-F]):?(.*)$")

def book_of(code):
    return BIDX.get(code.lower())

def parse_cell(cell):
    """TVTMS cell -> (kind, refs). kind: 'refs' | 'absent' | 'none' | 'bad'. refs: list of (b, c, v, sub) with v=0 for a title,
    sub = subverse number (None when the whole verse). For 'absent' refs is where the text went ([=REF]) or []."""
    c = cell.strip()
    if not c:
        return "none", []
    if c in ("NoVerse", "Empty") or c.startswith("Absent"):
        m = re.search(r"\[=?\+?([^\]]*)\]", c)
        if c.startswith("Absent") and m:
            r = parse_list(m.group(1))
            return ("absent", r) if r is not None else ("bad", [])
        return "absent", []
    c = re.sub(r"\s*\[[^\]]*\].*$", "", c).strip()     # "1Ki.2:9 [=1Ki.2:35.14]" -> "1Ki.2:9"
    c = re.sub(r"\s*\[Empty\]$", "", c)
    r = parse_list(c)
    return ("refs", r) if r is not None else ("bad", [])

def parse_list(s):
    """'Gen.32:2-33' / 'Rev.12:18-13:1' / 'Exo.37:17; 38:20' / 'Psa.9:Title' / 'Gen.5:31.1' / 'Rev.12:17b-13:1' -> refs"""
    s = s.strip()
    m = re.match(r"^([1-4]?[A-Za-z][A-Za-z0-9]{1,3})\.(.+)$", s)      # "Psa", "1Ki", "S3Y" (Song of the Three), "Ps2"
    if not m:
        return None
    b = book_of(m.group(1))
    if b is None:
        return []          # a book outside the 66 (Ade, Sus, 4Es, Ps2, ...): no verse here
    out, chap = [], None
    for part in re.split(r"\s*[;,]\s*", m.group(2)):
        if not part:
            continue
        pm = re.match(r"^(?:(\d+|[A-F]|Title):)?(Title|\d+)([ab]?)(?:\.(\d+))?(?:-(?:(\d+):)?(\d+)([ab]?)(?:\.(\d+))?)?$", part)
        if not pm:
            # "Exo.37:1, 2.1" style continuation without chapter -> treat "2.1" as verse.sub in the same chapter
            return None
        c0, v0, _, s0, c1, v1, _, s1 = pm.groups()
        if c0 is not None:
            if not c0.isdigit():
                return []      # Esther letter chapters (Est.C:3): Greek additions, not one of Bibley's chapters
            chap = int(c0)
        if chap is None:
            return None
        v0 = 0 if v0 == "Title" else int(v0)
        if v1 is None:
            out.append((b, chap, v0, int(s0) if s0 is not None else None))
            continue
        if c1 is None and s0 is not None:
            # "Exo.28:22.1-6": subverses 1-6 of verse 22
            for sv in range(int(s0), int(v1) + 1):
                out.append((b, chap, v0, sv))
            continue
        cend = int(c1) if c1 else chap
        vend = int(v1)
        if cend == chap:
            for v in range(v0, vend + 1):
                out.append((b, chap, v, None))
        else:
            # cross-chapter range ("Rev.12:18-13:1"): the rest of chap from v0 is unknown here -> v0 only + next chapter 1..vend
            out.append((b, chap, v0, None))
            for v in range(1, vend + 1):
                out.append((b, cend, v, None))
        chap = cend
    return out

# ---------- tests ----------
def verse_text(bible, b, c, v):
    try:
        if c < 1 or v < 1:
            return ""
        return bible[b][c - 1][v - 1] or ""
    except (IndexError, TypeError):
        return ""

def last_verse(bible, b, c):
    try:
        ch = bible[b][c - 1]
    except (IndexError, TypeError):
        return 0
    n = len(ch)
    while n and not (ch[n - 1] or "").strip():
        n -= 1
    return n

def words(bible, ref):
    r = parse_list(ref)
    if not r:
        return 0
    return sum(len(verse_text(bible, b, c, v).split()) for (b, c, v, s) in r if s in (None, 0))

def term_value(bible, t):
    t = t.strip()
    m = re.match(r"^(.*?)\*(\d+)$", t)
    k = 1
    if m:
        t, k = m.group(1), int(m.group(2))
    return words(bible, t) * k

def run_test(bible, t):
    """One TVTMS test on one Bible -> True/False (None = cannot be evaluated)."""
    t = t.strip().rstrip(".")
    if not t or t == ",":
        return True
    m = re.match(r"^([1-4]?[A-Za-z]{2,4})\.(\d+):TextBeforeV1=(Exist|NotExist)$", t, re.I)
    if m:
        # Bibley's JSON Bibles have no text before verse 1: a Psalm title is either dropped (KJV) or verse 1 (DRA).
        return m.group(3).lower() == "notexist"
    m = re.match(r"^(.+?)=(Last|Exist|NotExist)$", t, re.I)
    if m:
        ref, what = m.group(1).strip(), m.group(2).lower()
        r = parse_list(ref)
        if r is None:
            return None
        if not r:
            return what == "notexist"         # a book or letter chapter Bibley's 66-book Bibles never have
        b, c, v, s = r[0]
        if what == "last":
            return last_verse(bible, b, c) == v and s is None
        if s not in (None, 0):
            # subverses: Bibley's Bibles have none
            return what == "notexist"
        ex = all(verse_text(bible, bb, cc, vv).strip() for (bb, cc, vv, ss) in r)
        if what == "exist":
            return ex
        if len(r) > 1:
            return not any(verse_text(bible, bb, cc, vv).strip() for (bb, cc, vv, ss) in r)
        # NotExist: no verse v with text. (TVTMS adds "and text in v-1", which only matters for verses some manuscripts
        # leave out; those rows are not used here, and the extra condition would fail tests like "Psa.9:30=NotExist".)
        return not ex
    m = re.match(r"^(.+?)([<>])(.+)$", t)
    if m:
        lhs = sum(term_value(bible, x) for x in m.group(1).split("+"))
        rhs = sum(term_value(bible, x) for x in m.group(3).split("+"))
        return lhs < rhs if m.group(2) == "<" else lhs > rhs
    return None

def split_tests(cell):
    return [x for x in re.split(r"\s*&\s*", cell.strip()) if x.strip()]

# ---------- TVTMS sections ----------
def read_sections(path):
    lines = open(path, encoding="utf-8").read().split("\n")
    i0 = next(i for i, l in enumerate(lines) if l.startswith("#DataStart(Condensed)"))
    i1 = next(i for i, l in enumerate(lines) if l.startswith("#DataEnd(Condensed)"))
    secs, cur = [], None
    for raw in lines[i0 + 1:i1]:
        p = raw.rstrip("\n").split("\t")
        while p and p[-1].strip() == "":
            p.pop()
        if not p or not p[0].strip() or p[0].startswith("#") or p[0].startswith("'") or p[0].strip() == ",":
            continue
        h = p[0].strip()
        if h.startswith("$"):
            cur = {"name": h[1:].strip(), "cols": [x.strip() for x in p[1:]], "tests": collections.defaultdict(list), "rows": []}
            secs.append(cur)
            continue
        if cur is None:
            continue
        if h.upper().startswith("TEST"):
            for j, cell in enumerate(p[1:]):
                if j < len(cur["cols"]):
                    cur["tests"][j].append(cell)
            continue
        if h == "BIBLES":
            cur["cols"] = [x.strip() for x in p[1:]]
            continue
        if len(p) > 1 and p[1].strip().startswith("&"):
            # Psalms layout: "<column names joined by +>\t & test & test"
            cur.setdefault("named", []).append(([n.strip() for n in h.split("+")], p[1]))
            continue
        cur["rows"].append((h, p[1:]))
    return secs

# TVTMS errata found while building (the test contradicts the section's own mapping rows and every other Psalm section):
#   Psa.19:1-19:14, "Latin + Greek": "Psa.18:15=NotExist" should be "Psa.18:15=Last" (Latin Psalm 18 = KJV Psalm 19 + title,
#   15 verses; the Psalm 20 section uses "Psa.19:10=Last" the same way).
TVTMS_FIXES = {("Psa.19:1-19:14", "Psa.18:15=NotExist"): "Psa.18:15=Last"}

# A place TVTMS describes only in its notes ("PassageMoved occurs only at Rom.16:25-27 which is found at Rom.14:24-26 in some
# manuscripts"; TAGNT tags those words "Rom.16.25{14.24}"). A Bible that prints the doxology as Romans 14:24-26 (the WEB does)
# gets it mapped back to KJV 16:25-27. (name, tests that must all pass, [(their verses, KJV verses)])
EXTRA_RULES = [("Rom.14:24-26 (doxology moved)", ["Rom.14:26=Last", "Rom.16:25=NotExist"], [("Rom.14:24-26", "Rom.16:25-27")])]

def column_tests(sec):
    """-> [ (column index, [tests]) ] for each mapping column"""
    out = []
    named = sec.get("named")
    for j, col in enumerate(sec["cols"]):
        if named:
            ts = []
            found = False
            for names, cell in named:
                if any(norm(col) == norm(n) for n in names):
                    ts += split_tests(cell)
                    found = True
            out.append((j, ts if found else None))
        else:
            out.append((j, [t for cell in sec["tests"].get(j, []) for t in split_tests(cell)]))
    return [(j, None if ts is None else [TVTMS_FIXES.get((sec["name"], t.strip()), t) for t in ts]) for j, ts in out]

def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower().split("(")[0])

def passing(sec, bible):
    """Indexes of the columns whose tests all pass on this Bible, in TVTMS order."""
    out = []
    for j, ts in column_tests(sec):
        if ts is None:
            continue
        res = [run_test(bible, t) for t in ts]
        if res and all(r is True for r in res):
            out.append(j)
    return out

def is_identity(rows):
    for t, ks, how in rows:
        ks = [k for k in ks if k[0] == t[0]]
        if how == "merge":
            if any(k != t for k in ks):
                return False
        elif ks != [t]:
            return False
    return True

def column_index(sec, name):
    for j, col in enumerate(sec["cols"]):
        if norm(col) == norm(name) or norm(col).startswith(norm(name)):
            return j
    return None

def kjv_targets(cell):
    """English (KJV) cell -> list of (b, c, v) KJV verses. Subverses .1+ of the English column are text the KJV does not
    have (LXX/Vulgate long verses), so they give no KJV verse; .0 is the KJV verse itself."""
    kind, refs = parse_cell(cell)
    if kind == "refs":
        return [(b, c, v) for (b, c, v, s) in refs if s in (None, 0)], kind
    if kind == "absent":
        return [], kind
    return None, kind

# Rows that do not renumber anything: a verse some manuscripts leave out (its number stays), or a passage missing in some.
SKIP_ROWS = {"TextMayBeMissing", "PassageMissing"}
# Columns whose numbers are the KJV's: "EngTitleMerged" is the KJV with the Psalm title joined to verse 1 (how Bibley's
# JSON KJV prints it; the card already shows the title with verse 1).
SAME_AS_KJV = {"engtitlemerged", "englishkjv", "englishkjvhebrew"}

def rows_mapping(sec, j):
    """-> list of (their (b,c,v), [kjv (b,c,v)...]) for column j; and merges (kjv verse absent in theirs -> their verse)."""
    out = []
    for typ, cells in sec["rows"]:
        if len(cells) <= j or typ.strip() in SKIP_ROWS:
            continue
        e_cell, t_cell = cells[0], cells[j]
        kv, ekind = kjv_targets(e_cell)
        if kv is None:
            continue
        tkind, trefs = parse_cell(t_cell)
        if tkind == "bad":
            continue
        if tkind == "absent":
            # KJV verse(s) e_cell are merged into their verse(s) given in [=...]
            for (b, c, v, s) in trefs:
                out.append(((b, c, v), kv, "merge"))
            continue
        if tkind != "refs":
            continue
        # their verses (subverse -> whole verse); keep order, drop duplicates
        tv = []
        for (b, c, v, s) in trefs:
            if (b, c, v) not in tv:
                tv.append((b, c, v))
        if not tv:
            continue
        if ekind == "absent" and "[" in e_cell:
            # their verse holds text the KJV keeps elsewhere: "Absent [=Mrk.12:40]"
            k2 = [(b, c, v) for (b, c, v, s) in parse_cell(e_cell)[1] if s in (None, 0)]
            for t in tv:
                out.append((t, k2, "set"))
            continue
        if len(kv) == len(tv):
            for t, k in zip(tv, kv):
                out.append((t, [k], "set"))
        elif len(kv) == 1:
            for t in tv:
                out.append((t, kv, "set"))
        elif len(tv) == 1:
            out.append((tv[0], kv, "set"))
        else:
            # unequal ranges (rare): pair in order, the last of theirs takes the rest
            for i, t in enumerate(tv):
                out.append((t, kv[i:i + 1] if i < len(tv) - 1 else kv[i:], "set"))
    return out

# ---------- check on the text itself ----------
# TVTMS's tests count words, and an English Bible's word counts can sit on the wrong side of a test that was written for
# another language (the KJV's own Php 1:16 is shorter than 1:17, so a bare test would swap them). For Bibley's English
# Bibles the mapping is also checked against the KJV text: a column is used only when its verses read more like the KJV
# verses it points to than like the KJV verses with the same numbers.
STOP = set("the and that unto with which shall they them their this from have will were when there what then upon your thou thee thy hath into".split())
def wordset(t):
    t = (t or "").lower().replace("v", "u").replace("j", "i")
    ws = re.findall(r"[a-z]+", t)
    return {re.sub(r"(eth|est|ed|es|s|e)$", "", w) for w in ws if len(w) > 3 and w not in STOP}

def sim(a, b):
    A, B = wordset(a), wordset(b)
    return len(A & B) / float(len(A | B)) if A and B else 0.0

def better_than_kjv(rows, bible, kjv):
    same, mapped, n = 0.0, 0.0, 0
    for (t, ks, how) in rows:
        if how == "merge":
            continue
        b, c, v = t
        txt = verse_text(bible, b, c, v)
        if not txt.strip():
            continue
        n += 1
        same += sim(txt, verse_text(kjv, b, c, v))
        mapped += sim(txt, " ".join(verse_text(kjv, kb, kc, kv) for (kb, kc, kv) in ks if kv > 0)) if any(k[2] > 0 for k in ks) else 0.0
    if n == 0:
        return True          # nothing to compare (e.g. only merges): trust TVTMS
    return mapped > same

def build_map(secs, bible=None, declared=None, kjv=None):
    m = {}              # (b,c,v) theirs -> list of kjv (b,c,v)
    chosen, unresolved, rejected = [], [], []
    for sec in secs:
        if not sec["rows"] or not sec["cols"]:
            continue
        if declared:
            j = column_index(sec, declared)
            if j is None or j == 0 or norm(sec["cols"][j]) in SAME_AS_KJV:
                continue
            rows = rows_mapping(sec, j)
        else:
            js = passing(sec, bible)
            if not js:
                unresolved.append(sec["name"])
                continue
            if any(jj == 0 or norm(sec["cols"][jj]) in SAME_AS_KJV for jj in js):
                continue                              # this Bible numbers this place like the KJV
            j, rows = None, None
            for jj in js:
                rr = rows_mapping(sec, jj)
                if is_identity(rr):
                    j = -1                            # same numbers as the KJV within Bibley's 66 books
                    break
                if kjv is None or better_than_kjv(rr, bible, kjv):
                    j, rows = jj, rr
                    break
                rejected.append((sec["name"], sec["cols"][jj]))
            if j is None or j == -1:
                continue
        chosen.append((sec["name"], sec["cols"][j]))
        seen = set()
        for t, ks, how in rows:                       # their verse -> KJV verse(s); a verse named twice gets both
            if how == "merge":
                continue
            if t in seen:
                m[t] = m[t] + [k for k in ks if k not in m[t]]
            else:
                m[t] = list(ks)
                seen.add(t)
        for t, ks, how in rows:                       # then KJV verses this Bible joins onto one of its verses
            if how != "merge":
                continue
            cur = m.get(t, [t])
            m[t] = cur + [k for k in ks if k not in cur]
    if bible is not None:
        for name, tests, pairs in EXTRA_RULES:
            if all(run_test(bible, t) is True for t in tests):
                chosen.append((name, "extra"))
                for theirs, kjvs in pairs:
                    for t, k in zip(parse_list(theirs), parse_list(kjvs)):
                        m[t[:3]] = [k[:3]]
    # keep only real differences
    out = {}
    for t, ks in m.items():
        if ks == [t]:
            continue
        # a KJV target in another book would be wrong for a one-book lookup: keep same-book targets only
        ks2 = [k for k in ks if k[0] == t[0]]
        out[t] = ks2
    return out, chosen, unresolved, rejected

def encode(m):
    books = collections.defaultdict(dict)
    for (b, c, v), ks in sorted(m.items()):
        books[str(b)]["%d.%d" % (c, v)] = " ".join("%d.%d" % (kc, kv) for (_, kc, kv) in sorted(ks))   # a title (v 0) first
    return dict(books)

# Live translations with no bundled text and no declared tradition keep KJV numbering, except where they number a verse
# the KJV does not have (both are in TVTMS: 3Jn.14:15 "Greek+NRSV" and Rev.12:17-13.1a "English2 (NRSV etc)"; the ESV and
# NET both end 3 John at verse 15 and Revelation 12 at verse 18). Only verses past the KJV's last verse are mapped, so a
# KJV-numbered translation is never moved.
DEFAULT_PAST_END = {"63": {"1.15": "1.14"}, "65": {"12.18": "13.1"}}

def main():
    tv = glob.glob(os.path.join(SRC, "Versification", "TVTMS*.txt"))
    assert tv, "TVTMS not found under " + SRC
    secs = read_sections(tv[0])
    bibles = load_bibles()
    maps, report = {}, {}
    for vid in BUNDLED:
        mp, chosen, unresolved, rejected = build_map(secs, bible=bibles[vid], kjv=bibles["kjv"])
        if mp:
            maps[vid] = encode(mp)
        unresolved = [u for u in unresolved if book_of(u.split(".")[0]) is not None]   # sections in the 66 books only
        report[vid] = (len(mp), collections.Counter(c for _, c in chosen), unresolved, rejected)
    for vid, col in DECLARED.items():
        mp, chosen, _, _ = build_map(secs, declared=col)
        maps[vid] = encode(mp)
        report[vid] = (len(mp), collections.Counter(c for _, c in chosen), [], [])
    maps["_default"] = DEFAULT_PAST_END
    doc = {"v": 1, "src": "STEPBible Data TVTMS (Tyndale House), CC BY 4.0", "m": maps}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=True, separators=(",", ":"), sort_keys=True)
    for vid, (n, cols, unr, rej) in report.items():
        print("%-10s %5d verses mapped; columns used: %s" % (vid, n, dict(cols)))
        if unr:
            print("           unresolved (kept KJV numbering): %s" % ", ".join(unr))
        if rej:
            print("           column rejected by the text check (kept KJV numbering): %s" % ", ".join("%s (%s)" % r for r in rej))
    print("wrote", OUT, os.path.getsize(OUT), "bytes")

if __name__ == "__main__":
    main()
