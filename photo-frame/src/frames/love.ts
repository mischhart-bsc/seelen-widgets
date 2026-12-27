import {
  circlePath, darken, grain, heartPath, leaf, lighten, mix, n, photoSize, place, type Point, random, rectPath, relief, resample, ring, shadow,
} from "./draw";
import { type FrameDesign, HAND, SCRIPT } from "./types";

const HEART = heartPath(0, 0, 50);

// --- Chalk hearts --------------------------------------------------------------

/** Hand-drawn line: slightly shaky, overshooting at the corners. */
function sketch(points: readonly Point[], next: () => number, wobble: number): string {
  return points
    .map((p, i) => {
      const to = points[i + 1];
      if (!to) return "";
      const jitter = () => (next() - 0.5) * wobble;
      const [dx, dy] = [to.x - p.x, to.y - p.y];
      const at = (t: number) => `${n(p.x + dx * t + jitter())} ${n(p.y + dy * t + jitter())}`;
      return `M${at(-0.025)}C${at(0.3)} ${at(0.65)} ${at(1.025)}`;
    })
    .join("");
}

export const kreideherzen: FrameDesign = {
  id: "kreideherzen",
  name: "Chalk hearts",
  kind: "romantic",
  accent: "#e0364f",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, border] = [112, 34];
    const [x, y] = [margin + border, margin + border];
    const next = random(5);
    const [l, t, r, b] = [margin, margin, margin + w + 2 * border, margin + h + 2 * border];
    const corners: Point[] = [{ x: l, y: t }, { x: r, y: t }, { x: r, y: b }, { x: l, y: b }, { x: l, y: t }];
    const opening = rectPath(x, y, w, h, 10);
    const card = rectPath(l, t, r - l, b - t, 16);
    /** Hatched heart: chalk zigzag with the outline on top. */
    const hatched = (color: string) => {
      const strokes = Array.from({ length: 14 }, (_, i) => `${-62 + i * 10} ${i % 2 ? 58 : -62}`);
      return `<g clip-path="url(#hc)"><path d="M${strokes.join("L")}" transform="rotate(24)" stroke="${color}" stroke-width="8.5" fill="none"/></g><path d="${HEART}" stroke="${color}" stroke-width="8" fill="none"/>`;
    };
    const open = (color: string) => `<path d="${HEART}" stroke="${color}" stroke-width="8" fill="#fffdf9"/><path d="${heartPath(3, -2, 31)}" stroke="${color}" stroke-width="5" fill="none"/>`;
    const soft = lighten(accent, 0.42);
    // Two clusters on opposite corners, the others stay calm.
    const hearts =
      place(hatched(accent), l + 14, b - 26, -16, 1.55) + place(open(soft), l + 122, b + 22, 12, 0.86) + place(hatched(soft), l - 28, b - 142, 14, 0.7) + place(open(accent), l + 200, b + 34, -10, 0.48) +
      place(hatched(accent), r - 20, t + 22, 14, 1.25) + place(open(accent), r - 122, t - 20, -14, 0.72) + place(hatched(soft), r + 24, t + 128, -10, 0.62);
    return {
      width: r + margin, height: b + margin,
      photo: { x, y, w, h }, clip: opening, outline: card,
      front:
        `<defs><clipPath id="hc"><path d="${HEART}"/></clipPath><filter id="c" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="9" result="d"/><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="8"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -5 3.5" result="k"/><feComposite in="d" in2="k" operator="in"/></filter>${grain("p", "0.8", 0.05)}</defs>` +
        `<path d="${ring(card, opening)}" fill-rule="evenodd" fill="#fffdf9" filter="url(#p)"/>` +
        `<g filter="url(#c)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${sketch(corners, next, 15)}" stroke="${accent}" stroke-width="10"/><path d="${sketch(corners, next, 24)}" stroke="${soft}" stroke-width="6"/>${hearts}</g>`,
      caption: { x: x + w / 2, y: y + h - 50, width: w * 0.62, size: 54, color: "#ffffff", font: HAND, shadow: "0 .06em .3em rgba(0,0,0,.8)" },
    };
  },
};

