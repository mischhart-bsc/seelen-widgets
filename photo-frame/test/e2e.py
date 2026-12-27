"""Runs the built widget in Chrome against a simulated Seelen host and uses it like a person."""
import base64, io, json, pathlib, re, sys, urllib.parse
import yaml
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / "dist/bilderrahmen"
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
RESET = ROOT.parent / "testing/seelen-reset.css"
WIDGET_ID = "@misch/bilderrahmen"

class Loader(yaml.SafeLoader): pass
Loader.add_constructor("!include", lambda l, node: (DIST / node.value).read_text("utf8"))
DEF = yaml.load((DIST / "metadata.yml").read_text("utf8"), Loader)

def jpeg(color, size=(1600, 1200)):
    image = Image.new("RGB", size, color); d = ImageDraw.Draw(image)
    d.ellipse((size[0]*.35, size[1]*.25, size[0]*.65, size[1]*.6), fill="white")
    out = io.BytesIO(); image.save(out, "JPEG"); return out.getvalue()

def png_frame(solid=False):
    """A frame made of broken lines with hearts, transparent inside and outside, like many stock PNGs."""
    image = Image.new("RGBA", (980, 980), (255, 255, 255, 255) if solid else (0, 0, 0, 0)); d = ImageDraw.Draw(image)
    if not solid:
        for line in [(150, 210, 145, 130, 860, 130, 870, 380), (850, 700, 860, 850, 135, 855, 140, 470)]: d.line(line, fill="#5a3410", width=16)
        for x, y, r in [(150, 280, 30), (165, 390, 45), (865, 440, 28), (850, 560, 45), (850, 645, 32)]: d.ellipse((x-r, y-r, x+r, y+r), fill="#e02040")
    out = io.BytesIO(); image.save(out, "PNG"); return out.getvalue()

BASE = "C:\\Users\\you\\Pictures\\"
PHOTOS = {BASE + "Album\\IMG_20231225_1.jpg": jpeg("#3a7"), BASE + "Album\\IMG_20240712_2.jpg": jpeg("#a47", (1200, 1800)), BASE + "Album\\broken.jpg": None, BASE + "Holidays\\1.jpg": jpeg("#47a"), BASE + "Frames\\hearts.png": png_frame(), BASE + "Frames\\solid.png": png_frame(True)}

