#!/usr/bin/env python3
"""build-words.py - builds data/words/<book>.json for Bibley 10.10 "In this verse" (Hebrew/Greek meaning in the verse).

Source:  STEPBible Data (Tyndale House, Cambridge), https://github.com/STEPBible/STEPBible-Data  - CC BY 4.0.
         Attribution shown in the app: "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0".
         Files used (pinned to the commit below):
           Translators Amalgamated OT+NT/TAHOT *.txt   Hebrew OT, every word tagged with a disambiguated Strong's number,
                                                         transliteration and an English gloss (Leningrad Codex)
           Translators Amalgamated OT+NT/TAGNT *.txt   Greek NT, same (words found in the Greek behind the KJV, see below)
           Lexicons/TBESH*.txt, Lexicons/TBESG*.txt     brief lexicons: lemma, transliteration, gloss for each Strong's number
         The output files are a derived work and are CC BY 4.0 too.

Usage:   python3 tools/build-words.py <STEPBible-Data checkout> [out dir = data/words]
         (git clone --depth 1 --filter=blob:none --sparse https://github.com/STEPBible/STEPBible-Data.git
          then git sparse-checkout set "Translators Amalgamated OT+NT" Lexicons)

Versification: every word goes to its KJV verse.
  - TAHOT gives the English (KJV) reference first: "Mal.4.1(3.19)#01" -> Malachi 4:1. Psalm titles are English verse 0
    ("Psa.3.0(3.1)"): they are kept apart under "t" (the app shows them with verse 1, labelled as the title).
  - TAGNT gives the NRSV reference with the KJV one in square brackets: "Rev.12.18[13.1]#01" -> Revelation 13:1.
  - Anything past the last KJV verse of a chapter (KJV verse counts read from Bibley's wd-*.json) is joined onto that
    last verse; the build prints every such case.
Which words:
  - Hebrew: Leningrad words (types L.., Q (read as qere), R); not X/V (words added from other manuscripts).
  - Greek: words in the Greek the KJV translators used (TR, Scrivener 1894): types with K or k. Where NA has a word and
    the KJV's Greek differs (type "N(K)O"), the TR word from the variant column is used instead when it is given.
    TAGNT spells shared words as NA28 does; where its spelling column gives the TR's own spelling ("TR: εἶπον"), the TR
    spelling is used (with a transliteration made by translit_grk), so the Greek shown is the Scrivener 1894 text.
    G1722 (ἐν) is checked against the accented text: smooth breathing always; the acute ἔν only before an enclitic
    (ἔν τε, ἔν τινι). TAGNT's TR-only words write it ἕν ("one") in 1Jn 5:7-8, Rev 2:14, 1Co 10:8: fixed to ἐν.
  - Hebrew sense: STEP's sense for some verbs is the noun a participle makes ("אָהֵב = to love: lover"). On a finite verb
    (any form but a participle) that noun is wrong (Deut 6:5 וְאָהַבְתָּ "you will love", not "lover"): the verb meaning is used.
Grammar: every word keeps its STEP morphology code (Hebrew OSHB-style "Hc/Vqq2ms", Greek Robinson-style "V-PAI-3S");
  data/words/morph.json gives each code used its English phrase from STEP's TEHMC / TEGMC (Morphology codes/).
Editions (Greek): each word records whether NA28 and the Byzantine text (Robinson-Pierpont, TAGNT "Byz") have it, and each
  verse counts the NA28-only and Byz-only words the TR lacks, so the app can say where a translation follows another text.

Output, one file per book (keys short; gzip-friendly):
  { "v": 2, "b": <book index 0-65>, "lang": "he"|"grc", "ed": "WLC" (Leningrad Codex) | "TR1894" (Scrivener 1894),
    "x": [[ "H7225G" (STEP disambiguated Strong's), lemma, lemma transliteration, gloss, Strong's number for the
           dictionary card (int, 0 = not a Strong's number, e.g. Hebrew prefixes/suffixes H9xxx) ], ...],
    "f": [[ word, transliteration, English gloss in this verse, x index, sense in context ("" = same as gloss),
           morphology code, edition flags (Greek: 1 = not in NA28, 2 = not in the Byzantine text; Hebrew 0) ], ...],
    "c": [ [ "<f indexes in base 36, space separated>" per verse ], ... per chapter ],
    "t": { "<chapter>": "<f indexes>" }   (Psalm titles only),
    "h": { "<c>.<v>": "<c>.<v>" }  (Hebrew only: the Hebrew Bible's number for a KJV verse, where they differ; "<c>.0" =
          a Psalm title, which the Hebrew Bible counts as verse 1),
    "d": { "<c>.<v>": [NA28 words the TR lacks, Byzantine words the TR lacks] }  (Greek only, verses where either > 0) }
  plus data/words/morph.json: { "v": 1, "he": { code: phrase }, "grc": { code: phrase } }
"""
import json, os, re, sys, glob, unicodedata, collections

