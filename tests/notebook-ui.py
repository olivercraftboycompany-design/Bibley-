"""Notebook regression checks on a disposable local Bibley copy.

Start `python3 -m http.server 8765 --bind 127.0.0.1` at the repo root,
then `python tests/notebook-ui.py` with Playwright and Chromium installed.
No external network or real accounts. Grammar and speech results exercise the
UI at their provider boundary; they are not tests of an online service.
"""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

URL = os.environ.get("BIBLEY_URL", "http://127.0.0.1:8765/")
if urlsplit(URL).hostname not in ("127.0.0.1", "localhost", "::1"):
    raise ValueError("Use a disposable local Bibley copy, not a published site.")
SHOTS = Path(os.environ["SHOTS"]) if "SHOTS" in os.environ else None
if SHOTS:
    SHOTS.mkdir(parents=True, exist_ok=True)
AT = 1740000000000
WIDTHS = [(320,700),(360,780),(375,812),(390,844),(430,932),(600,960),(768,1024),(1024,768),(1280,900),(1440,960),(1920,1080)]
NOTES = [
    dict(id="sn_seed1", nb="nb_romans", title="Grace in Romans", body="## Loved before we changed\n\nRomans 5:8 and John 3:16 are good passages to read together.\n\n- [ ] Compare the passages", tags=["grace"], pinned=True, tpl="blank", created=AT, updated=AT),
    dict(id="sn_seed2", nb="nb_main", title="Sunday study", body="John 3:16 connects love and belief.", tags=["faith"], pinned=False, tpl="blank", created=AT, updated=AT-10000),
]
BOOKS = [dict(id="bk_john",title="The Gospel of John",subtitle="Personal study",author="Sample reader",cover="sky",created=AT,updated=AT,
    pages=[dict(id="pg1",title="Prologue",body="John 1:1 begins the prologue.",chapter="Introduction",created=AT,updated=AT)])]

def create_context(b, width, height, mode="dark", reduce=False, speech=False):
    context = b.new_context(viewport={"width": width, "height": height}, has_touch=width < 840,
        color_scheme=mode, reduced_motion="reduce" if reduce else "no-preference", service_workers="block")
    context.route("**/*", lambda r: r.continue_() if urlsplit(r.request.url).netloc == urlsplit(URL).netloc else r.abort())
    fixtures = {
      "bibley_prefs_v1": {"theme": mode}, "bibley_welcome_prefs_v1": {"enabled": False},
      "bibley_planquiz_v1": {"auto":"existing","seen":"2026-01-01"},
      "bibley_nb_v1_notebooks": [dict(id="nb_main", name="My Study", color="gold", created=AT), dict(id="nb_romans", name="Romans study", color="sage", created=AT)],
      "bibley_nb_v1_notes": NOTES, "bibley_nb_v1_books": BOOKS,
      "bibley_notes_v1": {"legacy-1": {"text":"Earlier verse note","ref":"John 3:16","bookIdx":42,"chapter":3,"verseNum":16,"version":"kjv","verseText":"For God so loved the world","added":AT}},
    }
    context.add_init_script("""(() => {
      if (sessionStorage.nbTestSeed) return;
      sessionStorage.nbTestSeed = '1';
      const d=new Date(), day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
      localStorage.setItem('bibley_today_seen_v1',day);
      localStorage.setItem('bibley_seen_version','10.10.20');
      localStorage.setItem('bible_version_a_v1','kjv');
      Object.entries(FIXTURE).forEach(([k,v]) => localStorage.setItem(k,JSON.stringify(v)));
    })();""".replace("FIXTURE", json.dumps(fixtures)))
    if speech:
        context.add_init_script("""(() => {
          class Recognizer {
            start() { this.onstart?.(); }
            stop() { const item=[{transcript:'John 3:16 reminds me of love.',confidence:.98}]; item.isFinal=true; this.onresult?.({resultIndex:0,results:[item]}); this.onend?.(); }
            abort() {}
          }
          window.SpeechRecognition=Recognizer;
          Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async () => (new AudioContext()).createMediaStreamDestination().stream});
        })();""")
    return context

