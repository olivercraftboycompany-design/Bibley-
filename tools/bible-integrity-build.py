#!/usr/bin/env python3
"""Bibley Phase 3 (Scripture integrity): rebuild bibles/<id>.json.gz with clean verse text plus a
separate "x" block the reader draws from (titles, headings, combined and omitted verses).

Run from the repo root (needs the two free sources downloaded first, see --help):
    python3 tools/bible-integrity-build.py --hao /tmp/hc --usfm /tmp/usfm

Sources (both free, public domain or openly licensed, the same lineage as the bundled text):
  * Free Use Bible API complete JSON  https://bible.helloao.org/api/<hao-id>/complete.json  (structure:
    Psalm titles, headings, the item boundaries where the simple JSON lost a space)
  * eBible.org USFM                   https://ebible.org/Scriptures/<ebible-id>_usfm.zip    (verse ranges
    such as "\\v 16-17", verses present only as a footnote, \\sp speaker lines, \\qa acrostic letters)

Rules (so the Scripture words never change):
  * The verse text in "b" is only ever changed by: removing the pilcrow sign, inserting a space where two
    source items were glued together ("him,Verily"), and moving heading words that were glued into the
    verse ("rooms.FriendsWe") out into x.h. Every rewritten verse is checked: with all spaces removed it
    must equal the old verse minus the pilcrows and moved headings, or it is left exactly as it was.
  * The number of verses in every chapter array stays the same (verse keys and IDs do not change).

x block (all keys optional; book index is 0-based like rl-kjv.json and sections.json):
  x.t  {"18.51": "To the chief Musician..."}         Psalm title (superscription) shown above verse 1
  x.h  {"21.1.4": [[offset, "Friends", "sp"], ...]}  heading inside/before a verse; offset is a character
                                                     index into that verse's text (0 = before the verse,
                                                     len = after it). kinds: sp speaker, acr acrostic
                                                     letter, s section heading glued into the text,
                                                     d descriptive line, sub KJV/RV epistle subscription,
                                                     r passage reference line (T4T)
  x.c  {"0.2.16": [16, 17]}                          combined verses: text is in the first verse
  x.o  {"39.17.21": "footnote text or empty"}         verse not in this translation's main text
  x.p  ["0.1.6", "41.4.11:57"]                       where the source had a pilcrow (paragraph sign)
  dv   2                                             data version (index.html refreshes older saved copies)
"""
import argparse, glob, gzip, json, os, re, sys, collections

HAO = {'asv': 'eng_asv', 'bsb': 'BSB', 'darby': 'eng_dby', 'dra': 'eng_dra', 'fbv': 'eng_fbv', 'gnv': 'eng_gnv',
       'kjv': 'eng_kjv', 'lsv': 'eng_lsv', 'msb': 'eng_msb', 'rv': 'eng_rv5', 't4t': 'eng_t4t', 'ulb': 'eng_ulb',
       'web': 'ENGWEBP', 'webster': 'eng_wbs', 'ylt': 'eng_ylt'}
EBIBLE = {'asv': 'eng-asv', 'bsb': 'engbsb', 'darby': 'engDBY', 'dra': 'engDRA', 'fbv': 'engfbv', 'gnv': 'enggnv',
          'kjv': 'eng-kjv2006', 'lsv': 'englsv', 'msb': 'engmsb', 'rv': 'eng-rv', 't4t': 'eng-t4t', 'ulb': 'engULB',
          'web': 'engwebp', 'webster': 'engwebster', 'ylt': 'engylt'}