STEP_SHA = "5de0a47f35f0fc13dfe1430d104e5db8a4285f9c"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
SRC = sys.argv[1] if len(sys.argv) > 1 else "/workspace/work/stepdata/sb"
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "data", "words")

CODES = ["GEN", "EXO", "LEV", "NUM", "DEU", "JOS", "JDG", "RUT", "1SA", "2SA", "1KI", "2KI", "1CH", "2CH", "EZR", "NEH", "EST", "JOB",
         "PSA", "PRO", "ECC", "SNG", "ISA", "JER", "LAM", "EZK", "DAN", "HOS", "JOL", "AMO", "OBA", "JON", "MIC", "NAM", "HAB", "ZEP",
         "HAG", "ZEC", "MAL", "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP", "COL", "1TH", "2TH", "1TI",
         "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE", "1JN", "2JN", "3JN", "JUD", "REV"]
STEP = ["Gen", "Exo", "Lev", "Num", "Deu", "Jos", "Jdg", "Rut", "1Sa", "2Sa", "1Ki", "2Ki", "1Ch", "2Ch", "Ezr", "Neh", "Est", "Job",
        "Psa", "Pro", "Ecc", "Sng", "Isa", "Jer", "Lam", "Ezk", "Dan", "Hos", "Jol", "Amo", "Oba", "Jon", "Mic", "Nam", "Hab", "Zep",
        "Hag", "Zec", "Mal", "Mat", "Mrk", "Luk", "Jhn", "Act", "Rom", "1Co", "2Co", "Gal", "Eph", "Php", "Col", "1Th", "2Th", "1Ti",
        "2Ti", "Tit", "Phm", "Heb", "Jas", "1Pe", "2Pe", "1Jn", "2Jn", "3Jn", "Jud", "Rev"]
BIDX = {s: i for i, s in enumerate(STEP)}

# ---------- KJV verse counts (Bibley's own KJV, wd-*.json) ----------
def kjv_counts():
    idx = json.load(open(os.path.join(ROOT, "sx-index.json")))["wd"]
    counts = {}
    for a, z, fn in idx:
        d = json.load(open(os.path.join(ROOT, fn)))
        for b in range(a, z + 1):
            counts[b] = [len(ch) for ch in d[str(b)]]
    return counts

# ---------- lexicons ----------
def read_lex(path, prefix):
    lex = {}
    for line in open(path, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) < 7 or not re.match(r"^" + prefix + r"\d", p[0]):
            continue
        m = re.match(r"^(" + prefix + r"\d+[A-Za-z]?)\s*=\s*(.*)$", p[1].strip())
        if not m:
            continue
        key, rel = m.group(1), m.group(2)
        form_of = ""
        fm = re.match(r"^a Form of$", rel.strip())
        if fm and re.match(r"^" + prefix + r"\d", p[2]):
            form_of = p[2]
        lex[key.upper()] = {"lemma": p[3].strip(), "xl": p[4].strip(), "gloss": p[6].strip(), "form_of": form_of.upper()}
    return lex

HEB_MAX, GRK_MAX = 8674, 5624
def strong_num(d, lex, prefix):
    """Plain Strong's number for the dictionary card, 0 when the number isn't in Strong's."""
    m = re.match(r"^" + prefix + r"(\d+)", d)
    if not m:
        return 0
    n = int(m.group(1))
    mx = HEB_MAX if prefix == "H" else GRK_MAX
    if 0 < n <= mx:
        return n
    e = lex.get(d) or lex.get(re.sub(r"[A-Za-z]$", "", d))
    if e and e["form_of"]:
        m2 = re.match(r"^" + prefix + r"(\d+)", e["form_of"])
        if m2 and 0 < int(m2.group(1)) <= mx:
            return int(m2.group(1))
    return 0

