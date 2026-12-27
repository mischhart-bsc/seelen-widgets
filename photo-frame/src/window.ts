import { invoke, SeelenCommand, SeelenEvent, subscribe, type Widget } from "@seelen-ui/lib";
import {
  clampSize, type Corner, keepVisible, type Rect, resizeCentered, resizeFrom, screenFor, snap, type Square, toRect,
} from "./geometry";
import type { Layer, MouseMode } from "./settings";
import type { Stage } from "./stage";

const CORNERS: readonly Corner[] = ["nw", "ne", "sw", "se"];
const HANDLE_REACH = 24;
const DRAG_THRESHOLD = 5;
const LINGER_MS = 800;

/**
 * Moves and scales the window and remembers both.
 *
 * Dragging follows `GetMousePosition` instead of the native title bar mechanics: Seelen
 * widgets do not take focus, and Windows only moves such windows once the button is released.
 * The host coordinates are also correct across monitors with
 * different scaling.
 */
export class FrameWindow {
  #square: Square = { x: 0, y: 0, size: 0 };
  #screens: Rect[] = [];
  #mouse: MouseMode = "free";
  #layer: Layer | null = null;
  #busy = false;
  #clickThrough = false;
  #linger: ReturnType<typeof setTimeout> | undefined;
  #saving: ReturnType<typeof setTimeout> | undefined;
  readonly #handles = new Map<Corner, HTMLElement>();
  readonly #file: string;

  constructor(
    private readonly widget: Widget,
    private readonly root: HTMLElement,
    private readonly stage: Stage,
  ) {
    // One file per frame (name kept from the first release). localStorage is shared by all widgets, so it cannot hold this.
    this.#file = `rahmen-${widget.decoded.instanceId ?? "standard"}.json`;
  }

