import { active, type Group, GROUPS, nameMix, sameLevels, type Scene, SCENES, type Sound, SOUNDS } from "./catalog";
import { cssColor, mixPalette, Sky, weights } from "./sky";
import type { Config } from "./settings";
import type { State } from "./state";

export const SMALL = { w: 288, h: 76 };
export const BIG = { w: 348, h: 580 };

type Tab = "scenes" | "mixer" | "more";
const TABS: [Tab, string][] = [["scenes", "Scenes"], ["mixer", "Mixer"], ["more", "More"]];

const CREDITS = [
  "Soft rain and part of the downpour by alex36917, distant storm by digifishmusic, waves by Luftrum: Creative Commons Attribution. Train by SDLx: CC BY 3.0. All were cut and adjusted.",
  "The others are CC0 or public domain: jmbphilmes, 16FThumaF, hifijohn, INNORECORDS, jorge0000, felix.blume, gluckose, hargissssound, askeseverin, Kinoton, kvgarlic, C_Rogers, Falcet, o_ciz, ezwa and Lisa Redfern.",
  "Links and licences: github.com/mischhart-bsc/seelen-widgets, file ambience/SOUND-CREDITS.txt",
];

const ICONS = {
  play: "M8 5.5v13l11-6.5z", pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z",
  open: "M5 9l7 7 7-7-1.6-1.6L12 12.8 6.6 7.4z", close: "M5 15l7-7 7 7-1.6 1.6L12 11.2l-5.4 5.4z",
  remove: "M6.4 5L12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4L12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z",
  volume: "M4 9v6h4l5 4.5v-15L8 9zM16 8.2v7.6a4.6 4.6 0 0 0 0-7.6z",
};

type Props = { class?: string; text?: string; title?: string; click?: () => void };
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (props.class) element.className = props.class;
  if (props.text !== undefined) element.textContent = props.text;
  if (props.title) { element.title = props.title; element.setAttribute("aria-label", props.title); }
  if (props.click) element.addEventListener("click", props.click);
  element.append(...children);
  return element;
}
function icon(name: keyof typeof ICONS): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}
function slider(label: string, input: (value: number) => void): HTMLInputElement {
  const element = document.createElement("input");
  Object.assign(element, { type: "range", min: "0", max: "100", step: "1" });
  element.setAttribute("aria-label", label);
  element.addEventListener("input", () => {
    element.style.setProperty("--v", `${element.value}%`);
    input(Number(element.value) / 100);
  });
  return element;
}
function put(element: HTMLInputElement, value: number): void {
  const text = String(Math.round(value * 100));
  if (element.value !== text) element.value = text;
  element.style.setProperty("--v", `${text}%`);
}

/** What the user can do; the widget decides what follows from it. */
export interface Actions {
  toggle(): void;
  expand(expanded: boolean): void;
  scene(scene: Scene): void;
  surprise(): void;
  save(): void;
  forget(name: string): void;
  level(id: string, value: number): void;
  volume(value: number): void;
  change(part: Partial<State>): void;
  timer(minutes: number): void;
  addFiles(files: readonly File[]): void;
  removeOwn(id: string): void;
}

export class Ui {
  readonly sky = new Sky();
  readonly grip: HTMLElement;
  readonly #play: HTMLButtonElement;
  readonly #title = h("strong");
  readonly #detail = h("span");
  readonly #arrow: HTMLButtonElement;
  readonly #body = h("div", { class: "am-body" });
  readonly #volume: HTMLInputElement;
  readonly #timer: HTMLButtonElement;
  readonly #tabs = new Map<Tab, HTMLButtonElement>();
  #rows = new Map<string, { row: HTMLElement; range: HTMLInputElement }>();
  #tab: Tab = "scenes";
  #drawn = "";
  #state!: State;
  #own: readonly Sound[] = [];
  #blocked = false;
  #note: string | null = null;
  #noteTimer: ReturnType<typeof setTimeout> | undefined;
  #minutes = 0;
  #waiting = false;