def disp_strong(d):   # "H0430G" -> "H430"
    m = re.match(r"^([HG])0*(\d+)", d)
    return m.group(1) + m.group(2) if m else d

# ---------- text clean-up ----------
HEB_DROP = set(range(0x0591, 0x05B0)) | {0x05BD, 0x05C0, 0x05C3, 0x05C4, 0x05C5, 0x05C6, 0x200D, 0x200C, 0x034F}
def clean_heb(w):
    w = w.replace("/", "").replace("\\", "")
    w = "".join(ch for ch in w if ord(ch) not in HEB_DROP)
    w = re.sub(r"(\s+[\u05e1\u05e4])+\s*$", "", w)           # setumah / petuchah paragraph marks
    w = re.sub(r"[\s\u05c3\u05c0\u05c6\u2027]+$", "", w).strip()
    return unicodedata.normalize("NFC", w)

def clean_heb_xl(x):
    x = x.replace("/", "").replace(".", "").replace("\\", "").strip().lower()
    return re.sub(r"[-\s]+$", "", x)

def clean_gloss(g):
    g = re.sub(r"[\[\{\(]\d+\.\d+[\]\}\)]\s*", "", g).replace("\u00b6", "")   # "[13.1] And" -> "And"
    g = g.replace("/", " ").replace("\\", " ")
    g = re.sub(r"\s+", " ", g).strip()
    g = re.sub(r"[\s,.;:!?\u2014\u2013\u00b7]+$", "", g)
    g = re.sub(r"^[\u2014\u2013\s]+", "", g)
    g = g.replace("<obj.>", "[object marker]")
    if re.fullmatch(r"<[^<>]+>", g):
        g = "(" + g[1:-1] + ")"          # a word the English leaves out, e.g. the Greek article: "(the)"
    else:
        g = re.sub(r"<([^<>]*)>", r"\1", g)
    return g

def clean_grk(w):
    w = w.replace("\u00b6", "")
    w = re.sub(r"[,.;:\u00b7\u0387\u037e!?\u2019\u2018'\u02bc\u1fbd\u2014\u2013()\[\]\u2e00-\u2e7f]+$", "", w.strip())
    w = re.sub(r"^[\[(\u2e00-\u2e7f]+", "", w)
    return unicodedata.normalize("NFC", w.strip())

GRK_BASE = {"\u03b1": "a", "\u03b2": "b", "\u03b3": "g", "\u03b4": "d", "\u03b5": "e", "\u03b6": "z", "\u03b7": "\u0113",
            "\u03b8": "th", "\u03b9": "i", "\u03ba": "k", "\u03bb": "l", "\u03bc": "m", "\u03bd": "n", "\u03be": "x",
            "\u03bf": "o", "\u03c0": "p", "\u03c1": "r", "\u03c3": "s", "\u03c2": "s", "\u03c4": "t", "\u03c5": "u",
            "\u03c6": "ph", "\u03c7": "ch", "\u03c8": "ps", "\u03c9": "\u014d"}
def translit_grk(w):
    """Greek word -> transliteration in STEP's style (\u0113 \u014d, h for rough breathing, ng for gamma before a velar).
    Matches STEP's own transliteration for about 97% of TAGNT words (the rest are STEP's elision marks and inconsistencies)."""
    letters = []
    for ch in unicodedata.normalize("NFD", w):
        if ch == "\u0314":
            if letters:
                letters[-1][2] = True
            continue
        if unicodedata.category(ch) == "Mn":
            continue
        lo = ch.lower()
        if lo in GRK_BASE:
            letters.append([lo, ch != lo, False])
    s = ""
    for j, (c, up, rough) in enumerate(letters):
        t = GRK_BASE[c]
        if c == "\u03b3" and j + 1 < len(letters) and letters[j + 1][0] in "\u03b3\u03ba\u03be\u03c7":
            t = "n"
        piece = t
        if rough and c == "\u03c1":
            piece = "rh"
        elif rough:
            if j > 0 and letters[j - 1][0] in "\u03b1\u03b5\u03b7\u03bf\u03c9\u03c5" and c in "\u03b9\u03c5":
                pl = len(GRK_BASE[letters[j - 1][0]])
                prev = s[-pl:]
                s = s[:-pl] + ("H" + prev.lower() if letters[j - 1][1] else "h" + prev)
            else:
                piece = ("H" if up else "h") + t
                up = False
        if up:
            piece = piece[0].upper() + piece[1:]
        s += piece
    return s

