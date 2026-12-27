#!/usr/bin/env python3
"""Bibley: build the non-English offline Bibles (bibles/<id>.json.gz) in KJV verse numbering.

Run from the repo root once the sources are downloaded (all public domain or openly licensed):
    python3 tools/bible-languages-build.py --hao /tmp/hc --sword /tmp/sw/alm.zip [ids...]

2026-12-27: the download-on-demand Bibles listed in tools/bible-languages.json (one per language, built the same way) are written
to a separate folder that is served by the bibley-bibles Worker from Workers KV (https://bibley-bibles.bibley.workers.dev), not into the app:
    python3 tools/bible-languages-build.py --hao /tmp/hc2 --catalog --out ../bibley-bibles-site --jobs 2 --report /tmp/lang-report.json

Sources
  * Free Use Bible API complete JSON  https://bible.helloao.org/api/<hao-id>/complete.json (built from eBible.org USFM)
  * CrossWire SWORD module PorAlmeida1911 (KJV versification, GPL electronic edition of the public-domain 1911 text)
    https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/PorAlmeida1911.zip   (needs `pip install pysword`)

Verse numbering: every book whose chapter / verse counts differ from the KJV is aligned with the KJV (bibles/kjv.json.gz, with
its Psalm titles as extra items) by a length-based dynamic-programming alignment (Gale-Church style) that rewards keeping
chapter starts and the same chapter:verse together and charges for merges and gaps. Of two runs (strong / weak same-number
bonus) the one that leaves fewer KJV verses empty wins. This moves verses that a translation numbers differently (Hebrew-style
Malachi 3:19-24 / Joel 4 / Numbers 30:1, Greek / Latin Psalm numbers, Psalm titles counted as verse 1) onto the KJV numbering the
rest of Bibley (navigation, cross references, compare, verse IDs) uses; Romans 16:25-27 printed after 14:23 is moved first.
The words are never changed.

Output (same schema as the English files, plus optional keys the reader may use):
  {"v": id, "src": source, "b": [66][chapter][verse-1] text, "x": {"t": {"<b>.<c>": psalm title}, "c": {"<b>.<c>.<v>": [v0, v1]}},
   "n": [66 book names in the translation's language], "lang": BCP-47 code, "dir": "rtl" (only when right-to-left),
   "vm": {"<b>": {"<c>.<v>": "<their c>:<their v>"}} (verses whose number was changed, so the reader can show the printed number)}
  Text is unchanged apart from whitespace. A KJV verse with no text in the translation is "" (the reader skips it).
"""
import argparse, collections, gzip, importlib.util, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))

# id: (source kind, source id, BCP-47 language, text direction)
SOURCES = {
    "rvr1909": ("hao", "spa_r09", "es", "ltr"),
    "almeida": ("sword", "PorAlmeida1911", "pt", "ltr"),
    "lsg": ("hao", "fra_lsg", "fr", "ltr"),
    "lut1912": ("hao", "deu_l12", "de", "ltr"),
    "cuvs": ("hao", "cmn_cu1", "zh-Hans", "ltr"),
    "cuv": ("hao", "cmn_cuv", "zh-Hant", "ltr"),
    "kor1910": ("hao", "kor_old", "ko", "ltr"),
    "riveduta": ("hao", "ita_riv", "it", "ltr"),
    "diodati": ("hao", "ita_dio", "it", "ltr"),
    "synodal": ("hao", "rus_syn", "ru", "ltr"),
    "vandyck": ("hao", "arb_vdv", "ar", "rtl"),
    "clementine": ("hao", "lat_clv", "la", "ltr"),
    "tglulb": ("hao", "tgl_ulb", "tl", "ltr"),
    "vie1934": ("hao", "vie_1934", "vi", "ltr"),
    "hinirv": ("hao", "HINIRV", "hi", "ltr"),
}
CATALOG = os.path.join(HERE, "bible-languages.json")
RTL_CHARS = re.compile(r"[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]")
LTR_CHARS = re.compile(r"[A-Za-z\u00c0-\u024f\u0370-\u03ff\u0400-\u04ff\u0900-\u0dff\u0e00-\u0eff\u1000-\u109f\u1200-\u137f\u3040-\u9fff\uac00-\ud7af]")


