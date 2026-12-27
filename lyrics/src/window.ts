import { invoke, SeelenCommand, SeelenEvent, subscribe, type Widget } from "@seelen-ui/lib";
import { type Corner, keepVisible, move, type Rect, resize, same, scale, screenFor, snap, startRect } from "./geometry";
import type { Layer, MouseMode } from "./settings";

const FILE = "lyrics-window.json";
const CORNERS: readonly Corner[] = ["nw", "ne", "sw", "se"];
const DRAG_THRESHOLD = 5;
const LINGER_MS = 700;
const RELEASE = ["pointerup", "pointercancel", "lostpointercapture"] as const;

/** Moves and scales the window, remembers both, and lets clicks through beside the text. */
export class LyricsWindow {
  #rect: Rect = { left: 0, top: 0, right: 0, bottom: 0 };
  #screens: Rect[] = [];
  #mouse: MouseMode = "free";
  #layer: Layer | null = null;
  #busy = false;
  #clickThrough = false;
  #linger: ReturnType<typeof setTimeout> | undefined;
  #saving: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly widget: Widget,
    private readonly root: HTMLElement,
    /** Area that reacts to the mouse, or null while nothing is shown. */
    private readonly target: () => DOMRect | null,
  ) {}

  async start(): Promise<void> {
    await this.#readScreens();
    await subscribe(SeelenEvent.SystemMonitorsChanged, () => void this.#readScreens().then(() => this.#apply(keepVisible(this.#rect, this.#screens))));
    const saved = await invoke(SeelenCommand.ReadFile, { filename: FILE }).then((text) => JSON.parse(text) as Rect).catch(() => null);
    const usable = saved && [saved.left, saved.top, saved.right, saved.bottom].every(Number.isFinite);
    await this.#apply(usable ? keepVisible(saved, this.#screens) : this.#home());

    for (const corner of CORNERS) {
      const handle = document.createElement("div");
      handle.className = `ly-handle ly-${corner}`;
      handle.addEventListener("pointerdown", (event) => {
        event.stopPropagation();
        const start = this.#rect;
        this.#track(event, (dx, dy) => resize(start, corner, dx, dy, screenFor(start, this.#screens)));
      });
      this.root.append(handle);
    }
    this.root.addEventListener("pointerdown", (event) => {
      const start = this.#rect;
      let moving = false;
      this.#track(event, (dx, dy) => {
        moving ||= Math.hypot(dx, dy) > DRAG_THRESHOLD; // anything shorter stays a click
        if (!moving) return start;
        this.root.dataset.moving = "";
        const moved = move(start, dx, dy);
        return snap(moved, screenFor(moved, this.#screens), 12 * devicePixelRatio);
      });
    });
    this.root.addEventListener("wheel", (event) => {
      event.preventDefault();
      if (this.#mouse !== "free" || this.#busy) return;
      void this.#apply(scale(this.#rect, event.deltaY < 0 ? 1.06 : 1 / 1.06, screenFor(this.#rect, this.#screens)));
    }, { passive: false });
    await subscribe(SeelenEvent.GlobalMouseMove, ({ payload: [x, y] }) => this.#pointer(x, y));
  }

  setMouse(mode: MouseMode): void {
    this.#mouse = mode;
    this.root.dataset.mouse = mode;
    if (mode === "ghost") this.#setClickThrough(true);
  }

  async setLayer(layer: Layer): Promise<void> {
    if (layer === this.#layer) return;
    this.#layer = layer;
    const { window } = this.widget;
    // Release first, then set: otherwise Windows drops the second request.
    if (layer === "top") {
      await window.setAlwaysOnBottom(false);
      await window.setAlwaysOnTop(true);
    } else {
      await window.setAlwaysOnTop(false);
      await window.setAlwaysOnBottom(true);
    }
  }

  reset(): Promise<void> {
    return this.#apply(this.#home());
  }

  #home(): Rect {
    return startRect(this.#screens[0] ?? { left: 0, top: 0, right: 1920, bottom: 1080 });
  }

  async #readScreens(): Promise<void> {
    const monitors = await invoke(SeelenCommand.SystemGetMonitors);
    this.#screens = monitors.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((m) => m.rect);
  }

  async #apply(rect: Rect): Promise<void> {
    this.#rect = rect;
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => {
      invoke(SeelenCommand.WriteFile, { filename: FILE, content: JSON.stringify(this.#rect) }).catch((error) => console.error("[Lyrics] position not saved", error));
    }, 400);
    await this.widget.setPosition(rect);
  }

  /**
   * Follows the pointer until the button is released. Uses the host's mouse position, because
   * Windows moves windows without focus only once the button is released.
   */
  #track(event: PointerEvent, update: (dx: number, dy: number) => Rect): void {
    if (event.button !== 0 || this.#mouse !== "free" || this.#busy) return;
    const target = event.currentTarget as HTMLElement;
    let active = true;
    const stop = () => (active = false);
    RELEASE.forEach((type) => target.addEventListener(type, stop, { once: true }));
    target.setPointerCapture(event.pointerId);
    this.#busy = true;
    const follow = async () => {
      const [startX, startY] = await invoke(SeelenCommand.GetMousePosition);
      while (active) {
        const [x, y] = await invoke(SeelenCommand.GetMousePosition);
        const next = update(x - startX, y - startY);
        if (!same(next, this.#rect)) await this.#apply(next);
        await new Promise(requestAnimationFrame);
      }
    };
    follow()
      .catch((error) => console.error("[Lyrics] drag failed", error))
      .finally(() => {
        this.#busy = false;
        RELEASE.forEach((type) => target.removeEventListener(type, stop));
        delete this.root.dataset.moving;
      });
  }

  #pointer(screenX: number, screenY: number): void {
    if (this.#busy) return;
    const x = (screenX - this.#rect.left) / devicePixelRatio;
    const y = (screenY - this.#rect.top) / devicePixelRatio;
    const inside = x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
    const hovering = this.root.dataset.hover !== undefined;
    const box = this.target();
    // Once hovered, the whole window counts, so that the corner handles can be reached.
    const over = inside && box !== null && (hovering || (x >= box.left - 8 && x <= box.right + 8 && y >= box.top - 4 && y <= box.bottom + 4));
    if (over) {
      clearTimeout(this.#linger);
      this.#linger = undefined;
      if (!hovering) this.root.dataset.hover = "";
    } else if (hovering && this.#linger === undefined) {
      this.#linger = setTimeout(() => {
        this.#linger = undefined;
        delete this.root.dataset.hover;
      }, this.#mouse === "ghost" ? 0 : LINGER_MS);
    }
    this.#setClickThrough(this.#mouse === "ghost" || !over);
  }

  #setClickThrough(enabled: boolean): void {
    if (enabled === this.#clickThrough) return;
    this.#clickThrough = enabled;
    this.widget.window.setIgnoreCursorEvents(enabled).catch((error) => console.error("[Lyrics] click-through", error));
  }
}