def strip_marks(w):
    return "".join(ch for ch in unicodedata.normalize("NFD", w) if unicodedata.category(ch) != "Mn").lower()

# Greek enclitics: a preceding \u1f10\u03bd takes an acute (\u1f14\u03bd) only before one of these (unaccented) words.
ENCLITICS = {"\u03c4\u03b5", "\u03c4\u03b9\u03c2", "\u03c4\u03b9", "\u03c4\u03b9\u03bd\u03b1", "\u03c4\u03b9\u03bd\u03b9",
             "\u03c4\u03b9\u03bd\u03bf\u03c2", "\u03c4\u03b9\u03bd\u03b5\u03c2", "\u03c4\u03b9\u03c3\u03b9", "\u03c4\u03b9\u03c3\u03b9\u03bd",
             "\u03c0\u03bf\u03c5", "\u03c0\u03bf\u03c4\u03b5", "\u03c0\u03c9\u03c2", "\u03b3\u03b5", "\u03bc\u03bf\u03c5",
             "\u03bc\u03bf\u03b9", "\u03bc\u03b5", "\u03c3\u03bf\u03c5", "\u03c3\u03bf\u03b9", "\u03c3\u03b5"}
EN_SMOOTH, EN_ACUTE, EN_CAP = "\u1f10\u03bd", "\u1f14\u03bd", "\u1f18\u03bd"
def fix_en(words):
    """G1722 (\u1f10\u03bd 'in') checked against the accented text, per verse in order: smooth breathing always; acute only before an
    enclitic. TAGNT's TR-only words write it \u1f15\u03bd (rough breathing: the numeral 'one') - fixed. Returns the number changed."""
    n = 0
    for i, t in enumerate(words):
        if not t[6].startswith("G1722"):
            continue
        w = t[3]
        if strip_marks(w) != "\u03b5\u03bd":
            continue
        nxt = words[i + 1][3] if i + 1 < len(words) and words[i + 1][:3] == t[:3] else ""
        enclitic = bool(nxt) and strip_marks(nxt) in ENCLITICS and not re.search("[\u0301\u0300\u0342]", unicodedata.normalize("NFD", nxt))
        if w[:1].isupper() or w[:1] in ("\u1f18", "\u1f1c", "\u1f19", "\u1f1d"):
            good = EN_CAP
        else:
            good = EN_ACUTE if enclitic else EN_SMOOTH
        if w != good or t[4] not in ("en", "En"):
            words[i] = t[:3] + (good, "En" if good == EN_CAP else "en") + t[5:]
            n += 1
    return n

# STEP senses that are the noun a participle makes; on a finite verb the verb meaning is used instead (see docstring).
AGENT_SENSES = {"lover", "friend", "potter", "seer", "overseer", "cupbearer", "relative"}
def heb_main_morph(ds, morph):
    """The morphology segment of the tagged (braced) word in a TAHOT word: 'H9001/{H0157G}' + 'Hc/Vqq2ms' -> 'Vqq2ms'."""
    parts, ms = ds.split("/"), morph.split("/")
    idx = next((i for i, x in enumerate(parts) if "{" in x), 0)
    m = ms[idx] if idx < len(ms) else ""
    return m[1:] if idx == 0 and m[:1] in ("H", "A") else m

def is_finite_verb(m):
    """OSHB verb code 'V' + stem + form: forms r/s are participles; everything else (perfect, imperfect, sequential,
    imperative, jussive, cohortative, infinitives) is not."""
    return len(m) >= 3 and m[0] == "V" and m[2] not in "rs"