  async start(): Promise<void> {
    await this.#readScreens();
    await subscribe(SeelenEvent.SystemMonitorsChanged, () => void this.#readScreens().then(() => this.#apply(keepVisible(this.#square, this.#screens))));
    await this.#restore();

    for (const corner of CORNERS) {
      const handle = document.createElement("div");
      handle.className = `br-handle br-${corner}`;
      handle.addEventListener("pointerdown", (event) => this.#resize(event, corner));
      this.#handles.set(corner, handle);
      this.root.append(handle);
    }
    this.root.addEventListener("pointerdown", (event) => this.#move(event));
    this.root.addEventListener("wheel", (event) => this.#wheel(event), { passive: false });

    await subscribe(SeelenEvent.GlobalMouseMove, ({ payload: [x, y] }) => this.#pointer(x, y));
  }

  /** Edge length in CSS pixels. */
  get cssSize(): number {
    return this.#square.size / devicePixelRatio;
  }

  setMouse(mode: MouseMode): void {
    this.#mouse = mode;
    this.root.dataset.mouse = mode;
    this.#setClickThrough(mode === "ghost");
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

  /** New edge length in CSS pixels, keeping the centre. */
  async setSize(css: number): Promise<void> {
    await this.#apply(resizeCentered(this.#square, (css * devicePixelRatio) / this.#square.size, this.#limit()));
  }

  /** Puts the handles on the corners of the visible frame. */
  placeHandles(): void {
    const { width, height } = this.stage.box;
    this.root.style.setProperty("--br-inset-x", `${Math.max(0, (this.cssSize - width) / 2)}px`);
    this.root.style.setProperty("--br-inset-y", `${Math.max(0, (this.cssSize - height) / 2)}px`);
  }

  // --- Position ---------------------------------------------------------------

  async #readScreens(): Promise<void> {
    const monitors = await invoke(SeelenCommand.SystemGetMonitors);
    this.#screens = monitors.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((m) => m.rect);
  }

  #limit(): number {
    const screen = screenFor(this.#square, this.#screens);
    return screen ? Math.min(screen.right - screen.left, screen.bottom - screen.top) : 4000;
  }

  async #restore(): Promise<void> {
    const saved = await invoke(SeelenCommand.ReadFile, { filename: this.#file })
      .then((content) => JSON.parse(content) as Partial<Square>)
      .catch(() => null); // The file does not exist on first start.
    if (saved && [saved.x, saved.y, saved.size].every(Number.isFinite)) {
      await this.#apply(keepVisible(saved as Square, this.#screens));
      return;
    }
    const screen = this.#screens[0] ?? { left: 0, top: 0, right: 1920, bottom: 1080 };
    const size = clampSize((screen.bottom - screen.top) * 0.36, 900);
    await this.#apply({ x: screen.right - size - 40, y: screen.top + 80, size });
  }

  async #apply(square: Square): Promise<void> {
    this.#square = square;
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => {
      invoke(SeelenCommand.WriteFile, { filename: this.#file, content: JSON.stringify(this.#square) })
        .catch((error) => console.error("[Photo Frame] position not saved", error));
    }, 400);
    await this.widget.setPosition(toRect(square));
  }

  // --- Mouse ------------------------------------------------------------------

  /** Follows the pointer until the button is released. */
  async #track(event: PointerEvent, update: (dx: number, dy: number) => Square | null): Promise<void> {
    const target = event.currentTarget as HTMLElement;
    let active = true;
    const stop = () => (active = false);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) target.addEventListener(type, stop, { once: true });
    target.setPointerCapture(event.pointerId);
    this.#busy = true;
    try {
      const [startX, startY] = await invoke(SeelenCommand.GetMousePosition);
      while (active) {
        const [x, y] = await invoke(SeelenCommand.GetMousePosition);
        const next = update(x - startX, y - startY);
        if (next && (next.x !== this.#square.x || next.y !== this.#square.y || next.size !== this.#square.size)) await this.#apply(next);
        await new Promise(requestAnimationFrame);
      }
    } finally {
      this.#busy = false;
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) target.removeEventListener(type, stop);
      delete this.root.dataset.moving;
    }
  }

  #move(event: PointerEvent): void {
    if (event.button !== 0 || this.#mouse !== "free" || this.#busy) return;
    const start = this.#square;
    let moving = false;
    void this.#track(event, (dx, dy) => {
      moving ||= Math.hypot(dx, dy) > DRAG_THRESHOLD; // anything shorter stays a click
      if (!moving) return null;
      this.root.dataset.moving = "";
      const moved = { ...start, x: start.x + dx, y: start.y + dy };
      const screen = screenFor(moved, this.#screens);
      const { width, height } = this.stage.box;
      const visible = { width: width * devicePixelRatio, height: height * devicePixelRatio };
      return screen ? snap(moved, visible, screen, 12 * devicePixelRatio) : moved;
    });
  }

  #resize(event: PointerEvent, corner: Corner): void {
    event.stopPropagation();
    if (event.button !== 0 || this.#mouse !== "free" || this.#busy) return;
    const start = this.#square;
    const limit = this.#limit();
    void this.#track(event, (dx, dy) => resizeFrom(start, corner, dx, dy, limit));
  }

  #wheel(event: WheelEvent): void {
    event.preventDefault();
    if (this.#mouse !== "free" || this.#busy) return;
    void this.#apply(resizeCentered(this.#square, event.deltaY < 0 ? 1.06 : 1 / 1.06, this.#limit()));
  }

  /**
   * Transparent corners must not swallow clicks. A window can only do that as a whole,
   * so it is toggled depending on whether the pointer is over the frame.
   */
  #pointer(screenX: number, screenY: number): void {
    if (this.#busy) return;
    const x = (screenX - this.#square.x) / devicePixelRatio;
    const y = (screenY - this.#square.y) / devicePixelRatio;
    const inside = x >= 0 && y >= 0 && x <= this.cssSize && y <= this.cssSize;
    const hovering = this.root.dataset.hover !== undefined;
    const onFrame = inside && (this.stage.hit(x, y) || (hovering && this.#nearHandle(x, y)));

    if (onFrame) {
      clearTimeout(this.#linger);
      this.#linger = undefined;
      if (!hovering) this.root.dataset.hover = "";
    } else if (hovering && this.#linger === undefined) {
      this.#linger = setTimeout(() => {
        this.#linger = undefined;
        delete this.root.dataset.hover;
      }, this.#mouse === "ghost" ? 0 : LINGER_MS);
    }
    this.#setClickThrough(this.#mouse === "ghost" || !onFrame);
  }

  #nearHandle(x: number, y: number): boolean {
    if (this.#mouse !== "free") return false;
    const { width, height } = this.stage.box;
    const [cx, cy] = [Math.abs(x - this.cssSize / 2), Math.abs(y - this.cssSize / 2)];
    return Math.hypot(cx - width / 2, cy - height / 2) < HANDLE_REACH * 1.5;
  }

  #setClickThrough(enabled: boolean): void {
    if (enabled === this.#clickThrough) return;
    this.#clickThrough = enabled;
    this.widget.window.setIgnoreCursorEvents(enabled).catch((error) => console.error("[Photo Frame] setIgnoreCursorEvents", error));
  }
}
