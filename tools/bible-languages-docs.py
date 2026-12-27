#!/usr/bin/env python3
"""Bibley: write the licence sections for the download-on-demand Bibles into docs/TRANSLATIONS.md (1b), THIRD-PARTY-NOTICES.md,
CREDITS.md and bibles/CREDITS.txt from bible-languages.js, tools/bible-languages.json, tools/bible-languages-report.json and
tools/bible-languages-picks.json. Run after tools/bible-languages-publish.py."""
import json,re,os
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
js=open(ROOT+'/bible-languages.js',encoding='utf-8').read(); L=json.loads(js[js.index('['):js.rindex(']')+1])
cat={o['id']:o for o in json.load(open(ROOT+'/tools/bible-languages.json',encoding='utf-8'))}
R=json.load(open(os.environ.get('LANG_REPORT', os.path.join(ROOT,'tools','bible-languages-report.json'))))
P=json.load(open(os.environ.get('LANG_PICKS', os.path.join(ROOT,'tools','bible-languages-picks.json'))))
def md(s): return str(s).replace('|','\\|')
skipped=[]
for s in P['skipped']:
    why=', '.join(s['why'])
    why={'nd':'only no-derivatives (ND) licences','unclear':'licence unclear'}.get(why, why)
    if s['lang']=='bel': why='only no-derivatives: eBible.org lists the A. Bokun Belarusian Bible as CC BY-ND 4.0 (the API metadata says derivatives allowed)'
    if s['lang']=='mri': why='only no-derivatives: eBible.org lists Paipera Tapu 2012 as CC BY-ND 4.0 (the API metadata says derivatives allowed)'
    if s['lang']=='dan': why='licence unclear: Danish 1931/1907, OT © 1931 Det Danske Bibelselskab, distributed under Project Gutenberg small print'
    if s['lang']=='lit': why='not a complete Bible: the only edition has 7,006 verses'
    if s['lang']=='dop': why='not a complete Bible: 23,692 verses, and only an ND licence'
    skipped.append((s['en'],s['name'],s['lang'],why,', '.join(s['ids'])))
skipped.append(('Zotung Chin','Zotung Chin','czt','source broken: the API\'s complete file has one chapter per book (2,807 verses); CC BY-NC 4.0','czt_zb'))
skipped.sort()
rows=[]
for e in L:
    r=R[e['id']]; c=cat[e['id']]
    raw=round(100*r['empty_kjv_slots']/31102,2)
    note=[]
    if r.get('bridges'): note.append('%d verse bridges shown as ranges'%r['bridges'])
    if r['missing']: note.append('%d KJV verses not in this translation'%r['missing'])
    if raw>0.5: note.append('**%.2f%% of KJV verse slots empty before bridges were marked**'%raw)
    if e.get('nc'): note.append('**non-commercial licence**')
    rows.append('| %s | %s | %s | %s | %s | %s | %s |'%(e['id'],md(e['english']+' ('+e['native']+')'),md(e['title']+(' - '+e['en'] if e['en']!=e['title'] else '')),md(e['lic']+(', '+e['cr'] if e['cr'] else '')),md(c.get('website') or ''),'%.1f MB'%(e['bytes']/1048576),md('; '.join(note) or '-')))