# Translations whose files change. dra, gnv, lsv, webster and ylt have nothing to fix here (their Psalm titles
# are already part of verse 1 in the source, and they have no glued items, pilcrows or gaps), so they are left
# byte-for-byte as they were.
BUILD = ['asv', 'bsb', 'darby', 'fbv', 'kjv', 'msb', 'rv', 't4t', 'ulb', 'web']
DV = 2
# Hand-checked fixes for spots the source data cannot settle on its own. Each one is an exact match on the old
# text (logged and skipped if the text is different) and only inserts a space or moves a glued subscription out.
#   (id, book index, chapter, verse, old words, new words, moved heading or None)
MANUAL = [
    ('bsb', 34, 3, 19, 'upon the heights!For the choirmaster. With stringed instruments.', 'upon the heights!', 'For the choirmaster. With stringed instruments.'),
    ('t4t', 2, 8, 20, 'hind legs.Then', 'hind legs. Then', None),
    ('t4t', 23, 20, 7, 'a prophet,you deceived', 'a prophet, you deceived', None),
    ('t4t', 25, 4, 14, 'Yahweh God!Do not', 'Yahweh God! Do not', None),
    ('t4t', 25, 12, 15, 'I, Yahweh,have the', 'I, Yahweh, have the', None),
    ('t4t', 25, 41, 5, 'thick.There was', 'thick. There was', None),
    ('t4t', 38, 1, 8, 'such gifts?He would', 'such gifts? He would', None),
    ('t4t', 23, 26, 20, 'At that time,Uriah', 'At that time, Uriah', None),
    ('ulb', 13, 2, 8, 'from Lebanon,for I know', 'from Lebanon, for I know', None),
    ('ulb', 23, 33, 13, 'the Negev,in the land', 'the Negev, in the land', None),
]
CODES = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split()
PSA, SNG, HAB = 18, 21, 34

OPEN = '\u201c\u2018([\u2014\u2013-/'
CLOSE = ',.;:!?\u201d\u2019)]\u2014\u2013'
HEB_LETTER = re.compile(r'^[\u05d0-\u05ea]\s+[A-Z]+\.?$')
T4T_REF = re.compile(r'^(?:[123] )?[A-Z][a-z]+ \d+:\d+[a-d]?(?:-\d+[a-d]?)?$')
ACROSTIC_NAMES = {'aleph', 'beth', 'gimel', 'daleth', 'he', 'vav', 'waw', 'vau', 'zayin', 'zain', 'heth', 'cheth', 'hheth',
                  'teth', 'yodh', 'yod', 'jod', 'kaph', 'caph', 'lamedh', 'lamed', 'mem', 'nun', 'samekh', 'samech', 'samach',
                  'ayin', 'ain', 'pe', 'tsadhe', 'tzaddi', 'tzade', 'tsade', 'qoph', 'koph', 'resh', 'shin', 'schin', 'sin',
                  'tav', 'tau', 'taw'}


def ds(s):
    return re.sub(r'\s+', '', s)


def want_space(a, b):
    """Would two adjacent source items be joined with a space? (insertion only, never removes one)"""
    if not a or not b:
        return False
    if a[-1].isspace() or b[0].isspace():
        return False
    return not (a[-1] in OPEN or b[0] in CLOSE)


def strip_pilcrow(t):
    marks, out, i = [], [], 0
    s = t
    res = ''
    while i < len(s):
        if s[i] == '\u00b6':
            marks.append(len(res.strip()) if res.strip() else 0)
            i += 1
            if i < len(s) and s[i] == ' ':
                i += 1
            continue
        res += s[i]
        i += 1
    return re.sub(r'\s+', ' ', res).strip(), marks