def sense_of(sub, gloss):
    """TAGNT/TAHOT sub-meaning -> the sense this word has here ('' when it adds nothing to the gloss)."""
    sub = (sub or "").strip()
    if not sub:
        return ""
    s = ""
    if "\u00bb" in sub:
        left, right = sub.split("\u00bb", 1)
        right = right.split("|", 1)[1] if "|" in right else right
        m = re.match(r"^[^:@]*?:?\d+_(.+)$", right)
        if m and "@" not in right:
            s = m.group(1)
        else:
            s = left
    elif "@" not in sub:
        s = sub
    s = s.replace("_", " ").strip().lstrip(":").strip()
    s = re.sub(r"\[[^\]]*\]|\([A-Z ]+\)", "", s)         # "serve[God; temple]", "make(OBJECT)"
    s = re.sub(r"\s+", " ", s).strip(" ;/")
    s = "; ".join([x.strip() for x in s.split(";") if x.strip()][:2])
    if not s or s.lower() == (gloss or "").lower().strip() or s.lower() in (gloss or "").lower().split("/"):
        return ""
    return s

REF = re.compile(r"^([1-3A-Z][a-z]{2}|[1-3][A-Z][a-z])\.(\d+)\.(\d+)((?:[\[\(\{]\d+\.\d+[\]\)\}])*)#(\d+)=(\S+)")

# ---------- Hebrew (TAHOT) ----------
def parse_tahot(files, lex):
    out = []   # (b, c, v, word, xl, gloss, dstrong, sense, morph, edition flags, (hebrew c, v))
    skipped = collections.Counter()
    fixed_sense = [0]
    for f in files:
        for line in open(f, encoding="utf-8"):
            if not line[:1].isalnum() or "#" not in line[:24]:
                continue
            p = line.rstrip("\n").split("\t")
            m = REF.match(p[0])
            if not m:
                continue
            bk, c, v, extra, _, typ = m.groups()
            if bk not in BIDX:
                continue
            if not (typ.startswith("L") or typ.startswith("Q") or typ.startswith("R")):
                skipped[typ] += 1
                continue
            heb, xl, tr, ds = p[1], p[2], p[3], p[4]
            morph = p[5].strip() if len(p) > 5 else ""
            hm = re.search(r"\((\d+)\.(\d+)\)", extra or "")
            href = (int(hm.group(1)), int(hm.group(2))) if hm else (int(c), int(v))
            mm = re.search(r"\{(H\d+[A-Za-z]?)\}", ds)
            parts = re.findall(r"H\d+[A-Za-z]?", ds)
            d = mm.group(1) if mm else next((x for x in parts if not x.startswith("H9")), parts[0] if parts else "")
            d = d.upper()
            # sense in context from the expanded tag: {H7225G=...=: beginning>>first:1_beginning}
            exp = p[11] if len(p) > 11 else ""
            em = re.search(r"\{" + re.escape(d) + r"=[^=]*=([^}]*)\}", exp, re.I)
            e = lex.get(d) or lex.get(re.sub(r"[A-Z]$", "", d)) or {}
            gl = e.get("gloss", "") or (em.group(1) if em else "")
            sense = sense_of(em.group(1) if em else "", gl)
            gm = re.match(r"^(to [^:]+):\s*(.+)$", gl)
            if gm and gm.group(2).strip().lower() in AGENT_SENSES and is_finite_verb(heb_main_morph(ds, morph)):
                # keep the senses STEP gives that are not the participle noun ("overseer; appoint" -> "appoint"),
                # else the verb meaning ("lover" -> "to love")
                rest = [x.strip() for x in (sense or gm.group(2)).split(";") if x.strip() and x.strip().lower() not in AGENT_SENSES]
                sense = "; ".join(rest) if rest else gm.group(1).strip()
                fixed_sense[0] += 1
            out.append((BIDX[bk], int(c), int(v), clean_heb(heb), clean_heb_xl(xl), clean_gloss(tr), d, sense, morph, 0, href))
    print("Hebrew finite verbs given the verb meaning instead of a participle noun:", fixed_sense[0])
    return out, skipped

# ---------- Greek (TAGNT) ----------
VAR = re.compile(r"(\S+)\s+\((?:[A-Za-z]=)?([^)]*)\)\s+(.*?)\s+-\s+(G\d+[A-Za-z]?)=(\S+)\s+in:\s*([^;]+)")

def eds_of(s):
    """'NA28+NA27+Tyn+SBL+WH+Treg+TR+Byz' / 'TR\u00bb1+Byz' -> {'NA28', ..., 'TR', 'Byz'}"""
    return {re.split("[\u00bb\u00ab]", x.strip())[0] for x in re.split(r"[+\s]+", s or "") if x.strip()}

