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


def check(page, game, code, name):
    page.wait_for_selector("#stage:visible")
    page.wait_for_selector("#loading", state="hidden", timeout=30000)
    assert page.locator("#stage iframe").count() == 1
    assert page.locator("#code").inner_text() == code
    src = page.locator("#stage iframe").get_attribute("src")
    assert src.startswith(url + "original/playtest/" + game + ".html"), src
    assert page.frames[-1].url.startswith(url + "original/")
    assert page.frames[-1].locator("body").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, name + "-" + game)


def run(browser):
    pages = []
    errors = []
    for width, height in ((1280, 800), (390, 844)):
        page = browser.new_page(viewport=dict(width=width, height=height))
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)[:180]))
        page.on("response", lambda r: print("HTTP", r.status, r.url.split("?")[0][:110])
                if r.status >= 400 and r.status != 401 else None)
        page.add_init_script("""
        if (top === window) window.testTracks = [];
        else if (navigator.mediaDevices) {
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
        host.click('#games [data-game="graphogram"]')
        for game in ("graphogram", "sherlock-hmmms", "sticky-fingers"):
            if game != "graphogram":
                host.click("#choose")
                host.click('#options [data-game="' + game + '"]')
                guest.wait_for_selector('iframe[src*="' + game + '"]')
            check(host, game, code, "host")
            if game == "sticky-fingers":
                host.frame_locator("iframe").locator("#accept").click(timeout=20000)
            check(guest, game, code, "guest")
            assert guest.is_hidden("#choose")
            if game == "graphogram":
                for page in pages:
                    for key in ("mic", "cam"):
                        button = page.frame_locator("iframe").locator("#" + key)
                        button.click()
                        page.frame_locator("iframe").locator(
                            "#" + key + "[aria-pressed=true]").wait_for()
                    page.wait_for_function("testTracks.some(t=>t.kind==='video' && t.readyState==='live')")
            if game == "sherlock-hmmms":
                for page in pages:
                    page.wait_for_function("testTracks.every(t=>t.readyState==='ended')")
                host.frame_locator("iframe").locator("#tiles .tile").nth(1).wait_for()
                assert "Sam" in host.frames[-1].inner_text("#tiles")
            print(game, "joined on both screens", flush=True)
        host.click("#choose")
        host.click('#options [data-game="lobby"]')
        for page in pages:
            page.wait_for_selector("#lobby:visible")
            assert page.locator("#players li").count() == 2
            assert page.locator("iframe").count() == 0
            assert page.inner_text("#code") == code
        host.click("#leave")
        host.click("#confirm")
        guest.wait_for_selector("#home:visible")
        assert not errors, errors
        print("PASS. One session, three original screens and return to lobby.")
    except Exception:
        for i, page in enumerate(pages):
            screenshot(page, "problem-" + str(i))
            print(page.inner_text("body")[:240])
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