// --- Airmail --------------------------------------------------------------------

export const luftpost: FrameDesign = {
  id: "luftpost",
  name: "Airmail with wax seal",
  kind: "romantic",
  accent: "#c9303e",
  draw({ accent, ratio, hasCaption }) {
    const { w, h } = photoSize(ratio);
    const [margin, stripe, pad] = [80, 34, 40];
    const foot = hasCaption ? 128 : 84;
    const [x, y] = [margin + stripe + pad, margin + stripe + pad];
    const [ow, oh] = [w + 2 * (stripe + pad), h + 2 * stripe + pad + foot];
    const [r, b] = [margin + ow, margin + oh];
    const card = rectPath(margin, margin, ow, oh, 12);
    const inner = rectPath(margin + stripe, margin + stripe, ow - 2 * stripe, oh - 2 * stripe, 4);
    const opening = rectPath(x, y, w, h);
    const blue = "#2d5d8f";
    const span = ow + oh;
    const bars = Array.from({ length: Math.ceil(span / 62) }, (_, i) => `<path d="M${margin - oh + i * 62} ${b}l${oh} ${-oh}h30l${-oh} ${oh}Z" fill="${i % 2 ? accent : blue}"/>`).join("");

    // Stamp: perforated edge made of circles, inside a heart above hills.
    const [sw, sh] = [150, 184];
    const teeth = resample([{ x: 0, y: 0 }, { x: sw, y: 0 }, { x: sw, y: sh }, { x: 0, y: sh }], 44).map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="5.4" fill="#000"/>`).join("");
    const stamp =
      `<g filter="url(#s)"><g mask="url(#perf)"><rect width="${sw}" height="${sh}" fill="#fffdf6"/><rect x="14" y="14" width="${sw - 28}" height="${sh - 28}" fill="${mix(accent, "#ffd9c4", 0.72)}"/>` +
      `<path d="M14 142C48 108 72 134 96 118S130 112 136 108V170H14Z" fill="${mix(blue, "#ffffff", 0.35)}"/><path d="M14 156C50 134 92 160 136 138V170H14Z" fill="${blue}"/><path d="${heartPath(75, 78, 40)}" fill="${accent}"/></g></g>`;
    const mark = `<g fill="none" stroke="#28313f" stroke-width="4.5" opacity=".62"><circle r="58"/><circle r="43"/>${[-30, -10, 10, 30].map((d) => `<path d="M-66 ${d}q-22 -13 -44 0t-44 0t-44 0"/>`).join("")}<path d="${heartPath(0, 2, 21)}"/></g>`;
    const wax = darken(accent, 0.12);
    const blob = Array.from({ length: 9 }, (_, i) => { const a = (i * Math.PI * 2) / 9; return `<circle cx="${n(Math.cos(a) * 45)}" cy="${n(Math.sin(a) * 45)}" r="${28 + ((i * 5) % 9)}"/>`; }).join("");
    return {
      width: r + margin, height: b + margin,
      photo: { x, y, w, h }, clip: opening, outline: card,
      front:
        `<defs>${grain("p", "0.7", 0.07)}${shadow("s", 4, 5, 0.4)}${relief("w", { depth: 7, blur: 5, shine: 0.7, gloss: 26 })}${relief("e", { depth: -5, blur: 2.5, shine: 0.35, gloss: 20 })}` +
        `<clipPath id="card"><path d="${ring(card, inner)}" clip-rule="evenodd"/></clipPath><mask id="perf"><rect width="${sw}" height="${sh}" fill="#fff"/>${teeth}</mask></defs>` +
        `<path d="${ring(card, opening)}" fill-rule="evenodd" fill="#fbf4e4" filter="url(#p)"/><g clip-path="url(#card)">${bars}</g>` +
        `<path d="${opening}" fill="none" stroke="#8a7a5c" stroke-opacity=".5" stroke-width="3"/>` +
        place(stamp, r - 172, margin - 26, 6) + place(mark, r - 176, margin + 146, -9, 0.92) +
        `<g filter="url(#s)">${place(`<g filter="url(#w)" fill="${wax}">${blob}<circle r="58"/></g><circle r="47" fill="none" stroke="${darken(wax, 0.3)}" stroke-width="4" opacity=".6"/><path d="${heartPath(0, 3, 29)}" fill="${lighten(wax, 0.12)}" filter="url(#e)"/>`, margin + 62, b - 56, -12, 1.14)}</g>`,
      caption: { x: x + w / 2 + 50, y: y + h + foot / 2 - 2, width: w - 190, size: 64, color: "#2c3444", font: SCRIPT },
    };
  },
};