def ed_flags(eds):
    return (0 if "NA28" in eds else 1) | (0 if "Byz" in eds else 2)

def tr_spelling(col):
    """Spelling column 'Tyn+WH: \u0394\u03b1\u03c5\u03b5\u1f76\u03b4 ; +TR: \u0394\u03b1\u03b2\u1f76\u03b4 ;' -> the TR's spelling ('' if the TR spells it as NA28)."""
    for seg in (col or "").split(";"):
        if ":" not in seg:
            continue
        eds, form = seg.split(":", 1)
        if "TR" in eds_of(eds) and form.strip():
            return form.strip().split()[0]
    return ""
def parse_tagnt(files, lex):
    out, types, skipped, swapped = [], [], collections.Counter(), 0
    other_only = collections.defaultdict(lambda: [0, 0])   # (b, c, v) -> [NA28 words the TR lacks, Byz words the TR lacks]
    respelled = [0]
    for f in files:
        for line in open(f, encoding="utf-8"):
            if not line[:1].isalnum() or "#" not in line[:30]:
                continue
            p = line.rstrip("\n").split("\t")
            m = REF.match(p[0])
            if not m:
                continue
            bk, c, v, extra, _, typ = m.groups()
            if bk not in BIDX:
                continue
            km = re.search(r"\[(\d+)\.(\d+)\]", extra or "")
            if km:
                c, v = km.group(1), km.group(2)
            core = re.sub(r"\([^)]*\)", "", typ)   # letters outside brackets
            if "(K)" in typ:
                # NA word, the KJV's Greek differs: use the TR word from the variants column when given
                hit = None
                for vm in VAR.finditer(p[6] if len(p) > 6 else ""):
                    if "TR" in eds_of(vm.group(6)):
                        hit = vm
                        break
                if not hit:
                    skipped[typ] += 1
                    continue
                w, xl, gl, d = hit.group(1), hit.group(2), hit.group(3), hit.group(4).upper()
                e = lex.get(d) or lex.get(re.sub(r"[A-Z]$", "", d)) or {}
                out.append((BIDX[bk], int(c), int(v), clean_grk(w), xl.strip(), clean_gloss(gl), d, "", hit.group(5).strip(),
                            ed_flags(eds_of(hit.group(6))), None))
                types.append(typ)
                swapped += 1
                continue
            if not ("K" in core or "k" in core or "(k)" in typ):
                skipped[typ] += 1
                # a word the TR does not have: counted per verse for the edition note
                eds = eds_of(p[5] if len(p) > 5 else "")
                key = (BIDX[bk], int(c), int(v))
                if "NA28" in eds:
                    other_only[key][0] += 1
                if "Byz" in eds:
                    other_only[key][1] += 1
                continue
            gm = re.match(r"^(.*?)\s*\(([^)]*)\)\s*$", p[1].strip())
            w, xl = (gm.group(1), gm.group(2)) if gm else (p[1], "")
            trw = tr_spelling(p[7] if len(p) > 7 else "")
            if trw and clean_grk(trw) != clean_grk(w):
                w, xl = trw, translit_grk(clean_grk(trw))
                respelled[0] += 1
            d = p[3].split("=")[0].strip().upper()
            morph = p[3].split("=", 1)[1].strip() if "=" in p[3] else ""
            dict_gloss = p[4].split("=", 1)[1].strip() if "=" in p[4] else ""
            e = lex.get(d) or lex.get(re.sub(r"[A-Z]$", "", d)) or {}
            sense = sense_of(p[9] if len(p) > 9 else "", e.get("gloss") or dict_gloss)
            out.append((BIDX[bk], int(c), int(v), clean_grk(w), xl.strip(), clean_gloss(p[2]), d, sense, morph,
                        ed_flags(eds_of(p[5] if len(p) > 5 else "")), None))
            types.append(typ)
    # The KJV's Greek adds a closing note after the last "Amen" of most letters ("written to the Romans from Corinth...").
    # The KJV prints it after the text, outside the verse, so it is left out.
    last = {}
    for t in out:
        last[t[0]] = max(last.get(t[0], (0, 0)), (t[1], t[2]))
    keep, amen_seen, dropped = [], set(), 0
    for t, typ in zip(out, types):
        if (t[1], t[2]) == last[t[0]]:
            if t[0] in amen_seen and typ in ("K", "k"):
                dropped += 1
                continue
            if "\u03b1\u03bc\u03b7\u03bd" in unicodedata.normalize("NFD", t[3]).lower().replace("\u0301", "").replace("\u0313", "").replace("\u0314", "").replace("\u0342", "").replace("\u0300", ""):
                amen_seen.add(t[0])
        keep.append(t)
    print("Greek subscription words left out:", dropped)
    print("Greek words given the TR's own spelling:", respelled[0])
    print("G1722 forms corrected against the accented text:", fix_en(keep))
    return keep, skipped, swapped, other_only

