"""Run alongside notebook-ui.py against a local fixture server."""
import runpy, io, zipfile, json, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
base = runpy.run_path(str(Path(__file__).with_name('notebook-ui.py')))
ctx_fn, open_nb, button, library, data = (base[k] for k in ('create_context','open_nb','button','library','data'))
shots = Path(os.environ.get('SHOTS','/downloads/notebook-tools-preview'))
shots.mkdir(exist_ok=True,parents=True)

def check(browser,width,height):
    ctx = ctx_fn(browser,width,height)
    ctx.add_init_script('''(() => {
      Object.defineProperty(window, 'speechSynthesis', { configurable:true,value:{getVoices:()=>[{localService:true,lang:"en-US"}], cancel(){}, speak(u){ window.spoken=(window.spoken||"")+u.text; setTimeout(()=>u.onend(),1); }}});
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
      window.ClipboardItem=class{constructor(o){this.o=o}};
      Object.defineProperty(navigator,'clipboard',{value:{write: async a=>{const b=await a[0].o['image/png']; window.pngLength=b.size}}});
    })()''')
    page = ctx.new_page(); errors=[]; page.on('pageerror', lambda e:errors.append(str(e)))
    page.set_default_timeout(4500)
    open_nb(page)
    if width < 840: button(page,'Grace in Romans').click()
    button(page,'Write').click()
    body=page.locator('.snb-wys')
    md=page.locator('.snb-ta')
    def fmt(name):
        # 2026-12-28 every tool is in the toolbar row; highlight comes from the selection bar
        if name == 'Highlight text': page.wait_for_timeout(300); return
        page.locator(f'.snbx-tools button[aria-label^="{name}"]').first.click()
    def tool(key):
        button(page,'More actions').click(); page.locator(f'.snbx-modal [data-m={key}]').click()
    def seed(t): alt_seed(t); body.focus(); body.press("End")
    def select_inline(): body.evaluate('(e)=>{const r=document.createRange();r.selectNodeContents(e.firstChild);const s=getSelection();s.removeAllRanges();s.addRange(r)}')
    def alt_seed(t):
        page.evaluate('t=>{const el=document.querySelector(".snb-ta");el.value=t;el.dispatchEvent(new InputEvent("input",{bubbles:true}));}',t)
    for label, value in [('Highlight text','<hl:gold>Mercy</hl>'),('Underline','<u>Mercy</u>'),('Strikethrough','~~Mercy~~')]:
        seed('Mercy'); select_inline(); fmt(label)
        if label == 'Highlight text': page.locator('.snbx-hlpop [data-hl=gold]').click()
        expect(md).to_have_value(value); expect(body).to_contain_text('Mercy'); expect(body).not_to_contain_text(value)
    seed('Mercy'); select_inline(); fmt('Text color'); button(page,'Violet').click(); expect(md).to_have_value('<color:violet>Mercy</color>')
    select_inline(); fmt('Clear formatting'); expect(md).to_have_value('Mercy')
    seed('Mercy'); select_inline(); fmt('Text size'); button(page,'Large').click(); expect(md).to_have_value('<size:large>Mercy</size>')
    select_inline(); fmt('Clear formatting'); expect(md).to_have_value('Mercy')
    seed('Mercy'); select_inline(); fmt('Insert link'); page.locator('.snbx-modal [name=url]').fill('https://example.org/'); page.locator('.snbx-modal').get_by_role('button', name='Insert link', exact=True).click(); expect(body.locator('a')).to_have_attribute('href','https://example.org/')
    seed(''); fmt('Insert symbol'); button(page,'✝').click(); expect(body).to_contain_text('✝')
    fmt('Insert date and time'); assert len(md.input_value()) > 8
    seed(''); fmt('Insert table'); page.locator('.snbx-modal').get_by_role('button', name='Insert table', exact=True).click(); expect(body.locator('table tr')).to_have_count(3)
    body.locator('td').first.click(); page.keyboard.type('A cell'); expect(md).to_have_value(__import__('re').compile('A cell'))
    seed('Small point'); fmt('Heading 3'); expect(body.locator('h4')).to_contain_text('Small point')
    seed('Task'); fmt('Bullet list'); fmt('Indent list item'); expect(md).to_have_value('  - Task'); fmt('Outdent list item'); expect(md).to_have_value('- Task')
    demo='## Grace and mercy\n\nThis is ==highlighted==, <u>underlined</u>, and ~~crossed out~~.\n\n### For our study\n\n- Main point\n  - <color:blue>Bring a question</color>\n  - Read [John](https://example.org/)\n\n| Passage | Topic |\n| --- | --- |\n| John 3:16 | Love |\n| Romans 5:8 | Grace |'
    alt_seed(demo); button(page,'Preview').click(); expect(page.locator('.snbx-pv table')).to_be_visible()
    page.locator('.snbx').screenshot(path=shots/f'Bibley-Notebook-{width}.png',animations='disabled')
    button(page,'Write').click()
    page.locator('.snbx').screenshot(path=shots/f'Bibley-Format-{width}.png',animations='disabled')
    tool('toc'); button(page,'For our study').click(); expect(page.locator('.snbx-pv h4')).to_be_focused()
    tool('find'); page.locator('[name=find]').fill('highlighted'); page.locator('[name=replace]').fill('marked'); button(page,'Replace all').click(); expect(page.locator('.snbx-pv mark')).to_have_text('marked')
    tool('speak'); page.wait_for_function('window.spoken?.includes("marked")')
    with page.expect_download() as card: tool('card')
    assert card.value.suggested_filename.endswith('.png')
    with page.expect_download() as dl: tool('word')
    with zipfile.ZipFile(dl.value.path()) as z:
        assert z.testzip() is None
        doc=z.read('word/document.xml')
        assert b'<w:tbl>' in doc and b'Grace and mercy' in doc and b'w:highlight' in doc
        __import__('xml.etree.ElementTree',fromlist=['fromstring']).fromstring(doc)
    tool('label'); button(page,'Rose').click(); expect(page.locator('.snb-card.on .snbx-note-label')).to_have_text('rose')
    tool('duplicate'); expect(page.locator('.snb-tin')).to_have_value('Grace in Romans (copy)')
    tool('lock'); page.locator('[name=pin]').fill('localtest'); page.locator('[name=again]').fill('localtest'); button(page,'Lock note').click()
    expect(button(page,'Grace in Romans (copy)')).to_be_visible()
    button(page,'Grace in Romans (copy)').click(); page.locator('[name=pin]').fill('wrongpass'); button(page,'Continue').click(); expect(page.get_by_text('Incorrect passcode.')).to_be_visible()
    page.locator('[name=pin]').fill('localtest'); button(page,'Continue').click(); expect(page.locator('.snb-tin')).to_have_value('Grace in Romans (copy)')
    tool('lock'); page.locator('[name=pin]').fill('localtest'); button(page,'Continue').click(); expect(page.get_by_role('dialog',name='Enter note passcode')).to_be_hidden()
    tool('archive'); library(page); page.locator('[data-nb=archive]').click(); button(page,'Grace in Romans (copy)').click(); button(page,'Restore note').click()
    library(page); page.locator('[data-nb=all]').click(); expect(button(page,'Grace in Romans (copy)')).to_be_visible(); button(page,'Grace in Romans (copy)').click()
    tool('del'); page.locator('.bdlg-ok').click(); library(page); page.locator('[data-nb=trash]').click(); button(page,'Grace in Romans (copy)').click(); button(page,'Restore note').click()
    library(page); page.locator('[data-nb=all]').click(); button(page,'Import file').click(); page.locator('[name=file]').set_input_files({'name':'Imported.md','mimeType':'text/markdown','buffer':b'## Imported note\n\nTest body'}); button(page,'Import note').click(); expect(page.locator('.snb-tin')).to_have_value('Imported')
    if width < 840: button(page,'Back to notes').click()
    button(page,'Select notes').click(); page.get_by_role('checkbox',name='Select Imported',exact=True).check(); page.get_by_role('checkbox',name='Select Sunday study',exact=True).check(); button(page,'Tag').click(); page.locator('[name=val]').fill('tested'); button(page,'Add tags').click(); assert all('tested' in x['tags'] for x in data(page)['notes'] if x['title'] in ['Imported','Sunday study'])
    page.get_by_label('Sort notes').select_option('manual')
    handles=page.locator('.snbx-reorder:visible'); expect(handles).to_have_count(4)
    old=page.locator('.snb-card h3').all_text_contents(); handles.nth(1).click(); button(page,'Move up').click(); new=page.locator('.snb-card h3').all_text_contents(); assert (old[0],old[1])==(new[1],new[0]),(old,new)
    first=handles.nth(0).bounding_box(); second=handles.nth(1).bounding_box(); x=first['x']+first['width']/2; y=first['y']+first['height']/2
    page.mouse.move(x,y); page.mouse.down(); page.mouse.move(second['x']+second['width']/2,second['y']+second['height']/2,steps=8); page.mouse.up()
    assert page.locator('.snb-card h3').all_text_contents()[:2]==old[:2]
    assert not errors, errors
    ctx.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('BIBLEY_BROWSER_PATH'))
    for wh in [(1440,920),(390,844)]:
        check(b,*wh)
        print('PASS',wh,flush=True)
    b.close()
