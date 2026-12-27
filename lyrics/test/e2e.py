"""Runs the built widget in Chrome against a simulated Seelen host and a simulated lyrics service."""
import json, pathlib, sys, time, urllib.parse
import yaml
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist/lyrics"
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
RESET = ROOT.parent / "testing/seelen-reset.css"
WIDGET_ID = "@misch/lyrics"

class Loader(yaml.SafeLoader): pass
Loader.add_constructor("!include", lambda l, node: (DIST / node.value).read_text("utf8"))
DEF = yaml.load((DIST / "metadata.yml").read_text("utf8"), Loader)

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
})();
"""
PAGE = """<!DOCTYPE html><html><head><style>%s</style><style>html{background:linear-gradient(120deg,#5b7f95,#8fa9a0)!important}</style></head><body><script type=module>
const { js, css, html } = window.__SLU_WIDGET; document.body.innerHTML = html;
const s = document.createElement('style'); s.textContent = css; document.head.append(s);
const j = document.createElement('script'); j.type = 'module'; j.textContent = js; document.head.append(j);
</script></body></html>""" % (RESET.read_text() if RESET.exists() else "")


SONGS = {"Paper Boats": "[00:01.00]We fold the evening into boats\n[00:04.00]and send them down the narrow stream\n[00:07.00]\n[00:09.00]A lantern hums, the water floats, and every single window on the hill is counting quietly to seventeen tonight\n[00:14.00]Good night"}

def player(title="Paper Boats", position=1.5, playing=True, umid="Spotify.exe", end=60):
    return {"umid": umid, "title": title, "author": "Test Band", "thumbnail": None, "owner": {"name": umid.split(".")[0]}, "playing": playing, "default": True, "availableControls": {},
            "timeline": {"start": 0, "end": int(end * 1e9), "position": int(position * 1e9), "minSeek": 0, "maxSeek": 0, "lastUpdatedTime": int((time.time() * 1000 + 11644473600000) * 10000)}}

class Widget:
    def __init__(self, page): self.page, self.frame = page, page.frames[1]
    def __getattr__(self, name): return getattr(self.frame if name in ("evaluate", "locator") else self.page, name)

def open_widget(browser, config=None, players=(), files=None, offline=False):
    page = browser.new_context(viewport={"width": 1300, "height": 420}).new_page()
    page.errors, page.requests = [], []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: page.errors.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    page.offline = offline
    def lrclib(route):
        head = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*"}
        if route.request.method == "OPTIONS": return route.fulfill(status=204, headers=head)
        if page.offline: return route.abort()
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(route.request.url).query)); page.requests.append(q)
        text = SONGS.get(q.get("track_name"))
        if "/search" in route.request.url: return route.fulfill(status=200, headers=head, json=[])
        route.fulfill(status=200 if text else 404, headers=head, json={"syncedLyrics": text, "duration": 60} if text else {})
    page.route("https://lrclib.net/**", lrclib)
    page.route("http://tauri.localhost/", lambda r: r.fulfill(body=PAGE, content_type="text/html"))
    page.route("http://tauri.localhost/host", lambda r: r.fulfill(body='<!DOCTYPE html><body style="margin:0"><iframe src="/" style="border:0;width:800px;height:600px;display:block">', content_type="text/html"))
    settings = {"byWidget": {WIDGET_ID: {"enabled": True, **(config or {})}}, "monitorsV3": {}}
    script = HOST.replace("LABEL", json.dumps(WIDGET_ID)).replace("SETTINGS", json.dumps(settings)).replace("PLAYERS", json.dumps(list(players))).replace("DEF", json.dumps(DEF))
    if files: script += f"window.host && Object.assign(host.files, {json.dumps(files)});"
    page.add_init_script(script); page.goto("http://tauri.localhost/host")
    page = Widget(page); page.frame.wait_for_function("host.status === 'Ready'", timeout=20000); page.wait_for_timeout(300)
    return page

def play(page, *players): page.evaluate("p => { host.players = p; host.emit('media-sessions', p); }", list(players))
def current(page): return page.locator(".ly-current > span").first.inner_text()
def empty(page): return page.evaluate("'empty' in document.getElementById('lyrics').dataset")
def rect(page): return page.evaluate("host.rect")
def point(page, x, y): page.evaluate("([x,y]) => { host.mouse = [Math.round(host.rect.left + x), Math.round(host.rect.top + y)]; host.emit('global-mouse-move', host.mouse); }", [x, y])
def size(page): r = rect(page); return r["right"] - r["left"], r["bottom"] - r["top"]
def drag(page, start, dx, dy):
    page.mouse.move(*start); page.mouse.down(); page.wait_for_timeout(60); mx, my = page.evaluate("host.mouse")
    for i in range(1, 6): page.evaluate("m => { host.mouse = m }", [mx + dx * i / 5, my + dy * i / 5]); page.wait_for_timeout(50)
    page.mouse.up(); page.wait_for_timeout(600)
def pick(page, *labels):
    page.evaluate("document.getElementById('lyrics').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))"); page.wait_for_timeout(100)
    items = page.evaluate("host.menu.items")
    for label in labels[:-1]: items = next(i for i in items if i.get("label", "").startswith(label))["items"]
    entry = next(i for i in items if i.get("label", "").startswith(labels[-1]))
    page.evaluate("e => host.emit(e.callbackEvent, {key: e.key, value: e.value})", entry); page.wait_for_timeout(500)
def shot(page, name):
    if SHOTS: page.screenshot(path=str(SHOTS / f"{name}.png"))

checks = 0
def ok(value, text):
    global checks; checks += 1
    assert value, text; print("ok", text)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = open_widget(browser)
    ok(not page.evaluate("host.unknown"), f"knows all host commands {page.evaluate('host.unknown')}")
    ok("Play a song" in current(page) and page.evaluate("host.visible && host.top"), "hint on start, always on top")
    page.wait_for_timeout(7200); ok(empty(page), "hint disappears")
    point(page, *[s / 2 for s in size(page)]); ok(page.evaluate("host.ignore"), "invisible widget lets clicks through")

    play(page, player(position=0)); page.wait_for_timeout(150); ok(current(page) == "Paper Boats – Test Band", "title while searching")
    page.wait_for_timeout(1500); ok(current(page).startswith("We fold"), "first line at its time"); shot(page, "outline")
    ok(page.locator(".ly-small").nth(1).inner_text().startswith("and send"), "next line below")
    page.wait_for_timeout(2700); ok(current(page).startswith("and send"), "moves on by itself")
    ok(page.requests[0]["duration"] == "60" and len(page.requests) == 1, "one request with length")
    play(page, player(position=7.5)); page.wait_for_timeout(100); ok(current(page) == "♪", "instrumental gap")
    play(page, player(position=10)); page.wait_for_timeout(300)
    fits = page.evaluate("[...document.querySelectorAll('.ly-row')].every(r => { const b = r.getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -2 && b.bottom <= innerHeight + 2 })")
    shot(page, "long"); ok(fits, "very long line stays inside")
    play(page, player(position=5, playing=False)); page.wait_for_timeout(2500); ok(current(page).startswith("and send") and not empty(page), "pause stops")
    page.wait_for_timeout(2200); ok(empty(page), "hides after a while when paused")
    play(page, player(position=5)); page.wait_for_timeout(200); ok(not empty(page) and len(page.requests) == 1, "back on resume, from memory")

    before, (w, h) = rect(page), size(page); point(page, w / 2, h / 2); page.wait_for_timeout(300)
    ok(not page.evaluate("host.ignore"), "text can be grabbed"); shot(page, "hover")
    drag(page, (w / 2, h / 2), -200, -300); after = rect(page)
    ok((after["left"] - before["left"], after["top"] - before["top"]) == (-200, -300) and size(page) == (w, h), "dragging moves")
    play(page, player(position=1.2)); point(page, w - 6, h - 6); page.wait_for_timeout(250); drag(page, (w - 6, h - 6), 120, 40)
    ok(size(page) == (w + 120, h + 40), "corner resizes"); ok(json.loads(page.evaluate("host.files['lyrics-window.json']")) == rect(page), "place is saved")
    play(page, player(position=1.2)); page.mouse.move(300, 60); page.mouse.wheel(0, 100); page.wait_for_timeout(200); ok(size(page)[0] < w + 120, "wheel shrinks")

    play(page, player(position=3.5, playing=True)); pick(page, "Timing", "Much too late"); ok(current(page).startswith("and send"), "timing shifts lyrics earlier")
    pick(page, "Timing", "Reset")
    for style in ("Glass", "Neon", "Paper"): play(page, player(position=1.2)); pick(page, "Style", style); page.wait_for_timeout(700); shot(page, style.lower())
    pick(page, "Lines", "Previous"); play(page, player(position=4.2)); page.wait_for_timeout(300); ok(page.locator(".ly-row:visible").count() == 3, "three lines"); shot(page, "three")
    pick(page, "Next song"); ok(page.evaluate("host.pressed[0]") == "next", "next song from the menu")
    pick(page, "Mouse", "Click-through"); play(page, player(position=1)); point(page, 200, 50); ok(page.evaluate("host.ignore"), "click-through")
    play(page, player("Unknown Tune", 0)); page.wait_for_timeout(1500); ok("No synced" in page.locator(".ly-small").nth(1).inner_text(), "missing lyrics are explained")
    page.wait_for_timeout(7200); ok(empty(page), "and then hidden")
    ok(not page.errors, f"no errors {page.errors}"); page.context.close()

    page = open_widget(browser, players=[player(position=2)], files={"lyrics-window.json": json.dumps({"left": 9000, "top": 9000, "right": 9800, "bottom": 9120})})
    ok(rect(page)["left"] < 1920 and rect(page)["top"] < 1080, "brings back a lost window"); page.context.close()
    browser.close()
print(f"{checks} checks passed")
