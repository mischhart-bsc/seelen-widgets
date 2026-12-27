import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe, Widget } from "@seelen-ui/lib";
import type { ContextMenuCallbackPayload } from "@seelen-ui/lib/types";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { findLyrics, lineAt, type Lyrics } from "./lyrics";
import { type MenuAction, MENU_EVENT, openMenu } from "./menu";
import { choosePlayer, type Player, SongClock } from "./player";
import { type Config, parseConfig } from "./settings";
import { View } from "./view";
import { LyricsWindow } from "./window";

/** Players send title and length separately; wait until both have settled. */
const SETTLE_MS = 600;
const PAUSE_HIDE_MS = 4000;
const NOTE_MS = 7000;
const RETRY_MS = 45_000;
const CACHE_SIZE = 60;
const NOTE = "♪";

type State = Lyrics | { kind: "loading" } | { kind: "error" };

class LyricsWidget {
  #config: Config;
  #player: Player | null = null;
  #song = "";
  #songSince = 0;
  #searchedLength = 0;
  #state: State = { kind: "loading" };
  #pausedSince = 0;
  #message: string | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #searchTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #cache = new Map<string, Lyrics>();
  readonly #clock = new SongClock();
  readonly #widget = Widget.self;
  readonly #view: View;
  readonly #window: LyricsWindow;

  constructor(private readonly root: HTMLElement, settings: Settings) {
    this.#config = parseConfig(settings.getCurrentWidgetConfig());
    this.#view = new View(root);
    this.#window = new LyricsWindow(this.#widget, root, () => this.#view.area());
  }

