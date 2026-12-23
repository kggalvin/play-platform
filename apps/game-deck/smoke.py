"""Run against npm run deck. Requires Playwright for Python and a Chromium browser."""
from os import environ
from pathlib import Path
from playwright.sync_api import sync_playwright

url = environ.get("DECK_URL", "http://127.0.0.1:4317/")
shots = environ.get("DECK_SHOTS")


def screenshot(page, name):
    if shots:
        page.screenshot(path=str(Path(shots) / (name + ".png")), full_page=True)


def enter(page, name, code=None):
    page.goto(url)
    if code:
        page.fill("#room", code.lower())
    else:
        page.click("#mode")
    page.fill("#name", name)
    page.click("#go")
    page.wait_for_selector("#lobby:visible")


def check(page, game, code):
    page.wait_for_selector("#stage:visible")
    page.wait_for_selector("#loading", state="hidden", timeout=30000)
    assert page.locator("#stage iframe").count() == 1
    assert page.locator("#code").inner_text() == code
    src = page.locator("#stage iframe").get_attribute("src")
    assert src.startswith(url + "original/playtest/" + game + ".html"), src
    assert page.frames[-1].url.startswith(url + "original/")
    assert page.frames[-1].locator("body").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def run(browser):
    pages = []
    errors = []
    grants = []
    for width, height in ((1280, 800), (390, 844)):
        page = browser.new_page(viewport=dict(width=width, height=height))
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)[:180]))
        page.on("request", lambda r: grants.append(r.url) if r.url.endswith("/deck/media") else None)
        page.on("response", lambda r: print("HTTP", r.status, r.url.split("?")[0][:110])
                if r.status >= 400 and r.status != 401 else None)
        page.add_init_script("""
        if (top === window) window.testTracks = [];
        if (navigator.mediaDevices) {
          const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
          navigator.mediaDevices.getUserMedia = async constraints => {
            const s = await capture(constraints);
            top.testTracks.push(...s.getTracks());
            return s;
          };
        }
        """)
        pages.append(page)
    host, guest = pages
    try:
        host.goto(url)
        screenshot(host, "home")
        guest.goto(url)
        screenshot(guest, "phone")
        enter(host, "Mira")
        code = host.inner_text("#code")
        assert len(code) == 4
        enter(guest, "Sam", code)
        host.wait_for_selector("#players li:nth-child(2)")
        assert guest.locator("#games button:enabled").count() == 0
        screenshot(host, "lobby")
        guest.reload()
        guest.wait_for_selector("#players li:nth-child(2)")
        assert "Sam" in guest.inner_text("#players")
        screenshot(guest, "phone-lobby")
        guest.fill("#screenName","Sam II")
        guest.click(".friend-create")
        guest.fill(".friend-name","Nova")
        guest.select_option(".friend-style","dry")
        guest.click('.friend-icons button[value="orbit"]')
        guest.click("#save")
        host.wait_for_function("document.querySelector('#players').innerText.includes('Nova')")
        assert "Sam II" in host.inner_text("#players")
        shared = not host.is_hidden("#roomMedia")
        if shared:
            for page in pages:
                page.wait_for_selector("#roomCam:enabled")
        before = len(grants)
        for page in pages:
            assert page.evaluate("testTracks.length") == 0
            page.click("#preview")
            page.wait_for_selector("#mirror:visible")
            page.check("#carry")
            page.click('#props [data-id="lorgnon"]')
            page.select_option("#tint","grayscale(1) contrast(1.25)")
            page.wait_for_function("document.querySelector('#feed').currentTime > .3")
            screenshot(page, "portrait-" + str(page.viewport_size['width']))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if shared:
            # Preview is local until the player clicks Share.
            for page in pages:
                assert page.locator("#tiles canvas:visible").count() == 0
                page.click("#roomCam")
            for page in pages:
                page.wait_for_function("""() => [...document.querySelectorAll('#tiles video')]
                     .filter(v => v.videoWidth === 640 && v.currentTime > 0).length === 2""", timeout=18000)
            screenshot(host,"live-room")
            screenshot(guest,"live-mobile")
            print("Shared cutouts reached both screens", flush=True)
        host.click('#games [data-game="graphogram"]')
        for game in ("graphogram", "sherlock-hmmms", "sticky-fingers"):
            if game != "graphogram":
                host.click("#choose")
                host.click('#options [data-game="' + game + '"]')
                guest.wait_for_selector('iframe[src*="' + game + '"]')
            check(host, game, code)
            if game == "sticky-fingers":
                host.frame_locator("iframe").locator("#accept").click(timeout=20000)
            check(guest, game, code)
            assert guest.is_hidden("#choose")
            camera = "#camera" if game == "sticky-fingers" else "#cam"
            for page in pages:
                page.frame_locator("iframe").locator(camera + "[aria-pressed=true]").wait_for(timeout=25000)
                assert page.evaluate("testTracks.map(t=>t.kind + '/' + t.readyState)") == ["video/live"]
            for page in pages:
                page.frames[-1].wait_for_function("""() => {
                  const clips = [...document.querySelectorAll("video")];
                  return clips.filter(v => v.srcObject && v.videoWidth && v.currentTime > 0).length >= 2;
                }""",timeout=22000)
            screenshot(host, "host-" + game)
            screenshot(guest, "guest-" + game)
            if game == "sherlock-hmmms":
                assert "Sam II" in host.frames[-1].inner_text("#tiles")
            if game == "sticky-fingers":
                guest.frame_locator("iframe").locator("#camera").click()
                guest.wait_for_function("testTracks[0].readyState==='ended'")
                assert guest.is_hidden("#stopVideo")
            print(game, "joined on both screens", flush=True)
        host.click("#choose")
        host.click('#options [data-game="charades"]')
        for page in pages:
            page.wait_for_selector(".charades")
            assert page.locator("iframe").count() == 0
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if shared:
            guest.wait_for_function("""() => document.querySelector('#tiles .mine video').srcObject === null &&
                document.querySelector('#tiles figure:not(.mine) video').currentTime > .1""", timeout=18000)
            assert len(grants) == before, "Media session was recreated on game switch"
            guest.click("#roomCam")
            host.wait_for_function("""() => document.querySelector(
                '#tiles figure:not(.mine) video').currentTime > .4""", timeout=18000)
        host.click('[data-ctl="director"] summary')
        host.fill('[data-ctl="duration"]',"45")
        host.fill('[data-ctl="deck"]',"Threading a needle")
        host.click('[data-ctl="settings"] button:not([type=button])')
        host.wait_for_function("document.querySelector('[data-ctl=size]').textContent==='1 active prompt'")
        host.click('[data-ctl="director"] summary')
        host.click('[data-ctl="next"]')
        for page in pages:
            page.wait_for_function("document.querySelector('[data-ctl=turn]').textContent==='Round 1'")
        actor, guesser = (host, guest) if host.is_visible('[data-ctl="pass"]') else (guest, host)
        assert actor.inner_text('[data-ctl="prompt"]') == "Threading a needle"
        assert "Threading a needle" not in guesser.inner_text(".charades")
        host.evaluate("document.querySelector('.charades').scrollTop=0")
        screenshot(host,"cast")
        screenshot(guest,"cast-mobile")
        guesser.fill('[data-ctl="guess"]',"Threading a needle")
        guesser.press('[data-ctl="guess"]',"Enter")
        host.wait_for_selector('[data-ctl="next"]')
        print("Charades guest and actor saw independent views and scored", flush=True)
        host.click("#choose")
        host.click('#options [data-game="lobby"]')
        for page in pages:
            page.wait_for_selector("#lobby:visible")
            assert page.locator("#players li").count() == 2
            assert page.locator("iframe").count() == 0
            assert page.inner_text("#code") == code
        assert host.evaluate("testTracks.length === 1 && testTracks[0].readyState === 'live'")
        assert guest.evaluate("testTracks[0].readyState === 'ended'")
        if shared:
            assert guest.evaluate("testTracks.length===2 && testTracks[1].readyState==='ended'")
            assert host.evaluate("!document.querySelector('#tiles .mine video').srcObject")
        # A preview without sharing ends before launch. Neither seat should auto-start.
        host.uncheck("#carry")
        host.click('#games [data-game="graphogram"]')
        for page in pages:
            page.wait_for_selector('iframe[src*="graphogram"]')
            page.wait_for_selector('#loading', state='hidden', timeout=30000)
            page.frame_locator("iframe").locator('#cam[aria-pressed=false]').wait_for()
            captures = 2 if shared and page == guest else 1
            assert page.evaluate("testTracks.map(t=>t.kind + '/' + t.readyState)") == ["video/ended"] * captures
        host.click("#choose")
        host.click('#options [data-game="lobby"]')
        host.wait_for_selector("#lobby:visible")
        host.wait_for_function("testTracks[0].readyState==='ended'")
        host.click("#leave")
        host.click("#confirm")
        guest.wait_for_selector("#home:visible")
        # Leaving must release hardware even if the server is unavailable.
        enter(host, "No connection")
        host.click("#preview")
        host.wait_for_selector("#mirror:visible")
        host.route("**/deck/leave", lambda route: route.abort())
        host.click("#leave")
        host.click("#confirm")
        host.wait_for_selector("#home:visible")
        assert host.evaluate("testTracks.map(t=>t.readyState)") == ["ended"]
        assert not errors, errors
        print("PASS. One session, three original games, Charades and return to lobby.")
    except Exception:
        for i, page in enumerate(pages):
            screenshot(page, "problem-" + str(i))
            print(page.inner_text("body")[:240])
            if len(page.frames)>1:
                print(page.frames[-1].evaluate("Array.from(document.querySelectorAll('video'),v=>[v.className, v.videoWidth, v.videoHeight, v.currentTime])"))
                print(page.frames[-1].inner_text("body")[:250])
        print(errors)
        raise


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ.get("CHROME"),
                                 args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
                                       "--disable-background-timer-throttling",
                                       "--disable-renderer-backgrounding", "--mute-audio"])
    try:
        run(browser)
    finally:
        browser.close()