# ---------------------------------------------------------------- helloao pieces
def pieces_of(v, bi, ch, vn, content):
    """[(text, kind)] kind None = Scripture text; otherwise a heading-like item that is not verse text."""
    out = []
    for j, x in enumerate(content):
        if isinstance(x, str):
            s = x.replace('\u00b6', '')
            kind = None
            st = s.strip()
            if bi == SNG and v == 'web' and st in ('Beloved', 'Friends', 'Lover'):
                kind = 'sp'
            elif bi == SNG and v == 'ulb' and re.match(r'^The (woman|man|women)\b', st):
                kind = 'sp'
            elif bi == HAB and v == 'ulb' and st in ('Habakkuk asks Yahweh another question', 'Yahweh replies to Habakkuk'):
                kind = 's'
            elif bi == PSA and ch == 119 and (HEB_LETTER.match(st) or st.lower().rstrip('.') in ACROSTIC_NAMES and len(st) < 12):
                kind = 'acr'
            elif v == 't4t' and T4T_REF.match(st):
                kind = 'r'
            out.append((s, kind))
        elif 'text' in x:
            s = x['text'].replace('\u00b6', '')
            kind = None
            if x.get('descriptive'):
                if bi == PSA and ch == 119 and s.strip().lower().rstrip('.') in ACROSTIC_NAMES:
                    kind = 'acr'
                elif bi == PSA and vn == 1 and all((isinstance(y, dict) and (y.get('descriptive') or 'noteId' in y or 'lineBreak' in y)) for y in content[:j]):
                    kind = 'title'
                else:
                    kind = 'd'
            out.append((s, kind))
        elif 'heading' in x:
            out.append((x['heading'], 'sp' if bi == SNG else 's'))
    return [(s, k) for s, k in out if s.strip()]


def rebuild(cur, pieces, glued):
    """Rebuild one verse from cur (pilcrows already removed). glued = set of piece indexes whose words are inside cur.
    Returns (text, [(offset, text, kind)]) or None when the words do not line up."""
    want = ''.join(ds(s) for i, (s, k) in enumerate(pieces) if k is None or i in glued)
    if ds(cur) != want:
        return None
    # map: position in cur of each non-space char
    pos = [i for i, c in enumerate(cur) if not c.isspace()]
    p = 0
    text = ''
    extras = []
    prev_text_piece = None   # last Scripture piece emitted
    gap_ws = False           # whitespace seen in cur since the last emitted Scripture char
    last_cur_end = None
    for i, (s, k) in enumerate(pieces):
        n = len(ds(s))
        if k is not None:
            if i in glued:
                if n:
                    a, z = pos[p], pos[p + n - 1]
                    if last_cur_end is not None and re.search(r'\s', cur[last_cur_end + 1:a]):
                        gap_ws = True
                    last_cur_end = z
                p += n
            extras.append([len(text), s.strip(), k])
            continue
        if n == 0:
            continue
        a, z = pos[p], pos[p + n - 1]
        seg = cur[a:z + 1]
        if text:
            ws = gap_ws or (last_cur_end is not None and bool(re.search(r'\s', cur[last_cur_end + 1:a])))
            if ws or want_space(text, seg):
                text += ' '
        text += seg
        last_cur_end = z
        gap_ws = False
        p += n
    text = re.sub(r'\s+', ' ', text).strip()
    # an extra recorded just before a space we added belongs after that space
    for e in extras:
        e[0] = min(e[0], len(text))
    return text, extras


def best_rebuild(cur, pieces):
    idx = [i for i, (s, k) in enumerate(pieces) if k is not None]
    tries = [set(idx), set()]
    if 0 < len(idx) <= 6:
        import itertools
        for r in range(1, len(idx)):
            for comb in itertools.combinations(idx, r):
                tries.append(set(comb))
    for g in tries:
        r = rebuild(cur, pieces, g)
        if r:
            return r
    return None


# ---------------------------------------------------------------- USFM
def usfm_clean(s):
    s = re.sub(r'\\f .*?\\f\*', '', s)
    s = re.sub(r'\\x .*?\\x\*', '', s)
    s = re.sub(r'\\\+?w ([^|\\]*)\|[^\\]*\\\+?w\*', r'\1', s)
    s = re.sub(r'\\\+?[a-z0-9]+\*?', ' ', s)
    return s


