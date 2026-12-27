import { invoke, SeelenCommand, SeelenEvent, Settings, subscribe, Widget } from "@seelen-ui/lib";
import type { ContextMenuCallbackPayload, FolderType } from "@seelen-ui/lib/types";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { FRAMES, findFrame, type FrameDesign, HEARTS, registerFrame, ROMANTIC } from "./frames";
import { loadOwnFrame } from "./frames/own";
import { loadPicture } from "./loader";
import { type MenuAction, MENU_EVENT, openMenu } from "./menu";
import { albums, arrange, describeDate, inAlbum, type Photo, Playlist, toPhotos } from "./photos";
import { scene } from "./sample";
import { type Config, parseConfig } from "./settings";
import { type Look, Stage } from "./stage";
import { FrameWindow } from "./window";

/** Folder below Pictures that holds the user's own frame images. */
const isFrameFolder = (name: string) => name.toLowerCase() === "frames";
const OWN_PREFIX = "own:";
const NIL_INSTANCE = "00000000-0000-0000-0000-000000000000";
const HIDE_MS = 10 * 60_000;
const LIBRARY_NAMES = { Pictures: "Pictures", Downloads: "Downloads", Documents: "Documents", Desktop: "Desktop" };

class PhotoFrame {
  #config: Config;
  #library: Photo[] = [];
  #ownFrames: { id: string; name: string; path: string }[] = [];
  #loadedFrame = "";
  #playlist = new Playlist([], (photos) => [...photos]);
  #current: { photo: Photo; date: Date | null; pixels: number } | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #paused = false;
  #turn = 0;
  #run = 0;

  readonly #widget = Widget.self;
  readonly #root: HTMLElement;
  readonly #message = document.createElement("div");
  readonly #stage: Stage;
  readonly #window: FrameWindow;