nlic={}
for e in L: nlic[e['lic']]=nlic.get(e['lic'],0)+1
summary=', '.join('%d %s'%(v,k) for k,v in sorted(nlic.items(),key=lambda x:-x[1]))
sec='''<!-- lang-bibles:start (generated from bible-languages.js; see tools/bible-languages-publish.py) -->
## 1b. Bibles in other languages that download when picked (added 2026-12-27, service worker bibley-v154)

One complete Bible for each language the Free Use Bible API (https://bible.helloao.org/api/available_translations.json, 149 languages
with a 66-book Bible on 2026-12-27) offers under a licence that allows redistribution and that Bibley did not already have:
**%d Bibles in %d languages** (%s). They are built by `tools/bible-languages-build.py --catalog` exactly like section 1 (KJV verse
numbering by alignment, words unchanged; verse bridges the API flattens, such as "6-7", are marked as combined verses) and are **not in
this repository or the app shell**: the files live in the Workers KV namespace `bibley-bibles` and are served read-only by the
`bibley-bibles` Worker (`cloudflare/bibles/`) at `https://bibley-bibles.bibley.workers.dev/<id>.json.gz` (catalog.json, CREDITS.txt and
index.html beside them). The app downloads one when the reader picks it, keeps it in IndexedDB for offline use, and can remove it.

Display: yes, with the licence and copyright line in each chapter header. Offline cache: yes. AI: yes (none of these licences excludes it).
CC BY-SA 4.0 conditions are met as in section 1 (copyright and source shown; Bibley's only changes are verse numbering and spacing;
the converted files are shared under CC BY-SA 4.0). **Non-commercial (NC) licences**: Indonesian AYT (CC BY-NC-SA 4.0) and Wolof MBS
(CC BY-NC 4.0) may only be used non-commercially; Bibley is free with no ads or payments, so this holds today. If Bibley is ever
sold or carries ads, remove `ind_ayt` and `wol_mbs` from `tools/bible-languages.json`.

| Id | Language | Translation | Licence and copyright | Source / terms | File | Notes |
|---|---|---|---|---|---|---|
%s

### Languages on the API that Bibley does not offer, and why (%d)

The licences say no derivatives (ND) or are unclear, so Bibley does not convert or host them (the brief: skip ND-restricted or unclear).

| Language | Native name | Code | Why | API ids |
|---|---|---|---|---|
%s
<!-- lang-bibles:end -->
'''%(len(L),len(L),summary,'\n'.join(rows),len(skipped),'\n'.join('| %s | %s | %s | %s | %s |'%tuple(md(x) for x in s) for s in skipped))
p=ROOT+'/docs/TRANSLATIONS.md'; s=open(p,encoding='utf-8').read()
s=re.sub(r'<!-- lang-bibles:start.*?<!-- lang-bibles:end -->\n','',s,flags=re.S)
i=s.index('## 2. Live translations')
s=s[:i]+sec+'\n'+s[i:]
open(p,'w',encoding='utf-8').write(s)
# THIRD-PARTY-NOTICES
attrib='\n'.join('  - %s (%s): %s%s.'%(e['title'],e['english'],e['lic'],(', '+e['cr']) if e['cr'] else '') for e in L)
tp='''<!-- lang-bibles:start -->
- Bibles in other languages that download when picked (added 2026-12-27; not in this repository: served by the `bibley-bibles` Worker
  from Workers KV, full table in `docs/TRANSLATIONS.md` section 1b), from the Free Use Bible API (bible.helloao.org), built mostly from
  eBible.org (https://ebible.org), app.library.bible and Wordproject (https://www.wordproject.org). Words unchanged; verses re-numbered
  to the KJV numbering, verse bridges marked and spacing normalized (Bibley's changes, not the licensors'). CC BY-SA 4.0 files are
  shared under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/); CC BY-NC / BY-NC-SA files are for non-commercial use only.
%s
<!-- lang-bibles:end -->
'''%attrib
p=ROOT+'/THIRD-PARTY-NOTICES.md'; s=open(p,encoding='utf-8').read()
s=re.sub(r'<!-- lang-bibles:start -->.*?<!-- lang-bibles:end -->\n','',s,flags=re.S)
i=s.index('- Almeida 1911 (Portuguese)')
s=s[:i]+tp+s[i:]
open(p,'w',encoding='utf-8').write(s)
# CREDITS.md
cr='''<!-- lang-bibles:start -->
## Bibles in other languages that download when picked (added 2026-12-27)
- %d Bibles, one per language (%s), from the Free Use Bible API (https://bible.helloao.org): eBible.org, app.library.bible, Wordproject
  and the open-bibles project. Every licence and copyright line: `docs/TRANSLATIONS.md` section 1b and
  https://bibley-bibles.bibley.workers.dev/CREDITS.txt. Not stored in this repository; served by the `bibley-bibles` Worker (`cloudflare/bibles/`).
- Built by `tools/bible-languages-build.py --catalog` (KJV verse numbering, verse bridges marked) and `tools/bible-languages-publish.py`.

<!-- lang-bibles:end -->
'''%(len(L),summary)
p=ROOT+'/CREDITS.md'; s=open(p,encoding='utf-8').read()
s=re.sub(r'<!-- lang-bibles:start -->.*?<!-- lang-bibles:end -->\n\n?','',s,flags=re.S)
i=s.index('## Bible translations in other languages: `bibles/*.json.gz` (added 2026-12-24)')
j=s.index('\n## ',i+5) if '\n## ' in s[i+5:] else len(s)
j=s.find('\n## ', i+5); j=len(s) if j<0 else j+1
s=s[:j]+cr+s[j:]
open(p,'w',encoding='utf-8').write(s)
# bibles/CREDITS.txt
bc='''
Download-on-demand Bibles in other languages (added 2026-12-27, sw bibley-v154): %d files, one per language, NOT in this folder.
Served by the bibley-bibles Worker from Workers KV at https://bibley-bibles.bibley.workers.dev/<id>.json.gz (same schema as above; built by
tools/bible-languages-build.py --catalog, list in bible-languages.js and tools/bible-languages.json, licences in docs/TRANSLATIONS.md 1b
and https://bibley-bibles.bibley.workers.dev/CREDITS.txt). Verse bridges that the API flattens ("6-7" sent as 6) are marked in x.c.
'''%len(L)
p=ROOT+'/bibles/CREDITS.txt'; s=open(p,encoding='utf-8').read()
s=re.sub(r'\nDownload-on-demand Bibles in other languages.*?CREDITS.txt\). Verse bridges that the API flattens \("6-7" sent as 6\) are marked in x.c.\n','',s,flags=re.S)
s=s.rstrip('\n')+'\n'+bc
open(p,'w',encoding='utf-8').write(s)
print(len(L),len(skipped),summary)