def catalog_sources():
    out = {}
    try:
        for o in json.load(open(CATALOG, encoding="utf-8")):
            out[o["id"]] = ("hao", o["hao"], o["lang"], o["dir"])
    except FileNotFoundError:
        pass
    return out


def text_dir(b):
    """Direction from the letters themselves (the source metadata is sometimes wrong)."""
    sample = " ".join(t for bk in (b[0], b[42]) for ch in bk[:3] for t in ch)
    r, l = len(RTL_CHARS.findall(sample)), len(LTR_CHARS.findall(sample))
    return "rtl" if r > l else "ltr"


CODES = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split()
SWORD_BOOKS = ["gen", "exod", "lev", "num", "deut", "josh", "judg", "ruth", "1sam", "2sam", "1kgs", "2kgs", "1chr", "2chr", "ezra",
               "neh", "esth", "job", "ps", "prov", "eccl", "song", "isa", "jer", "lam", "ezek", "dan", "hos", "joel", "amos", "obad",
               "jonah", "mic", "nah", "hab", "zeph", "hag", "zech", "mal", "matt", "mark", "luke", "john", "acts", "rom", "1cor",
               "2cor", "gal", "eph", "phil", "col", "1thess", "2thess", "1tim", "2tim", "titus", "phlm", "heb", "jas", "1pet",
               "2pet", "1john", "2john", "3john", "jude", "rev"]
PT_NAMES = ["Gênesis", "Êxodo", "Levítico", "Números", "Deuteronômio", "Josué", "Juízes", "Rute", "1 Samuel", "2 Samuel",
            "1 Reis", "2 Reis", "1 Crônicas", "2 Crônicas", "Esdras", "Neemias", "Ester", "Jó", "Salmos", "Provérbios",
            "Eclesiastes", "Cânticos", "Isaías", "Jeremias", "Lamentações", "Ezequiel", "Daniel", "Oséias", "Joel", "Amós",
            "Obadias", "Jonas", "Miquéias", "Naum", "Habacuque", "Sofonias", "Ageu", "Zacarias", "Malaquias", "Mateus",
            "Marcos", "Lucas", "João", "Atos", "Romanos", "1 Coríntios", "2 Coríntios", "Gálatas", "Efésios", "Filipenses",
            "Colossenses", "1 Tessalonicenses", "2 Tessalonicenses", "1 Timóteo", "2 Timóteo", "Tito", "Filemom", "Hebreus",
            "Tiago", "1 Pedro", "2 Pedro", "1 João", "2 João", "3 João", "Judas", "Apocalipse"]
# The Modern Hebrew source names most books in transliterated English (John = "ג'ון"); use the usual Hebrew names instead.
HE_NAMES = ["בראשית", "שמות", "ויקרא", "במדבר", "דברים", "יהושע", "שופטים", "רות", "שמואל א", "שמואל ב", "מלכים א", "מלכים ב",
            "דברי הימים א", "דברי הימים ב", "עזרא", "נחמיה", "אסתר", "איוב", "תהלים", "משלי", "קהלת", "שיר השירים", "ישעיהו", "ירמיהו",
            "איכה", "יחזקאל", "דניאל", "הושע", "יואל", "עמוס", "עובדיה", "יונה", "מיכה", "נחום", "חבקוק", "צפניה", "חגי", "זכריה",
            "מלאכי", "מתי", "מרקוס", "לוקס", "יוחנן", "מעשי השליחים", "אל הרומים", "הראשונה אל הקורינתים", "השנייה אל הקורינתים",
            "אל הגלטים", "אל האפסים", "אל הפיליפים", "אל הקולוסים", "הראשונה אל התסלוניקים", "השנייה אל התסלוניקים",
            "הראשונה אל טימותיאוס", "השנייה אל טימותיאוס", "אל טיטוס", "אל פילימון", "אל העברים", "יעקב", "הראשונה של פטרוס",
            "השנייה של פטרוס", "הראשונה של יוחנן", "השנייה של יוחנן", "השלישית של יוחנן", "יהודה", "ההתגלות"]
