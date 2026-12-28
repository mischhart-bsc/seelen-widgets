import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe, Widget } from "@seelen-ui/lib";
import type { ContextMenuCallbackPayload } from "@seelen-ui/lib/types";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { type Levels, nameMix, type Scene, SCENES, type Sound, SOUNDS, surprise } from "./catalog";
import { Engine } from "./engine";
import { type MenuAction, MENU_EVENT, openMenu } from "./menu";
import { OwnSounds } from "./own";
import { type Config, parseConfig } from "./settings";
import { parseState, type State, uniqueName } from "./state";
import { BIG, SMALL, Ui } from "./ui";
import { AmbienceWindow } from "./window";

const FILE = "ambience.json";
const QUIETER = 0.35;
const FADE_OUT_MS = 60_000;

interface Player { playing: boolean; umid: string; owner?: { name?: string } }

/** The tag never changes, so an installed widget keeps finding the recordings it was made for. */
const REPOSITORY = "mischhart-bsc/seelen-widgets";
const TAG = "ambience-v1.0.0";
const SOURCES = [`https://raw.githubusercontent.com/${REPOSITORY}/${TAG}/ambience/sounds/`, `https://cdn.jsdelivr.net/gh/${REPOSITORY}@${TAG}/ambience/sounds/`];

/** Recording next to the widget's code, or null for the single file from the marketplace. */
function localRecording(id: string): string | null {
  const path = String((window as unknown as { __SLU_WIDGET: { metadata: { path: string } } }).__SLU_WIDGET.metadata.path).replace(/^\\\\\?\\/, "").replace(/[\\/]metadata\.ya?ml$/i, "");
  if (/\.(slu|ya?ml)$/i.test(path)) return null;
  const slash = path.includes("\\") ? "\\" : "/";
  return convertFileSrc([path, "sounds", `${id}.ogg`].join(slash));
}

async function read(url: string): Promise<ArrayBuffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
}

async function download(id: string): Promise<ArrayBuffer> {
  let problem: unknown;
  for (const source of SOURCES) {
    try {
      return await read(`${source}${id}.ogg`);
    } catch (error) {
      problem = error;
    }
  }
  throw problem;
}

class Ambience {
  #config: Config;
  #deadline: number | null = null;
  #sceneSince = Date.now();
  #otherMusic = false;
  #own: Sound[] = [];
  #saving: ReturnType<typeof setTimeout> | undefined;
  readonly #widget = Widget.self;
  readonly #store = new OwnSounds();
  readonly #engine: Engine;
  readonly #ui: Ui;
  readonly #window: AmbienceWindow;

