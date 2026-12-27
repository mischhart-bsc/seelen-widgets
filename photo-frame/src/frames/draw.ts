/** Small drawing helpers for the frames. Everything returns SVG text, nothing touches the DOM. */

export interface Point {
  x: number;
  y: number;
}

/** Point on an outline with its direction (degrees). */
export interface Sample extends Point {
  angle: number;
}

export const n = (value: number): number => Math.round(value * 10) / 10;

/** Seeded randomness: a frame looks the same on every start. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Colours ----------------------------------------------------------------

function channels(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1, 7), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function mix(a: string, b: string, amount: number): string {
  const [from, to] = [channels(a), channels(b)];
  const out = from.map((c, i) => Math.round(c + (to[i]! - c) * amount));
  return `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export const lighten = (hex: string, amount: number) => mix(hex, "#ffffff", amount);
export const darken = (hex: string, amount: number) => mix(hex, "#000000", amount);

// --- Heart ------------------------------------------------------------------

/** Heart as Bézier segments in unit space: centre (0,0), width 2, tip at the bottom. */
const HEART: readonly (readonly number[])[] = [
  [0, -0.56, 0.1, -0.86, 0.32, -0.98, 0.54, -0.98],
  [0.54, -0.98, 0.82, -0.98, 1, -0.74, 1, -0.44],
  [1, -0.44, 1, 0.1, 0.42, 0.5, 0, 0.94],
  [0, 0.94, -0.42, 0.5, -1, 0.1, -1, -0.44],
  [-1, -0.44, -1, -0.74, -0.82, -0.98, -0.54, -0.98],
  [-0.54, -0.98, -0.32, -0.98, -0.1, -0.86, 0, -0.56],
];

export function heartPath(cx: number, cy: number, r: number): string {
  const at = (x: number, y: number) => `${n(cx + x * r)} ${n(cy + y * r)}`;
  const curves = HEART.map((s) => `C${at(s[2]!, s[3]!)} ${at(s[4]!, s[5]!)} ${at(s[6]!, s[7]!)}`);
  return `M${at(0, -0.56)}${curves.join("")}Z`;
}

/**
 * Evenly spaced points on the heart, clockwise from the notch.
 * `offset` 0.5 shifts them by half a step, which keeps notch and tip free.
 */
export function heartSamples(cx: number, cy: number, r: number, count: number, offset = 0): Sample[] {
  const line: Point[] = [];
  for (const s of HEART) {
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const u = 1 - t;
      const b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      line.push({
        x: cx + r * (b[0]! * s[0]! + b[1]! * s[2]! + b[2]! * s[4]! + b[3]! * s[6]!),
        y: cy + r * (b[0]! * s[1]! + b[1]! * s[3]! + b[2]! * s[5]! + b[3]! * s[7]!),
      });
    }
  }
  return resample(line, count, offset);
}

