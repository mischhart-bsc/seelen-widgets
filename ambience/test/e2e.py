"""Runs the built widget with real sound in Chrome against a simulated Seelen host."""
import json, pathlib, sys, time, urllib.parse
import yaml
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist/ambience"
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
RESET = ROOT.parent / "testing/seelen-reset.css"
WIDGET_ID = "@misch/ambience"

class Loader(yaml.SafeLoader): pass
Loader.add_constructor("!include", lambda l, node: (DIST / node.value).read_text("utf8"))
DEF = yaml.load((DIST / "metadata.yml").read_text("utf8"), Loader)
DEF["metadata"]["path"] = r"C:\Users\you\AppData\Roaming\com.seelen.seelen-ui\widgets\ambience"

HOST = r"""
(() => {
  if (window === top) return;
  const label = btoa(LABEL).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
  const host = window.host = { calls: [], files: {}, mouse: [0,0], ignore: false, top: true, bottom: false, visible: false, denySettings: false,
    rect: {left: 100, top: 100, right: 900, bottom: 700}, settings: SETTINGS, listeners: {}, players: PLAYERS };
  const callbacks = {}; let next = 1;
  host.emit = (event, payload) => (host.listeners[event] ?? []).forEach(id => callbacks[id]?.({event, id: 0, payload}));
  const move = async (r) => {
    const old = host.rect; host.rect = r;
    const [w, h] = [r.right - r.left, r.bottom - r.top];
    if (w !== old.right - old.left || h !== old.bottom - old.top) { { const f = window.frameElement; f.style.width = w / devicePixelRatio + 'px'; f.style.height = h / devicePixelRatio + 'px'; } host.emit('tauri://resize', {width: w, height: h}); }
    host.emit('tauri://move', {x: r.left, y: r.top});
  };
  const commands = {
    get_self_window_handle: () => '77', get_self_token: () => ({ token: 't', endpoint: 'ws://localhost/events' }), get_connected_monitors: () => [{id:'a', name:'a', rect:{left:0,top:0,right:1920,bottom:1080}, scaleFactor:1, isPrimary:true}],
    state_get_settings: () => structuredClone(host.settings), state_get_performance_mode: () => 'Disabled',
    state_write_settings: ({settings}) => { if (host.denySettings) throw 'denied'; host.settings = settings; host.emit('settings-changed', structuredClone(settings)); },
    get_media_sessions: () => host.players, media_next: ({id}) => { host.pressed = ['next', id]; }, media_prev: () => {}, media_toggle_play_pause: ({id}) => { host.pressed = ['toggle', id]; }, get_mouse_position: () => host.mouse,
    read_data_file: ({filename}) => { if (!(filename in host.files)) throw 'not found'; return host.files[filename]; },
    write_data_file: ({filename, content}) => { host.files[filename] = content; },
    set_self_position: ({rect}) => move(rect), set_current_widget_status: ({status}) => { host.status = status; },
    trigger_context_menu: ({menu}) => { host.menu = menu; }, select_file_on_explorer: ({path}) => { host.selected = path; },
    'plugin:event|listen': ({event, handler}) => { (host.listeners[event] ??= []).push(handler); return handler; }, 'plugin:event|unlisten': () => {},
    'plugin:window|outer_position': () => ({x: host.rect.left, y: host.rect.top}), 'plugin:window|outer_size': () => ({width: host.rect.right-host.rect.left, height: host.rect.bottom-host.rect.top}),
    'plugin:window|set_always_on_top': ({value}) => { host.top = value; }, 'plugin:window|set_always_on_bottom': ({value}) => { host.bottom = value; },
    'plugin:window|set_ignore_cursor_events': ({value}) => { host.ignore = value; },
    'plugin:window|is_visible': () => host.visible, 'plugin:window|show': () => { host.visible = true; }, 'plugin:window|hide': () => { host.visible = false; },
  };
  // Stand-in for the Seelen event channel (WebSocket with one ack per subscription)
  window.WebSocket = class { static OPEN = 1; readyState = 0; constructor() { host.socket = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 5); }
    send(text) { const m = JSON.parse(text); setTimeout(() => this.onmessage?.({ data: JSON.stringify({ type: 'ack', event: m.event }) }), 2); } close() {} };
  const local = host.emit;
  host.emit = (event, payload) => { local(event, payload); host.socket?.onmessage?.({ data: JSON.stringify({ event, payload }) }); };
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: {label}, currentWebview: {label, windowLabel: label} },
    transformCallback: (cb) => { const id = next++; callbacks[id] = cb; return id; }, unregisterCallback: (id) => delete callbacks[id],
    convertFileSrc: (path, protocol = 'asset') => `http://${protocol}.localhost/${encodeURIComponent(path)}`,
    invoke: async (name, args) => { host.calls.push(name); if (!commands[name]) { host.unknown = [...(host.unknown ?? []), name]; return null; } return commands[name](args ?? {}); },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__SLU_WIDGET = DEF;
  let was = false; setInterval(() => { const e = document.getElementById('ambience'); const now = !!e?.hasAttribute('data-blocked'); if (now !== was) console.log(`blocked ${was = now}: ${e.querySelector('.am-name span').textContent} ${host.ctx?.state}`); }, 50);
  // Records what reaches the loudspeakers
  const connect = AudioNode.prototype.connect; host.heard = [[], []]; host.record = false;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && !(this instanceof ScriptProcessorNode)) {
      host.ctx = this.context; const tap = this.context.createScriptProcessor(4096, 2, 2); connect.call(this, tap); connect.call(tap, to);
      tap.onaudioprocess = (e) => { if (host.record) [0, 1].forEach(c => host.heard[c].push(e.inputBuffer.getChannelData(c).slice())); };
    }
    return connect.call(this, to, ...rest);
  };
})();
"""
PAGE = """<!DOCTYPE html><html><head><style>%s</style><style>html{background:linear-gradient(120deg,#5b7f95,#8fa9a0)!important}</style></head><body><script type=module>
const { js, css, html } = window.__SLU_WIDGET; document.body.innerHTML = html;
const s = document.createElement('style'); s.textContent = css; document.head.append(s);
const j = document.createElement('script'); j.type = 'module'; j.textContent = js; document.head.append(j);
</script></body></html>""" % (RESET.read_text() if RESET.exists() else "")



