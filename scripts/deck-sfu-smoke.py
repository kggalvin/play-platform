"""Exercise real portal grants and loopback LiveKit WebRTC independently of any game UI."""
from os import environ
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


url = urlsplit(environ.get("DECK_URL", "http://127.0.0.1:4319/"))
if url.scheme != "http" or url.hostname not in ("127.0.0.1", "localhost") or not url.port:
    raise ValueError("Use the local Game Deck URL.")
probe = f"http://{url.hostname}:{url.port}/deck.css"
client = Path(__file__).resolve().parents[1] / "node_modules/livekit-client/dist/livekit-client.umd.js"


def join(browser, code=None):
    page = browser.new_page()
    page.set_default_timeout(16000)
    # Run on the portal origin without starting its UI or mounting any games.
    page.goto(probe)
    page.add_script_tag(path=client)
    invite = page.evaluate("""async code => {
        let token;
        async function post(op, body={}) {
            const headers = {'Content-Type':'application/json'};
            if (token) headers.Authorization = 'Bearer ' + token;
            const r = await fetch('/deck/' + op, {method:'POST',headers,body:JSON.stringify(body)});
            if (!r.ok) throw Error(op + ' returned ' + r.status);
            return r.json();
        }
        const seat = code ? await post('join', {name:'Listener', code})
                          : await post('create', {name:'Speaker'});
        token = seat.token;
        window.leave = () => post('leave');
        const media = await post('media');
        if (media.url !== 'ws://127.0.0.1:17980') throw Error('Start the portal with local SFU settings.');
        window.room = new LivekitClient.Room();
        window.clips = [];
        room.on(LivekitClient.RoomEvent.TrackSubscribed, track => {
            const clip = track.attach();
            clip.muted = true;
            document.body.append(clip);
            clip.play();
            clips.push(clip);
        });
        await room.connect(media.url, media.token, {rtcConfig:{iceServers:[]}});
        if (room.localParticipant.identity !== seat.me) throw Error('Wrong media identity');
        return seat.code;
    }""", code)
    return page, invite


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=environ.get("CHROME"),
                                 args=["--use-fake-device-for-media-stream",
                                       "--use-fake-ui-for-media-stream", "--mute-audio",
                                       "--disable-background-timer-throttling",
                                       "--disable-renderer-backgrounding"])
    try:
        host, invite = join(browser)
        guest, _ = join(browser, invite)
        host.evaluate("""async () => {
            await room.localParticipant.setCameraEnabled(true);
            await room.localParticipant.setMicrophoneEnabled(true);
        }""")
        guest.wait_for_function("""() => clips.length === 2 && clips.every(c => c.currentTime > 0.25)
            && clips.some(c => c.videoWidth > 0) && clips.some(c => c.tagName === 'AUDIO')""")
        print("PASS. Separate browser contexts received the correct seat identities and live audio and video.")
    finally:
        for context in reversed(browser.contexts):
            for page in context.pages:
                page.evaluate("async () => { await window.room?.disconnect(); await window.leave?.() }")
        browser.close()
