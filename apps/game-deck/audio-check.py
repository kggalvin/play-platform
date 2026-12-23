"""Check three-seat audio routing with Playwright, Chromium and the local Deck SFU.

Use the same DECK_URL and CHROME environment variables as smoke.py. Chromium
feeds a generated tone to the mic and keeps speaker output muted throughout.
"""
from contextlib import ExitStack
from math import pi, sin
from os import environ
from pathlib import Path
from struct import pack
from tempfile import TemporaryDirectory
from time import monotonic
import wave

from playwright.sync_api import sync_playwright

URL = environ.get("DECK_URL", "http://127.0.0.1:4317/")

# The shell owns LiveKit. Only the active Graphogram frame uses native peer
# audio. Observe both so a duplicate SFU publication cannot hide behind mute.
OBSERVE = """
if (window === top) { window.devices = []; window.peers = []; }
if (navigator.mediaDevices) {
  const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async constraints => {
    const stream = await capture(constraints);
    top.devices.push(...stream.getAudioTracks());
    return stream;
  };
}
window.RTCPeerConnection = class extends window.RTCPeerConnection {
  constructor(...args) {
    super(...args);
    top.peers.push({pc:this, path:window === top ? 'livekit' : 'graphogram'});
  }
};
"""
MEASURE = """
async () => {
  const doc = document.querySelector('iframe')?.contentDocument || document;
  const playing = [...doc.querySelectorAll('audio')].filter(el =>
    !el.paused && !el.muted && el.srcObject?.getAudioTracks().some(t => t.readyState === 'live'));
  const result = {playing:playing.length, mic:devices.filter(t => t.readyState === 'live').length,
                  livekit:0, graphogram:0, energy:0};
  for (const {pc,path} of peers) {
    if (pc.connectionState !== 'connected') continue;
    for (const s of (await pc.getStats()).values()) {
      if (s.type !== 'inbound-rtp' || s.kind !== 'audio') continue;
      result[path] += s.packetsReceived || 0;
      result.energy += s.totalAudioEnergy || 0;
    }
  }
  return result;
}
"""


def enter(browser, stack, name, code=None):
    page = browser.new_page(viewport={"width": 1280, "height": 850})
    stack.callback(page.context.close)
    page.add_init_script(OBSERVE)
    page.goto(URL)
    if code:
        page.fill("#room", code)
    else:
        page.click("#mode")
    page.fill("#name", name)
    page.click("#go")
    page.wait_for_selector("#lobby:visible")
    page.wait_for_selector("#roomMic:enabled", timeout=15000)
    return page


def receives(page, expected):
    # getStats() resolves asynchronously. Wait for decoded energy as well as
    # packets so an attached but silent playback element cannot pass this check.
    other = "livekit" if expected == "graphogram" else "graphogram"
    deadline = monotonic() + 15
    while True:
        sample = page.evaluate(MEASURE)
        assert sample[other] == 0 and sample["playing"] <= 1, sample
        if sample[expected] and sample["energy"] and sample["playing"]:
            return
        if monotonic() > deadline:
            raise AssertionError(f"No audio via {expected}. Last sample was {sample}")
        page.wait_for_timeout(200)


def silent(page):
    sample = page.evaluate(MEASURE)
    assert not any(sample.values()), sample


def switch(pages, target):
    host = pages[0]
    host.click("#choose")
    host.click(f'#options [data-game="{target}"]')
    for p in pages:
        p.wait_for_selector(f"#{target}:visible")
        p.wait_for_selector('#roomMic[aria-pressed=false]:enabled')
    host.wait_for_timeout(1200)
    for p in pages:
        assert p.locator("iframe").count() == 0
        silent(p)


def rehearsal(browser, everyone):
    with ExitStack() as stack:
        host = enter(browser, stack, "A")
        code = host.inner_text("#code")
        guest = enter(browser, stack, "B", code)
        third = enter(browser, stack, "C", code)
        pages = [host, guest, third]
        try:
            host.click('#games [data-game="graphogram"]')
            frames = []
            for page in pages:
                page.wait_for_selector('iframe[src*="graphogram"]', timeout=45000)
                page.wait_for_selector('#loading', state='hidden', timeout=45000)
                client = page.frame_locator("#stage iframe")
                client.locator("#sidebar").click()
                client.locator('#directory button[title$="· Person"]').nth(1).wait_for()
                frames.append(client)
            a, b, _ = frames
            seat = b.locator("#directory .guest.own button").get_attribute("aria-label").split()[0]
            a.locator(f'#directory button[title="Connect to {seat} · Person"]').click()
            b.locator('#directory button[aria-pressed=true]').wait_for()
            a.locator("#mic").click()
            a.locator('#mic[aria-pressed=true]').wait_for()
            receives(guest, "graphogram")
            host.wait_for_timeout(1400)
            silent(third)
            if everyone:
                a.locator("#everyone").click()
                a.locator('#everyone[aria-pressed=true]').wait_for()
                receives(third, "graphogram")
                receives(guest, "graphogram")
            switch(pages, "charades")
            host.click("#roomMic")
            receives(guest, "livekit")
            receives(third, "livekit")
            switch(pages, "lobby")
            route = "Everyone" if everyone else "Private"
            print(f"PASS. {route} to Charades to lobby. Both transitions released the mic.")
        finally:
            if host.is_visible("#leave"):
                host.click("#leave")
                host.click("#confirm")
                host.wait_for_selector("#home:visible")


if __name__ == "__main__":
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        tone = Path(temp) / "tone.wav"
        with wave.open(str(tone), "wb") as out:
            out.setparams((1, 2, 48000, 0, "NONE", "uncompressed"))
            out.writeframes(b"".join(pack("<h", int(8000 * sin(2*pi*440*i/48000))) for i in range(48000)))
        browser = pw.chromium.launch(executable_path=environ.get("CHROME"), args=[
            "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
            "--use-file-for-fake-audio-capture=" + str(tone),
            "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--mute-audio",
        ])
        try:
            rehearsal(browser, everyone=False)
            rehearsal(browser, everyone=True)
        finally:
            browser.close()