def open_nb(page):
    page.goto(URL, wait_until="domcontentloaded")
    page.wait_for_function("!!window.BibleyStudyNB")
    page.evaluate("""() => { BibleyFX.ui.closeSheet(); document.querySelectorAll('.st-wn-wrap,.pm-quiz-wrap,.bdlg-wrap,.bdlg-scrim,.bd-wrap,.btour-wrap,.bwl-wrap').forEach(e=>e.remove()); }""")
    dock = page.locator('.fx-dock [data-a=notes]:visible')
    if dock.count() and dock.first.is_visible():
        dock.first.click()
    else:
        page.evaluate('BibleyStudyNB.open()')
    expect(page.locator('.snbx')).to_be_visible()

def button(page, name): return page.get_by_role('button', name=name, exact=True)
def shot(page, name):
    if SHOTS: page.locator('.snbx').screenshot(path=SHOTS / (name+'.png'), animations='disabled')
def settings(page):
    button(page,'More actions').click()
    expect(page.get_by_role('dialog',name='Note actions')).to_be_visible()
    button(page,'This note').click()
    expect(page.get_by_role('dialog',name='This note')).to_be_visible()
def data(page): return page.evaluate('BibleyStudyNB.exportData()')
def open_note(page, title='Grace in Romans'): button(page, title).click()
def library(page):
    if not page.locator('.snbx-side').is_visible(): button(page,'Navigation').click()
    expect(page.locator('.snbx-side')).to_be_visible()

def layouts(b):
    verdict = []
    for width, height in WIDTHS:
        for theme in ('dark','light'):
            ctx = create_context(b,width,height,theme,reduce=True)
            page = ctx.new_page(); errors = []
            page.set_default_timeout(3500); page.on('pageerror',lambda e:errors.append(str(e)))
            open_nb(page)
            expect(page.locator('.snbx-list')).to_be_visible(); shot(page,f'{theme}-{width}-library')
            library(page); expect(button(page,'New notebook')).to_be_visible(); expect(button(page,'New book')).to_be_visible()
            selected = page.locator('.snbx-nav[aria-current=true]')
            expect(selected).to_have_count(1)
            expect(selected).to_have_css('box-shadow','none')
            page.keyboard.press('Tab'); selected.focus(); expect(selected).to_have_css('outline-style','solid')
            if width < 1200:
                expect(page.get_by_role('dialog',name='Notebook navigation')).to_be_visible()
                if width in (320,390,768,1024): shot(page,f'{theme}-{width}-drawer')
                page.keyboard.press('Escape'); expect(button(page,'Navigation')).to_be_focused()
            else:
                assert 230 <= page.locator('.snbx-side').bounding_box()['width'] <= 250
                button(page,'Navigation').click(); assert page.locator('.snbx-side').bounding_box()['width']==64
                button(page,'Navigation').click(); expect(page.locator('.snb-new')).to_be_visible()
            open_note(page)
            expect(page.locator('.snb-tin')).to_have_value('Grace in Romans'); button(page,'Preview').click()
            expect(page.locator('.snbx-pv')).to_be_visible(); shot(page,f'{theme}-{width}-editor')
            expect(page.locator('.snb-card.on')).to_have_css('box-shadow','none')
            expect(page.locator('.snb-card.on')).to_have_css('border-left-color','rgba(0, 0, 0, 0)')
            for item in ('Bible','Insert verse','Dictate','More actions'):
                expect(button(page,item)).to_be_visible()
            expect(page.locator('.snbx-ed .snbx-eh')).to_have_count(0)
            expect(button(page,'This note')).to_have_count(0)
            ranges=page.locator('.snbx-hub,.snbx-actions,.snbx-ed,.snbx').evaluate_all('els=>els.map(e=>[e.scrollWidth,e.clientWidth,e.className])')
            assert all(sw<=cw+1 for sw,cw,_ in ranges), (width,theme,ranges)
            # 2026-12-28 the formatting toolbar is one row that scrolls sideways inside its own box
            tb=page.locator('.snbx-tools').evaluate('e=>{const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect();return [getComputedStyle(e).overflowX, r.left-p.left, p.right-r.right]}')
            assert tb[0] in ('auto','scroll') and tb[1] >= -1 and tb[2] >= -1, (width,theme,tb)
            assert page.locator('.snbx-actions').evaluate('e=>e.offsetHeight') <= 61, (width,theme,'note actions wrapped')
            touch = page.locator('.snbx-actions button:visible').evaluate_all("""buttons => buttons.map(b => {
                const r=b.getBoundingClientRect(), t=document.createRange(); t.selectNodeContents(b);
                const text=t.getBoundingClientRect(); return [r.left,r.right,text.left,text.right,b.textContent.trim()];
            })""")
            assert all(t[0]-1<=t[2] and t[3]<=t[1]+1 for t in touch),(width,theme,'clipped controls',touch)
            assert all(l[1]<=r[0]+1 for l,r in zip(touch,touch[1:])),(width,theme,'overlapping controls',touch)
            if width < 840: assert not page.locator('.snbx-list').is_visible()
            button(page,'Bible').click(); bible=page.locator('.snbx-bible'); expect(bible).to_be_visible(); expect(page.locator('.snbx-btext')).to_contain_text('In the beginning')
            if width < 1340: expect(bible).to_have_attribute('aria-modal','true')
            else: assert bible.get_attribute('aria-modal') is None
            page.keyboard.press('Escape'); expect(bible).to_be_hidden(); assert page.locator('.snb-tin').input_value() == 'Grace in Romans'
            if button(page,'Format').count() and button(page,'Format').is_visible():
                button(page,'Format').click(); expect(page.get_by_role('dialog',name='Format note')).to_be_visible(); page.keyboard.press('Escape')
            button(page,'More actions').click(); expect(page.get_by_role('dialog',name='Note actions')).to_be_visible()
            if width in (320,390,768,1024,1280,1920): shot(page,f'{theme}-{width}-actions')
            page.keyboard.press('Escape'); expect(button(page,'More actions')).to_be_focused()
            settings(page)
            if width in (320,390,768,1024,1280,1920): shot(page,f'{theme}-{width}-settings')
            page.keyboard.press('Escape'); expect(button(page,'More actions')).to_be_focused()
            if width < 840:
                button(page,'Back to notes').click(); expect(button(page,'Grace in Romans')).to_be_focused()
                expect(page.locator('.snbx-actions')).to_be_hidden()
                open_note(page)
            else:
                expect(button(page,'Back to notes')).to_have_count(0)
            assert not errors,(width,theme,errors)
            verdict.append((width,theme));ctx.close()
    return verdict