def note_text(s):
    s = re.sub(r'\\fr [^\\]*', '', s)
    s = re.sub(r'\\\+?w ([^|\\]*)\|[^\\]*\\\+?w\*', r'\1', s)
    s = re.sub(r'\\\+?[a-z0-9]+\*?', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'\s+([,.;:!?])', r'\1', s)
    return re.sub(r'^[+\-*]\s+', '', s)   # the footnote caller sign


def parse_usfm(folder):
    books = {}
    for f in glob.glob(os.path.join(folder, '*.usfm')):
        txt = open(f, encoding='utf-8').read()
        m = re.match(r'\ufeff?\\id (\w+)', txt)
        if not m:
            continue
        bk = {'verses': set(), 'ranges': {}, 'notes': collections.defaultdict(list), 'events': [], 'text': collections.defaultdict(str), 'd': {}}
        ch, cur = 0, None
        pend = []   # events waiting to know whether text follows inside the same verse
        for line in txt.split('\n'):
            line = line.rstrip()
            mc = re.match(r'\\c (\d+)', line)
            if mc:
                for e in pend:
                    bk['events'].append(dict(e, start=False))
                pend = []
                ch, cur = int(mc.group(1)), None
                continue
            md = re.match(r'\\d (.*)', line)
            if md and ch:
                bk['d'].setdefault(ch, []).append(re.sub(r'\s+', ' ', usfm_clean(md.group(1))).strip())
                continue
            if re.match(r'\\(s\d?|r|ms\d?|mr|cl|cp|mt\d?|mte\d?|h|toc\d|id|ide|rem|is\d?|ip|imt\d?|io\d?|iot|sr|sd\d?|usfm|sts)\b', line):
                continue   # headings and book matter are not verse text
            me = re.match(r'\\(sp|qa) (.*)', line)
            if me and ch:
                pend.append({'ch': ch, 'v': cur, 'kind': 'sp' if me.group(1) == 'sp' else 'acr', 'text': re.sub(r'\s+', ' ', usfm_clean(me.group(2))).strip(),
                             'prefix': bk['text'][(ch, cur)] if cur else ''})
                continue
            parts = re.split(r'(\\v \d+(?:-\d+)?\s?)', line)
            for part in parts:
                mv = re.match(r'\\v (\d+)(?:-(\d+))?', part)
                if mv:
                    a, b = int(mv.group(1)), int(mv.group(2) or mv.group(1))
                    # \sp / \qa lines since the last verse text belong before this verse
                    for e in pend:
                        bk['events'].append(dict(e, v=a, prefix='', start=True))
                    pend = []
                    cur = a
                    bk['verses'].add((ch, a))
                    if b != a:
                        bk['ranges'][(ch, a)] = b
                    continue
                if not cur or not ch:
                    continue
                for fn in re.finditer(r'\\f (.*?)\\f\*', part):
                    bk['notes'][(ch, cur)].append(note_text(fn.group(1)))
                t = usfm_clean(part)
                if t.strip():
                    if pend:
                        for e in pend:
                            bk['events'].append(dict(e, start=False))
                        pend = []
                    bk['text'][(ch, cur)] += ' ' + t
        for e in pend:
            bk['events'].append(dict(e, start=False))
        books[m.group(1)] = bk
    return books


def offset_in(text, prefix):
    """character offset in text after the words of prefix (compared without spaces), or None"""
    n = len(ds(prefix))
    if n == 0:
        return 0
    seen = 0
    for i, c in enumerate(text):
        if not c.isspace():
            seen += 1
            if seen == n:
                if ds(text[:i + 1]) != ds(prefix):
                    return None
                return i + 1
    return None