import base64, wave
import numpy as np

class Widget:
    def __init__(self, page): self.page, self.frame = page, page.frames[1]
    def __getattr__(self, name): return getattr(self.frame if name in ("evaluate", "locator") else self.page, name)

def open_widget(browser, config=None, players=(), files=None, missing=False, context=None, untouched=False):
    page = (context or browser.new_context(viewport={"width": 900, "height": 1000}, device_scale_factor=1)).new_page()
    page.errors, page.requests = [], []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.log = []; page.on("console", lambda m: page.log.append(m.text))
    page.on("console", lambda m: page.errors.append(m.text) if m.type in ("error", "warning") else None)
    def asset(route):
        path = urllib.parse.unquote(route.request.url.split(".localhost/", 1)[1]); page.requests.append(path)
        assert path.startswith(DEF["metadata"]["path"] + "\\sounds\\"), path
        head = {"Access-Control-Allow-Origin": "*"}
        if missing: return route.fulfill(status=404, headers=head)
        route.fulfill(status=200, headers=head, content_type="audio/ogg", body=(DIST / "sounds" / path.split("\\")[-1]).read_bytes())
    page.route("http://asset.localhost/**", asset)
    page.route("http://tauri.localhost/", lambda r: r.fulfill(body=PAGE, content_type="text/html"))
    page.route("http://tauri.localhost/host", lambda r: r.fulfill(body='<!DOCTYPE html><body style="margin:0"><iframe src="/" allow="autoplay" style="border:0;width:800px;height:600px;display:block">', content_type="text/html"))
    settings = {"byWidget": {WIDGET_ID: {"enabled": True, **(config or {})}}, "monitorsV3": {}}
    script = HOST.replace("LABEL", json.dumps(WIDGET_ID)).replace("SETTINGS", json.dumps(settings)).replace("PLAYERS", json.dumps(list(players))).replace("DEF", json.dumps(DEF))
    if files: script += f"window.host && Object.assign(host.files, {json.dumps(files)});"
    page.add_init_script(script); page.goto("http://tauri.localhost/host")
    if untouched: page.wait_for_timeout(4000); return Widget(page)  # evaluate() would count as a click
    page = Widget(page); page.frame.wait_for_function("host.status === 'Ready'", timeout=20000); page.wait_for_timeout(300)
    return page

