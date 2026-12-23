"""10.11.5 Fellowship camera and screen sharing through the real UI and real WebRTC (two headless Chromium people, fake camera / screen)
against tests/fs-local-server.mjs: a 1-on-1 call connects, both connections carry two video slots, camera on shows the other person's
video, screen sharing shows large for the other person (desktop size), hang up stops every track and closes the other side at once.

    PORT=8787 SEED_OUT=/tmp/fs-seed.json node tests/fs-local-server.mjs &
    (python3 -m http.server 8765 &)
    python3 tests/fellowship-video-ui.py [app_url]
"""
import json, sys
from playwright.sync_api import sync_playwright
APP = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/")
SEED = json.load(open("/tmp/fs-seed.json")); API = SEED["base"]
ARGS = ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--auto-select-desktop-capture-source=Entire screen"]
passed = failed = 0
def ok(c, m):
    global passed, failed
    if c: passed += 1
    else: failed += 1; print("FAIL " + m)
def person(b, who):
    ctx = b.new_context(viewport={"width": 1280, "height": 800}, service_workers="block", permissions=["microphone", "camera"])
    acc = {"token": SEED["tokens"][who]["token"], "user": SEED["tokens"][who]["user"], "srv": "cf", "auto": True, "since": 1}
    ctx.add_init_script("try{localStorage.setItem('bibley_seen_version','10.10.20');localStorage.setItem('bibley_account_v1',%s);localStorage.setItem('bibley_fellowship_v1','{\"on\":1}');}catch(e){}" % json.dumps(json.dumps(acc)))
    def route(r):
        u = r.request.url
        if u.startswith("https://bibley-api.bibley.workers.dev"):
            try: r.fulfill(response=r.fetch(url=API + u[len("https://bibley-api.bibley.workers.dev"):]))
            except Exception: r.abort()
        elif u.startswith(APP.split("?")[0].rstrip("/")) or u.startswith("data:") or u.startswith("blob:"): r.continue_()
        else: r.fulfill(status=204, body="")
    ctx.route("**/*", route)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(APP, wait_until="load"); pg.wait_for_function("!!window.BibleyFellowship", timeout=20000); pg.wait_for_timeout(2500)
    pg.keyboard.press("Escape")
    return pg, errs
size = "(k=>{const v=document.querySelector(k+' video');return v?v.videoWidth:0})"
with sync_playwright() as p:
    b = p.chromium.launch(args=ARGS)
    o, e1 = person(b, "oliver"); r, e2 = person(b, "boris")
    o.evaluate("window.BibleyFellowship.open()"); o.wait_for_timeout(900)
    o.click(".bf-rail [data-sec='friends']"); o.wait_for_timeout(700)
    o.click(".bf-friend-a [data-act='fcall'][data-u='boris']"); o.wait_for_timeout(1000)
    r.evaluate("window.BibleyFellowship._poll()"); r.wait_for_timeout(1200)
    r.click(".bf-ring .bf-ring-yes"); r.wait_for_timeout(800)
    st = []
    for i in range(24):
        o.evaluate("window.BibleyFellowship._poll()"); r.evaluate("window.BibleyFellowship._poll()"); o.wait_for_timeout(500)
        st = o.evaluate("[...window.BibleyFellowship._rtc.peers.values()].map(p=>p.pc.connectionState)")
        if st == ["connected"]: break
    ok(st == ["connected"], "call connects " + str(st))
    kinds = "[...window.BibleyFellowship._rtc.peers.values()].map(p=>p.pc.getTransceivers().map(t=>t.receiver.track.kind+':'+t.direction).join(','))"
    ok(o.evaluate(kinds) == ["audio:sendrecv,video:sendrecv,video:sendrecv"] and r.evaluate(kinds) == ["audio:sendrecv,video:sendrecv,video:sendrecv"], "voice + camera + screen slots on both sides")
    acts = o.eval_on_selector_all(".bf-ctrl [data-act]", "e=>e.map(x=>x.dataset.act)")
    ok("callcam" in acts and "callscreen" in acts, "camera and screen buttons on a desktop " + str(acts))
    o.click(".bf-ctrl [data-act='callcam']"); r.click(".bf-ctrl [data-act='callcam']"); o.wait_for_timeout(3500)
    ok(r.evaluate(size + "('.bf-vslot[data-v=\"oliver:cam\"]')") > 0, "Boris sees Oliver's camera")
    ok(o.evaluate(size + "('.bf-vslot[data-v=\"boris:cam\"]')") > 0, "Oliver sees Boris's camera")
    ok(o.evaluate(size + "('.bf-vslot[data-v=\"oliver:cam\"]')") > 0 and o.locator(".bf-vslot[data-v='oliver:cam'] video.bf-mirror").count() == 1, "self view, mirrored")
    o.click(".bf-ctrl [data-act='callscreen']"); o.wait_for_timeout(3500)
    ok(r.evaluate(size + "('.bf-vstage')") > 0 and "Oliver is sharing" in r.inner_text(".bf-vcap"), "Boris sees Oliver's screen large")
    o.click(".bf-ctrl [data-act='callscreen']"); o.wait_for_timeout(2500)
    ok(r.locator(".bf-vstage").count() == 0, "stopping the share removes the big screen")
    # 10.11.6 deafen over real WebRTC: Oliver hears nothing, Boris sees the headphones on Oliver's tile
    o.click(".bf-ctrl [data-act='calldeaf']"); o.wait_for_timeout(1200)
    ok(o.evaluate("[...document.querySelectorAll('audio.bf-raudio')].every(a=>a.muted)") and o.evaluate("window.BibleyFellowship._mic.raw ? window.BibleyFellowship._mic.raw.getAudioTracks().every(t=>!t.enabled) : true"), "deafen silences the other voices and the mic")
    ok(r.locator(".bf-tile[data-u='oliver'] .bf-tile-deaf").count() == 1, "the other side sees Oliver deafened")
    o.click(".bf-ctrl [data-act='calldeaf']"); o.wait_for_timeout(1200)
    ok(o.evaluate("[...document.querySelectorAll('audio.bf-raudio')].every(a=>!a.muted)") and r.locator(".bf-tile[data-u='oliver'] .bf-tile-deaf").count() == 0, "undeafen restores audio and clears the indicator")
    o.click(".bf-ctrl [data-act='callend']"); o.wait_for_timeout(900)
    ok(o.evaluate("(v=>!v.cam&&!v.screen&&v.els.size===0)(window.BibleyFellowship._vid)"), "hang up stops camera / screen tracks")
    r.evaluate("window.BibleyFellowship._poll()"); r.wait_for_timeout(1200)
    ok(r.evaluate("window.BibleyFellowship._rtc.peers.size === 0"), "the other side drops the connection (bye)")
    ok(not e1 and not e2, "no page errors " + json.dumps((e1 + e2)[:4]))
    b.close()
print(("ok " if not failed else "") + str(passed) + " passed, " + str(failed) + " failed")
sys.exit(1 if failed else 0)