# ---------------------------------------------------------------- one translation
def build(v, hao_dir, usfm_dir, log):
    path = os.path.join('bibles', v + '.json.gz')
    old = json.load(gzip.open(path))
    B = old['b']
    C = json.load(open(os.path.join(hao_dir, HAO[v] + '.json'), encoding='utf-8'))
    hbooks = {b['id']: b for b in C['books']}
    U = parse_usfm(os.path.join(usfm_dir, EBIBLE[v]))
    X = {'t': {}, 'h': {}, 'c': {}, 'o': {}, 'p': []}
    st = collections.Counter()
    newB = [[list(chv) for chv in bk] for bk in B]

    def addh(bi, cn, vn, off, text, kind):
        key = '%d.%d.%d' % (bi, cn, vn)
        lst = X['h'].setdefault(key, [])
        if any(e[1] == text for e in lst):
            return
        lst.append([off, text, kind])
        st['h_' + kind] += 1

    for bi, code in enumerate(CODES):
        hb = hbooks.get(code)
        for ci, chv in enumerate(B[bi]):
            cn = ci + 1
            title = []
            hch = None
            if hb:
                for c in hb['chapters']:
                    if c['chapter']['number'] == cn:
                        hch = c['chapter']
            heads_before = []   # heading items waiting for the next verse
            verse_items = {}
            if hch:
                for it in hch['content']:
                    if it['type'] == 'hebrew_subtitle' and bi in (PSA,):
                        if re.match(r'^Psalms \d+', ' '.join(s for s in it['content'] if isinstance(s, str)).strip()):
                            continue   # the BSB's "Psalms 1-41" book division line, not a superscription
                        title.append(' '.join(s if isinstance(s, str) else s.get('text', '') for s in it['content']).strip())
                    elif it['type'] == 'heading':
                        htext = ' '.join(s for s in it['content'] if isinstance(s, str)).strip()
                        if v in ('kjv', 'rv'):
                            heads_before.append((htext, 'acr' if bi == PSA else 'sub'))
                        elif v == 't4t' and bi == SNG:
                            heads_before.append((htext, 'sp'))
                    elif it['type'] == 'verse':
                        verse_items[it['number']] = (it, heads_before)
                        heads_before = []
                trailing_heads = heads_before
            else:
                trailing_heads = []
            n = len(chv)
            # ---- verse text
            last_real = 0
            for vi in range(n):
                vn = vi + 1
                t0 = chv[vi]
                if not t0:
                    continue
                last_real = vn
                cur, marks = strip_pilcrow(t0)
                key = '%d.%d.%d' % (bi, cn, vn)
                for mk in marks:
                    X['p'].append(key if mk == 0 else key + ':' + str(mk))
                if marks:
                    st['pilcrow'] += len(marks)
                text, extras = cur, []
                if vn in verse_items:
                    it, hb4 = verse_items[vn]
                    for htext, kind in hb4:
                        addh(bi, cn, vn, 0, htext, kind)
                    pcs = pieces_of(v, bi, cn, vn, it['content'])
                    r = best_rebuild(cur, pcs)
                    if r:
                        text, extras = r
                    else:
                        st['nomatch'] += 1
                        log.append('%s %s %d:%d words differ from the source structure, text kept' % (v, code, cn, vn))
                if text != cur:
                    st['spacing'] += 1 if ds(text) == ds(cur) else 0
                # extras -> title / headings
                for off, et, kind in extras:
                    if kind == 'title':
                        title.append(et)
                        continue
                    addh(bi, cn, vn, off, et, kind)
                newB[bi][ci][vi] = text
            # headings after the last verse (KJV/RV epistle subscriptions)
            for htext, kind in trailing_heads:
                if last_real:
                    addh(bi, cn, last_real, len(newB[bi][ci][last_real - 1]), htext, kind)
            # heading-like extras sitting at the very end of a verse belong before the next verse
            for vi in range(n):
                key = '%d.%d.%d' % (bi, cn, vi + 1)
                lst = X['h'].get(key)
                if not lst:
                    continue
                L = len(newB[bi][ci][vi])
                keep = []
                for e in lst:
                    nxt = next((j for j in range(vi + 1, n) if newB[bi][ci][j]), None)
                    if e[0] >= L and e[2] in ('sp', 'acr', 's', 'r') and nxt is not None:
                        k2 = '%d.%d.%d' % (bi, cn, nxt + 1)
                        X['h'].setdefault(k2, []).insert(0, [0, e[1], e[2]])
                    else:
                        keep.append(e)
                if keep:
                    X['h'][key] = keep
                else:
                    del X['h'][key]
            if title:
                X['t']['%d.%d' % (bi, cn)] = re.sub(r'\s+', ' ', ' '.join(title)).strip()
                st['title'] += 1
            # ---- USFM: ranges, omissions, \sp / \qa lines
            ub = U.get(code)
            if not ub:
                continue
            for (c, a), b in ub['ranges'].items():
                if c != cn or a > n or not newB[bi][ci][a - 1]:
                    continue
                inner = [newB[bi][ci][j - 1] if j <= n else '' for j in range(a + 1, b + 1)]
                if all(not s for s in inner):
                    X['c']['%d.%d.%d' % (bi, cn, a)] = [a, b]
                    st['combined'] += 1
            covered = set()
            for k2, (a, b) in X['c'].items():
                kb, kc, ka = map(int, k2.split('.'))
                if kb == bi and kc == cn:
                    covered.update(range(a + 1, b + 1))
            omitted_run = False
            for vi in range(n):
                vn = vi + 1
                if newB[bi][ci][vi] or vn in covered:
                    omitted_run = False
                    continue
                note = ''
                own = [s for s in ub['notes'].get((cn, vn), []) if s]
                if own:
                    note = ' '.join(own)
                else:
                    for j in (vn - 1, vn + 1):
                        for s in ub['notes'].get((cn, j), []):
                            if re.search(r'(^|\D)%d(\D|$)' % vn, s) and re.search(r'\b(include|insert|add|omit|manuscript|copies|authorities|versions|TR|BYZ)\b', s, re.I):
                                note = s
                X['o']['%d.%d.%d' % (bi, cn, vn)] = note[:400]
                st['omitted'] += 1
                omitted_run = True
            # an omission running to the end of a chapter that is shorter than the KJV chapter (WEB Romans 16:25-27)
            if omitted_run and v != 'dra':
                kj = KJV_LEN[bi][ci] if ci < len(KJV_LEN[bi]) else n
                for vn in range(n + 1, kj + 1):
                    X['o']['%d.%d.%d' % (bi, cn, vn)] = ''
                    st['omitted_tail'] += 1
            for e in ub['events']:
                if e['ch'] != cn or not e.get('v') or e['v'] > n:
                    continue
                vt = newB[bi][ci][e['v'] - 1]
                if not vt or not e['text']:
                    continue
                key = '%d.%d.%d' % (bi, cn, e['v'])
                if any(h[1].lower() == e['text'].lower() for h in X['h'].get(key, [])):
                    continue
                if e.get('start'):
                    off = 0
                else:
                    off = offset_in(vt, e['prefix'])
                    if off is None:
                        log.append('%s %s %d:%d heading "%s" not placed (wording differs from USFM)' % (v, code, cn, e['v'], e['text']))
                        st['event_skip'] += 1
                        continue
                    if off >= len(vt):
                        nxt = next((j for j in range(e['v'], n) if newB[bi][ci][j]), None)
                        if nxt is not None:
                            key, off = '%d.%d.%d' % (bi, cn, nxt + 1), 0
                X['h'].setdefault(key, []).append([off, e['text'], e['kind']])
                st['usfm_' + e['kind']] += 1
            for key in [k for k in X['h'] if k.startswith('%d.%d.' % (bi, cn))]:
                X['h'][key].sort(key=lambda e: e[0])

    for (mv, mb, mc, mvs, a, b, head) in MANUAL:
        if mv != v:
            continue
        t = newB[mb][mc - 1][mvs - 1]
        if t.count(a) != 1:
            log.append('%s manual fix %d %d:%d not applied (text differs)' % (v, mb, mc, mvs))
            continue
        newB[mb][mc - 1][mvs - 1] = t.replace(a, b)
        if head:
            X['h'].setdefault('%d.%d.%d' % (mb, mc, mvs), []).append([len(newB[mb][mc - 1][mvs - 1]), head, 'd'])
        st['manual'] += 1

    # MSB: its Psalm titles are the first words of verse 1 (as in the BSB, which it follows); split them out
    if v == 'msb':
        bsb_new = json.load(gzip.open(os.path.join('bibles', 'bsb.json.gz')))
        bt = bsb_new.get('x', {}).get('t', {})
        for k, t in bt.items():
            b_, c_ = map(int, k.split('.'))
            if b_ != PSA or c_ > len(newB[b_]):
                continue
            v1 = newB[b_][c_ - 1][0]
            off = offset_in(v1, t)
            if off and v1[:off].strip() and ds(v1[:off]) == ds(t) and off < len(v1):
                X['t'][k] = v1[:off].strip()
                newB[b_][c_ - 1][0] = v1[off:].strip()
                st['msb_title_split'] += 1
                # headings stored against verse 1 move with the text
                hk = '%d.%d.1' % (b_, c_)
                for e in X['h'].get(hk, []):
                    e[0] = max(0, e[0] - off - 1)
            else:
                log.append('msb Psalm %d title not split (verse 1 does not start with the BSB title words)' % c_)

    # sanity: same shape, and every verse equals the old one without spaces, pilcrows and moved heading words
    for bi in range(66):
        assert len(newB[bi]) == len(B[bi]), (v, bi)
        for ci in range(len(B[bi])):
            assert len(newB[bi][ci]) == len(B[bi][ci]), (v, bi, ci)
            for vi in range(len(B[bi][ci])):
                o, nw = B[bi][ci][vi], newB[bi][ci][vi]
                if o == nw:
                    continue
                key = '%d.%d.%d' % (bi, ci + 1, vi + 1)
                moved = ''.join(ds(h[1]) for h in X['h'].get(key, []) + X['h'].get('%d.%d.%d' % (bi, ci + 1, vi + 2), []))
                tt = X['t'].get('%d.%d' % (bi, ci + 1), '') if vi == 0 else ''
                oo = ds(o.replace('\u00b6', ''))
                nn = ds(nw)
                if oo == nn:
                    continue
                stripped = oo
                for h in X['h'].get(key, []) + X['h'].get('%d.%d.%d' % (bi, ci + 1, vi + 2), []) + ([[0, tt]] if tt else []):
                    hh = ds(h[1])
                    if hh and hh in stripped:
                        stripped = stripped.replace(hh, '', 1)
                assert stripped == nn, (v, key, o, nw)
    out = {'v': old['v'], 'src': old['src'], 'b': newB, 'dv': DV}
    X = {k: val for k, val in X.items() if val}
    out['x'] = X
    raw = json.dumps(out, ensure_ascii=True, separators=(',', ':')).encode()
    with gzip.GzipFile(path, 'wb', compresslevel=9, mtime=0) as g:
        g.write(raw)
    return st


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--hao', required=True, help='folder with <hao-id>.json (complete.json) files')
    ap.add_argument('--usfm', required=True, help='folder with unzipped eBible USFM folders named <ebible-id>/')
    ap.add_argument('ids', nargs='*', default=BUILD)
    a = ap.parse_args()
    global KJV_LEN
    KJV_LEN = [[len(c) for c in b] for b in json.load(gzip.open('bibles/kjv.json.gz'))['b']]
    order = [i for i in a.ids if i != 'msb'] + (['msb'] if 'msb' in a.ids else [])
    log = []
    for v in order:
        st = build(v, a.hao, a.usfm, log)
        print(v, dict(st))
    with open('tools/bible-integrity-build.log', 'w') as f:
        f.write('\n'.join(log) + '\n')
    print(len(log), 'notes in tools/bible-integrity-build.log')


KJV_LEN = None
if __name__ == '__main__':
    main()