/** Spreads `count` points evenly along a closed polyline. */
export function resample(line: readonly Point[], count: number, offset = 0): Sample[] {
  const lengths = [0];
  for (let i = 0; i < line.length; i++) {
    const a = line[i]!;
    const b = line[(i + 1) % line.length]!;
    lengths.push(lengths[i]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[line.length]!;
  const out: Sample[] = [];
  let i = 0;
  for (let k = 0; k < count; k++) {
    const target = (total * (k + offset)) / count;
    while (lengths[i + 1]! < target) i++;
    const a = line[i]!;
    const b = line[(i + 1) % line.length]!;
    const t = (target - lengths[i]!) / (lengths[i + 1]! - lengths[i]! || 1);
    out.push({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    });
  }
  return out;
}

/** The notch of the heart, where outward decorations would collide. */
export const inNotch = (p: Point, cx: number, cy: number, width: number) => p.y < cy && Math.abs(p.x - cx) < width;

/** Moves an outline point sideways; positive = outwards. */
export function outward(sample: Sample, distance: number): Point {
  const normal = ((sample.angle - 90) * Math.PI) / 180;
  return { x: sample.x + Math.cos(normal) * distance, y: sample.y + Math.sin(normal) * distance };
}

/** Photo opening of constant area, whether portrait or landscape. */
export function photoSize(ratio: number): { w: number; h: number } {
  const area = 800 * 800;
  return { w: Math.round(Math.sqrt(area * ratio)), h: Math.round(Math.sqrt(area / ratio)) };
}

// --- Shapes -----------------------------------------------------------------

export function rectPath(x: number, y: number, w: number, h: number, r = 0): string {
  if (r <= 0) return `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  const a = `a${r} ${r} 0 0 1`;
  return `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}${a} ${r} ${r}v${n(h - 2 * r)}${a} ${-r} ${r}h${n(2 * r - w)}${a} ${-r} ${-r}v${n(2 * r - h)}${a} ${r} ${-r}Z`;
}

export function circlePath(cx: number, cy: number, r: number): string {
  return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0Z`;
}

/** Area between outer and inner path (draw with fill-rule evenodd). */
export const ring = (outer: string, inner: string) => `${outer}${inner}`;

export function place(content: string, x: number, y: number, angle = 0, scale = 1): string {
  const turn = angle ? ` rotate(${n(angle)})` : "";
  const size = scale === 1 ? "" : ` scale(${Math.round(scale * 1000) / 1000})`;
  return `<g transform="translate(${n(x)} ${n(y)})${turn}${size}">${content}</g>`;
}

/** Leaf from the origin to the right. */
export const leaf = (length: number, width: number) =>
  `M0 0C${n(length * 0.25)} ${n(-width)} ${n(length * 0.7)} ${n(-width)} ${n(length)} 0C${n(length * 0.7)} ${n(width)} ${n(length * 0.25)} ${n(width)} 0 0Z`;

// --- Filters ----------------------------------------------------------------

const FILTER_BOX = 'x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB"';

/** Embossed relief, lit from the top left. */
export function relief(
  id: string,
  options: { depth: number; blur: number; shine: number; gloss?: number; light?: string },
): string {
  const { depth, blur, shine, gloss = 24, light = "#ffffff" } = options;
  return (
    `<filter id="${id}" ${FILTER_BOX}>` +
    `<feGaussianBlur in="SourceAlpha" stdDeviation="${blur}" result="h"/>` +
    `<feDiffuseLighting in="h" surfaceScale="${depth}" diffuseConstant="1.15" lighting-color="#ffffff" result="d"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting>` +
    `<feComposite in="SourceGraphic" in2="d" operator="arithmetic" k1="1.12" result="c"/>` +
    `<feSpecularLighting in="h" surfaceScale="${depth}" specularConstant="${shine}" specularExponent="${gloss}" lighting-color="${light}" result="s"><feDistantLight azimuth="235" elevation="48"/></feSpecularLighting>` +
    `<feComposite in="c" in2="s" operator="arithmetic" k2="1" k3="1" result="l"/>` +
    `<feComposite in="l" in2="SourceAlpha" operator="in"/></filter>`
  );
}

/** Soft shadow below single parts. */
export const shadow = (id: string, blur: number, dy: number, opacity: number) =>
  `<filter id="${id}" ${FILTER_BOX}><feDropShadow dx="0" dy="${dy}" stdDeviation="${blur}" flood-color="#000" flood-opacity="${opacity}"/></filter>`;

/** Adds fine material grain (paper, felt, dough) to an area. */
export function grain(id: string, frequency: string, amount: number, seed = 1): string {
  return (
    `<filter id="${id}" ${FILTER_BOX}>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="4" seed="${seed}" result="t"/>` +
    `<feColorMatrix in="t" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${amount * 2.4} 0 0 0 ${-amount * 0.9}" result="k"/>` +
    `<feComposite in="k" in2="SourceAlpha" operator="in" result="g"/>` +
    `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/></feMerge></filter>`
  );
}