NAME_OVERRIDES = {"heb_mod": HE_NAMES}
CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]")


def clean(s):
    s = s.replace("\u00b6", " ")
    return re.sub(r"\s+", " ", s).strip()


def flatten(parts):
    if isinstance(parts, str):
        return parts
    if isinstance(parts, list):
        out = ""
        for p in parts:
            t = flatten(p)
            if not t:
                continue
            if out and not out[-1].isspace() and not t[0].isspace() and not re.match(r"[,.;:!?\u3001\u3002\uff0c\uff1b\uff1a\uff01\uff1f\u201d\u2019)\]]", t[0]) \
                    and not (CJK.search(out[-1]) and CJK.search(t[0])):
                out += " "
            out += t
        return out
    if isinstance(parts, dict):
        if "noteId" in parts or parts.get("lineBreak"):
            return ""
        if "text" in parts:
            return parts["text"]
        if "heading" in parts:
            return ""
    return ""


def read_hao(path):
    d = json.load(open(path, encoding="utf-8"))
    books = {b["id"]: b for b in d["books"]}
    raw, titles, names = [], {}, []
    for bi, code in enumerate(CODES):
        b = books.get(code)
        chaps = []
        names.append(clean((b or {}).get("commonName") or (b or {}).get("name") or ""))
        for ch in (b or {}).get("chapters", []):
            c = ch["chapter"]
            n = c["number"]
            while len(chaps) < n:
                chaps.append({})
            vs = chaps[n - 1]
            for it in c["content"]:
                if it.get("type") == "verse":
                    t = clean(flatten(it.get("content", [])))
                    vs[it["number"]] = (vs.get(it["number"], "") + " " + t).strip()
                elif it.get("type") == "hebrew_subtitle":
                    t = clean(flatten(it.get("content", [])))
                    if t:
                        titles[(bi, n)] = t
        raw.append(chaps)
    return raw, titles, names, d["translation"]


def read_sword(path, mod):
    from pysword.modules import SwordModules
    m = SwordModules(path)
    m.parse_modules()
    bible = m.get_bible_from_module(mod)
    structure = bible.get_structure()
    ot, nt = structure.get_books()["ot"], structure.get_books()["nt"]
    allb = ot + nt
    raw = []
    for bi, bk in enumerate(allb):
        chaps = []
        for c in range(1, bk.num_chapters + 1):
            vs = {}
            for v in range(1, bk.chapter_lengths[c - 1] + 1):
                try:
                    t = clean(bible.get(books=[SWORD_BOOKS[bi]], chapters=[c], verses=[v], clean=True))
                except Exception:
                    t = ""
                if t:
                    vs[v] = t
            chaps.append(vs)
        raw.append(chaps)
    return raw, {}, list(PT_NAMES), {"id": mod}


import math