def saved(page): page.wait_for_timeout(700); return json.loads(page.evaluate("host.files['ambience.json']"))
def rect(page): return page.evaluate("host.rect")
def title(page): return page.locator(".am-name strong").inner_text()
def detail(page): return page.locator(".am-name span").inner_text()
def attr(page, name): return page.evaluate(f"document.getElementById('ambience').hasAttribute('{name}')")
def tab(page, name): page.locator("nav button", has_text=name).click()
def button(page, text): page.locator(".am-body button", has_text=text).first.click()
def drag(page, start, dx, dy):
    page.mouse.move(*start); page.mouse.down(); page.wait_for_timeout(60); mx, my = page.evaluate("host.mouse")
    for i in range(1, 6): page.evaluate("m => { host.mouse = m }", [mx + dx * i / 5, my + dy * i / 5]); page.wait_for_timeout(50)
    page.mouse.up(); page.wait_for_timeout(500)
def pick(page, *labels):
    page.evaluate("document.getElementById('ambience').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))"); page.wait_for_timeout(100)
    items = page.evaluate("host.menu.items")
    for label in labels[:-1]: items = next(i for i in items if i.get("label", "").startswith(label))["items"]
    entry = next(i for i in items if i.get("label", "").startswith(labels[-1]))
    page.evaluate("e => host.emit(e.callbackEvent, {key: e.key, value: e.value})", entry); page.wait_for_timeout(300)
def shot(page, name):
    if SHOTS: r = rect(page); page.screenshot(path=str(SHOTS / f"{name}.png"), clip={"x": 0, "y": 0, "width": r["right"] - r["left"], "height": r["bottom"] - r["top"]})
def listen(page, seconds, name=None):
    page.evaluate("host.heard = [[], []]; host.record = true"); page.wait_for_timeout(int(seconds * 1000))
    raw = page.evaluate("""() => { host.record = false; return host.heard.map(list => { const all = new Float32Array(list.length * 4096); list.forEach((b, i) => all.set(b, i * 4096));
        const bytes = new Uint8Array(all.buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); }) }""")
    x = np.stack([np.frombuffer(base64.b64decode(r), np.float32) for r in raw], 1)
    if SHOTS and name:
        with wave.open(str(SHOTS / f"{name}.wav"), "wb") as w: w.setnchannels(2); w.setsampwidth(2); w.setframerate(int(page.evaluate("host.ctx.sampleRate"))); w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
    return x
def db(x): return float(20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)) if len(x) else -180.0

checks = 0
def ok(value, text):
    global checks; checks += 1
    assert value, text; print("ok", text, flush=True)

