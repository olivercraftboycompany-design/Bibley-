# Bibley cited answers (copied into the repo in 10.10.3, with the 10.10.3 verification checks): 10.8 (Scripture / Interpretation, references checked) + 10.8.6 (labels in any form, verse ranges,
# chat-style reply first, For your life advice, muted chips only in Scripture). Run with the app served on :8765.
import asyncio, json, sys, os
URL = os.environ.get('BIBLEY_URL', 'http://localhost:8765/index.html')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
from playwright.async_api import async_playwright
M7_BODY = 'Matthew 7:21-23 says, \u201cNot everyone who says to me, \'Lord, Lord,\' will enter the kingdom of heaven, but the one who does the will of my Father who is in heaven. Many will say to me on that day, \'Lord, Lord, did we not prophesy in your name and in your name drive out demons and in your name perform many miracles?\' Then I will tell them plainly, \'I never knew you. Away from me, you evildoers!\'\u201d'
M7_INT = "This passage suggests that true commitment to Jesus is not just about saying the right words, but about living out one's faith in practical ways, such as obeying God's will and doing good works. One common reading among Christians is that this passage emphasizes the importance of genuine faith and action, rather than just verbal profession."
CASES = {
 # the exact answer from Oliver's screenshot, in the forms the model may have used
 "m7_bold":    "**Scripture**\n" + M7_BODY + "\n\n**Interpretation**\n" + M7_INT,
 "m7_heading": "### Scripture\n" + M7_BODY + "\n\n### Interpretation\n" + M7_INT,
 "m7_ownline": "Scripture\n" + M7_BODY + "\n\nInterpretation\n" + M7_INT,
 "m7_colon_ownline": "Scripture:\n" + M7_BODY + "\n\nInterpretation:\n" + M7_INT,
 "m7_glued":   "Scripture" + M7_BODY + "\n\nInterpretation" + M7_INT,
 "m7_caps_bold_colon": "**SCRIPTURE:**\n" + M7_BODY + "\n\n## INTERPRETATION:\n" + M7_INT,
 "what_scripture_says": "What Scripture says: God so loved the world that he gave his Son (John 3:16).\nWhat it means: God's love comes first.",
 "scripture_says_inline": "Scripture says: Love is patient and kind (1 Corinthians 13:4).\nInterpretation: Love is shown in how we act.",
 # verse ranges and forms
 "range_endash": "Scripture: Matthew 7:21\u201323 warns against empty words.\nInterpretation: Faith shows itself in obedience.",
 "range_comma": "Scripture: John 3:16,17 shows God sent his Son to save the world.\nInterpretation: God's purpose is rescue.",
 "paren_abbrev": "Scripture: All things work together for good to those who love God (Rom. 8:28).\nInterpretation: God is at work even in hard things.",
 # the 10.8.6 shape: a chat reply, then the three parts
 "full": "That's a really honest question, and you're not alone in asking it. God hasn't forgotten you, even on the hard days. What's been weighing on you most?\n\nScripture:\nGod is close to the brokenhearted (Psalm 34:18).\n\"Come unto me, all ye that labour and are heavy laden, and I will give you rest\" (Matthew 11:28).\n\nInterpretation:\nMany Christians read these as a promise that God draws near in suffering (Psalm 34:18), and Jesus invites the weary to himself (Matthew 11:28).\n\nFor your life:\nTake five quiet minutes today and tell God plainly how you feel. Read Psalm 34 slowly tonight. Text one friend you trust and let them pray with you.",
 "no_reply": "Scripture: Jesus said \"I am the way, the truth, and the life\" (John 14:6).\nInterpretation: Jesus is the way to the Father.\nFor your life: Talk to Jesus today like a friend.",
 "out_of_order": "Here's the short answer: yes, God forgives.\nFor your life: Ask him for forgiveness today and accept it.\nInterpretation: Forgiveness is a gift, not a wage (Ephesians 2:8).\nScripture: If we confess our sins, he is faithful and just to forgive us (1 John 1:9).",
 "unlabelled": "John 3:16 says \"For God so loved the world, that he gave his only begotten Son\". This means God's love comes first and is offered to everyone who believes in him without exception.",
 "sentence_not_label": "Scripture says that God loves the whole world, and this is shown most clearly in the gift of his Son for everyone who believes.",
 "chip_limit": "Scripture:\nThe Bible teaches that God created everything good in the very beginning of the world. It also teaches that people were made to know him and to love one another well.\nInterpretation: Creation is good (Genesis 1:31).",
 "made_up": "Scripture: The Bible says \"God helps those who help themselves\" (Proverbs 31:45). Jesus wept (Hezekiah 3:16).\nInterpretation: This shows that God rewards hard work above all.",
}
JS = """async ([txt, id]) => { let log=document.getElementById('__t'); if(!log){ log=document.createElement('div'); log.id='__t'; log.style.cssText='position:fixed;inset:0;z-index:99999;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:18px;background:var(--bg,#0d1426)'; document.body.appendChild(log); } const d=document.createElement('div'); d.className='msg ai'; d.id=id; d.innerHTML=BibleyCore.ai.formatCited(txt); log.appendChild(d); BibleyCore.ai.verify(d); return true; }"""
READ = """(id) => { const d=document.getElementById(id); const part=k=>{const p=d.querySelector('.ai-part.ai-'+k); if(!p) return ''; const c=p.cloneNode(true); const h=c.querySelector('.ai-part-h'); const lbl=h?h.textContent:''; if(h) h.remove(); return '['+lbl+'] '+c.textContent}; return {
  reply: (d.querySelector('.ai-reply')||{}).textContent||'', parts:[...d.querySelectorAll('.ai-part-h')].map(x=>x.childNodes[0].textContent.trim()),
  refs:[...d.querySelectorAll('.vref')].map(b=>b.textContent+' ['+[...b.classList].filter(c=>c!=='vref').join(',')+']'),
  chips:{ all:d.querySelectorAll('.ai-uncited-tag').length, scr:d.querySelectorAll('.ai-scr .ai-uncited-tag').length, int:d.querySelectorAll('.ai-int .ai-uncited-tag').length, life:d.querySelectorAll('.ai-life .ai-uncited-tag').length, reply:d.querySelectorAll('.ai-reply .ai-uncited-tag').length },
  scrText: part('scr').slice(0,160), intText: part('int').slice(0,160), lifeText: part('life').slice(0,160), quotes:d.querySelectorAll('.ai-quote').length,
  unchecked: !!d.querySelector('.ai-unchecked'),
  chipColor: (()=>{const t=d.querySelector('.ai-uncited-tag'); return t?getComputedStyle(t).color:''})() }; }"""