  constructor(private readonly root: HTMLElement, private readonly actions: Actions) {
    this.#play = h("button", { class: "am-play", click: () => actions.toggle() });
    this.#arrow = h("button", { class: "am-arrow", click: () => actions.expand(!this.#state.expanded) });
    this.grip = h("header", {}, this.sky.canvas, this.#play, h("div", { class: "am-name" }, this.#title, this.#detail), this.#arrow);
    const nav = h("nav");
    for (const [tab, label] of TABS) {
      const button = h("button", { text: label, click: () => { this.#tab = tab; this.#draw(); this.#body.scrollTop = 0; } });
      this.#tabs.set(tab, button);
      nav.append(button);
    }
    this.#volume = slider("Volume", (value) => actions.volume(value));
    this.#timer = h("button", { class: "am-timer", click: () => { this.#tab = "more"; this.#draw(); this.#body.scrollTop = 0; } });
    root.append(this.grip, nav, this.#body, h("footer", {}, icon("volume"), this.#volume, this.#timer));
    root.addEventListener("wheel", (event) => {
      if (this.#state.expanded && !(event.target as Element).closest("header, footer")) return;
      event.preventDefault();
      actions.volume(Math.min(1, Math.max(0, this.#state.volume - Math.sign(event.deltaY) * 0.04)));
      this.say(`Volume ${Math.round(this.#state.volume * 100)}%`, 900);
    }, { passive: false });
  }

  configure(config: Config): void {
    this.root.dataset.theme = config.theme;
    this.root.style.setProperty("--zoom", String(config.size));
    this.root.style.setProperty("--idle", String(config.idleOpacity));
  }

  setOwn(sounds: readonly Sound[]): void {
    this.#own = sounds;
    this.#drawn = "";
  }

  /** `minutes` until the timer stops the sound, 0 without a timer; `waiting` for another player. */
  update(state: State, minutes: number, waiting: boolean, animate: boolean): void {
    [this.#state, this.#minutes, this.#waiting] = [state, minutes, waiting];
    this.root.dataset.view = state.expanded ? "big" : "small";
    this.root.toggleAttribute("data-playing", state.playing);
    this.root.toggleAttribute("data-blocked", this.#blocked);
    const sounds = new Map([...SOUNDS, ...this.#own].map((s) => [s.id, s]));
    const palette = mixPalette(weights(state.levels, sounds));
    this.root.style.setProperty("--panel", cssColor(palette.panel));
    this.root.style.setProperty("--accent", cssColor(palette.accent));
    this.sky.set(state.levels, palette);
    this.sky.run(animate && state.playing && !this.#blocked);

    this.#play.replaceChildren(icon(state.playing && !this.#blocked ? "pause" : "play"));
    this.#play.setAttribute("aria-label", state.playing && !this.#blocked ? "Pause" : "Play");
    this.#arrow.replaceChildren(icon(state.expanded ? "close" : "open"));
    this.#arrow.setAttribute("aria-label", state.expanded ? "Make small" : "Open");
    this.#title.textContent = state.title ?? nameMix(state.levels, [...sounds.values()]);
    this.#detail.textContent = this.#note ?? this.#describe(sounds);
    put(this.#volume, state.volume);
    this.#timer.textContent = minutes ? `${minutes} min left` : "Timer";
    this.#timer.toggleAttribute("data-on", minutes > 0);
    if (state.expanded) this.#draw();
  }

  setBlocked(blocked: boolean): void { this.#blocked = blocked; }

  say(text: string, ms = 5000): void {
    this.#note = text;
    this.#detail.textContent = text;
    clearTimeout(this.#noteTimer);
    this.#noteTimer = setTimeout(() => {
      this.#note = null;
      this.#detail.textContent = this.#describe(new Map([...SOUNDS, ...this.#own].map((s) => [s.id, s])));
    }, ms);
  }

  #describe(sounds: ReadonlyMap<string, Sound>): string {
    if (this.#blocked) return "Click to start the sound";
    if (this.#state.playing && this.#waiting) return "Waits until your music stops";
    const names = active(this.#state.levels).map((id) => sounds.get(id)?.name).filter(Boolean);
    if (!names.length) return "Choose a scene or a sound";
    return names.join(", ");
  }

  #draw(): void {
    for (const [tab, button] of this.#tabs) button.toggleAttribute("data-on", tab === this.#tab);
    const { levels, last, volume, place, playing, title, ...rest } = this.#state;
    // The mixer only moves its sliders; rebuilding it would interrupt a drag.
    const key = JSON.stringify(this.#tab === "mixer" ? ["mixer", this.#own.length] : this.#tab === "scenes" ? ["scenes", levels, title, rest.mixes] : ["more", rest, this.#minutes > 0]);
    if (key !== this.#drawn) {
      this.#drawn = key;
      const top = this.#body.scrollTop;
      this.#rows.clear();
      this.#body.replaceChildren(...(this.#tab === "scenes" ? this.#scenes() : this.#tab === "mixer" ? this.#mixer() : this.#more()));
      this.#body.scrollTop = top;
    }
    for (const [id, { row, range }] of this.#rows) {
      const level = levels[id] ?? 0;
      row.toggleAttribute("data-on", level > 0);
      put(range, level);
    }
  }

  #scenes(): Node[] {
    const { mixes, levels, title } = this.#state;
    const known = [...mixes, ...SCENES].some((s) => sameLevels(s.levels, levels));
    const tile = (scene: Scene, own: boolean) => {
      const on = sameLevels(scene.levels, levels) && (title === null || title === scene.name);
      const palette = mixPalette(weights(scene.levels, new Map([...SOUNDS, ...this.#own].map((s) => [s.id, s]))));
      const button = h("button", { class: "am-scene", text: scene.name, click: () => this.actions.scene(scene) });
      button.toggleAttribute("data-on", on);
      button.style.background = `linear-gradient(${cssColor(palette.top)}, ${cssColor(palette.bottom)})`;
      return own ? h("div", { class: "am-own" }, button, h("button", { class: "am-remove", title: `Delete ${scene.name}`, click: () => this.actions.forget(scene.name) }, icon("remove"))) : button;
    };
    const save = h("button", { class: "am-wide", text: "Save this mix", click: () => this.actions.save() });
    save.disabled = known || !active(levels).length;
    return [
      h("div", { class: "am-pair" }, h("button", { class: "am-wide", text: "Surprise me", click: () => this.actions.surprise() }), save),
      ...(mixes.length ? [h("h2", { text: "Your mixes" }), h("div", { class: "am-grid" }, ...mixes.map((m) => tile(m, true))), h("h2", { text: "Ready-made" })] : []),
      h("div", { class: "am-grid" }, ...SCENES.map((s) => tile(s, false))),
    ];
  }

  #mixer(): Node[] {
    const nodes: Node[] = [];
    const groups = [...Object.keys(GROUPS)] as Group[];
    for (const group of groups) {
      nodes.push(h("h2", { text: GROUPS[group] }));
      for (const sound of [...SOUNDS, ...this.#own].filter((s) => s.group === group)) {
        const range = slider(sound.name, (value) => this.actions.level(sound.id, value));
        const name = h("button", { class: "am-toggle", text: sound.name, click: () => {
          const on = (this.#state.levels[sound.id] ?? 0) > 0;
          this.actions.level(sound.id, on ? 0 : (this.#state.last[sound.id] ?? 0.5));
        } });
        const row = h("div", { class: "am-row" }, name, range);
        if (group === "own") row.append(h("button", { class: "am-remove", title: `Delete ${sound.name}`, click: () => this.actions.removeOwn(sound.id) }, icon("remove")));
        this.#rows.set(sound.id, { row, range });
        nodes.push(row);
      }
      if (group === "own") nodes.push(this.#adder());
    }
    return nodes;
  }

  #adder(): Node {
    const input = h("input");
    Object.assign(input, { type: "file", accept: "audio/*,.mp3,.wav,.ogg,.opus,.m4a,.flac", multiple: true, hidden: true });
    input.addEventListener("change", () => {
      this.actions.addFiles([...(input.files ?? [])]);
      input.value = "";
    });
    return h("div", {}, input, h("button", { class: "am-wide", text: "Add sound files", click: () => input.click() }), h("p", { text: "MP3, WAV, OGG, M4A or FLAC. Up to 4 minutes of each file are repeated without a gap." }));
  }

  #more(): Node[] {
    const s = this.#state;
    const { change, timer } = this.actions;
    const choice = <T>(label: string, hint: string, current: T, options: readonly (readonly [string, T])[], choose: (value: T) => void) => {
      const group = h("div", { class: "am-choice" });
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", label);
      for (const [text, value] of options) {
        const button = h("button", { text, click: () => choose(value) });
        button.toggleAttribute("data-on", value === current);
        group.append(button);
      }
      return h("section", {}, h("h2", { text: label }), group, ...(hint ? [h("p", { text: hint })] : []));
    };
    return [
      choice("Sleep timer, minutes", "Fades out during the last minute.", this.#minutes ? -1 : 0, [["Off", 0], ["15", 15], ["30", 30], ["45", 45], ["60", 60], ["90", 90]], timer),
      choice<State["space"]>("Where you are", "Rain, wind and water get duller the further inside you are. The fire stays with you.", s.space, [["Outside", "outside"], ["At the window", "window"], ["Deep inside", "inside"]], (space) => change({ space })),
      choice<State["thunder"]>("Thunder", "", s.thunder, [["Rare", "rare"], ["Normal", "normal"], ["Often", "often"]], (thunder) => change({ thunder })),
      choice("Movement", "How much each sound swells, fades and wanders by itself.", s.variation, [["Steady", 0], ["Gentle", 0.25], ["Natural", 0.5], ["Lively", 1]], (variation) => change({ variation })),
      choice<State["others"]>("When other music plays", "", s.others, [["Play on", "keep"], ["Quieter", "quieter"], ["Pause", "pause"]], (others) => change({ others })),
      choice("New scene every", "", s.wander, [["Never", 0], ["15 min", 15], ["30 min", 30], ["60 min", 60]], (wander) => change({ wander })),
      h("section", { class: "am-credits" }, h("h2", { text: "Recordings" }), ...CREDITS.map((text) => h("p", { text }))),
    ];
  }
}