RULE = ["--autoplay-policy=document-user-activation-required"]  # as in Seelen's windows
if __name__ == "__main__":
  with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=RULE)
    page = open_widget(browser)
    ok(not page.evaluate("host.unknown"), f"knows all host commands {page.evaluate('host.unknown')}")
    r = rect(page); ok((r["right"] - r["left"], r["bottom"] - r["top"]) == (348, 580) and r["right"] <= 1920 and r["bottom"] <= 1080, "opens lower right, inside the screen")
    ok(page.evaluate("host.visible && host.top") and title(page) == "Cabin in the storm" and not attr(page, "data-playing"), "on top, silent at first start"); shot(page, "scenes")
    ok(not page.requests, "loads nothing before it plays")
    page.locator(".am-play").click(); page.wait_for_timeout(2500)
    ok(attr(page, "data-playing") and not attr(page, "data-blocked"), "one click plays"); x = listen(page, 9, "cabin")
    ok(-45 < db(x) < -14 and abs(x).max() < 0.99, f"audible without distortion ({db(x):.0f} dB, peak {abs(x).max():.2f})"); shot(page, "playing")
    ok(any("thunder-" in q for q in page.requests), "thunder is ready")
    page.locator(".am-play").click(); page.wait_for_timeout(1700); ok(page.evaluate("host.ctx.state") == "suspended", "pause stops all work")

    tab(page, "Scenes"); button(page, "Forest stream"); page.wait_for_timeout(1500); ok(title(page) == "Forest stream" and attr(page, "data-playing"), "scene plays at once")
    tab(page, "Mixer"); shot(page, "mixer"); row = page.locator(".am-row", has_text="Quiet piano")
    row.locator("button").first.click(); ok(row.evaluate("e => e.hasAttribute('data-on')") and title(page) == "Stream, birds and piano", f"name switches a sound on: {title(page)}")
    row.locator("input").fill("90"); ok(saved(page)["levels"]["music-piano"] == 0.9, "slider sets and saves the level")
    row.locator("button").first.click(); row.locator("button").first.click(); ok(saved(page)["levels"]["music-piano"] == 0.9, "remembers the level of a switched-off sound")
    tab(page, "Scenes"); button(page, "Save this mix"); ok(saved(page)["mixes"][0]["name"] == title(page), "mix saved"); shot(page, "saved")
    button(page, "Surprise me"); page.wait_for_timeout(300); ok(title(page) != "Forest stream", f"surprise: {title(page)}")
    page.locator(".am-own .am-remove").click(); ok(saved(page)["mixes"] == [], "mix deleted")

    # own sound: 6 s tone with a click-free loop
    t = np.arange(6 * 44100) / 44100; tone = (0.2 * np.sin(2 * np.pi * 330.3 * t) * 32767).astype("<i2"); import io
    buf = io.BytesIO(); w = wave.open(buf, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100); w.writeframes(tone.tobytes()); w.close()
    tab(page, "Mixer"); button(page, "Add sound files"); page.locator("input[type=file]").set_input_files([{"name": "my_cat.wav", "mimeType": "audio/wav", "buffer": buf.getvalue()}, {"name": "notes.mp3", "mimeType": "audio/mpeg", "buffer": b"no sound"}]); page.wait_for_timeout(1500)
    ok("notes.mp3 is not a sound" in detail(page), "bad file is explained"); ok(page.locator(".am-row", has_text="my cat").count() == 1, "own sound added")
    own = [k for k in saved(page)["levels"] if k.startswith("own-")]; ok(len(own) == 1, "and plays")
    for other in [k for k in saved(page)["levels"] if k not in own]:
        name = next(s for s in page.evaluate("[...document.querySelectorAll('.am-row[data-on] .am-toggle')].map(e => e.textContent)") if s != "my cat"); page.locator(".am-row", has_text=name).locator("button").first.click()
    page.wait_for_timeout(23000 if any("thunder" in q for q in page.requests) else 2500)  # a last thunder may still roll
    x = listen(page, 7, "own")[:, 0]; hop = np.array([db(x[i:i + 1200]) for i in range(0, len(x) - 1200, 1200)])
    ok(hop.min() > -60 and np.abs(np.diff(hop)).max() < 4, f"loops without a gap (steps up to {np.abs(np.diff(hop)).max():.1f} dB)")
    again = open_widget(browser, context=page.page.context); tab(again, "Mixer"); ok(again.locator(".am-row", has_text="my cat").count() == 1, "own sound survives a restart"); again.page.close()
    page.locator(".am-row", has_text="my cat").locator(".am-remove").click(); page.wait_for_timeout(400); ok(page.locator(".am-row", has_text="my cat").count() == 0 and not saved(page)["levels"], "own sound deleted")

    tab(page, "Scenes"); button(page, "Soft rain"); tab(page, "More"); shot(page, "more"); button(page, "Steady"); page.wait_for_timeout(2500); loud = db(listen(page, 3))
    page.evaluate("host.emit('media-sessions', [{umid:'Spotify.exe',playing:true,owner:{name:'Spotify'}}])"); page.wait_for_timeout(4000); quiet = db(listen(page, 3)); ok(loud - quiet > 4, f"quieter while Spotify plays ({loud:.0f} to {quiet:.0f} dB)")
    page.evaluate("host.emit('media-sessions', [])"); page.wait_for_timeout(3000)
    bright = listen(page, 3); page.locator(".am-choice button", has_text="Deep inside").click(); page.wait_for_timeout(2500); dull = listen(page, 3)
    high = lambda x: (lambda s, f: s[f > 3000].sum() / s.sum())(np.abs(np.fft.rfft(x[:, 0])) ** 2, np.fft.rfftfreq(len(x), 1 / 48000)); ok(high(dull) < high(bright) / 5, "rain gets dull deep inside")
    page.locator(".am-choice button", has_text="15").first.click(); ok(page.locator(".am-timer").inner_text() == "15 min left", "timer runs"); shot(page, "timer")
    page.evaluate("(() => { const now = Date.now; Date.now = () => now() + 14.9 * 60000 })()"); page.wait_for_timeout(2500); fading = db(listen(page, 1.5)); ok(fading < db(dull) - 6, "fades out"); page.wait_for_timeout(5000)
    ok(not attr(page, "data-playing"), "and stops")

    before = rect(page); page.locator(".am-arrow").click(); page.wait_for_timeout(300); r = rect(page); ok((r["right"], r["bottom"]) == (before["right"], before["bottom"]) and r["bottom"] - r["top"] == 76, "gets small towards its corner"); shot(page, "small")
    drag(page, (110, 12), -900, -500); moved = rect(page); ok((moved["left"] - r["left"], moved["top"] - r["top"]) == (-900, -500), "dragging moves"); ok(saved(page)["place"] == {"x": moved["left"], "y": moved["top"]}, "place is saved")
    page.locator(".am-arrow").click(); page.wait_for_timeout(300); ok((rect(page)["left"], rect(page)["top"]) == (moved["left"], moved["top"]), "opens towards the middle"); page.locator(".am-arrow").click(); page.wait_for_timeout(200); ok(rect(page) == moved, "and returns")
    page.mouse.move(150, 30); volume = saved(page)["volume"]; page.mouse.wheel(0, 100); ok(saved(page)["volume"] < volume, "wheel changes the volume")
    pick(page, "Scenes", "Seaside"); ok(title(page) == "Seaside", "scene from the menu"); pick(page, "Lock"); drag(page, (110, 12), 200, 100); ok(rect(page) == moved, "locked stays"); pick(page, "Layer", "On the desktop"); ok(page.evaluate("host.bottom && !host.top"), "desktop layer")
    page.evaluate("host.denySettings = true"); pick(page, "Unlock"); ok("not allow" in detail(page), "refused change is explained"); page.errors[:] = [e for e in page.errors if "action refused" not in e and "file not added" not in e and "ScriptProcessor" not in e]
    ok(not page.errors, f"no errors {page.errors}"); page.context.close()

    state = json.dumps({"levels": {"fire-hearth": 0.8}, "playing": True, "expanded": False, "place": {"x": 9000, "y": -500}})
    page = open_widget(browser, files={"ambience.json": state}, untouched=True)
    said = [m for m in page.page.log if m.startswith("blocked")]; ok(said == ["blocked true: Click to start the sound suspended"], f"asks for the click after a restart {said}"); page.page.screenshot(path=str((SHOTS or pathlib.Path("/tmp")) / "blocked.png"), clip={"x": 0, "y": 0, "width": 288, "height": 76})
    page.mouse.click(150, 20); page.wait_for_timeout(1500); said = [m for m in page.page.log if m.startswith("blocked")]; ok(said[-1].startswith("blocked false") and db(listen(page, 2)) > -60, "one click anywhere continues")
    r = rect(page); ok(r["right"] <= 1920 and r["top"] >= 0, "brings back a lost window"); page.context.close()
    page = open_widget(browser, files={"ambience.json": "{broken"}, missing=True); page.locator(".am-play").click(); page.wait_for_timeout(1200); ok("could not be loaded" in detail(page), "missing recordings are explained"); page.context.close()
    for theme in ("light", "dark"):
        page = open_widget(browser, {"theme": theme, "size": 125}); tab(page, "Mixer"); r = rect(page); ok(r["right"] - r["left"] == 435, f"{theme}, 125 %"); shot(page, theme); page.context.close()
    browser.close()
  print(f"{checks} checks passed")