// --- Sticker album ---------------------------------------------------------------

const strawberry = (red: string) =>
  `<path d="M0 -34C34 -52 66 -28 56 10C48 44 18 70 0 74C-18 70 -48 44 -56 10C-66 -28 -34 -52 0 -34Z" fill="${red}"/>` +
  [[-28, -6], [0, -12], [28, -6], [-16, 18], [16, 18], [0, 44]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="5.6" fill="#ffe08a"/>`).join("") +
  [-150, -120, -90, -60, -30].map((a) => `<path d="${leaf(38, 9)}" transform="translate(0 -34) rotate(${a + (a < -90 ? -30 : a > -90 ? 30 : 0)})" fill="#5fa35a"/>`).join("") + `<path d="M0 -36q2 -16 12 -24" stroke="#5fa35a" stroke-width="7" fill="none" stroke-linecap="round"/>`;

const cloud = `<path d="M-40 18a20 20 0 0 1 2 -40a27 27 0 0 1 50 -8a22 22 0 0 1 28 48Z" fill="#fff"/><path d="M-40 18a20 20 0 0 1 -16 -30a24 24 0 0 0 24 18h66a22 22 0 0 1 6 12Z" fill="#dbe7f5"/>`;

const rainbow =
  ["#f2788b", "#f9b25f", "#fbe07a", "#8fcf9a", "#7fb4e6"].map((c, i) => `<path d="M${-88 + i * 14} 30a${88 - i * 14} ${88 - i * 14} 0 0 1 ${176 - i * 28} 0" fill="none" stroke="${c}" stroke-width="14.5"/>`).join("") +
  place(cloud, -62, 32, 0, 0.82) + place(cloud, 66, 32, 0, 0.82);

const balloons = (colors: readonly string[]) =>
  [[-46, -20, -14, 0.9], [44, -32, 12, 0.86], [0, -66, 0, 1.06]]
    .map(([x, y, a, s], i) => `<path d="M${x} ${y! + 48}Q${x! * 0.3} 70 0 128" stroke="#8d7b86" stroke-width="3.5" fill="none"/>` + place(`<path d="${HEART}" fill="${colors[i]}"/><path d="M-32 -24q3 -14 16 -15" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none" opacity=".85"/>`, x!, y!, a, s))
    .join("") + `<path d="M0 128l-13 -9v18l13 -9l13 -9v18Z" fill="${colors[0]}"/>`;

const cupcake = (icing: string) =>
  `<path d="M-46 8H46L34 66H-34Z" fill="#f4c98f"/>${[-26, -9, 9, 26].map((x) => `<path d="M${x} 10L${n(x * 0.76)} 64" stroke="#dba562" stroke-width="5"/>`).join("")}` +
  `<path d="M-54 10C-64 -12 -44 -26 -36 -26C-38 -48 -14 -58 0 -66C14 -58 38 -48 36 -26C44 -26 64 -12 54 10C40 20 -40 20 -54 10Z" fill="${icing}"/><path d="M-38 -22C-14 -10 16 -12 36 -26M-52 6C-20 16 24 12 52 -4" stroke="${lighten(icing, 0.5)}" stroke-width="6" fill="none" stroke-linecap="round"/>`;

const star = `<path d="${Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2; const r = i % 2 ? 26 : 50; return `${i ? "L" : "M"}${n(Math.cos(a) * r)} ${n(Math.sin(a) * r)}`; }).join("")}Z" fill="#ffd257" stroke="#ffd257" stroke-width="14" stroke-linejoin="round"/>`;

export const stickeralbum: FrameDesign = {
  id: "stickeralbum",
  name: "Sticker album",
  kind: "romantic",
  accent: "#f48fa8",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, band] = [100, 92];
    const [x, y] = [margin + band, margin + band];
    const [ow, oh] = [w + 2 * band, h + 2 * band];
    const [r, b] = [margin + ow, margin + oh];
    const opening = rectPath(x, y, w, h, 44);
    const [cols, rows] = [Math.round(ow / 74), Math.round(oh / 74)];
    const scallops: Point[] = [];
    for (let i = 0; i <= cols; i++) scallops.push({ x: margin + (ow * i) / cols, y: margin }, { x: margin + (ow * i) / cols, y: b });
    for (let i = 1; i < rows; i++) scallops.push({ x: margin, y: margin + (oh * i) / rows }, { x: r, y: margin + (oh * i) / rows });
    const edge = scallops.map((p) => circlePath(p.x, p.y, 40)).join("");
    const pale = lighten(accent, 0.55);
    const strong = darken(mix(accent, "#e8244f", 0.55), 0.04);
    const sticker = (art: string, cx: number, cy: number, angle: number, scale: number) => `<g filter="url(#st)">${place(art, cx, cy, angle, scale)}</g>`;
    const small = (color: string) => `<path d="${HEART}" fill="${color}"/>`;
    return {
      width: r + margin, height: b + margin,
      photo: { x, y, w, h }, clip: opening, outline: rectPath(margin - 34, margin - 34, ow + 68, oh + 68, 40),
      front:
        `<defs><pattern id="dots" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="23" cy="23" r="6.5" fill="${lighten(accent, 0.82)}"/></pattern>` +
        `<mask id="m"><rect width="${r + margin}" height="${b + margin}" fill="#fff"/><path d="${opening}" fill="#000"/></mask>` +
        `<filter id="st" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="8" result="o"/><feGaussianBlur in="o" stdDeviation="2" result="q"/><feColorMatrix in="q" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 9 -3.5" result="white"/><feDropShadow in="white" dx="0" dy="5" stdDeviation="4" flood-color="#5a1f35" flood-opacity=".38" result="base"/><feMerge><feMergeNode in="base"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>` +
        `<g mask="url(#m)"><path d="${edge}" fill="${accent}"/><path d="${rectPath(margin, margin, ow, oh)}" fill="${pale}"/><path d="${rectPath(margin, margin, ow, oh)}" fill="url(#dots)"/><path d="${rectPath(margin, margin, ow, oh)}" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="20 15" stroke-linecap="round"/></g>` +
        `<path d="${opening}" fill="none" stroke="#fff" stroke-width="16"/>` +
        sticker(rainbow, margin + 102, margin + 62, -10, 1.12) + sticker(balloons([strong, mix(accent, "#9d8be0", 0.75), accent]), r - 34, margin + 118, 8, 1.2) +
        sticker(strawberry(strong), margin + 40, b - 58, -14, 1.2) + sticker(cupcake(accent), r - 66, b - 52, 9, 1.28) + sticker(star, margin + ow * 0.5, b - 18, 10, 0.72) +
        sticker(small(strong), margin + 14, margin + oh * 0.5, -14, 0.8) + sticker(small(accent), margin + 58, margin + oh * 0.5 + 74, 12, 0.48) + sticker(small(strong), r - 10, margin + oh * 0.62, 12, 0.62) +
        sticker(small(strong), margin + ow * 0.56, margin + 10, 10, 0.6) + sticker(small(accent), margin + ow * 0.47, margin + 20, -14, 0.44),
      caption: { x: x + w / 2, y: y + h - 74, width: w * 0.66, size: 58, color: "#ffffff", font: HAND, shadow: "0 .06em .3em rgba(0,0,0,.8)" },
    };
  },
};

export const LOVE: readonly FrameDesign[] = [kreideherzen, luftpost, stickeralbum];
