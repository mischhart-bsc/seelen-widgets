import { type Group, type Levels, type Sound } from "./catalog";

type Color = readonly [number, number, number];
interface Palette { top: Color; bottom: Color; panel: Color; accent: Color }

const PALETTES: Record<Group, Palette> = {
  rain: { top: [70, 92, 108], bottom: [128, 148, 154], panel: [34, 47, 57], accent: [163, 199, 214] },
  fire: { top: [44, 27, 34], bottom: [150, 66, 34], panel: [50, 30, 29], accent: [244, 170, 98] },
  wind: { top: [98, 116, 128], bottom: [176, 182, 172], panel: [44, 54, 58], accent: [205, 214, 200] },
  water: { top: [26, 78, 92], bottom: [104, 164, 156], panel: [19, 53, 61], accent: [138, 214, 200] },
  nature: { top: [30, 42, 74], bottom: [92, 122, 98], panel: [31, 46, 45], accent: [186, 212, 140] },
  place: { top: [66, 52, 58], bottom: [178, 130, 98], panel: [50, 41, 44], accent: [232, 190, 146] },
  noise: { top: [58, 60, 72], bottom: [120, 118, 126], panel: [43, 44, 53], accent: [200, 196, 206] },
  music: { top: [52, 44, 84], bottom: [168, 116, 132], panel: [44, 37, 62], accent: [226, 178, 200] },
  own: { top: [56, 62, 78], bottom: [140, 128, 116], panel: [42, 45, 54], accent: [222, 206, 170] },
};