  constructor(private readonly root: HTMLElement, settings: Settings, private state: State) {
    this.#config = parseConfig(settings.getCurrentWidgetConfig());
    this.#engine = new Engine((id) => this.#recording(id), {
      blocked: (blocked) => { this.#ui.setBlocked(blocked); this.#render(); },
      failed: (sound, error) => {
        console.warn("[Ambience] sound not available", sound.id, error);
        this.#ui.say(localRecording("") ? `“${sound.name}” could not be loaded` : `“${sound.name}” needs internet the first time`);
      },
      flash: (strength) => this.#ui.sky.flash(strength),
      tick: () => this.#tick(),
    });
    this.#window = new AmbienceWindow(this.#widget, (place) => { this.state.place = place; this.#save(); });
    this.#ui = new Ui(root, {
      toggle: () => this.#toggle(),
      expand: (expanded) => { this.#set({ expanded }); void this.#resize(); },
      scene: (scene) => this.#scene(scene),
      surprise: () => this.#scene({ name: "", levels: surprise() }),
      save: () => this.#saveMix(),
      forget: (name) => this.#set({ mixes: this.state.mixes.filter((m) => m.name !== name) }),
      level: (id, value) => this.#level(id, value),
      volume: (volume) => this.#set({ volume }),
      change: (part) => { if (part.wander !== undefined) this.#sceneSince = Date.now(); this.#set(part); },
      timer: (minutes) => this.#timer(minutes),
      addFiles: (files) => void this.#addFiles(files),
      removeOwn: (id) => void this.#removeOwn(id),
    });
  }

  async start(): Promise<void> {
    await this.#loadOwn().catch((error) => console.warn("[Ambience] own sounds not available", error));
    if (!this.#config.resume) this.state.playing = false;
    await this.#window.start(this.state.place);
    await this.#applyConfig();
    this.#window.grip(this.#ui.grip);
    for (const type of ["pointerdown", "click"]) window.addEventListener(type, () => this.#engine.unlock(), true);
    this.root.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const { playing, title, mixes } = this.state;
      void openMenu(this.#config, { playing, title: title ?? "", mixes, timer: this.#deadline !== null });
    });
    await this.#widget.webview.listen<ContextMenuCallbackPayload>(MENU_EVENT, ({ payload }) => {
      this.#handle(payload.value as unknown as MenuAction).catch((error) => {
        console.warn("[Ambience] action refused", error);
        this.#ui.say("Seelen did not allow this change");
      });
    });
    await Settings.onChange((settings) => {
      const next = parseConfig(settings.getCurrentWidgetConfig());
      if (JSON.stringify(next) === JSON.stringify(this.#config)) return;
      this.#config = next;
      void this.#applyConfig();
    });
    const follow = (players: readonly Player[]) => {
      const playing = players.some((p) => p.playing && !/seelen|webview/i.test(`${p.umid} ${p.owner?.name}`));
      if (playing === this.#otherMusic) return;
      this.#otherMusic = playing;
      this.#applyMaster(1);
      this.#render();
    };
    await subscribe(SeelenEvent.MediaSessions, ({ payload }) => follow(payload as unknown as Player[]));
    follow((await invoke(SeelenCommand.GetMediaSessions)) as unknown as Player[]);
    this.#push();
    if (this.state.playing) await this.#engine.play();
  }

  async #applyConfig(): Promise<void> {
    this.#ui.configure(this.#config);
    this.#window.locked = this.#config.locked;
    this.root.toggleAttribute("data-locked", this.#config.locked);
    this.#render();
    await this.#window.setLayer(this.#config.layer);
    await this.#resize();
  }

  #resize(): Promise<void> {
    return this.#window.resize(SMALL, BIG, this.#config.size, this.state.expanded);
  }

  // --- State --------------------------------------------------------------------

  #set(part: Partial<State>): void {
    this.state = { ...this.state, ...part };
    this.#push();
    this.#save();
  }

  /** Hands the state to sound and picture. */
  #push(): void {
    const { levels, space, variation, thunder } = this.state;
    this.#engine.setLevels(levels);
    this.#engine.setCharacter(space, variation, thunder);
    this.#applyMaster();
    this.#render();
  }

  #save(): void {
    clearTimeout(this.#saving);
    this.#saving = setTimeout(() => {
      invoke(SeelenCommand.WriteFile, { filename: FILE, content: JSON.stringify(this.state) }).catch((error) => console.error("[Ambience] not saved", error));
    }, 500);
  }

  #render(): void {
    const minutes = this.#deadline === null ? 0 : Math.max(1, Math.ceil((this.#deadline - Date.now()) / 60_000));
    this.#ui.update(this.state, minutes, this.#otherMusic && this.state.others === "pause", this.#config.animate);
  }

  #applyMaster(seconds?: number): void {
    const duck = !this.#otherMusic || this.state.others === "keep" ? 1 : this.state.others === "quieter" ? QUIETER : 0;
    const fade = this.#deadline === null ? 1 : Math.min(1, Math.max(0, (this.#deadline - Date.now()) / FADE_OUT_MS));
    this.#engine.setMaster(this.state.volume, duck, fade, seconds);
  }

  // --- Actions --------------------------------------------------------------------

  #toggle(playing = !this.state.playing): void {
    if (playing && !Object.keys(this.state.levels).length) return this.#scene(SCENES[0]!);
    this.#set({ playing });
    if (playing) {
      this.#sceneSince = Date.now();
      void this.#engine.play();
    } else {
      this.#deadline = null;
      this.#engine.pause();
      this.#render();
    }
  }

  #scene(scene: Scene): void {
    this.#sceneSince = Date.now();
    this.#set({ levels: { ...scene.levels }, title: scene.name || null });
    if (!this.state.playing) this.#toggle(true);
  }

  #level(id: string, value: number): void {
    const levels: Levels = { ...this.state.levels };
    const last: Levels = { ...this.state.last };
    if (value > 0) last[id] = levels[id] = value;
    else delete levels[id];
    this.#set({ levels, last, title: null });
    if (value > 0 && !this.state.playing) this.#toggle(true);
  }

  #saveMix(): void {
    const { levels, mixes } = this.state;
    const name = uniqueName(nameMix(levels, [...SOUNDS, ...this.#own]), [...mixes, ...SCENES].map((m) => m.name));
    this.#set({ mixes: [{ name, levels: { ...levels } }, ...mixes], title: name });
  }

  #timer(minutes: number): void {
    this.#deadline = minutes ? Date.now() + minutes * 60_000 : null;
    if (minutes && !this.state.playing) this.#toggle(true);
    this.#applyMaster();
    this.#render();
  }

  #tick(): void {
    if (this.#deadline !== null) {
      if (Date.now() >= this.#deadline) return this.#toggle(false);
      this.#applyMaster();
      this.#render();
    }
    const { wander, title, mixes } = this.state;
    if (wander && Date.now() - this.#sceneSince > wander * 60_000) {
      const others = [...mixes, ...SCENES].filter((s) => s.name !== title);
      this.#scene(others[Math.floor(Math.random() * others.length)]!);
    }
  }

  async #handle(action: MenuAction): Promise<void> {
    if ("set" in action) {
      const settings = await Settings.getAsync();
      const byWidget = settings.inner.byWidget as unknown as Record<string, Record<string, unknown>>;
      Object.assign((byWidget[this.#widget.id as string] ??= { enabled: true }), action.set);
      return settings.save();
    }
    if ("timer" in action) return this.#timer(action.timer);
    if ("scene" in action) {
      const scene = [...this.state.mixes, ...SCENES].find((s) => s.name === action.scene);
      return scene && this.#scene(scene);
    }
    if (action.run === "toggle") return this.#toggle();
    if (action.run === "surprise") return this.#scene({ name: "", levels: surprise() });
    return this.#window.reset();
  }

  // --- Recordings ------------------------------------------------------------------

  async #recording(id: string): Promise<ArrayBuffer> {
    if (id.startsWith("own-")) return this.#store.bytes(id);
    const local = localRecording(id);
    if (local) return read(local);
    return this.#store.downloaded(id, () => {
      if (!id.startsWith("thunder")) this.#ui.say("Downloading the sounds", 2500); // thunder loads ahead, unnoticed
      return download(id);
    });
  }

  async #loadOwn(): Promise<void> {
    this.#own = await this.#store.list();
    this.#engine.setOwn(this.#own);
    this.#ui.setOwn(this.#own);
  }

  async #addFiles(files: readonly File[]): Promise<void> {
    for (const file of files) {
      this.#ui.say(`Adding ${file.name}`);
      try {
        const id = await this.#store.add(file, (bytes) => this.#engine.decode(bytes));
        await this.#loadOwn();
        this.#level(id, 0.6);
        this.#ui.say(`${file.name} added`, 2500);
      } catch (error) {
        console.warn("[Ambience] file not added", error);
        this.#ui.say(error instanceof Error && error.message.startsWith("larger") ? `${file.name} is larger than 45 MB` : `${file.name} is not a sound file this widget can play`);
      }
    }
  }

  async #removeOwn(id: string): Promise<void> {
    await this.#store.remove(id);
    const without = ({ [id]: _, ...rest }: Levels) => rest;
    this.#set({ levels: without(this.state.levels), last: without(this.state.last), mixes: this.state.mixes.map((m) => ({ ...m, levels: without(m.levels) })) });
    await this.#loadOwn();
    this.#render();
  }
}

function crash(root: HTMLElement, text: string): void {
  root.textContent = text;
  root.className = "am-crash";
  getCurrentWindow().show().catch(() => undefined);
}

async function boot(): Promise<void> {
  const root = document.getElementById("ambience")!;
  const watchdog = setTimeout(() => crash(root, "Seelen is not responding. Ambience needs Seelen UI 2.8.12 or newer."), 20_000);
  try {
    await Widget.self.init({ saveAndRestoreLastRect: false, useThemes: false });
    const stored = await invoke(SeelenCommand.ReadFile, { filename: FILE }).catch(() => null);
    await new Ambience(root, await Settings.getAsync(), parseState(stored)).start();
    await Widget.self.ready();
  } catch (error) {
    console.error("[Ambience] failed to start", error);
    crash(root, `Ambience could not start: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(watchdog);
  }
}

void boot();