  constructor(root: HTMLElement, settings: Settings) {
    this.#root = root;
    this.#config = parseConfig(settings.getCurrentWidgetConfig());
    this.#stage = new Stage(root, this.#look());
    this.#window = new FrameWindow(this.#widget, root, this.#stage);
    this.#message.className = "br-message";
    this.#message.hidden = true;
    root.append(this.#message);
  }

  async start(): Promise<void> {
    await this.#window.start();
    await this.#readOwnFrames(await this.#folder("Pictures"));
    await this.#applyAppearance();
    await this.#stage.show(scene(4 / 3), "");
    this.#window.placeHandles();

    let settle: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener("resize", () => {
      void this.#stage.resize(this.#window.cssSize, false);
      this.#window.placeHandles();
      clearTimeout(settle);
      settle = setTimeout(() => void this.#settle(), 160);
    });
    this.#root.addEventListener("dblclick", () => void this.#advance(1));
    this.#root.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      void this.#openMenu();
    });

    await this.#widget.webview.listen<ContextMenuCallbackPayload>(MENU_EVENT, ({ payload }) => {
      void this.#handle(payload.value as unknown as MenuAction).catch((error) => this.#fail(error));
    });
    await Settings.onChange((settings) => void this.#update(parseConfig(settings.getCurrentWidgetConfig())));
    await subscribe(SeelenEvent.UserFolderChanged, ({ payload }) => {
      if (payload.ofFolder === "Pictures") void this.#readOwnFrames(payload.content).then((changed) => (changed ? this.#applyAppearance() : undefined));
      if (payload.ofFolder === this.#config.library) void this.#setLibrary(payload.content);
    });
    await this.#readLibrary();
  }

  // --- Settings -----------------------------------------------------------------

  async #update(next: Config): Promise<void> {
    const before = this.#config;
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    this.#config = next;
    await this.#applyAppearance();
    if (next.library !== before.library) await this.#readLibrary();
    else if (next.album !== before.album || next.order !== before.order) await this.#rebuild();
    else if (next.captionMode !== before.captionMode || next.captionText !== before.captionText) await this.#reload();
    else if (next.seconds !== before.seconds) this.#schedule();
  }

  async #applyAppearance(): Promise<void> {
    const { opacity, layer, mouse } = this.#config;
    await this.#prepareOwnFrame();
    this.#root.style.setProperty("--br-opacity", String(opacity));
    this.#window.setMouse(mouse);
    await this.#window.setLayer(layer);
    await this.#stage.setLook(this.#look());
    await this.#stage.resize(this.#window.cssSize);
    this.#window.placeHandles();
  }

  #look(): Look {
    return { ...this.#config.look, frameId: this.#frame().id };
  }

  /** The chosen frame or, when rotating, the one for today or for this photo. */
  #frame(): FrameDesign {
    const { frame, frameCycle } = this.#config;
    if (frameCycle === "off") return findFrame(frame);
    const list = frameCycle.startsWith("hearts") ? [...HEARTS, ...ROMANTIC] : FRAMES;
    const now = new Date();
    const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
    return list[(frameCycle.endsWith("daily") ? day : this.#turn) % list.length]!;
  }

  /** Writes to the Seelen settings; Seelen asks for permission the first time. */
  async #save(change: (widget: Record<string, unknown>, instance: string | null) => void): Promise<void> {
    const settings = await Settings.getAsync();
    const byWidget = settings.inner.byWidget as unknown as Record<string, Record<string, unknown>>;
    const own = (byWidget[this.#widget.id as string] ??= { enabled: true });
    const { instanceId } = this.#widget.decoded;
    change(own, instanceId && instanceId !== NIL_INSTANCE ? instanceId : null);
    await settings.save();
  }

  // --- Photos -------------------------------------------------------------------

  #folder(library: string): Promise<string[]> {
    return invoke(SeelenCommand.GetUserFolderContent, { folderType: library as FolderType });
  }

  async #readLibrary(): Promise<void> {
    await this.#setLibrary(await this.#folder(this.#config.library));
  }

  /** Lists the images in Pictures\\Frames. Returns whether anything changed. */
  async #readOwnFrames(paths: readonly string[]): Promise<boolean> {
    const before = JSON.stringify(this.#ownFrames);
    this.#ownFrames = toPhotos(paths)
      .filter(({ path, album }) => isFrameFolder(album) && /\.(png|webp)$/i.test(path))
      .map(({ path }) => {
        const file = path.split(/[\\/]/).at(-1)!;
        return { id: OWN_PREFIX + file, name: file.replace(/\.\w+$/, ""), path };
      });
    return before !== JSON.stringify(this.#ownFrames);
  }

  /** Loads the chosen image frame. A file without an opening is explained, the default frame steps in. */
  async #prepareOwnFrame(): Promise<void> {
    const { frame } = this.#config;
    const own = this.#ownFrames.find(({ id }) => id === frame);
    if (!own || this.#loadedFrame === frame) return;
    this.#loadedFrame = frame;
    try {
      registerFrame(await loadOwnFrame(own.id, own.name, convertFileSrc(own.path)));
    } catch (error) {
      console.warn("[Photo Frame] unusable frame image", own.path, error);
      this.#flash(`“${own.name}” has no transparent opening for the photo. Use a PNG whose centre is transparent.`);
    }
  }

  async #setLibrary(paths: readonly string[]): Promise<void> {
    const photos = toPhotos(paths).filter(({ album }) => !isFrameFolder(album));
    const same = photos.length === this.#library.length && photos.every((p, i) => p.path === this.#library[i]?.path);
    if (same && this.#playlist.length > 0) return;
    this.#library = photos;
    await this.#rebuild();
  }

  async #rebuild(): Promise<void> {
    const { album, order } = this.#config;
    this.#playlist = new Playlist(inAlbum(this.#library, album), (photos) => arrange(photos, order));
    await this.#advance(1);
  }

  async #advance(direction: 1 | -1): Promise<void> {
    const run = ++this.#run; // Rapid clicking: only the latest request counts.
    clearTimeout(this.#timer);
    for (let photo = this.#playlist.step(direction); photo; photo = this.#playlist.step(direction)) {
      try {
        await this.#present(photo, run);
        if (run === this.#run) this.#schedule();
        return;
      } catch (error) {
        console.warn("[Photo Frame] unreadable photo", photo.path, error);
        if (run !== this.#run) return;
        this.#playlist.drop(photo);
      }
    }
    this.#explainEmpty();
  }

  async #present(photo: Photo, run: number): Promise<void> {
    const pixels = this.#stage.photoPixels;
    const { picture, date } = await loadPicture(convertFileSrc(photo.path), pixels);
    if (run !== this.#run) return;
    this.#current = { photo, date: date ?? photo.date, pixels };
    this.#turn++;
    this.#message.hidden = true;
    if (this.#config.frameCycle !== "off") await this.#stage.setLook(this.#look());
    await this.#stage.show(picture, this.#caption());
    this.#window.placeHandles();
  }

  /** Shows the same photo again: other caption or higher resolution. */
  async #reload(): Promise<void> {
    if (!this.#current) return;
    this.#turn--;
    await this.#present(this.#current.photo, ++this.#run);
    this.#schedule();
  }

  async #settle(): Promise<void> {
    await this.#stage.resize(this.#window.cssSize);
    this.#window.placeHandles();
    if (this.#current && this.#stage.photoPixels > this.#current.pixels * 1.25) await this.#reload();
  }

  #schedule(): void {
    clearTimeout(this.#timer);
    if (!this.#paused && this.#playlist.length > 1) {
      this.#timer = setTimeout(() => void this.#advance(1), this.#config.seconds * 1000);
    }
  }

  #caption(): string {
    const { captionMode, captionText } = this.#config;
    if (captionMode === "text") return captionText;
    if (captionMode === "album") return this.#current?.photo.album ?? "";
    if (captionMode === "date" && this.#current?.date) return describeDate(this.#current.date);
    return "";
  }

  #explainEmpty(): void {
    const { album, library } = this.#config;
    const place = [LIBRARY_NAMES[library], ...album.split(/[\\/]+/).filter(Boolean)].join(" › ");
    const unreadable = inAlbum(this.#library, album).length;
    this.#current = null;
    this.#showMessage(
      unreadable > 0
        ? `Found ${unreadable} photos in “${place}”, but none can be opened. README.txt explains how to convert them.`
        : `No photos in “${place}” yet. Add JPG pictures or right-click to choose another album.`,
    );
  }

  #showMessage(text: string): void {
    this.#message.textContent = text;
    this.#message.hidden = false;
  }

  #fail(error: unknown): void {
    console.error("[Photo Frame]", error);
    this.#flash("Seelen did not allow this change. You can permit it in the Seelen settings under widget permissions.");
  }

  #flash(text: string): void {
    this.#showMessage(text);
    setTimeout(() => (this.#current ? (this.#message.hidden = true) : this.#explainEmpty()), 9000);
  }

  // --- Menu ---------------------------------------------------------------------

  async #openMenu(): Promise<void> {
    const { instanceId } = this.#widget.decoded;
    await openMenu({
      config: this.#config, frame: this.#frame(), ownFrames: this.#ownFrames, albums: albums(this.#library), photos: this.#playlist.length,
      paused: this.#paused, isExtra: instanceId !== null && instanceId !== NIL_INSTANCE,
    });
  }

  async #handle(action: MenuAction): Promise<void> {
    if ("set" in action) {
      return this.#save((widget, instance) => {
        const instances = widget.$instances as Record<string, Record<string, unknown>> | undefined;
        Object.assign(instance ? (instances?.[instance] ?? {}) : widget, action.set);
      });
    }
    if ("size" in action) return this.#window.setSize(action.size);
    switch (action.run) {
      case "next": return this.#advance(1);
      case "previous": return this.#advance(-1);
      case "pause":
        this.#paused = !this.#paused;
        return this.#schedule();
      case "explorer":
        if (this.#current) await invoke(SeelenCommand.SelectFileOnExplorer, { path: this.#current.photo.path });
        return;
      case "hide":
        await this.#widget.hide();
        setTimeout(() => void this.#widget.show(), HIDE_MS);
        return;
      case "add":
        return this.#save((widget) => {
          const instances = (widget.$instances ??= {}) as Record<string, unknown>;
          instances[crypto.randomUUID()] = { frame: HEARTS[(HEARTS.indexOf(this.#frame()) + 1) % HEARTS.length]!.id };
        });
      case "remove":
        return this.#save((widget, instance) => {
          if (instance) delete (widget.$instances as Record<string, unknown> | undefined)?.[instance];
        });
    }
  }
}

async function boot(): Promise<void> {
  const root = document.getElementById("bilderrahmen");
  if (!root) throw new Error("#bilderrahmen fehlt in index.html");
  // Older Seelen versions never answer the event subscription; without a hint the window would just stay empty.
  const watchdog = setTimeout(() => {
    crash(root, "Seelen is not responding. Photo Frame needs Seelen UI 2.8.12 or newer.");
  }, 20_000);
  try {
    const widget = Widget.self;
    // FrameWindow manages position and size itself.
    await widget.init({ saveAndRestoreLastRect: false, useThemes: false });
    const frame = new PhotoFrame(root, await Settings.getAsync());
    await frame.start();
    await widget.ready();
  } catch (error) {
    console.error("[Photo Frame] failed to start", error);
    crash(root, `Photo Frame could not start: ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    clearTimeout(watchdog);
  }
}

function crash(root: HTMLElement, text: string): void {
  root.textContent = text;
  root.className = "br-crash";
  getCurrentWindow().show().catch(() => undefined);
}

void boot();