HOST = r"""
(() => {
  if (window === top) return;
  const label = btoa(LABEL).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'');
  const host = window.host = { calls: [], files: {}, mouse: [0,0], ignore: false, top: true, bottom: false, visible: false, denySettings: false,
    rect: {left: 100, top: 100, right: 900, bottom: 700}, settings: SETTINGS, listeners: {}, paths: PATHS };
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
    get_user_folder_content: () => host.paths, get_mouse_position: () => host.mouse,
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

class Widget:
    """The window is an iframe, so the host can move and scale it like Windows does."""
    def __init__(self, page): self.page, self.frame = page, page.frames[1]
    def __getattr__(self, name): return getattr(self.frame if name in ("evaluate", "locator") else self.page, name)

def open_widget(browser, config=None, paths=None, instance="00000000-0000-0000-0000-000000000000", files=None, dpr=1):
    page = browser.new_context(viewport={"width": 1100, "height": 1000}, device_scale_factor=dpr).new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: page.errors.append(m.text) if m.type == "error" and "Failed to load resource" not in m.text else None)
    def serve(route):
        path = urllib.parse.unquote(urllib.parse.urlparse(route.request.url).path[1:])
        body = PHOTOS.get(path)
        route.fulfill(status=200, body=body, content_type="image/jpeg", headers={"Access-Control-Allow-Origin": "*"}) if body else route.fulfill(status=403)
    page.route("http://asset.localhost/**", serve)
    page.route("http://tauri.localhost/", lambda r: r.fulfill(body=PAGE, content_type="text/html"))
    page.route("http://tauri.localhost/host", lambda r: r.fulfill(body='<!DOCTYPE html><body style="margin:0"><iframe src="/" style="border:0;width:800px;height:600px;display:block">', content_type="text/html"))
    settings = {"byWidget": {WIDGET_ID: {"enabled": True, **(config or {})}}, "monitorsV3": {}}
    script = HOST.replace("LABEL", json.dumps(f"{WIDGET_ID}?instanceId={instance}")).replace("SETTINGS", json.dumps(settings)).replace("PATHS", json.dumps(paths if paths is not None else list(PHOTOS))).replace("DEF", json.dumps(DEF))
    if files: script += f"window.host && Object.assign(host.files, {json.dumps(files)});"
    page.add_init_script(script)
    page.goto("http://tauri.localhost/host")
    page = Widget(page)
    page.frame.wait_for_function("host.status === 'Ready'", timeout=20000)
    page.wait_for_timeout(1300)
    return page

def rect(page): return page.evaluate("host.rect")
def side(page): r = rect(page); assert r["right"] - r["left"] == r["bottom"] - r["top"], r; return r["right"] - r["left"]
def point(page, x, y):
    """Pointer in window coordinates; the host knows the screen position."""
    page.evaluate("([x,y]) => { const d = devicePixelRatio; host.mouse = [Math.round(host.rect.left + x*d), Math.round(host.rect.top + y*d)]; host.emit('global-mouse-move', host.mouse); }", [x, y])
def drag(page, start, delta, steps=6):
    point(page, *start); page.wait_for_timeout(250); page.mouse.move(*start); page.mouse.down(); page.wait_for_timeout(60)
    ox, oy = page.evaluate("host.mouse")
    for i in range(1, steps + 1):
        page.evaluate("m => { host.mouse = m }", [ox + delta[0] * i / steps, oy + delta[1] * i / steps]); page.wait_for_timeout(50)
    page.mouse.up(); page.wait_for_timeout(700)
def pick(page, *labels):
    """Picks an entry from the right-click menu."""
    page.evaluate("document.getElementById('bilderrahmen').dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true}))"); page.wait_for_timeout(100)
    items = page.evaluate("host.menu.items")
    for label in labels[:-1]: items = next(i for i in items if i.get("label") == label)["items"]
    entry = next(i for i in items if i.get("label", "").startswith(labels[-1]))
    page.evaluate("e => host.emit(e.callbackEvent, {key: e.key, value: e.value})", entry); page.wait_for_timeout(1500)
    return items
def shot(page, name):
    if SHOTS: page.screenshot(path=str(SHOTS / f"{name}.png"))
def config(page): return page.evaluate(f"host.settings.byWidget['{WIDGET_ID}']")

checks = 0
def ok(value, text):
    global checks; checks += 1
    assert value, text; print("ok", text)

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome")
    page = open_widget(browser)
    ok(not page.evaluate("host.unknown"), f"knows all host commands {page.evaluate('host.unknown')}")
    ok(page.evaluate("host.visible && host.top && !host.bottom"), "visible and on top")
    ok(page.locator(".br-slide canvas").count() == 1 and page.locator(".br-message").is_hidden(), "shows a photo")
    shot(page, "start")
    size = side(page); cx = size / 2; before = rect(page)

    drag(page, (cx, cx), (-300, 150)); after = rect(page)
    ok((after["left"] - before["left"], after["top"] - before["top"]) == (-300, 150) and side(page) == size, "dragging moves, size stays")
    drag(page, (cx, cx), (3, 2))
    ok(rect(page) == after, "a jittery click does not move it")

    point(page, cx, cx); page.wait_for_timeout(300)
    ok(page.evaluate("document.querySelectorAll('.br-handle').length") == 4 and page.evaluate("getComputedStyle(document.querySelector('.br-se')).opacity") == "1", "handles appear on hover")
    shot(page, "ziehpunkte")
    box = page.locator(".br-se").bounding_box(); grip = (box["x"] + 9, box["y"] + 9)
    ok(page.evaluate("([x,y]) => document.elementFromPoint(x,y).className", grip) == "br-handle br-se", "handle is topmost")
    point(page, *grip); ok(not page.evaluate("host.ignore"), "handle in the empty corner can be grabbed")
    page.mouse.move(*grip); page.mouse.down(); page.wait_for_timeout(60); mx, my = page.evaluate("host.mouse")
    for i in range(1, 7): page.evaluate("m => { host.mouse = m }", [mx + 20 * i, my + 20 * i]); page.wait_for_timeout(50)
    page.mouse.up(); page.wait_for_timeout(700); r = rect(page)
    ok(side(page) == size + 120 and (r["left"], r["top"]) == (after["left"], after["top"]), "dragging a corner enlarges, opposite corner stays")
    width = page.evaluate("[document.querySelectorAll('.br-layer')[1].width, document.querySelectorAll('.br-layer')[1].getBoundingClientRect().width]")
    ok(abs(width[0] - width[1]) <= 1, "frame is redrawn sharply after resizing")
    page.mouse.move(cx, cx); page.mouse.wheel(0, 100); page.wait_for_timeout(500)
    ok(side(page) < size + 120, "mouse wheel shrinks")
    saved = json.loads(page.evaluate("host.files['rahmen-00000000-0000-0000-0000-000000000000.json']"))
    ok((saved["x"], saved["size"]) == (rect(page)["left"], side(page)), "position and size saved")
    ok("x" not in page.evaluate("Object.keys(localStorage)"), "does not use the shared localStorage")

    point(page, side(page) / 2, 12); page.wait_for_timeout(50); ok(page.evaluate("host.ignore"), "clicks beside the heart pass through")
    point(page, side(page) / 2, side(page) / 2); ok(not page.evaluate("host.ignore"), "but not on the frame")

    first = page.evaluate("document.querySelector('.br-slide canvas').width/document.querySelector('.br-slide canvas').height")
    page.mouse.dblclick(side(page) / 2, side(page) / 2); page.wait_for_timeout(1600)
    second = page.evaluate("document.querySelector('.br-slide canvas').width/document.querySelector('.br-slide canvas').height")
    ok(abs(first - second) > .1 and page.locator(".br-slide").count() == 1, "double-click changes the photo (broken one skipped)")

    pick(page, "Classic", "Baroque gold")
    ok(config(page)["frame"] == "barock", "menu changes the frame in the Seelen settings"); shot(page, "barock")
    pick(page, "Layer", "On the desktop"); ok(page.evaluate("!host.top && host.bottom"), "layer desktop")
    pick(page, "Layer", "Always on top"); ok(page.evaluate("host.top && !host.bottom"), "layer top")
    pick(page, "Album", "Holidays"); ok(config(page)["album"] == "Holidays", "album choice")
    pick(page, "Show photo in Explorer"); ok(page.evaluate("host.selected").endswith("Holidays\\1.jpg"), "Show photo in Explorer")
    pick(page, "Size", "Small"); ok(side(page) == 220, "size from the menu")
    pick(page, "Add another frame"); ok(len(config(page)["$instances"]) == 1, "another frame")
    pick(page, "Mouse", "Click-through"); point(page, 110, 110); page.wait_for_timeout(400)
    ok(page.evaluate("host.ignore") and float(page.evaluate("getComputedStyle(document.getElementById('bilderrahmen')).opacity")) < .2, "click-through: faded and not clickable")
    page.evaluate(f"host.settings.byWidget['{WIDGET_ID}'].mouse='locked'; host.emit('settings-changed', structuredClone(host.settings))"); page.wait_for_timeout(400)
    fixed = rect(page); drag(page, (110, 110), (200, 0)); ok(rect(page) == fixed, "locked: cannot be moved")
    page.evaluate(f"host.settings.byWidget['{WIDGET_ID}'].mouse='free'; host.emit('settings-changed', structuredClone(host.settings))"); page.wait_for_timeout(400)
    ok(all(i["label"].split(" (")[0] != "Frames" for i in pick(page, "Album", "All photos")), "frame images are not offered as photos")
    pick(page, "Size", "Large"); pick(page, "My frames", "hearts"); shot(page, "own")
    corner = page.evaluate("(() => { const r = document.querySelector('.br-photo').getBoundingClientRect(); return [r.left, r.top, r.width, r.height, innerWidth]; })()")
    ok(config(page)["frame"] == "own:hearts.png" and corner[2] > corner[4] * .6 and corner[0] > 10, "own PNG frame: photo sits inside the frame")
    page.evaluate("host.mouse=[0,0]; host.emit('global-mouse-move', [0,0])"); point(page, 4, corner[4] / 2); page.wait_for_timeout(50); ok(page.evaluate("host.ignore"), "outside of the own frame stays free")
    pick(page, "My frames", "solid"); ok("no transparent opening" in page.locator(".br-message").inner_text(), "PNG without an opening is explained")
    page.evaluate("host.denySettings = true"); pick(page, "Hearts", "Neon sign"); ok(page.locator(".br-message").is_visible(), "denied permission is explained")
    unexpected = [e for e in page.errors if "denied" not in e]; ok(not unexpected, f"no console errors {unexpected}")
    page.context.close()

    page = open_widget(browser, paths=[]); ok("No photos in “Pictures › Album” yet" in page.locator(".br-message").inner_text(), "empty album is explained"); shot(page, "leer")
    page.evaluate("paths => { host.paths = paths; host.emit('user::known-folder-changed', {ofFolder: 'Pictures', content: paths}) }", list(PHOTOS)); page.wait_for_timeout(1500)
    ok(page.locator(".br-message").is_hidden(), "new photos appear without a restart"); page.context.close()

    page = open_widget(browser, paths=[BASE + "Album\\broken.jpg"]); ok("none can be opened" in page.locator(".br-message").inner_text(), "unreadable photos are explained"); page.context.close()

    page = open_widget(browser, {"captionMode": "date", "frame": "sofortbild", "seconds": 3, "tilt": -6, "album": "Album", "order": "name"}, files={"rahmen-abc.json": "{broken"}, instance="abc", dpr=1.5)
    ok(re.search("December 2023|ago today", page.locator(".br-caption").inner_text()), "date as caption"); shot(page, "sofortbild")
    page.wait_for_timeout(4200); ok("July 2024" in page.locator(".br-caption").inner_text(), "changes after the configured time"); start = rect(page)
    drag(page, (side(page) / 3, side(page) / 3), (-150, 60)); ok(rect(page)["left"] - start["left"] == -150, "dragging is right at 150 % scaling")
    ok(not page.errors, f"no errors {page.errors}"); page.context.close()

    page = open_widget(browser, files={"rahmen-00000000-0000-0000-0000-000000000000.json": json.dumps({"x": 9000, "y": 9000, "size": 500})})
    r = rect(page); ok(r["left"] < 1920 and r["top"] < 1080, "brings back a lost window"); page.context.close()
    browser.close()
print(f"{checks} checks passed")
