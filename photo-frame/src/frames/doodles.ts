import { darken, heartPath, lighten, mix, n, photoSize, place, random, rectPath, ring, shadow } from "./draw";
import { type FrameDesign, HAND, SANS } from "./types";


// --- Ink doodle ---------------------------------------------------------------

export const doodle: FrameDesign = {
  id: "doodle",
  name: "Ink doodle",
  kind: "romantic",
  accent: "#e0314b",
  draw({ accent, ratio, hasCaption }) {
    const { w, h } = photoSize(ratio);
    const [margin, border] = [66, 92];
    const foot = hasCaption ? 60 : 0;
    const [x, y] = [margin + border, margin + border];
    const [cw, ch] = [w + 2 * border, h + 2 * border + foot];
    const next = random(5);
    const ink = "#2b2a33";

    /** A pen line that curls into a small loop every now and then. */
    const penLine = (x1: number, y1: number, x2: number, y2: number, loops: number) => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      const [ux, uy] = [(x2 - x1) / length, (y2 - y1) / length];
      const point = (along: number, across: number) => `${n(x1 + ux * along - uy * across)} ${n(y1 + uy * along + ux * across)}`;
      const phases = [next() * 6, next() * 6];
      const wobble = (at: number) => 4 * Math.sin(at / 90 + phases[0]!) + 2.5 * Math.sin(at / 37 + phases[1]!);
      const points = [point(0, 0)];
      let at = 0;
      for (let i = 1; i <= loops + 1; i++) {
        const stop = i > loops ? length : (length * i) / (loops + 1) - 26;
        for (; at < stop; at += 12) points.push(point(at, wobble(at)));
        if (i > loops) break;
        // Cursive "e": the pen runs on while it turns once.
        for (let k = 0; k <= 24; k++) {
          const turn = (k / 24) * 2 * Math.PI;
          points.push(point(at + (52 * k) / 24 + 25 * Math.sin(turn), wobble(at) - 19 * (1 - Math.cos(turn))));
        }
        at += 52;
      }
      return `M${points.join("L")}`;
    };
    /** Heart coloured in with quick pen strokes. */
    const scribbled = (size: number, id: string) => {
      const strokes = Array.from({ length: 9 }, (_, i) => {
        const t = -1.15 + i * 0.29;
        return `${i ? "L" : "M"}${n(t * size - size * 0.4)} ${n(size)}L${n(t * size + size * 0.5)} ${n(-size)}`;
      }).join("");
      const d = heartPath(0, 0, size);
      return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${lighten(accent, 0.82)}"/><path d="${strokes}" clip-path="url(#${id})" fill="none" stroke="${accent}" stroke-width="${n(size * 0.17)}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${accent}" stroke-width="6" stroke-linejoin="round"/>`;
    };
    const [l, t, r, b] = [margin + 40, margin + 40, margin + cw - 40, margin + ch - 40];
    const lines = [
      penLine(l + 86, t, r - 14, t + 4, 3), penLine(r, t + 22, r - 4, b - 106, 2),
      penLine(r - 96, b, l + 12, b - 4, hasCaption ? 0 : 3), penLine(l, b - 24, l + 4, t + 96, 2),
    ].map((d) => `<path d="${d}"/>`).join("");
    const card = rectPath(margin, margin, cw, ch, 10);
    const opening = rectPath(x, y, w, h, 4);
    const spark = (sx: number, sy: number, a: number) => place(`<path d="M0 -13V-28M11 -7L23 -16M-11 -7L-23 -16"/>`, sx, sy, a);
    return {
      width: cw + 2 * margin, height: ch + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: card,
      front:
        `<path d="${ring(card, opening)}" fill-rule="evenodd" fill="#fffefa"/>` +
        `<g fill="none" stroke="${ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${lines}<path d="${rectPath(x - 9, y - 7, w + 17, h + 15, 5)}" stroke-width="4"/>` +
        `${spark(l + 14, t - 38, -38)}${spark(r + 4, b + 30, 142)}</g>` +
        place(scribbled(56, "a"), l + 16, t + 28, -16) + place(scribbled(26, "b"), l + 4, t + 108, 14) +
        place(scribbled(50, "c"), r - 22, b - 34, 15) + place(scribbled(24, "d"), r - 100, b - 8, -20) + place(scribbled(22, "e"), r + 2, b - 118, -10),
      caption: { x: margin + cw / 2, y: y + h + border / 2 + foot / 2 + 2, width: w * 0.8, size: 62, color: ink, font: HAND },
    };
  },
};

// --- Watercolour balloons -------------------------------------------------------