def workflow(b):
    ctx=create_context(b,1440,900,speech=True);page=ctx.new_page(); page.set_default_timeout(6000); errors=[]
    ctx.add_init_script("if (!localStorage.getItem('bibley_settings_v2')) localStorage.setItem('bibley_settings_v2',JSON.stringify({radius:'round'}));")
    page.on('pageerror',lambda e:errors.append(str(e))); open_nb(page)
    library(page); button(page,'New notebook').click()
    name=page.get_by_role('textbox',name='Name'); expect(name).to_be_focused(); name.fill('Christmas QA notebook');name.press('Enter')
    book=next(n for n in data(page)['notebooks'] if n['name']=='Christmas QA notebook')
    page.locator(f'.snbx-side [data-edit={book["id"]}]').click();name.fill('Renamed notebook');name.press('Enter')
    expect(page.locator('.snbx-lh h2')).to_have_text('Renamed notebook')
    button(page,'New note').click();page.locator('.snb-tpl').filter(has_text='Blank').click();title=page.locator('.snb-tin');expect(title).to_be_focused()
    page.keyboard.type('QA draft',delay=35);expect(title).to_be_focused();expect(title).to_have_value('QA draft')
    body=page.locator('.snb-wys');body.fill('God is love.')
    status=page.locator('.snbx-saved');expect(status).to_have_text('Saved on this device')
    assert next(n for n in data(page)['notes'] if n['title']=='QA draft')['nb']==book['id']
    page.evaluate("""() => { const write = Storage.prototype.setItem; window.nbRestore = () => {Storage.prototype.setItem = write}; Storage.prototype.setItem = function(k,v) { if(k==='bibley_nb_v1_notes') throw new DOMException('Test failure','QuotaExceededError'); return write.call(this,k,v); }; }""")
    title.fill('Unsaved changes');expect(status).to_have_text('Could not save');assert not any(n['title']=='Unsaved changes' for n in data(page)['notes'])
    button(page,'Back to Bible reader').click();expect(page.locator('.snbx')).to_be_visible();expect(title).to_have_value('Unsaved changes')
    page.evaluate('nbRestore()');button(page,'Retry save').click();expect(status).to_have_text('Saved on this device')
    assert any(n['title']=='Unsaved changes' for n in data(page)['notes'])
    title.fill('Draft through resize');page.set_viewport_size({'width':375,'height':812});expect(title).to_have_value('Draft through resize');expect(status).to_have_text('Saved on this device')
    assert any(n['title']=='Draft through resize' for n in data(page)['notes'])
    button(page,'Dictate').click();button(page,'Start mic').click();expect(button(page,'Stop mic')).to_be_enabled();button(page,'Stop mic').click()
    transcript=page.get_by_role('textbox',name='Review transcript')
    expect(transcript).to_have_value('John 3:16 reminds me of love.')
    assert transcript.evaluate("t=>t.offsetHeight<=100 && parseFloat(getComputedStyle(t).borderRadius)<14")
    button(page,'Add to note').click();expect(body).to_contain_text('John 3:16 reminds me of love.')
    expect(body).to_contain_text('God is love.');expect(status).to_have_text('Saved on this device')
    button(page,'Dictate').click();transcript.fill('Discard this transcript.');button(page,'Clear & close').click()
    expect(transcript).to_have_count(0);expect(button(page,'Dictate')).to_be_focused();expect(body).not_to_contain_text('Discard this transcript.')
    button(page,'Dictate').click();expect(transcript).to_have_value('');button(page,'Hide dictation').click()
    page.set_viewport_size({'width':1440,'height':900});library(page)
    page.locator(f'.snbx-side [data-edit={book["id"]}]').click();page.locator('.snbx-mbox [data-a=del]').click();page.locator('.bdlg-cancel').click()
    assert any(n['id']==book['id'] for n in data(page)['notebooks']);button(page,'Close dialog').click()
    page.locator(f'.snbx-side [data-edit={book["id"]}]').click();page.locator('.snbx-mbox [data-a=del]').click();page.locator('.bdlg-ok').click();expect(page.locator('.snbx-mbox')).to_be_hidden()
    assert not any(n['id']==book['id'] for n in data(page)['notebooks'])
    assert next(n for n in data(page)['notes'] if n['title']=='Draft through resize')['nb']==''
    search=page.get_by_role('searchbox',name='Search notes, tags and references');search.fill('draft through'); expect(page.locator('.snb-card')).to_have_count(1)
    open_note(page,'Draft through resize')
    for translation, reference in [('KJV','Romans 5:8'),('ASV','John 3:16')]:
        button(page,'Insert verse').click();button(page,translation).click();page.get_by_role('searchbox',name='Verse reference or keywords').fill(reference)
        page.locator('.snbx-ins-res [data-i="0"]').click();expect(body).to_contain_text('('+translation+')')
    expect(status).to_have_text('Saved on this device')
    page.reload();page.wait_for_function('!!window.BibleyStudyNB');page.evaluate('BibleyStudyNB.open()');open_note(page,'Draft through resize')
    expect(body).to_contain_text('John 3:16 reminds me of love.')
    search.fill('John 3:16');page.locator('[data-a=aifind]').click();f=page.locator('.bvf-q');f.fill('John 3:16');f.press('Enter')
    expect(page.locator('.bvf-r').first).to_contain_text('For God so loved',timeout=10000);page.evaluate('BibleyFX.ui.closeSheet()')
    page.evaluate("BibleyAI.raw = async () => '<corrected>I wrote this sentence.</corrected>'")
    body.fill('I writed this sentence.');page.locator('.snbx-actions [data-a=grammar]').click()
    expect(page.locator('[data-g=ok]')).to_be_visible();page.locator('[data-g=ok]').click();expect(body).to_contain_text('I wrote this sentence.')
    button(page,'Write').click(); body.fill('A Scripture observation'); page.locator('.snbx-tools [data-f=h2]').click()
    button(page,'Split').click(); expect(page.locator('.snbx-pv .snb-h2')).to_have_text('A Scripture observation')
    button(page,'Preview').click(); expect(body).to_be_hidden()
    button(page,'Focus mode').click(); expect(page.locator('.snbx-list')).to_be_hidden(); expect(page.locator('.snbx-paper')).to_be_focused()
    button(page,'Exit focus').click(); expect(page.locator('.snbx-list')).to_be_visible()
    settings(page); page.locator('.snbx-modal [data-m=pin]').click()
    expect(button(page,'Unpin note')).to_have_attribute('aria-pressed','true')
    settings(page); page.locator('.snbx-modal [data-m=pin]').click()
    expect(button(page,'Pin note')).to_have_attribute('aria-pressed','false')
    button(page,'More actions').click(); page.get_by_label('Move to notebook',exact=True).select_option('nb_main')
    expect(page.get_by_role('combobox',name='Notebook',exact=True)).to_have_value('nb_main')
    assert next(n for n in data(page)['notes'] if n['title']=='Draft through resize')['nb']=='nb_main'
    for exp,ext in [('md','md'),('txt','txt')]:
        button(page,'More actions').click()
        with page.expect_download() as dl: page.locator(f'.snbx-modal [data-m={exp}]').click()
        assert dl.value.suggested_filename==f'Draft-through-resize.{ext}'
        assert 'A Scripture observation' in Path(dl.value.path()).read_text()
    page.evaluate("() => { Object.defineProperty(navigator,'share',{configurable:true,value: async v=>{window._nbShare=v}}); window.print=()=>{window._nbPrint=document.querySelector('#snbx-print').textContent}; }")
    button(page,'More actions').click(); page.locator('.snbx-modal [data-m=share]').click()
    page.wait_for_function("window._nbShare?.text?.includes('A Scripture observation')")
    button(page,'More actions').click(); page.locator('.snbx-modal [data-m=print]').click()
    page.wait_for_function("window._nbPrint?.includes('A Scripture observation')")
    button(page,'More actions').click();page.locator('.snbx-modal [data-m=post]').click();expect(page.locator('.bwr-post')).to_contain_text('Sign in to post');page.keyboard.press('Escape');expect(page.locator('.bwr-post')).to_be_hidden()
    button(page,'More actions').click();page.locator('.snbx-modal [data-m=del]').click();page.locator('.bdlg-ok').click();expect(page.locator('.snb-tin')).to_be_hidden()
    assert next(n for n in data(page)['notes'] if n['title']=='Draft through resize')['trash']
    library(page); button(page,'New book').click();page.get_by_role('textbox',name='Title',exact=True).fill('QA book');button(page,'Create book').click()
    page.locator('.snbx-list [data-a=bkpg]').click();page.get_by_role('textbox',name='Page title').fill('QA page');body.fill('John 1:1 in a chapter.');expect(status).to_have_text('Saved on this device')
    bk=next(n for n in data(page)['books'] if n['title']=='QA book'); assert bk['pages'][-1]['body']=='John 1:1 in a chapter.'
    page.locator(f'.snbx-side [data-bedit={bk["id"]}]').click()
    with page.expect_download() as dl: page.locator('.snbx-mbox [data-a=md]').click()
    assert dl.value.suggested_filename=='QA-book.md'
    assert not errors, errors
    ctx.close()
    return 'Notebook and book CRUD, draft retry/resize, transcript review (simulated), real local KJV/ASV, Grammar (simulated), guest posting gate, formatting and modes, focus, pin, move, Markdown/text exports, print/share handoff (simulated), book export'

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=getattr(pw,os.environ.get('BIBLEY_BROWSER','chromium')).launch(executable_path=os.environ.get('BIBLEY_BROWSER_PATH'))
        print(json.dumps(dict(viewports=layouts(browser), workflow=workflow(browser)),indent=2))
        browser.close()