def _ncdf(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def glen(texts):
    return sum(len(re.sub(r"\s+", "", t)) for t in texts)


def kjv_seq(kjv, kjv_titles, bi, with_titles):
    seq = []
    for c, ch in enumerate(kjv[bi]):
        if with_titles and ("%d.%d" % (bi, c + 1)) in kjv_titles:
            seq.append(((c + 1, 0), kjv_titles["%d.%d" % (bi, c + 1)]))
        for v, t in enumerate(ch):
            seq.append(((c + 1, v + 1), t))
    return seq


PEN = {(1, 1): 0.0, (2, 1): 6.0, (1, 2): 6.0, (1, 0): 9.0, (0, 1): 9.0, (3, 1): 14.0, (1, 3): 14.0}


def align(theirs, kjvs, band, ident=2.5):
    """Gale-Church style length alignment of two verse sequences (lists of ((c, v), text)), with a bonus for keeping
    the same chapter:verse. Returns a list of (their items, kjv items)."""
    n, m = len(theirs), len(kjvs)
    r = (glen(t for _, t in theirs) or 1) / float(glen(t for _, t in kjvs) or 1)
    tl = [len(re.sub(r"\s+", "", t)) for _, t in theirs]
    kl = [len(re.sub(r"\s+", "", t)) * r for _, t in kjvs]
    lp = PEN
    ts = [i == 0 or theirs[i][0][0] != theirs[i - 1][0][0] for i in range(n)]
    kst = [j == 0 or kjvs[j][0][0] != kjvs[j - 1][0][0] for j in range(m)]
    INF = float("inf")
    D = {}
    B = {}
    D[(0, 0)] = 0.0
    for i in range(n + 1):
        jc = int(i * m / max(n, 1))
        for j in range(max(0, jc - band), min(m, jc + band) + 1):
            if i == 0 and j == 0:
                continue
            best, arg = INF, None
            for (a, b), pen in lp.items():
                if i - a < 0 or j - b < 0:
                    continue
                prev = D.get((i - a, j - b))
                if prev is None:
                    continue
                l1 = sum(tl[i - a:i])
                l2 = sum(kl[j - b:j])
                if a and b:
                    mean = (l1 + l2) / 2.0
                    delta = (l2 - l1) / math.sqrt(max(mean, 1.0) * 6.8)
                    pd = max(2 * (1 - _ncdf(abs(delta))), 1e-12)
                    cost = pen + min(3.0, -0.3 * math.log(pd))
                else:
                    cost = pen
                if a == 1 and b == 1 and theirs[i - 1][0] == kjvs[j - 1][0]:
                    cost -= ident
                if a and b:
                    s1, s2 = ts[i - a], kst[j - b]
                    if s1 and s2:
                        cost -= 4.0
                    elif s1 or s2:
                        cost += 1.5
                c = prev + cost
                if c < best:
                    best, arg = c, (a, b)
            if arg is not None:
                D[(i, j)] = best
                B[(i, j)] = arg
    if (n, m) not in B and (n or m):
        raise RuntimeError("alignment failed (band too narrow)")
    out, i, j = [], n, m
    while i > 0 or j > 0:
        a, b = B[(i, j)]
        out.append((theirs[i - a:i], kjvs[j - b:j]))
        i, j = i - a, j - b
    out.reverse()
    return out


def counts(chaps):
    return [max(vs) if vs else 0 for vs in chaps]


def remap(raw, kjv, kjv_titles, titles0):
    """raw: their numbering [book][chap] {v: text}. Returns arrays in the KJV shape, plus titles, combined verses and the
    printed number of each moved verse."""
    out = [[[""] * len(ch) for ch in bk] for bk in kjv]
    titles, combined, moved, books_aligned = {}, {}, {}, []
    for bi, chaps in enumerate(raw):
        if bi >= 66:
            continue
        kc = [len(ch) for ch in kjv[bi]]
        if counts(chaps) == kc:
            for (tb, tcn), tt in titles0.items():
                if tb == bi:
                    titles["%d.%d" % (bi, tcn)] = tt
            for ci, vs in enumerate(chaps):
                for v, t in vs.items():
                    out[bi][ci][v - 1] = t
            continue
        books_aligned.append(CODES[bi])
        tc = counts(chaps)
        diff = [i for i in range(max(len(tc), len(kc))) if i >= len(tc) or i >= len(kc) or tc[i] != kc[i]]
        runs = [[0, max(len(tc), len(kc)) - 1]]  # whole book: chapters with equal counts can still be shifted
        inrun = set()
        for r in runs:
            inrun.update(range(r[0], r[-1] + 1))
        for (tb, tcn), tt in titles0.items():
            if tb == bi and (tcn - 1) not in inrun:
                titles["%d.%d" % (bi, tcn)] = tt
        for ci, vs in enumerate(chaps):
            if ci in inrun or ci >= len(kc):
                continue
            for v, t in vs.items():
                out[bi][ci][v - 1] = t
        with_titles = bi == 18
        ksall = kjv_seq(kjv, kjv_titles, bi, with_titles)
        for r in runs:
            lo, hi = r[0] + 1, r[-1] + 1
            if r[-1] >= len(kc) - 1:
                hi = 10 ** 6
            if r[-1] >= len(tc) - 1:
                hi = 10 ** 6
            theirs = []
            for ci in range(len(chaps)):
                if lo <= ci + 1 <= hi:
                    if (bi, ci + 1) in titles0:
                        theirs.append(((ci + 1, 0), titles0[(bi, ci + 1)]))
                    mx = max(chaps[ci]) if chaps[ci] else 0
                    theirs += [((ci + 1, v), chaps[ci].get(v, "")) for v in range(1, mx + 1)]
            ks = [it for it in ksall if lo <= it[0][0] <= hi]
            band = max(60, abs(len(theirs) - len(ks)) + 60)
            def badness(g):
                # KJV verses left without text + text-bearing verses merged or dropped: fewer = better fit
                bad = 0
                for th, kk in g:
                    has = any(t for _, t in th)
                    nv = len([k for k, _ in kk if k[1] > 0])
                    if not th or not has:
                        bad += nv
                    elif nv > 1:
                        bad += nv - 1
                    elif not kk:
                        bad += 1
                return bad
            cands = [align(theirs, ks, band, idt) for idt in (2.5, 0.5)]
            groups = min(cands, key=badness)
            last = None
            for th, kk in groups:
                if not th:
                    continue
                text = " ".join(t for _, t in th if t).strip()
                slots = [k for k, _ in kk]
                verses = [s_ for s_ in slots if s_[1] > 0]
                if not text:
                    if verses:
                        last = verses[0]
                    continue
                if not slots:
                    if last:
                        c, v = last
                        out[bi][c - 1][v - 1] = (out[bi][c - 1][v - 1] + " " + text).strip()
                    continue
                if not verses:
                    key = "%d.%d" % (bi, slots[0][0])
                    titles[key] = (titles.get(key, "") + " " + text).strip()
                    continue
                c, v = verses[0]
                cur = out[bi][c - 1][v - 1]
                out[bi][c - 1][v - 1] = (cur + " " + text).strip() if cur else text
                if len(verses) > 1 and verses[-1][0] == c:
                    combined["%d.%d.%d" % (bi, c, v)] = [v, verses[-1][1]]
                pr = [x[0] for x in th if x[0][1] > 0]
                pr = pr[0] if pr else th[0][0]
                if pr != (c, v):
                    moved.setdefault(str(bi), {})["%d.%d" % (c, v)] = "%d:%d" % pr
                last = (c, v)
    return out, titles, combined, moved, books_aligned


# Greek additions the Vulgate prints inside Daniel and Esther: Bibley follows the 66-book Protestant canon and KJV numbering,
# so they are left out of the reader (like the Vulgate's Tobit, Judith, Wisdom, Sirach, Baruch and Maccabees).
DROP = {"clementine": [(26, 3, range(24, 91)), (26, 13, None), (26, 14, None), (16, 10, range(4, 14)),
                       (16, 11, None), (16, 12, None), (16, 13, None), (16, 14, None), (16, 15, None), (16, 16, None)]}


def drop_additions(vid, raw):
    n = 0
    for bi, c, vs in sorted(DROP.get(vid, []), key=lambda r: -r[1]):
        if c > len(raw[bi]):
            continue
        if vs is None:
            n += len(raw[bi][c - 1])
            raw[bi][c - 1] = {}
            if c == len(raw[bi]):
                raw[bi].pop()
            continue
        ch = raw[bi][c - 1]
        keep = sorted(k for k in ch if k not in vs)
        n += len(ch) - len(keep)
        lo = min(vs)
        renum, shift = {}, len([k for k in ch if k in vs])
        for k in keep:
            renum[k if k < lo else k - shift] = ch[k]
        raw[bi][c - 1] = renum
    while raw and len(raw[16]) > 10 and not raw[16][-1]:
        raw[16].pop()
    return n


def fix_romans_doxology(raw):
    rom = raw[44]
    if len(rom) >= 16 and counts(rom)[13] == 26 and counts(rom)[15] == 24:
        for k in (24, 25, 26):
            rom[15][k + 1] = rom[13].pop(k)
    elif len(rom) >= 16 and counts(rom)[13] == 23 and counts(rom)[15] == 26 and 27 not in rom[15]:
        # 16:24 left out and the doxology numbered 24-26: put it back on 25-27 (16:24 stays empty, like the texts that omit it)
        for k in (26, 25, 24):
            if k in rom[15]:
                rom[15][k + 1] = rom[15].pop(k)


PLACEHOLDER = re.compile(r"[\W\d_]*")


def drop_placeholders(raw):
    """Some sources print a verse that is only a mark ("-", "_", "[36-37]", "(22:9)") where its words are in a bridged verse."""
    n = 0
    for bk in raw:
        for ch in bk:
            for v in [v for v, t in ch.items() if PLACEHOLDER.fullmatch(t or "")]:
                del ch[v]
                n += 1
    return n


# KJV verses that many translations leave out on purpose (later manuscripts): an empty slot here is an omission, not a bridge.
OMITTED = {(39, 17, 21), (39, 18, 11), (39, 23, 14), (40, 7, 16), (40, 9, 44), (40, 9, 46), (40, 11, 26), (40, 15, 28), (41, 17, 36),
           (41, 23, 17), (42, 5, 4), (43, 8, 37), (43, 15, 34), (43, 24, 7), (43, 28, 29), (44, 16, 24)}


def mark_bridges(b, kjv, combined):
    """The API keeps only the first number of a verse bridge (USFM "\\v 6-7" arrives as verse 6 and there is no verse 7), so in a
    book whose verse counts match the KJV the slot after a bridged verse is empty. Mark such a verse combined ("6-7"), as the
    aligned books are, so the reader shows the range instead of a gap. The verses many translations leave out on purpose
    (OMITTED, e.g. Matthew 17:21) stay empty, and so does a slot with no verse before it in the chapter. Returns how many."""
    inside = set()
    for k, v in combined.items():
        bi, c, _ = map(int, k.split("."))
        inside.update((bi, c, x) for x in range(v[0], v[1] + 1))
    n = 0
    for bi, bk in enumerate(b):
        for ci, ch in enumerate(bk):
            vi = 1
            while vi < len(ch):
                if ch[vi] or not ch[vi - 1] or (bi, ci + 1, vi + 1) in OMITTED or (bi, ci + 1, vi + 1) in inside:
                    vi += 1
                    continue
                p, e = vi - 1, vi
                while e + 1 < len(ch) and not ch[e + 1] and (bi, ci + 1, e + 2) not in OMITTED and (bi, ci + 1, e + 2) not in inside:
                    e += 1
                if (bi, ci + 1, p + 1) not in inside:
                    combined["%d.%d.%d" % (bi, ci + 1, p + 1)] = [p + 1, e + 1]
                    n += 1
                vi = e + 1
    return n


def build_one(args):
    vid, kind, sid, lang, tdir, hao_dir, sword, out_dir = args
    kd = json.load(gzip.open(os.path.join(ROOT, "bibles", "kjv.json.gz")))
    kjv, kjv_titles = kd["b"], (kd.get("x") or {}).get("t", {})
    if kind == "hao":
        raw, titles0, names, meta = read_hao(os.path.join(hao_dir, sid + ".json"))
        src = "bible.helloao.org/api/" + sid
    else:
        raw, titles0, names, meta = read_sword(sword, sid)
        src = "crosswire.org SWORD " + sid
    src_verses = sum(1 for bk in raw[:66] for ch in bk for t in ch.values() if t)
    if vid in NAME_OVERRIDES:
        names = list(NAME_OVERRIDES[vid])
    placeholders = drop_placeholders(raw)
    fix_romans_doxology(raw)
    dropped = drop_additions(vid, raw)
    b, titles, combined, moved, aligned = remap(raw, kjv, kjv_titles, titles0)
    bridged = mark_bridges(b, kjv, combined)
    found_dir = text_dir(b)
    doc = {"v": vid, "src": src, "b": b, "lang": lang, "n": names}
    x = {}
    if titles:
        x["t"] = titles
    if combined:
        x["c"] = combined
    if x:
        doc["x"] = x
    if moved:
        doc["vm"] = moved
    if found_dir == "rtl":
        doc["dir"] = "rtl"
    data = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    outp = os.path.join(out_dir, vid + ".json.gz")
    with open(outp, "wb") as fh:
        fh.write(gzip.compress(data, 9, mtime=0))
    total = sum(1 for bk in b for ch in bk for t in ch)
    empty_slots = [(bi, ci + 1, vi + 1) for bi, bk in enumerate(b) for ci, ch in enumerate(bk) for vi, t in enumerate(ch) if not t]
    # an empty slot that is part of a combined verse ("1-2") is not missing text
    covered = set()
    for k, (v0, v1) in (combined or {}).items():
        bi, c, _ = map(int, k.split("."))
        for v in range(v0 + 1, v1 + 1):
            covered.add((bi, c, v))
    missing = [e for e in empty_slots if e not in covered]
    empty_books = [CODES[bi] for bi, bk in enumerate(b) if not any(t for ch in bk for t in ch)]
    rep = {"bytes": os.path.getsize(outp), "kjv_slots": total, "source_verses": src_verses, "empty_kjv_slots": len(empty_slots),
           "missing": len(missing), "missing_pct": round(100.0 * len(missing) / total, 3), "combined": len(combined or {}),
           "bridges": bridged, "placeholders": placeholders, "moved": sum(len(v) for v in moved.values()), "aligned_books": aligned, "dropped": dropped, "dir": found_dir,
           "meta_dir": tdir, "empty_books": empty_books, "names": sum(1 for n in names if n),
           "missing_sample": ["%s %d:%d" % (CODES[bi], c, v) for bi, c, v in missing[:12]]}
    print(vid, json.dumps(rep, ensure_ascii=False), flush=True)
    return vid, rep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--hao", default="/tmp/hc")
    ap.add_argument("--sword", default="/tmp/sw/alm.zip")
    ap.add_argument("--catalog", action="store_true", help="build the download-on-demand Bibles in tools/bible-languages.json")
    ap.add_argument("--out", default=os.path.join(ROOT, "bibles"))
    ap.add_argument("--jobs", type=int, default=1)
    ap.add_argument("--report", default="")
    ap.add_argument("--skip-done", action="store_true", help="skip ids whose output file already exists (with --report merging)")
    ap.add_argument("ids", nargs="*")
    a = ap.parse_args()
    srcs = dict(catalog_sources()) if a.catalog else dict(SOURCES)
    ids = a.ids or list(srcs)
    os.makedirs(a.out, exist_ok=True)
    report = {}
    if a.report and os.path.exists(a.report):
        report = json.load(open(a.report))
    if a.skip_done:
        ids = [i for i in ids if not (os.path.exists(os.path.join(a.out, i + ".json.gz")) and i in report)]
    jobs = [(vid,) + tuple(srcs[vid]) + (a.hao, a.sword, a.out) for vid in ids]
    if a.jobs > 1 and len(jobs) > 1:
        import multiprocessing as mp
        with mp.Pool(a.jobs) as pool:
            for vid, rep in pool.imap_unordered(build_one, jobs):
                report[vid] = rep
                if a.report:
                    json.dump(report, open(a.report, "w"), ensure_ascii=False, indent=1)
    else:
        for j in jobs:
            vid, rep = build_one(j)
            report[vid] = rep
            if a.report:
                json.dump(report, open(a.report, "w"), ensure_ascii=False, indent=1)
    return report


if __name__ == "__main__":
    main()