const css = ([r, g, b]: Color, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;
const FRAME_MS = 1000 / 24;

/** Shares of the groups in the mix, together 1. */
export function weights(levels: Levels, sounds: ReadonlyMap<string, Sound>): Map<Group, number> {
  const result = new Map<Group, number>();
  let sum = 0;
  for (const [id, level] of Object.entries(levels)) {
    const group = sounds.get(id)?.group;
    if (!group || level <= 0) continue;
    // A fire colours the whole room; the sound of the wind hardly does.
    const share = level ** 2 * (group === "fire" ? 1.8 : group === "wind" ? 0.4 : 1);
    result.set(group, (result.get(group) ?? 0) + share);
    sum += share;
  }
  for (const [group, share] of result) result.set(group, share / sum);
  return result;
}

export function mixPalette(shares: ReadonlyMap<Group, number>): Palette {
  if (!shares.size) return PALETTES.noise;
  const blend = (key: keyof Palette): Color => {
    const sum = [0, 0, 0];
    for (const [group, share] of shares) PALETTES[group][key].forEach((v, i) => (sum[i]! += v ** 2 * share));
    return sum.map((v) => Math.round(Math.sqrt(v))) as unknown as Color;
  };
  return { top: blend("top"), bottom: blend("bottom"), panel: blend("panel"), accent: blend("accent") };
}
export const cssColor = css;

interface Drop { x: number; y: number; z: number }

/** The view out of the window: shows what is being heard. */
export class Sky {
  readonly canvas = document.createElement("canvas");
  readonly #g = this.canvas.getContext("2d")!;
  #levels: Levels = {};
  #palette = PALETTES.noise;
  #running = false;
  #loop: ReturnType<typeof setTimeout> | undefined;
  #time = 0;
  #flash = 0;
  #bolt: [number, number][] = [];
  readonly #drops: Drop[] = Array.from({ length: 150 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));
  readonly #sparks: Drop[] = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), z: Math.random() }));
  readonly #stars: Drop[] = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random() * 0.6, z: Math.random() }));

  constructor() {
    new ResizeObserver(() => this.#fit()).observe(this.canvas);
  }

  set(levels: Levels, palette: Palette): void {
    [this.#levels, this.#palette] = [levels, palette];
    if (!this.#running) this.#draw();
  }

  run(running: boolean): void {
    if (running === this.#running) return;
    this.#running = running;
    clearTimeout(this.#loop);
    if (running) this.#frame();
    else this.#draw();
  }

  flash(strength: number): void {
    if (!this.#running) return;
    this.#flash = strength;
    this.#bolt = [];
    if (strength < 0.45) return;
    let x = 0.15 + Math.random() * 0.7;
    for (let y = 0; y < 0.72; y += 0.05 + Math.random() * 0.06) this.#bolt.push([(x += (Math.random() - 0.5) * 0.07), y]);
  }

  #frame(): void {
    this.#loop = setTimeout(() => requestAnimationFrame(() => this.#running && this.#frame()), FRAME_MS - 6);
    this.#time += FRAME_MS / 1000;
    this.#draw();
  }

  #fit(): void {
    const scale = Math.min(devicePixelRatio, 1.5);
    const [w, h] = [Math.round(this.canvas.clientWidth * scale), Math.round(this.canvas.clientHeight * scale)];
    if (!w || !h || (w === this.canvas.width && h === this.canvas.height)) return;
    [this.canvas.width, this.canvas.height] = [w, h];
    this.#draw();
  }

  #of(...ids: string[]): number {
    return Math.max(0, ...ids.map((id) => this.#levels[id] ?? 0));
  }

  #draw(): void {
    const g = this.#g;
    const { width: w, height: h } = this.canvas;
    const t = this.#time;
    const u = h / 130;
    const { top, bottom } = this.#palette;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, css(top));
    sky.addColorStop(1, css(bottom));
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const rain = Math.max(this.#of("rain-soft") * 0.6, this.#of("rain-steady", "rain-roof") * 0.85, this.#of("rain-downpour") * 1.4);
    const wind = this.#of("wind-soft", "wind-howling", "storm-far");
    const night = this.#of("night-crickets", "fire-camp", "music-pads", "music-piano", "music-box") * (rain > 0.1 ? 0.2 : 1);
    if (night > 0) {
      for (const s of this.#stars) {
        g.fillStyle = `rgb(255 246 226 / ${night * (0.35 + 0.5 * s.z) * (0.75 + 0.25 * Math.sin(t * (0.6 + s.z) + s.x * 40))})`;
        g.fillRect(s.x * w, s.y * h, (0.8 + s.z) * u, (0.8 + s.z) * u);
      }
    }
    if (this.#flash > 0.02) {
      g.fillStyle = `rgb(224 232 255 / ${this.#flash * 0.5})`;
      g.fillRect(0, 0, w, h);
      if (this.#bolt.length) {
        g.strokeStyle = `rgb(250 250 255 / ${this.#flash})`;
        g.lineWidth = 1.6 * u;
        g.beginPath();
        for (const [x, y] of this.#bolt) g.lineTo(x * w, y * h);
        g.stroke();
      }
      this.#flash *= 0.86;
    }

    this.#hills(w, h, 0.6, 0.1, 0.5, 1.3);
    const water = this.#of("water-waves", "water-stream", "water-brook", "water-fall", "place-boat", "water-under");
    if (water > 0) this.#water(w, h, t, u, water);
    else this.#hills(w, h, 0.78, 0.07, 0.75, 4.1);
    if (this.#of("place-train") > 0) this.#train(w, h, t, u);

    const fire = this.#of("fire-hearth", "fire-stove", "fire-camp");
    if (fire > 0) this.#fire(w, h, t, u, fire);

    if (rain > 0) {
      const lean = 0.06 + wind * 0.5;
      g.lineCap = "round";
      const count = Math.min(this.#drops.length, Math.round(rain * 125));
      for (let i = 0; i < count; i++) {
        const d = this.#drops[i]!;
        const speed = 0.9 + d.z * 1.3;
        const y = ((d.y + t * speed) % 1.2) - 0.1;
        const x = (((d.x + y * lean * 0.6 + Math.floor(d.y + t * speed) * 0.37) % 1.1) + 1.1) % 1.1;
        const length = (9 + d.z * 13) * u;
        g.strokeStyle = `rgb(226 238 244 / ${0.16 + d.z * 0.3})`;
        g.lineWidth = (0.6 + d.z * 0.8) * u;
        g.beginPath();
        g.moveTo(x * w, y * h);
        g.lineTo(x * w + length * lean * 0.6, y * h + length);
        g.stroke();
      }
    }
  }

  #hills(w: number, h: number, base: number, height: number, alpha: number, seed: number): void {
    const g = this.#g;
    const { top, panel } = this.#palette;
    const shade = top.map((v, i) => Math.round(v * (1 - alpha) + panel[i]! * alpha)) as unknown as Color;
    g.fillStyle = css(shade);
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= 40; x++) {
      const p = x / 40;
      const y = base - height * (Math.sin(p * 5 + seed) + 0.5 * Math.sin(p * 11 + seed * 2.3) + 0.2 * Math.sin(p * 27 + seed));
      g.lineTo(p * w, y * h);
    }
    g.lineTo(w, h);
    g.fill();
  }

  #water(w: number, h: number, t: number, u: number, strength: number): void {
    const g = this.#g;
    for (let row = 0; row < 4; row++) {
      const base = 0.68 + row * 0.085;
      g.fillStyle = css(this.#palette.panel, 0.35 + row * 0.12);
      g.strokeStyle = css(this.#palette.accent, (0.18 + row * 0.1) * Math.min(1, strength + 0.3));
      g.lineWidth = u;
      g.beginPath();
      for (let x = 0; x <= 48; x++) {
        const p = x / 48;
        const y = base + 0.018 * (1 + row * 0.4) * (Math.sin(p * (13 - row * 2) + t * (0.5 + row * 0.22) + row * 2) + 0.4 * Math.sin(p * 31 - t * 0.9));
        if (x) g.lineTo(p * w, y * h);
        else g.moveTo(0, y * h);
      }
      g.stroke();
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.fill();
    }
  }

  #train(w: number, h: number, t: number, u: number): void {
    const g = this.#g;
    for (let i = 0; i < 5; i++) {
      const p = 1.1 - ((t * 0.34 + i / 5) % 1) * 1.3;
      const glow = g.createRadialGradient(p * w, h * 0.7, 0, p * w, h * 0.7, 16 * u);
      glow.addColorStop(0, "rgb(255 214 150 / 0.75)");
      glow.addColorStop(1, "rgb(255 190 110 / 0)");
      g.fillStyle = glow;
      g.fillRect(p * w - 16 * u, h * 0.7 - 16 * u, 32 * u, 32 * u);
    }
  }

  #fire(w: number, h: number, t: number, u: number, strength: number): void {
    const g = this.#g;
    const flicker = 0.85 + 0.08 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 14.7 + 1);
    const x = w * 0.5;
    const glow = g.createRadialGradient(x, h * 1.02, 0, x, h * 1.02, h * 1.25);
    glow.addColorStop(0, `rgb(255 158 66 / ${0.85 * strength * flicker})`);
    glow.addColorStop(0.45, `rgb(226 88 34 / ${0.38 * strength * flicker})`);
    glow.addColorStop(1, "rgb(200 60 30 / 0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    const tongues: [string, number, number][] = [["rgb(214 74 28 / 0.75)", 1, 0], ["rgb(246 142 46 / 0.85)", 0.7, 2], ["rgb(255 216 128 / 0.9)", 0.38, 5]];
    for (const [color, size, shift] of tongues) {
      g.fillStyle = color;
      for (const side of [-1, 0, 1]) {
        const height = h * (0.42 + 0.2 * strength) * size * (side ? 0.66 : 1) * (0.86 + 0.14 * Math.sin(t * (5.2 + side) + shift + side * 2));
        const half = 15 * u * size * (side ? 0.8 : 1);
        const cx = x + side * 19 * u;
        const tip = cx + Math.sin(t * 3.4 + shift + side) * 6 * u * size;
        g.beginPath();
        g.moveTo(cx - half, h);
        g.bezierCurveTo(cx - half * 1.5, h - height * 0.45, tip - half * 0.2, h - height * 0.6, tip, h - height);
        g.bezierCurveTo(tip + half * 0.3, h - height * 0.55, cx + half * 1.5, h - height * 0.4, cx + half, h);
        g.fill();
      }
    }
    for (const s of this.#sparks.slice(0, Math.round(strength * 34))) {
      const life = (s.y + t * (0.16 + s.z * 0.22)) % 1;
      g.fillStyle = `rgb(255 ${Math.round(210 - life * 90)} 120 / ${(1 - life) * 0.9})`;
      g.fillRect(x + (s.x - 0.5) * 60 * u * (1 + life * 1.8) + Math.sin(t * 2 + s.x * 20) * 4 * u, h * (0.92 - life * 0.85), 1.6 * u, 1.6 * u);
    }
  }
}