def read_morph_codes(path):
    """TEHMC / TEGMC 'FULL MORPHOLOGY CODES': code line ('HVqq2ms<TAB>Function=...') then its English phrase."""
    lines = open(path, encoding="utf-8-sig").read().split("\n")
    st = next(i for i, l in enumerate(lines) if l.startswith("FULL MORPHOLOGY CODES"))
    out = {}
    for i in range(st, len(lines) - 1):
        m = re.match(r"^([A-Z][A-Za-z0-9\-]*)\t(Function=.*)$", lines[i])
        if m:
            out[m.group(1)] = re.sub(r"\s+", " ", lines[i + 1].strip().strip('"')).replace(" : ", ": ").strip()
    return out

def write_morph(used):
    heb = read_morph_codes(glob.glob(os.path.join(SRC, "Morphology codes", "TEHMC*.txt"))[0])
    grk = read_morph_codes(glob.glob(os.path.join(SRC, "Morphology codes", "TEGMC*.txt"))[0])
    out, missing = {"v": 1, "he": {}, "grc": {}}, []
    for code in sorted(used["he"]):
        lang = code[:1] if code[:1] in ("H", "A") else "H"
        for i, seg in enumerate(code.split("/")):
            seg = seg if i == 0 else lang + seg          # only the first segment carries the language letter
            if seg in heb:
                out["he"][seg] = heb[seg]
            else:
                missing.append(seg)
    for code in sorted(used["grc"]):
        for part in code.split(" + "):              # "A-NUI + G3638=A-NUI": a Strong's number covering two words
            part = part.split("=", 1)[-1].strip()
            if part in grk:
                out["grc"][part] = grk[part]
            else:
                missing.append(part)
    with open(os.path.join(OUT, "morph.json"), "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=True, separators=(",", ":"), sort_keys=True)
    print("morph.json: %d Hebrew/Aramaic + %d Greek codes; codes with no phrase in TEHMC/TEGMC (%d): %s"
          % (len(out["he"]), len(out["grc"]), len(set(missing)), sorted(set(missing))[:30]))

def build():
    counts = kjv_counts()
    tah = sorted(glob.glob(os.path.join(SRC, "Translators Amalgamated OT+NT", "TAHOT *.txt")))
    tag = sorted(glob.glob(os.path.join(SRC, "Translators Amalgamated OT+NT", "TAGNT *.txt")))
    lexh = read_lex(glob.glob(os.path.join(SRC, "Lexicons", "TBESH*.txt"))[0], "H")
    lexg = read_lex(glob.glob(os.path.join(SRC, "Lexicons", "TBESG*.txt"))[0], "G")
    assert len(tah) == 4 and len(tag) == 2, (tah, tag)
    hw, hskip = parse_tahot(tah, lexh)
    gw, gskip, swapped, other_only = parse_tagnt(tag, lexg)
    print("Hebrew words:", len(hw), "skipped:", dict(hskip))
    print("Greek words:", len(gw), "skipped:", dict(gskip), "TR swaps:", swapped)
    os.makedirs(OUT, exist_ok=True)
    folded, empty, total = [], [], 0
    used_morph = {"he": set(), "grc": set()}
    by_book = collections.defaultdict(list)
    for t in hw + gw:
        by_book[t[0]].append(t)
    sizes = {}
    for b in range(66):
        words = by_book.get(b, [])
        lex = lexh if b < 39 else lexg
        P = "H" if b < 39 else "G"
        kc = counts[b]
        xs, xi, fs, fi = [], {}, [], {}
        chap = [[[] for _ in range(n)] for n in kc]
        titles = collections.defaultdict(list)
        hebref = {}
        for (_, c, v, w, xl, gl, d, sense, morph, flags, href) in words:
            if href and (href[0], href[1]) != (c, v) and v > 0 and c <= len(kc):
                hebref["%d.%d" % (c, v)] = "%d.%d" % href
            if morph:
                used_morph["he" if P == "H" else "grc"].add(morph)
            if d not in xi:
                e = lex.get(d) or lex.get(re.sub(r"[A-Z]$", "", d)) or {}
                lemma_xl = e.get("xl", "")
                if P == "H":
                    lemma_xl = clean_heb_xl(lemma_xl)
                xi[d] = len(xs)
                xs.append([d, e.get("lemma", ""), lemma_xl,
                           e.get("gloss", ""), strong_num(d, lex, P)])
            key = (w, xl, gl, xi[d], sense, morph, flags)
            if key not in fi:
                fi[key] = len(fs)
                fs.append(list(key))
            k = fi[key]
            if v == 0:
                titles[c].append(k)
                continue
            if c > len(kc):
                folded.append((CODES[b], c, v, "chapter past KJV"))
                c, v = len(kc), kc[-1]
            elif v > kc[c - 1]:
                folded.append((CODES[b], c, v, "-> %d:%d" % (c, kc[c - 1])))
                v = kc[c - 1]
            chap[c - 1][v - 1].append(k)
            total += 1
        for ci, ch in enumerate(chap):
            for vi, vv in enumerate(ch):
                if not vv:
                    empty.append("%s %d:%d" % (CODES[b], ci + 1, vi + 1))
        b36 = lambda n: "0123456789abcdefghijklmnopqrstuvwxyz"[n] if n < 36 else b36(n // 36) + "0123456789abcdefghijklmnopqrstuvwxyz"[n % 36]
        doc = {"v": 2, "b": b, "lang": "he" if P == "H" else "grc", "ed": "WLC" if P == "H" else "TR1894", "x": xs, "f": fs,
               "c": [[" ".join(b36(k) for k in vv) for vv in ch] for ch in chap]}
        if titles:
            doc["t"] = {str(c): " ".join(b36(k) for k in ks) for c, ks in sorted(titles.items())}
        if hebref:
            doc["h"] = dict(sorted(hebref.items(), key=lambda kv: tuple(map(int, kv[0].split(".")))))
        dd = {"%d.%d" % (c, v): n for (bb, c, v), n in sorted(other_only.items()) if bb == b and (n[0] or n[1])
              and c <= len(kc) and v <= kc[c - 1]}
        if dd:
            doc["d"] = dd
        fn = os.path.join(OUT, CODES[b].lower() + ".json")
        with open(fn, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
        sizes[CODES[b]] = os.path.getsize(fn)
    write_morph(used_morph)
    print("words placed:", total)
    print("folded onto the last KJV verse (%d):" % len(folded))
    for x in collections.Counter((a, b) for a, b, _, _ in folded).items():
        print("  ", x)
    print("KJV verses with no words (%d):" % len(empty), empty[:40])
    print("files:", len(sizes), "total bytes:", sum(sizes.values()), "largest:", max(sizes.items(), key=lambda kv: kv[1]))
    with open(os.path.join(OUT, "README.md"), "w") as fh:
        fh.write("# data/words\n\nOne file per book for Bibley's \"In this verse\" section (Hebrew and Greek words of each verse).\n"
                 "Built by tools/build-words.py from STEPBible Data (TAHOT, TAGNT, TBESH, TBESG), commit " + STEP_SHA + ".\n\n"
                 "Hebrew and Greek data: STEPBible.org (Tyndale House), CC BY 4.0 - https://github.com/STEPBible/STEPBible-Data.\n"
                 "These derived files are CC BY 4.0 too. Verses follow KJV numbering.\n"
                 "Greek = the Textus Receptus (Scrivener 1894) words of TAGNT; Hebrew = Leningrad Codex words of TAHOT.\n"
                 "morph.json: English phrases for the morphology codes used, from STEPBible TEHMC / TEGMC (CC BY 4.0).\n"
                 "versemap.json: other translations' verse numbers -> KJV verses (tools/build-versemap.py, STEPBible TVTMS, CC BY 4.0).\n")

if __name__ == "__main__":
    build()
