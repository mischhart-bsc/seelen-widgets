import type { Config } from "./settings";

export interface Rows {
  previous: string;
  current: string;
  next: string;
}

const SMALL = 0.6;

/** Draws up to three rows and fits them into the window. */
export class View {
  readonly #box = document.createElement("div");
  readonly #rows = { previous: document.createElement("div"), current: document.createElement("div"), next: document.createElement("div") };
  readonly #base = document.createElement("span");
  readonly #fill = document.createElement("span");
  #shown: Rows | null = null;
  #lines: Config["lines"] = 2;
  #animation: Animation | null = null;

  constructor(private readonly root: HTMLElement) {
    this.#box.className = "ly-box";
    this.#rows.current.className = "ly-row ly-current";
    this.#rows.previous.className = this.#rows.next.className = "ly-row ly-small";
    this.#fill.className = "ly-fill";
    this.#fill.ariaHidden = "true";
    this.#rows.current.append(this.#base, this.#fill);
    this.#box.append(this.#rows.previous, this.#rows.current, this.#rows.next);
    root.append(this.#box);
    root.dataset.empty = "";
  }

  /** Area with text, for mouse handling. */
  area(): DOMRect | null {
    return this.root.dataset.empty === undefined ? this.#box.getBoundingClientRect() : null;
  }

  configure(config: Config): void {
    this.#lines = config.lines;
    const { style, dataset } = this.root;
    dataset.style = config.style;
    dataset.align = config.align;
    style.setProperty("--ly-opacity", String(config.opacity));
    for (const [name, value] of [["--ly-text", config.text], ["--ly-highlight", config.highlight], ["--ly-font", config.font && `"${config.font}"`]] as const) {
      if (value) style.setProperty(name, value);
      else style.removeProperty(name);
    }
    this.#rows.previous.hidden = config.lines < 3;
    this.#rows.next.hidden = config.lines < 2;
    this.fit();
  }

  /** Shows rows; `null` fades everything out. `sweep` colours the current row in over that time. */
  show(rows: Rows | null, sweep: { duration: number; elapsed: number; running: boolean } | null = null): void {
    if (!rows) {
      this.root.dataset.empty = "";
      this.#animation?.cancel();
      this.#shown = null;
      return;
    }
    const changed = rows.current !== this.#shown?.current || rows.previous !== this.#shown.previous || rows.next !== this.#shown.next;
    delete this.root.dataset.empty;
    this.#shown = rows;
    if (changed) {
      this.#rows.previous.textContent = rows.previous;
      this.#base.textContent = this.#fill.textContent = rows.current;
      this.#rows.next.textContent = rows.next;
      this.fit();
    }
    this.#animation?.cancel();
    this.#animation = null;
    this.#fill.hidden = !sweep;
    if (sweep) {
      this.#animation = this.#fill.animate(
        [{ clipPath: "inset(-.4em 100% -.4em -.2em)" }, { clipPath: "inset(-.4em -.2em -.4em -.2em)" }],
        { duration: Math.max(1, sweep.duration), fill: "forwards" },
      );
      // Two wrapped rows would be coloured side by side, so they are highlighted as a whole.
      const wrapped = this.#rows.current.classList.contains("ly-wrap");
      this.#animation.currentTime = wrapped ? sweep.duration : Math.min(sweep.elapsed, sweep.duration);
      if (!sweep.running) this.#animation.pause();
    }
  }

  /** Font size follows the window height; long rows shrink, very long ones wrap. */
  fit(): void {
    const size = innerHeight / (0.35 + 1.3 * (1 + SMALL * (this.#lines - 1)));
    this.root.style.setProperty("--ly-size", `${size}px`);
    const room = innerWidth - size * 1.1;
    for (const row of Object.values(this.#rows)) {
      row.classList.remove("ly-wrap");
      row.style.setProperty("--ly-shrink", "1");
      const wide = row.scrollWidth;
      if (row.hidden || wide <= room) continue;
      const shrink = room / wide;
      row.classList.toggle("ly-wrap", shrink < 0.55);
      row.style.setProperty("--ly-shrink", String(Math.max(0.3, shrink < 0.55 ? Math.min(0.5, shrink * 1.8) : shrink * 0.99)));
    }
  }
}
