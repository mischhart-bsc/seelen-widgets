import { type FrameArt, type FrameDesign, findFrame } from "./frames";
import { darken, lighten } from "./frames/draw";

export type Transition = "fade" | "zoom" | "none";

export interface Look {
  frameId: string;
  /** Custom colour, or null for the frame's own. */
  accent: string | null;
  /** "photo" follows the photo, otherwise a fixed aspect ratio. */
  ratio: "photo" | number;
  /** Shadow strength, 0 to 1. */
  shadow: number;
  /** Tilt in degrees. */
  tilt: number;
  /** Crop position: 0 = top, 1 = bottom. */
  focus: number;
  transition: Transition;
  /** Moving frame parts: twinkling lights, flickering neon. */
  animateFrame: boolean;
  /** Slow zoom into the photo. */
  animatePhoto: boolean;
}

export interface Picture {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
}

const SVG = "http://www.w3.org/2000/svg";
let instances = 0;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

/** Largest scale at which a tilted w×h rectangle fits into a square. */
export function fitScale(w: number, h: number, box: number, tilt: number): number {
  const a = (Math.abs(tilt) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return box / Math.max(w * cos + h * sin, w * sin + h * cos);
}

/**
 * Draws frame, photo and caption into a square element.
 *
 * The expensive SVG filters only run when the frame or its size changes:
 * the result is kept on two canvas layers with the photo in between.
 */
export class Stage {
  readonly #root: HTMLElement;
  readonly #tilted = element("div", "br-tilt");
  readonly #back = element("canvas", "br-layer");
  readonly #photo = element("div", "br-photo");
  readonly #front = element("canvas", "br-layer");
  readonly #live = document.createElementNS(SVG, "svg");
  readonly #caption = element("div", "br-caption");
  readonly #clip = document.createElementNS(SVG, "path");
  readonly #clipHolder = document.createElementNS(SVG, "svg");

  #look: Look;
  #art: FrameArt;
  #artKey = "";
  #size = 0;
  #picture: Picture | null = null;
  #captionText = "";
  #paintRun = 0;

  constructor(root: HTMLElement, look: Look) {
    this.#root = root;
    this.#look = look;
    const id = `br-clip-${instances++}`;
    const clip = document.createElementNS(SVG, "clipPath");
    clip.id = id;
    clip.append(this.#clip);
    this.#clipHolder.classList.add("br-defs");
    this.#clipHolder.append(clip);
    this.#photo.style.clipPath = `url(#${id})`;
    this.#live.classList.add("br-layer", "br-live");
    this.#tilted.append(this.#back, this.#photo, this.#front, this.#live, this.#caption, this.#clipHolder);
    root.append(this.#tilted);
    this.#art = this.#draw();
  }

  get art(): FrameArt {
    return this.#art;
  }

  /** Photo size needed, in device pixels (longer side of the opening). */
  get photoPixels(): number {
    const { w, h } = this.#art.photo;
    return Math.ceil(Math.max(w, h) * this.#scale() * devicePixelRatio * 1.15);
  }

  /** Size of the drawn frame in CSS pixels, centred in the square. */
  get box(): { width: number; height: number } {
    const scale = this.#scale();
    return { width: this.#art.width * scale, height: this.#art.height * scale };
  }

  /** Sets the edge length in CSS pixels. `settle` redraws the layers sharply. */
  resize(size: number, settle = true): Promise<void> {
    this.#size = size;
    this.#layout();
    return settle ? this.#paint() : Promise.resolve();
  }

  setLook(look: Look): Promise<void> {
    this.#look = look;
    return this.#refresh();
  }

  /** Shows a new photo with the configured transition. */
  async show(picture: Picture, caption: string): Promise<void> {
    const old = [...this.#photo.children] as HTMLElement[];
    this.#picture = picture;
    this.#captionText = caption;
    await this.#refresh();

    const { transition, animatePhoto } = this.#look;
    const slide = element("div", "br-slide");
    slide.classList.toggle("br-drift", animatePhoto);
    slide.append(picture.canvas);
    this.#photo.append(slide);
    this.#placePicture(slide, picture);

    if (transition === "none" || old.length === 0) {
      old.forEach((node) => node.remove());
      return;
    }
    const zoom = transition === "zoom";
    const enter = slide.animate(
      [{ opacity: 0, scale: zoom ? "1.18" : "1" }, { opacity: 1, scale: "1" }],
      { duration: zoom ? 1100 : 900, easing: "cubic-bezier(.25,.6,.3,1)" },
    );
    await enter.finished.catch(() => undefined);
    old.forEach((node) => node.remove());
  }

  /** Is this point (CSS pixels within the square element) on the frame? */
  hit(x: number, y: number): boolean {
    const { width, height, outline } = this.#art;
    const scale = this.#scale();
    const a = (-this.#look.tilt * Math.PI) / 180;
    const [dx, dy] = [x - this.#size / 2, y - this.#size / 2];
    const px = (dx * Math.cos(a) - dy * Math.sin(a)) / scale + width / 2;
    const py = (dx * Math.sin(a) + dy * Math.cos(a)) / scale + height / 2;
    const context = this.#front.getContext("2d");
    return context?.isPointInPath(new Path2D(outline), px, py) ?? true;
  }

  // --- internal -------------------------------------------------------------

  #design(): FrameDesign {
    return findFrame(this.#look.frameId);
  }

  #ratio(): number {
    if (this.#look.ratio !== "photo") return this.#look.ratio;
    const photo = this.#picture ? this.#picture.width / this.#picture.height : 4 / 3;
    return Math.min(1.8, Math.max(0.6, photo));
  }

  #draw(): FrameArt {
    const design = this.#design();
    return design.draw({
      accent: this.#look.accent ?? design.accent,
      ratio: this.#ratio(),
      hasCaption: this.#captionText !== "",
    });
  }

  #scale(): number {
    return fitScale(this.#art.width, this.#art.height, this.#size, this.#look.tilt);
  }

  async #refresh(): Promise<void> {
    this.#art = this.#draw();
    this.#layout();
    await this.#paint();
  }

  #layout(): void {
    const { width, height, photo, clip, caption, flicker } = this.#art;
    const { tilt, animateFrame } = this.#look;
    const scale = this.#scale();
    const style = this.#tilted.style;
    style.width = `${width * scale}px`;
    style.height = `${height * scale}px`;
    style.rotate = `${tilt}deg`;
    this.#root.classList.toggle("br-animated", animateFrame);
    this.#front.classList.toggle("br-flicker", flicker === true);

    // The clip applies to the photo layer, which sits exactly on the opening.
    Object.assign(this.#photo.style, {
      left: `${(photo.x / width) * 100}%`, top: `${(photo.y / height) * 100}%`,
      width: `${(photo.w / width) * 100}%`, height: `${(photo.h / height) * 100}%`,
    });
    this.#clip.setAttribute("d", clip);
    this.#clip.setAttribute("transform", `scale(${scale}) translate(${-photo.x} ${-photo.y})`);

    const text = this.#caption;
    text.textContent = this.#captionText;
    Object.assign(text.style, {
      left: `${caption.x * scale}px`, top: `${caption.y * scale}px`, fontSize: `${caption.size * scale}px`,
      color: caption.color, fontFamily: caption.font, fontWeight: String(caption.weight ?? 400), textShadow: caption.shadow ?? "none",
    });
    const room = caption.width * scale;
    if (this.#captionText && text.offsetWidth > room) {
      text.style.fontSize = `${(caption.size * scale * room) / text.offsetWidth}px`;
    }
    for (const slide of this.#photo.children) {
      if (this.#picture && slide.lastElementChild === this.#picture.canvas) this.#placePicture(slide as HTMLElement, this.#picture);
    }
  }

  /** Fills the opening with the photo; the focus decides what stays visible when it overflows. */
  #placePicture(slide: HTMLElement, picture: Picture): void {
    const { w, h } = this.#art.photo;
    const cover = Math.max(w / picture.width, h / picture.height);
    const [pw, ph] = [(picture.width * cover) / w, (picture.height * cover) / h];
    Object.assign((slide.lastElementChild as HTMLElement).style, {
      width: `${pw * 100}%`, height: `${ph * 100}%`,
      left: `${((1 - pw) / 2) * 100}%`, top: `${(1 - ph) * this.#look.focus * 100}%`,
    });
  }

  async #paint(): Promise<void> {
    const pixels = Math.round(this.#scale() * this.#art.width * devicePixelRatio);
    if (pixels <= 0) return;
    const design = this.#design();
    const accent = this.#look.accent ?? design.accent;
    const key = [design.id, accent, this.#art.width, this.#art.height, this.#captionText !== "", this.#look.shadow, pixels].join();
    if (key === this.#artKey) return;
    this.#artKey = key;
    const run = ++this.#paintRun;

    const { width, height, outline, shadow = outline, back = "", front, live = "" } = this.#art;
    const strength = this.#look.shadow;
    const under = strength
      ? `<defs><filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="13"/></filter></defs><path d="${shadow}" transform="translate(0 13)" fill="#000" fill-opacity="${0.62 * strength}" filter="url(#drop)"/>`
      : "";
    const images = await Promise.all([rasterize(under + back, width, height), rasterize(front, width, height)]);
    if (run !== this.#paintRun) return; // something newer was requested in the meantime

    [this.#back, this.#front].forEach((canvas, i) => {
      canvas.width = pixels;
      canvas.height = Math.round((pixels * height) / width);
      canvas.getContext("2d")?.drawImage(images[i]!, 0, 0, canvas.width, canvas.height);
    });
    this.#live.setAttribute("viewBox", `0 0 ${width} ${height}`);
    this.#live.innerHTML = live;
    this.#root.style.setProperty("--br-accent", accent);
    this.#root.style.setProperty("--br-ink", darken(accent, 0.55));
    this.#root.style.setProperty("--br-pale", lighten(accent, 0.8));
  }
}

async function rasterize(svg: string, width: number, height: number): Promise<HTMLImageElement> {
  const image = new Image(width, height);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="${SVG}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${svg}</svg>`)}`;
  await image.decode();
  return image;
}