/** Pigment that pools at the edges and thins out in the middle. */
const wash = (id: string, seed: number, wobble: number) =>
  `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">` +
  `<feTurbulence type="fractalNoise" baseFrequency="0.014" numOctaves="4" seed="${seed}" result="t"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="t" scale="${wobble}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
  `<feColorMatrix in="t" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 2.6 0 0 -0.95" result="light"/><feComposite in="light" in2="d" operator="in" result="bloom"/>` +
  `<feMorphology in="d" operator="erode" radius="2.5" result="e"/><feGaussianBlur in="e" stdDeviation="3.5" result="soft"/><feComposite in="d" in2="soft" operator="out" result="edge"/>` +
  `<feColorMatrix in="edge" values=".72 0 0 0 0  0 .62 0 0 0  0 0 .72 0 0  0 0 0 .75 0" result="rim"/>` +
  `<feMerge><feMergeNode in="d"/><feMergeNode in="bloom"/><feMergeNode in="rim"/></feMerge></filter>`;

const CAT = "M-44 92C-56 40 -40 4 -24 -8C-32 -22 -34 -42 -32 -62L-13 -47C-5 -50 5 -50 13 -47L32 -62C34 -42 32 -22 24 -8C40 4 56 40 44 92Z";

export const aquarell: FrameDesign = {
  id: "aquarell",
  name: "Watercolour balloons",
  kind: "romantic",
  accent: "#ee6f91",
  draw({ accent, ratio, hasCaption }) {
    const { w, h } = photoSize(ratio);
    const [mx, my] = [190, 176];
    const foot = hasCaption ? 40 : 0;
    const [r, b] = [mx + w, my + h];
    const next = random(31);
    const opening = rectPath(mx, my, w, h, 34);

    // The frame is a bank of clouds: overlapping puffs along all four sides.
    const tones = [lighten(accent, 0.72), mix(accent, "#ffe1c4", 0.82), mix(accent, "#d9d3f5", 0.86), lighten(accent, 0.84)];
    const puffs: string[] = [];
    const base: string[] = [];
    const puff = (px: number, py: number, i: number) => {
      const size = 74 + next() * 24;
      base.push(`<circle cx="${n(px)}" cy="${n(py)}" r="${n(size)}"/>`);
      puffs.push(`<circle cx="${n(px)}" cy="${n(py)}" r="${n(size)}" fill="${tones[i % tones.length]}"/>`);
    };
    const [cols, rows] = [Math.round(w / 96), Math.round(h / 96)];
    for (let i = 0; i <= cols; i++) {
      puff(mx + (w * i) / cols, my - 34, i);
      puff(mx + (w * i) / cols, b + 40 + foot, i + 1);
    }
    for (let i = 1; i < rows; i++) {
      puff(mx - 36, my + (h * i) / rows, i + 2);
      puff(r + 36, my + (h * i) / rows, i);
    }
    if (foot) {
      puff(mx - 36, b + 4, 1);
      puff(r + 36, b + 4, 2);
    }
    if (foot) base.push(`<path d="${rectPath(mx - 40, b - 4, w + 80, foot + 40)}"/>`);

    const knot = { x: mx - 74, y: b - 40 };
    const balloons = [
      { x: mx - 92, y: my + 58, s: 62, c: accent }, { x: mx + 6, y: my - 42, s: 70, c: mix(accent, "#b987d9", 0.6) },
      { x: mx - 108, y: my - 70, s: 54, c: mix(accent, "#ffb36b", 0.68) }, { x: mx + 112, y: my - 92, s: 50, c: lighten(accent, 0.22) },
    ];
    const strings = balloons.map(({ x, y, s }) => `<path d="M${n(x)} ${n(y + s * 0.95)}C${n(x - 14)} ${n(y + 190)} ${n(knot.x + 26)} ${n(knot.y - 180)} ${knot.x} ${knot.y}"/>`).join("");
    const hearts = balloons
      .map(({ x, y, s, c }, i) => `<g filter="url(#w${i % 2})"><path d="${heartPath(x, y, s)}M${x - 8} ${n(y + s * 1.06)}L${x} ${n(y + s * 0.9)}L${x + 8} ${n(y + s * 1.06)}Z" fill="${c}"/></g><path d="M${n(x - s * 0.66)} ${n(y - s * 0.36)}Q${n(x - s * 0.62)} ${n(y - s * 0.7)} ${n(x - s * 0.36)} ${n(y - s * 0.72)}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".85"/>`)
      .join("");
    const [gx, gy] = [r - 86, b + 2];
    const cats =
      `<g filter="url(#w1)"><path d="${CAT}" transform="translate(${gx - 52} ${gy})" fill="#6b5a78"/><path d="${CAT}" transform="translate(${gx + 52} ${gy + 4}) scale(.94)" fill="#d98a5b"/></g>` +
      `<g fill="none" stroke-width="13" stroke-linecap="round"><path d="M${gx - 60} ${gy + 84}C${gx - 60} ${gy + 34} ${gx - 6} ${gy + 26} ${gx} ${gy + 66}" stroke="#4f4160"/><path d="M${gx + 60} ${gy + 84}C${gx + 60} ${gy + 34} ${gx + 6} ${gy + 26} ${gx} ${gy + 66}" stroke="#b96b3e"/></g>`;
    const stars = [[0.42, my - 92], [0.68, my - 58], [0.9, my - 98]].map(([t, sy]) => place(`<path d="M0 -17Q3 -3 17 0Q3 3 0 17Q-3 3 -17 0Q-3 -3 0 -17Z" fill="#f6b84a"/>`, mx + w * t!, sy!, 0, 1.1)).join("");
    const drops = [[r + 50, 0.24, 24], [r + 66, 0.44, 16], [r + 40, 0.6, 20]].map(([px, t, s]) => place(`<path d="${heartPath(0, 0, s!)}" fill="${lighten(accent, 0.18)}"/>`, px!, my + h * t!, (t! - 0.4) * 70)).join("");
    return {
      width: w + 2 * mx, height: h + 2 * my + foot,
      photo: { x: mx, y: my, w, h }, clip: opening,
      outline: rectPath(mx - 112, my - 110, w + 224, h + 232 + foot, 80), shadow: rectPath(mx - 90, my - 88, w + 180, h + 190 + foot, 80),
      front:
        `<defs>${wash("w0", 4, 16)}${wash("w1", 9, 10)}<mask id="m"><rect width="100%" height="100%" fill="#fff"/><path d="${opening}" fill="#000"/></mask></defs>` +
        `<g mask="url(#m)"><g fill="#fffaf6">${base.join("")}</g>${puffs.map((p, i) => `<g filter="url(#w${i % 2})" opacity=".85">${p}</g>`).join("")}</g>` +
        `<path d="${opening}" fill="none" stroke="#fffaf6" stroke-width="12"/>` +
        `<g fill="none" stroke="#7d6a72" stroke-width="3">${strings}</g>${hearts}<g filter="url(#w1)">${drops}</g>${stars}${cats}` +
        place(`<path d="M0 0C-26 -20 -34 4 0 0C34 4 26 -20 0 0M0 0L-13 24M0 0L15 22" fill="none" stroke="${darken(accent, 0.2)}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`, knot.x, knot.y),
      caption: { x: mx + w * 0.4, y: b + 58 + foot / 2, width: w * 0.62, size: 62, color: "#6d4456", font: HAND },
    };
  },
};