  async start(): Promise<void> {
    await this.#window.start();
    await this.#applyConfig();
    window.addEventListener("resize", () => this.#view.fit());
    this.root.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      void openMenu(this.#config, this.#player?.playing ?? false);
    });
    await this.#widget.webview.listen<ContextMenuCallbackPayload>(MENU_EVENT, ({ payload }) => {
      this.#handle(payload.value as unknown as MenuAction).catch((error) => {
        console.warn("[Lyrics] action refused", error);
        this.#say("Seelen did not allow this change");
      });
    });
    await Settings.onChange((settings) => {
      const next = parseConfig(settings.getCurrentWidgetConfig());
      if (JSON.stringify(next) === JSON.stringify(this.#config)) return;
      this.#config = next;
      void this.#applyConfig().then(() => this.#refreshPlayer());
    });
    await subscribe(SeelenEvent.MediaSessions, ({ payload }) => this.#follow(payload as unknown as Player[]));
    await this.#refreshPlayer();
    if (!this.#player) this.#say("Play a song to see its lyrics");
  }

  async #applyConfig(): Promise<void> {
    this.#view.configure(this.#config);
    this.#window.setMouse(this.#config.mouse);
    await this.#window.setLayer(this.#config.layer);
    this.#render();
  }

  async #refreshPlayer(): Promise<void> {
    this.#follow((await invoke(SeelenCommand.GetMediaSessions)) as unknown as Player[]);
  }

  // --- Song ---------------------------------------------------------------------

  #follow(players: readonly Player[]): void {
    const player = choosePlayer(players, this.#config.source);
    const now = Date.now();
    if (!player) {
      this.#player = null;
      this.#song = "";
      clearTimeout(this.#searchTimer);
      return this.#render();
    }
    if (player.playing) this.#pausedSince = 0;
    else this.#pausedSince ||= now;
    this.#player = player;
    this.#clock.update(player, now);

    const song = `${player.title}\n${player.author}`;
    if (song !== this.#song) {
      this.#song = song;
      this.#songSince = now;
      this.#state = this.#cache.get(song) ?? { kind: "loading" };
      this.#scheduleSearch(SETTLE_MS);
    } else if (this.#state.kind === "none" && Math.abs(this.#clock.duration - this.#searchedLength) > 3000) {
      this.#scheduleSearch(SETTLE_MS); // the length was still the one of the previous song
    }
    this.#render();
  }

  #scheduleSearch(delay: number, force = false): void {
    clearTimeout(this.#searchTimer);
    if (!force && this.#cache.has(this.#song)) return;
    this.#searchTimer = setTimeout(() => void this.#search(), delay);
  }

  async #search(): Promise<void> {
    const [song, player] = [this.#song, this.#player];
    if (!player) return;
    const duration = this.#clock.duration;
    this.#searchedLength = duration;
    let state: State;
    try {
      state = await findLyrics({ title: player.title, artist: player.author, duration });
      if (state.kind === "synced") {
        this.#cache.set(song, state);
        if (this.#cache.size > CACHE_SIZE) this.#cache.delete(this.#cache.keys().next().value!);
      }
    } catch (error) {
      console.warn("[Lyrics] LRCLIB not reachable", error);
      state = { kind: "error" };
    }
    if (song !== this.#song) return;
    this.#state = state;
    this.#songSince = Date.now();
    if (state.kind === "error") this.#scheduleSearch(RETRY_MS);
    this.#render();
  }

  // --- Display ------------------------------------------------------------------

  /** Draws the present state and wakes up again only when the next line is due. */
  #render(): void {
    clearTimeout(this.#timer);
    if (this.#message) return this.#view.show({ previous: "", current: this.#message, next: "" });
    const player = this.#player;
    const now = Date.now();
    if (!player) return this.#view.show(null);

    if (!player.playing && this.#config.paused === "hide") {
      const left = PAUSE_HIDE_MS - (now - this.#pausedSince);
      if (left <= 0) return this.#view.show(null);
      this.#wake(left);
    }
    if (this.#state.kind !== "synced") return this.#renderNote(player, now);

    const { lines } = this.#state;
    const position = this.#clock.at(now) + this.#config.offset;
    const index = lineAt(lines, position);
    const [line, next] = [lines[index], lines[index + 1]];
    if (index === lines.length - 1 && line!.text === "") return this.#view.show(null); // the song fades out
    const text = line?.text || NOTE;
    const gap = (next?.time ?? this.#clock.duration) - (line?.time ?? 0);
    const singing = Math.max(300, Math.min(gap > 0 ? gap : Infinity, 700 + text.length * 95));
    this.#view.show(
      { previous: lines[index - 1]?.text ?? "", current: text, next: next?.text || (next ? NOTE : "") },
      this.#config.fill && line?.text ? { duration: singing, elapsed: position - line.time, running: player.playing } : null,
    );
    if (player.playing && next) this.#wake(next.time - position);
  }

  /** Title while searching or without lyrics, faded out after a few seconds. */
  #renderNote(player: Player, now: number): void {
    const left = NOTE_MS - (now - this.#songSince);
    if (left <= 0 || (this.#config.missing === "hide" && this.#state.kind !== "loading")) return this.#view.show(null);
    const notes = { loading: "", none: "No synced lyrics found", instrumental: "Instrumental", error: "Lyrics service not reachable, trying again", synced: "" };
    this.#view.show({ previous: "", current: [player.title, player.author].filter(Boolean).join(" – "), next: notes[this.#state.kind] });
    this.#wake(left);
  }

  #wake(delay: number): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#render(), Math.max(15, delay + 5));
  }

  #say(text: string): void {
    this.#message = text;
    this.#render();
    setTimeout(() => {
      this.#message = null;
      this.#render();
    }, NOTE_MS);
  }

  async #handle(action: MenuAction): Promise<void> {
    if ("set" in action) {
      const settings = await Settings.getAsync();
      const byWidget = settings.inner.byWidget as unknown as Record<string, Record<string, unknown>>;
      Object.assign((byWidget[this.#widget.id as string] ??= { enabled: true }), action.set);
      return settings.save();
    }
    const id = this.#player?.umid;
    switch (action.run) {
      case "reset": return this.#window.reset();
      case "reload":
        this.#cache.delete(this.#song);
        this.#state = { kind: "loading" };
        this.#songSince = Date.now();
        this.#scheduleSearch(0, true);
        return this.#render();
      case "toggle": return id ? void (await invoke(SeelenCommand.MediaTogglePlayPause, { id })) : undefined;
      case "next": return id ? void (await invoke(SeelenCommand.MediaNext, { id })) : undefined;
      case "previous": return id ? void (await invoke(SeelenCommand.MediaPrev, { id })) : undefined;
    }
  }
}

function crash(root: HTMLElement, text: string): void {
  root.textContent = text;
  root.className = "ly-crash";
  getCurrentWindow().show().catch(() => undefined);
}

async function boot(): Promise<void> {
  const root = document.getElementById("lyrics")!;
  const watchdog = setTimeout(() => crash(root, "Seelen is not responding. Lyrics needs Seelen UI 2.8.12 or newer."), 20_000);
  try {
    await Widget.self.init({ saveAndRestoreLastRect: false, useThemes: false });
    await new LyricsWidget(root, await Settings.getAsync()).start();
    await Widget.self.ready();
  } catch (error) {
    console.error("[Lyrics] failed to start", error);
    crash(root, `Lyrics could not start: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(watchdog);
  }
}

void boot();
