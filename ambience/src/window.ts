import { invoke, SeelenCommand, SeelenEvent, subscribe, type Widget } from "@seelen-ui/lib";
import { anchor, type Point, type Rect, rectAt, settle, type Size, swap } from "./geometry";
import type { Layer } from "./settings";

const DRAG_THRESHOLD = 5;
const MARGIN = 24;
const RELEASE = ["pointerup", "pointercancel", "lostpointercapture"] as const;

/** Places the widget, opens it towards the middle of the screen and lets it be dragged. */
export class AmbienceWindow {
  #screens: Rect[] = [];
  #small: Size = { w: 0, h: 0 };
  #big: Size = { w: 0, h: 0 };
  #expanded = false;
  /** Top left corner of the small widget. */
  #place: Point | null = null;
  #at = { right: true, bottom: true };
  #layer: Layer | null = null;
  #busy = false;
  locked = false;

  constructor(private readonly widget: Widget, private readonly moved: (place: Point) => void) {}

  async start(place: Point | null): Promise<void> {
    await this.#readScreens();
    this.#place = place;
    await subscribe(SeelenEvent.SystemMonitorsChanged, () => void this.#readScreens().then(() => this.#show()));
  }

  /** Sizes in CSS pixels. */
  async resize(small: Size, big: Size, zoom: number, expanded: boolean): Promise<void> {
    const pixels = ({ w, h }: Size): Size => ({ w: Math.round(w * zoom * devicePixelRatio), h: Math.round(h * zoom * devicePixelRatio) });
    [this.#small, this.#big] = [pixels(small), pixels(big)];
    this.#place ??= this.#home();
    this.#place = settle(this.#place, this.#small, this.#screens);
    if (!this.#expanded || !expanded) this.#at = anchor(this.#place, this.#small, this.#screens);
    this.#expanded = expanded;
    await this.#show();
  }

  async reset(): Promise<void> {
    this.#place = this.#home();
    this.#at = { right: true, bottom: true };
    await this.#show();
    this.moved(this.#place);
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

  /**
   * Makes an element the grip. Uses the host's mouse position, because Windows moves windows
   * without focus only once the button is released.
   */
  grip(element: HTMLElement): void {
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || this.locked || this.#busy || (event.target as Element).closest("button, input")) return;
      let active = true;
      const stop = () => (active = false);
      RELEASE.forEach((type) => element.addEventListener(type, stop, { once: true }));
      element.setPointerCapture(event.pointerId);
      this.#busy = true;
      const follow = async () => {
        const size = this.#expanded ? this.#big : this.#small;
        const start = this.#corner();
        const [startX, startY] = await invoke(SeelenCommand.GetMousePosition);
        let moving = false;
        while (active) {
          const [x, y] = await invoke(SeelenCommand.GetMousePosition);
          moving ||= Math.hypot(x - startX, y - startY) > DRAG_THRESHOLD;
          if (moving) {
            const next = settle({ x: start.x + x - startX, y: start.y + y - startY }, size, this.#screens, 14 * devicePixelRatio);
            this.#place = this.#expanded ? swap(next, this.#big, this.#small, this.#at) : next;
            await this.widget.setPosition(rectAt(next, size));
          }
          await new Promise(requestAnimationFrame);
        }
        if (moving) this.moved(this.#place!);
      };
      follow()
        .catch((error) => console.error("[Ambience] drag failed", error))
        .finally(() => {
          this.#busy = false;
          RELEASE.forEach((type) => element.removeEventListener(type, stop));
        });
    });
  }

  #corner(): Point {
    return this.#expanded ? settle(swap(this.#place!, this.#small, this.#big, this.#at), this.#big, this.#screens) : this.#place!;
  }

  async #show(): Promise<void> {
    if (!this.#place) return;
    this.#place = settle(this.#place, this.#small, this.#screens);
    await this.widget.setPosition(rectAt(this.#corner(), this.#expanded ? this.#big : this.#small));
  }

  /** Lower right, above the taskbar or dock. */
  #home(): Point {
    const s = this.#screens[0] ?? { left: 0, top: 0, right: 1920, bottom: 1080 };
    const edge = MARGIN * devicePixelRatio;
    return { x: Math.round(s.right - this.#small.w - edge), y: Math.round(s.bottom - this.#small.h - edge * 3.5) };
  }

  async #readScreens(): Promise<void> {
    const monitors = await invoke(SeelenCommand.SystemGetMonitors);
    this.#screens = monitors.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary)).map((m) => m.rect);
  }
}