// --- Mixtape stickers -------------------------------------------------------------

export const mixtape: FrameDesign = {
  id: "mixtape",
  name: "Mixtape stickers",
  kind: "romantic",
  accent: "#ff7aa2",
  draw({ accent, ratio, hasCaption }) {
    const { w, h } = photoSize(ratio);
    const [margin, band] = [104, 104];
    const [x, y] = [margin + band, margin + band];
    const [ow, oh] = [w + 2 * band, h + 2 * band];
    const [r, b] = [margin + ow, margin + oh];
    const [line, teal, yellow, cream] = ["#231b2e", "#2fb5ac", "#ffd04d", "#fff6e6"];
    const outer = rectPath(margin, margin, ow, oh, 52);
    const opening = rectPath(x, y, w, h, 20);
    const pen = `stroke="${line}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
    /** Die-cut look: white rim around the inked drawing. */
    const sticker = (rim: string, art: string) => `<g filter="url(#s)"><path d="${rim}" fill="#fff" stroke="#fff" stroke-width="26" stroke-linejoin="round"/></g>${art}`;

    const tapeBody = rectPath(-128, -80, 256, 160, 18);
    const reel = (cx: number) => `<circle cx="${cx}" cy="6" r="25" fill="#fff" ${pen}/>${[0, 60, 120].map((a) => `<path d="M-15 0H15" transform="translate(${cx} 6) rotate(${a})" ${pen}/>`).join("")}`;
    const cassette = sticker(tapeBody,
      `<path d="${tapeBody}" fill="${teal}" ${pen}/><path d="${rectPath(-106, -62, 212, 104, 10)}" fill="${cream}" ${pen}/><path d="M-103 -38H103" stroke="${accent}" stroke-width="12"/>` +
      `<path d="${rectPath(-66, -24, 132, 60, 30)}" fill="${line}"/>${reel(-37)}${reel(37)}<path d="${heartPath(0, 5, 12)}" fill="${accent}"/><path d="M-70 78L-58 52H58L70 78" fill="${darken(teal, 0.25)}" ${pen}/>`);

    const lens = (cx: number, a: number) => place(`<path d="${heartPath(0, 0, 52)}" fill="${accent}" ${pen}/><path d="${heartPath(0, 0, 36)}" fill="${darken(accent, 0.62)}"/><path d="M-22 -14L-4 -24M-20 4L10 -14" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8"/>`, cx, 0, a);
    const glassesRim = `${heartPath(-60, 0, 52)}${heartPath(60, 0, 52)}`;
    const glasses = sticker(glassesRim, `<path d="M-14 -16Q0 -30 14 -16" fill="none" ${pen} style="stroke-width:12"/>${lens(-60, -6)}${lens(60, 6)}`);

    const spiral = Array.from({ length: 56 }, (_, i) => { const a = i * 0.36; const d = 3 + i * 0.94; return `${i ? "L" : "M"}${n(Math.cos(a) * d)} ${n(Math.sin(a) * d - 60)}`; }).join("");
    const lolly = sticker("M-58 -60a58 58 0 1 1 116 0a58 58 0 1 1 -116 0ZM-5 -4H5V122H-5Z",
      `<path d="${rectPath(-7, -8, 14, 132, 7)}" fill="${cream}" ${pen}/><circle cy="-60" r="58" fill="${yellow}" ${pen}/><path d="${spiral}" fill="none" stroke="${accent}" stroke-width="13" stroke-linecap="round"/><circle cy="-60" r="58" fill="none" ${pen}/><path d="M0 14L-34 -4V34ZM0 14L34 -4V34Z" fill="${teal}" ${pen}/>`);

    const bubbleW = hasCaption ? Math.min(w * 0.62, 430) : 190;
    const bubble = `M${-bubbleW / 2 + 40} -52H${bubbleW / 2 - 40}a40 40 0 0 1 40 40v24a40 40 0 0 1 -40 40H${-bubbleW / 2 + 96}l-46 36l8 -36H${-bubbleW / 2 + 40}a40 40 0 0 1 -40 -40v-24a40 40 0 0 1 40 -40Z`;
    const speech = sticker(bubble, `<path d="${bubble}" fill="${yellow}" ${pen}/>${hasCaption ? "" : [-54, 0, 54].map((cx, i) => `<path d="${heartPath(cx, 2, 20)}" fill="${i === 1 ? teal : accent}" ${pen} style="stroke-width:5"/>`).join("")}`);
    const bolt = `<path d="M8 -44L-24 8H-2L-10 46L26 -10H3Z" fill="${yellow}" ${pen}/>`;

    const dots: string[] = [];
    for (let row = 0; row * 34 < oh; row++) for (let col = 0; col * 34 < ow; col++) dots.push(`<circle cx="${margin + 17 + col * 34 + (row % 2) * 17}" cy="${margin + 17 + row * 34}" r="6"/>`);
    const speechAt = { x: margin + bubbleW / 2 - 14, y: margin + 34 };
    return {
      width: ow + 2 * margin, height: oh + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: outer,
      front:
        `<defs>${shadow("s", 5, 6, 0.35)}<clipPath id="c"><path d="${ring(outer, opening)}" clip-rule="evenodd"/></clipPath></defs>` +
        `<path d="${ring(outer, opening)}" fill-rule="evenodd" fill="${accent}"/><g clip-path="url(#c)" fill="${lighten(accent, 0.45)}">${dots.join("")}</g>` +
        `<path d="${outer}" fill="none" ${pen} style="stroke-width:8"/><path d="${opening}" fill="none" stroke="#fff" stroke-width="16"/><path d="${opening}" fill="none" ${pen}/>` +
        place(speech, speechAt.x, speechAt.y, -4) + place(glasses, r - 98, margin + 52, 13, 0.98) +
        place(cassette, margin + 74, b - 52, -11, 0.98) + place(lolly, r - 30, b - 62, 17) + place(bolt, r - 178, b - 48, 14) + place(bolt, margin + 48, margin + oh * 0.46, -10, 0.86),
      caption: { x: speechAt.x, y: speechAt.y, width: bubbleW - 56, size: 50, color: line, font: SANS, weight: 700 },
    };
  },
};

export const ROMANTIC: readonly FrameDesign[] = [doodle, aquarell, mixtape];