def check(k, r):
    bad = []
    body = " ".join(t.split("] ",1)[-1] for t in (r['scrText'],r['intText'],r['lifeText'])) + r['reply']
    glued = any(x in body for x in ("Scripture","Interpretation","**","###","SCRIPTURE","INTERPRETATION")) and not body.strip().startswith("Scripture says that")
    if glued: bad.append("label left in text")
    if k.startswith("m7"):
        if r['parts'][:2] != ["Scripture","Interpretation"]: bad.append("parts %s" % r['parts'])
        if not any(x.startswith("Matthew 7:21-23") for x in r['refs']): bad.append("Matthew 7:21-23 not linked %s" % r['refs'])
        if r['chips']['all']: bad.append("chips %s" % r['chips'])
        if not r['intText'].startswith("[Interpretation") or "This passage suggests" not in r['intText']: bad.append("int missing")
        if r['reply']: bad.append("stray reply")
    if k in ("what_scripture_says","scripture_says_inline","range_endash","range_comma","paren_abbrev") and r['parts'][:2] != ["Scripture","Interpretation"]: bad.append("parts %s" % r['parts'])
    if k == "range_endash" and not any("Matthew 7:21" in x for x in r['refs']): bad.append("range not linked")
    if k == "range_comma" and not any("John 3:16,17" in x for x in r['refs']): bad.append("comma range not linked %s" % r['refs'])
    if k == "paren_abbrev" and not any("Rom. 8:28" in x for x in r['refs']): bad.append("abbrev not linked")
    if k == "full":
        if not r['reply'].startswith("That's a really honest question"): bad.append("reply %r" % r['reply'][:40])
        if r['parts'] != ["Scripture","Interpretation","For your life"]: bad.append("parts %s" % r['parts'])
        if r['chips']['all']: bad.append("chips %s" % r['chips'])
        if not r['lifeText'].startswith("[For your lifeAdvice, not Scripture] Take five"): bad.append("life label %r" % r['lifeText'][:50])
    if k == "no_reply":
        if r['reply']: bad.append("reply should be empty")
        if r['parts'] != ["Scripture","Interpretation","For your life"]: bad.append("parts %s" % r['parts'])
    if k == "out_of_order":
        if r['parts'] != ["Scripture","Interpretation","For your life"]: bad.append("order %s" % r['parts'])
        if not r['reply'].startswith("Here's the short answer"): bad.append("reply")
    if k in ("unlabelled","sentence_not_label"):
        if r['parts']: bad.append("parts %s" % r['parts'])
        if r['chips']['all']: bad.append("chips in reply")
        if not r['reply']: bad.append("no reply")
    if k == "chip_limit":
        if r['chips']['scr'] != 1 or r['chips']['int'] or r['chips']['life']: bad.append("chips %s" % r['chips'])
    if k == "made_up":
        if not any("bad" in x for x in r['refs']): bad.append("made-up refs not flagged %s" % r['refs'])
        if r['chips']['int']: bad.append("chip in Interpretation")
    if r['chips']['int'] or r['chips']['life'] or r['chips']['reply']: bad.append("chip outside Scripture %s" % r['chips'])
    # 10.10.3: a reference that exists is a neutral chip; a check only for quoted words that match; made-up Scripture is labelled
    if any(x.split(" [",1)[-1].rstrip("]").split(",").count("ok") for x in r['refs']): bad.append("old existence-only 'ok' class %s" % r['refs'])
    if k.startswith("m7"):
        m7 = [x for x in r['refs'] if x.startswith("Matthew 7:21-23")]
        if not m7 or not any(("quote-ok" in x or "quote-para" in x) for x in m7): bad.append("Matthew 7:21-23 quote not checked as matching %s" % m7)
        if r['unchecked']: bad.append("m7 answer labelled unchecked")
    if k == "made_up" and not r['unchecked']: bad.append("made-up Scripture without the Unchecked AI answer label")
    if k == "full" and r['unchecked']: bad.append("clean answer labelled unchecked")
    return bad
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={"width":390,"height":844}, service_workers="block"); pg=await c.new_page()
        await pg.goto(URL); await pg.wait_for_function("!!(window.BibleyCore && BibleyCore.ai && BibleyCore.ai.formatCited && window.BibleyStudy)",timeout=30000)
        await pg.evaluate("try{if(window.BibleyWelcome&&BibleyWelcome.isShowing())BibleyWelcome.skip()}catch(e){}")
        theme = sys.argv[1] if len(sys.argv) > 1 else ""
        if theme: await pg.evaluate("BibleySettings.setTheme(%r)" % theme)
        await pg.evaluate("BibleyLocalAI.ensureKJV()")
        for k,t in CASES.items(): await pg.evaluate(JS,[t,k])
        await pg.wait_for_timeout(6000)
        fails = 0
        for k in CASES:
            r = await pg.evaluate(READ,k); bad = check(k, r)
            fails += bool(bad)
            print(("PASS " if not bad else "FAIL ") + k, "" if not bad else bad, "" if not bad else json.dumps(r)[:400])
        r = await pg.evaluate(READ, "chip_limit"); print("chip colour", r['chipColor'])
        print("cited-test: %d/%d passed" % (len(CASES)-fails, len(CASES)))
        await pg.evaluate("document.getElementById('__t').scrollTop=0; [...document.getElementById('__t').children].forEach(e=>{ if(!['full','m7_bold','chip_limit'].includes(e.id)) e.style.display='none' })")
        os.makedirs(OUT, exist_ok=True); await pg.screenshot(path=os.path.join(OUT, "cited-answers-%s.png" % (theme or "dark")), full_page=False)
        await b.close()
asyncio.run(main())
