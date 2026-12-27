import {
  circlePath, darken, grain, heartPath, heartSamples, inNotch, leaf, lighten, mix, n, outward, place, random, relief, shadow,
} from "./draw";
import { type CaptionSlot, type FrameDesign, HAND, SCRIPT, SERIF } from "./types";

const MINI_HEART = heartPath(0, 0, 10);

function photoBox(cx: number, cy: number, r: number) {
  return { x: cx - r, y: cy - r, w: r * 2, h: r * 1.96 };
}

/** Caption on the photo: in the wide part of the heart, white with a shadow. */
function captionOnPhoto(cx: number, cy: number, r: number, font: string): CaptionSlot {
  return {
    x: cx, y: cy + r * 0.24, width: r * 1.05, size: r * 0.13, color: "#ffffff", font,
    shadow: "0 .06em .3em rgba(0,0,0,.75)",
  };
}

// --- 1. Paper cut -----------------------------------------------------------

const BIRD =
  "M-20 20C-48 16 -50 -14 -20 -23C-5 -27 6 -31 10 -42C15 -59 39 -58 43 -39L60 -31L43 -27C43 4 16 26 -20 20Z" +
  "M-30 12L-84 -14L-73 3L-90 9L-73 17L-82 32L-32 21Z";
const WING = "M-30 1C-20 -16 4 -18 18 -10C8 6 -12 14 -30 1Z";
const TULIP = "M0 0L0 -16C-16 -18 -18 -34 -14 -48L-5 -37L0 -52L5 -37L14 -48C18 -34 16 -18 0 -16Z";
const FIR = "M-3 0V-10H-22L-8 -28H-17L-5 -46H-11L0 -66L11 -46H5L17 -28H8L22 -10H3V0Z";

export const scherenschnitt: FrameDesign = {
  id: "scherenschnitt",
  name: "Paper cut",
  kind: "heart",
  accent: "#17140f",
  draw({ accent }) {
    const [cx, cy, inner, outer] = [600, 590, 315, 535];
    const paper = "#fffdf6";

    // Only the right half is "cut", the left one is its folded counterpart.
    const vine = heartSamples(cx, cy + 6, 422, 132).slice(19, 63);
    const cut: string[] = [`<path d="M${vine.map((p) => `${n(p.x)} ${n(p.y)}`).join("L")}" fill="none" stroke="${accent}" stroke-width="7"/>`];
    vine.forEach((p, i) => {
      if (i > 41) return;
      const side = i % 2 ? 1 : -1;
      if (i % 10 === 4) {
        const at = outward(p, 8);
        cut.push(place(`<path d="${TULIP}"/>`, at.x, at.y, p.angle, p.y < cy ? 1.2 : 0.8));
        const heart = outward(p, -46);
        cut.push(place(`<path d="${MINI_HEART}"/>`, heart.x, heart.y, p.angle, 1.7));
      } else if (i % 10 !== 3 && i % 10 !== 5) {
        cut.push(place(`<path d="${leaf(46, 11)}"/>`, p.x, p.y, p.angle + side * 48));
        cut.push(place(`<path d="${leaf(26, 6)}"/>`, p.x, p.y, p.angle - side * 58));
      }
    });
    const bird = `<g transform="scale(-1 1)"><path d="${BIRD}"/><path d="${WING}" fill="${paper}"/><circle cx="28" cy="-41" r="3.6" fill="${paper}"/></g>`;
    cut.push(place(bird, cx + 188, cy - 398, -6, 1.12), place(`<path d="${leaf(40, 9)}"/>`, cx + 96, cy - 330, -78), place(`<path d="${leaf(40, 9)}"/>`, cx + 96, cy - 330, -20));
    cut.push(place(`<path d="${FIR}"/>`, cx + 38, cy + 408, 0, 0.95), place(`<path d="${FIR}"/>`, cx + 82, cy + 366, 0, 0.7));
    const half = `<g id="h" fill="${accent}">${cut.join("")}</g>`;

    const teeth = heartSamples(cx, cy, outer - 22, 116)
      .map((p) => place(`<circle r="8.5"/>`, outward(p, -11).x, outward(p, -11).y))
      .join("");
    const lace = heartSamples(cx, cy, inner + 14, 84)
      .map((p) => `<circle cx="${n(outward(p, 12).x)}" cy="${n(outward(p, 12).y)}" r="7"/>`)
      .join("");

    return {
      width: 1200, height: 1190,
      photo: photoBox(cx, cy, inner), clip: heartPath(cx, cy, inner), outline: heartPath(cx, cy, outer),
      front:
        `<defs>${grain("p", "0.7", 0.07)}${shadow("s", 3, 3, 0.35)}` +
        `<mask id="m"><rect width="1200" height="1190" fill="#fff"/><path d="${heartPath(cx, cy, inner)}" fill="#000"/></mask></defs>` +
        `<g mask="url(#m)"><path d="${heartPath(cx, cy, outer)}" fill="${paper}" filter="url(#p)"/>` +
        `<g filter="url(#s)">${half}<use href="#h" transform="translate(${2 * cx} 0) scale(-1 1)"/>` +
        `<path d="${heartPath(cx, cy, outer - 15)}" fill="none" stroke="${accent}" stroke-width="13"/><g fill="${accent}">${teeth}${lace}</g>` +
        place(`<path d="${MINI_HEART}" fill="${accent}"/>`, cx, cy - 330, 0, 3.6) +
        place(`<path d="${MINI_HEART}" fill="${accent}"/>`, cx, cy + 352, 0, 2.6) +
        `</g></g><path d="${heartPath(cx, cy, inner)}" fill="none" stroke="${accent}" stroke-width="14"/>`,
      caption: captionOnPhoto(cx, cy, inner, SERIF),
    };
  },
};

// --- 2. Rose wreath ----------------------------------------------------------

function rose(color: string, next: () => number): string {
  const petals: string[] = [];
  const rings = [
    { count: 7, distance: 27, size: 23, shade: darken(color, 0.24) },
    { count: 6, distance: 19, size: 20, shade: darken(color, 0.08) },
    { count: 5, distance: 11, size: 16, shade: lighten(color, 0.1) },
    { count: 4, distance: 5, size: 11, shade: lighten(color, 0.26) },
  ];
  for (const { count, distance, size, shade } of rings) {
    const start = next() * 360;
    for (let i = 0; i < count; i++) {
      const angle = start + (i * 360) / count;
      petals.push(
        `<g transform="rotate(${n(angle)})"><ellipse cx="${distance}" rx="${size}" ry="${n(size * 1.12)}" fill="${shade}"/>` +
          `<path d="M${n(distance + size * 0.86)} ${n(-size * 0.5)}q${n(size * 0.26)} ${n(size * 0.5)} 0 ${size}" fill="none" stroke="${lighten(shade, 0.35)}" stroke-width="2.2" stroke-linecap="round" opacity=".75"/></g>`,
      );
    }
  }
  petals.push(`<path d="M-6 2a6.5 6.5 0 1 1 7 6M-2 1a3 3 0 1 1 3 3" fill="none" stroke="${darken(color, 0.42)}" stroke-width="2.4" stroke-linecap="round"/>`);
  return petals.join("");
}

function blossom(color: string): string {
  const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="11" rx="11" ry="8.5" fill="${color}" transform="rotate(${a})"/>`);
  return `${petals.join("")}<circle r="6" fill="#e9b23c"/>`;
}

export const rosenkranz: FrameDesign = {
  id: "rosenkranz",
  name: "Rose wreath",
  kind: "heart",
  accent: "#c8405d",
  draw({ accent }) {
    const [cx, cy, r] = [600, 580, 430];
    const next = random(11);
    const greens = ["#33553a", "#4a7550", "#6c9468", "#2b4732"];
    const leaves = heartSamples(cx, cy, r + 6, 150).map((p) => {
      const at = outward(p, (next() - 0.5) * 46);
      const length = 62 + next() * 48;
      const angle = p.angle + (next() < 0.62 ? -1 : 1) * (24 + next() * 66);
      const fill = greens[Math.floor(next() * greens.length)]!;
      return place(`<path d="${leaf(length, length * 0.24)}" fill="${fill}"/><path d="M4 0H${n(length * 0.86)}" stroke="${lighten(fill, 0.3)}" stroke-width="1.8"/>`, at.x, at.y, angle);
    });
    const palette = [accent, lighten(accent, 0.5), mix(accent, "#f4b9a2", 0.45), darken(accent, 0.22), lighten(accent, 0.74)];
    const roses = heartSamples(cx, cy, r, 32).map((p, i) => {
      const big = i % 4 === 0;
      const at = outward(p, big ? 4 : i % 2 ? 24 : -20);
      return place(rose(palette[i % palette.length]!, next), at.x, at.y, 0, (big ? 1.45 : 0.94) + next() * 0.16);
    });
    const small = heartSamples(cx, cy, r + 3, 38).map((p, i) => {
      const at = outward(p, (i % 2 ? 1 : -1) * (40 + next() * 14));
      return i % 3 === 0
        ? place(`<circle r="7" fill="${darken(accent, 0.35)}"/><circle cx="-2" cy="-2.5" r="2.2" fill="#fff" opacity=".7"/>`, at.x, at.y)
        : place(blossom("#fff8f2"), at.x, at.y, next() * 72, 0.8 + next() * 0.4);
    });
    return {
      width: 1200, height: 1140,
      photo: photoBox(cx, cy, r), clip: heartPath(cx, cy, r), outline: heartPath(cx, cy, r + 62),
      front: `<defs>${shadow("s", 5, 5, 0.45)}${shadow("t", 3, 3, 0.4)}</defs><g filter="url(#s)">${leaves.join("")}</g><g>${small.map((s) => `<g filter="url(#t)">${s}</g>`).join("")}</g>${roses.map((s) => `<g filter="url(#s)">${s}</g>`).join("")}`,
      caption: captionOnPhoto(cx, cy, r - 40, SCRIPT),
    };
  },
};

// --- 3. Locket ---------------------------------------------------------------

export const medaillon: FrameDesign = {
  id: "medaillon",
  name: "Gold locket",
  kind: "heart",
  accent: "#cf9a36",
  draw({ accent }) {
    const [cx, cy, r] = [600, 690, 425];
    const beads = heartSamples(cx, cy, r + 26, 104).map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="11.5"/>`).join("");
    const swirl = "M0 0C16 -26 46 -22 46 0C46 14 28 16 26 3M0 0C-16 -26 -46 -22 -46 0C-46 14 -28 16 -26 3";
    const engraving = heartSamples(cx, cy, r + 74, 26, 0.5)
      .filter((p) => !inNotch(p, cx, cy, 70))
      .map((p) => place(`<path d="${swirl}"/><circle cy="-15" r="4"/>`, p.x, p.y, p.angle, 0.78))
      .join("");
    const link = (y: number, flat: boolean) => flat
      ? `<rect x="${cx - 7}" y="${y}" width="14" height="70" rx="7"/>`
      : `<rect x="${cx - 25}" y="${y}" width="50" height="78" rx="25" fill="none" stroke="${accent}" stroke-width="13"/>`;
    const gold = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${lighten(accent, 0.42)}"/><stop offset=".45" stop-color="${accent}"/><stop offset=".7" stop-color="${darken(accent, 0.24)}"/><stop offset="1" stop-color="${lighten(accent, 0.2)}"/></linearGradient>`;
    return {
      width: 1200, height: 1230,
      photo: photoBox(cx, cy, r), clip: heartPath(cx, cy, r), outline: heartPath(cx, cy, r + 118) + circlePath(cx, 300, 60),
      front:
        `<defs>${gold}${relief("a", { depth: 9, blur: 9, shine: 0.9, gloss: 42, light: "#fff3c9" })}${relief("b", { depth: 5, blur: 3, shine: 1, gloss: 40, light: "#fff3c9" })}</defs>` +
        `<g filter="url(#b)" fill="${accent}">${link(20, false)}${link(84, true)}${link(140, false)}${link(202, true)}<rect x="${cx - 46}" y="258" width="92" height="112" rx="44" fill="none" stroke="${accent}" stroke-width="22"/></g>` +
        `<path d="${heartPath(cx, cy, r + 118)}${heartPath(cx, cy, r)}" fill-rule="evenodd" fill="url(#g)" stroke="url(#g)" stroke-width="8" stroke-linejoin="round" filter="url(#a)"/>` +
        `<g fill="none" stroke="${darken(accent, 0.55)}" stroke-width="5.5" stroke-linecap="round" opacity=".8">${engraving}</g>` +
        `<g fill="none" stroke="${lighten(accent, 0.6)}" stroke-width="2" stroke-linecap="round" opacity=".7" transform="translate(2.5 3)">${engraving}</g>` +
        `<g fill="${lighten(accent, 0.12)}" filter="url(#b)">${beads}</g>` +
        `<path d="${heartPath(cx, cy, r + 5)}" fill="none" stroke="${darken(accent, 0.15)}" stroke-width="14" filter="url(#b)"/>`,
      caption: captionOnPhoto(cx, cy, r, SCRIPT),
    };
  },
};

// --- 4. Neon -----------------------------------------------------------------

export const neon: FrameDesign = {
  id: "neon",
  name: "Neon sign",
  kind: "heart",
  accent: "#ff2f7e",
  draw({ accent }) {
    const [cx, cy, r] = [600, 585, 420];
    const second = mix(accent, "#38e1ff", 0.82);
    const tubes = [
      { r: r + 62, color: accent, width: 19 },
      { r: r + 14, color: second, width: 12 },
    ];
    const tube = (t: (typeof tubes)[number]) => {
      const d = heartPath(cx, cy, t.r);
      const line = (color: string, width: number, extra = "") => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
      return (
        line(t.color, t.width * 3.2, 'filter="url(#w)" opacity=".55"') + line(t.color, t.width * 1.7, 'filter="url(#v)" opacity=".9"') +
        line(t.color, t.width) + line(lighten(t.color, 0.55), t.width * 0.62) + line("#ffffff", t.width * 0.3, 'opacity=".95"')
      );
    };
    const clips = heartSamples(cx, cy, r + 38, 12)
      .filter((_, i) => i % 2 === 1)
      .map((p) => place(`<rect x="-9" y="-40" width="18" height="80" rx="8" fill="#23252b"/><rect x="-5" y="-36" width="4" height="72" rx="2" fill="#5b606b"/>`, p.x, p.y, p.angle))
      .join("");
    return {
      width: 1200, height: 1150, flicker: true,
      photo: photoBox(cx, cy, r), clip: heartPath(cx, cy, r - 8), outline: heartPath(cx, cy, r + 76),
      back: `<path d="${heartPath(cx, cy, r + 62)}" fill="#14151c" fill-opacity=".9" stroke="#3b3e49" stroke-width="19"/>${clips}`,
      front: `<defs><filter id="w" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter><filter id="v" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="8"/></filter></defs>${tubes.map(tube).join("")}`,
      caption: { ...captionOnPhoto(cx, cy, r, SCRIPT), color: lighten(accent, 0.75), shadow: `0 0 .18em ${accent}, 0 0 .5em ${accent}, 0 .05em .2em #000` },
    };
  },
};

// --- 5. Gingerbread ----------------------------------------------------------

export const lebkuchen: FrameDesign = {
  id: "lebkuchen",
  name: "Gingerbread",
  kind: "heart",
  accent: "#d42a3c",
  draw({ accent, hasCaption }) {
    const [cx, cy, outer] = [600, 640, 545];
    const [py, r] = [cy - 92, 290];
    const icing = "#fffaf2";
    const edge = heartSamples(cx, cy, outer - 52, 58, 0.5).filter((p) => !inNotch(p, cx, cy, 46));
    const piping = edge
      .map((p) => place(`<path d="M-27 12C-29 -20 29 -20 27 12C19 -2 -19 -2 -27 12Z"/><circle cy="24" r="6"/>`, p.x, p.y, p.angle, 1.08))
      .join("");
    const dots = heartSamples(cx, py, r + 36, 52, 0.5)
      .filter((p) => !inNotch(p, cx, py, 34))
      .map((p) => `<circle cx="${n(p.x)}" cy="${n(p.y)}" r="10"/>`)
      .join("");
    const flower = (color: string) =>
      `${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="17" rx="15" ry="11" fill="${color}" transform="rotate(${a})"/>`).join("")}<circle r="9" fill="#ffd34d"/>`;
    const greenery = [28, 152].map((a) => `<path d="${leaf(56, 15)}" fill="#6fae4e" transform="rotate(${a})"/>`).join("");
    const pink = mix(accent, "#ffb3c4", 0.72);
    const posy = (x: number, y: number, color: string, scale: number, turn: number) =>
      place(greenery + flower(color), cx + x, y, turn, scale);
    const flowers = [-1, 1].map((side) =>
      posy(side * 368, cy - 330, icing, 1.35, side * 24) + posy(side * 408, cy - 226, pink, 0.95, side * 70) + posy(side * 330, cy + 40, pink, 0.95, side * -40)).join("") +
      (hasCaption ? "" : posy(0, cy + 306, icing, 1.7, 0) + posy(-96, cy + 238, pink, 1.05, 20) + posy(96, cy + 238, pink, 1.05, -20));
    const holes = [-1, 1].map((side) => `<circle cx="${cx + side * 150}" cy="${cy - 470}" r="17" fill="#3a1d0d"/>`).join("");
    const ribbon = `<path d="M${cx - 150} ${cy - 470}C${cx - 128} 70 ${cx - 40} 34 ${cx} 34S${cx + 128} 70 ${cx + 150} ${cy - 470}" fill="none" stroke="${accent}" stroke-width="22" stroke-linecap="round"/><path d="M${cx - 150} ${cy - 470}C${cx - 128} 70 ${cx - 40} 34 ${cx} 34S${cx + 128} 70 ${cx + 150} ${cy - 470}" fill="none" stroke="${lighten(accent, 0.4)}" stroke-width="3" stroke-dasharray="9 9"/>`;
    return {
      width: 1200, height: 1210,
      photo: photoBox(cx, py, r), clip: heartPath(cx, py, r), outline: heartPath(cx, cy, outer),
      back: ribbon,
      front:
        `<defs>${relief("d", { depth: 7, blur: 13, shine: 0.22, gloss: 9, light: "#ffd9a8" })}${relief("i", { depth: 5, blur: 3.2, shine: 0.35, gloss: 16 })}${grain("k", "0.13", 0.3, 4)}${shadow("s", 3, 4, 0.45)}` +
        `<mask id="m"><rect width="1200" height="1210" fill="#fff"/><path d="${heartPath(cx, py, r)}" fill="#000"/></mask></defs>` +
        `<g mask="url(#m)"><g filter="url(#d)"><path d="${heartPath(cx, cy, outer)}" fill="#8d4a22" filter="url(#k)"/></g></g>${holes}` +
        `<g filter="url(#s)"><g filter="url(#i)"><g fill="${icing}">${piping}</g><path d="${heartPath(cx, py, r + 8)}" fill="none" stroke="${icing}" stroke-width="18"/><g fill="${lighten(accent, 0.08)}">${dots}</g>${flowers}</g></g>`,
      caption: { x: cx, y: cy + 250, width: 310, size: 80, color: icing, font: SCRIPT, weight: 700, shadow: "0 .05em .02em rgba(60,25,8,.75), 0 .1em .16em rgba(0,0,0,.4)" },
    };
  },
};

// --- 6. Fairy lights ---------------------------------------------------------

export const lichterkette: FrameDesign = {
  id: "lichterkette",
  name: "Fairy lights",
  kind: "heart",
  accent: "#ffb84a",
  draw({ accent }) {
    const [cx, cy, r] = [600, 590, 440];
    const glowId = `glow-${accent.slice(1)}`;
    const wire = heartSamples(cx, cy, r + 26, 220);
    const strand = (phase: number) =>
      `M${wire.map((p, i) => { const at = outward(p, Math.sin(i * 0.72 + phase) * 6.5); return `${n(at.x)} ${n(at.y)}`; }).join("L")}Z`;
    const bulbs = heartSamples(cx, cy, r + 26, 36, 0.5).filter((p) => !inNotch(p, cx, cy, 70));
    const glass = bulbs
      .map((p) => place(`<rect x="-7.5" y="-26" width="15" height="21" rx="3" fill="#24352b"/><path d="M-10 -25C-17 -45 -9 -66 0 -72C9 -66 17 -45 10 -25Z" fill="${lighten(accent, 0.45)}" stroke="${accent}" stroke-width="2.5"/><ellipse cy="-43" rx="4.5" ry="12" fill="#fff"/>`, p.x, p.y, p.angle))
      .join("");
    const glow = [0, 1, 2]
      .map((group) => {
        const lights = bulbs
          .filter((_, i) => i % 3 === group)
          .map((p) => `<circle cx="${n(outward(p, 46).x)}" cy="${n(outward(p, 46).y)}" r="66" fill="url(#${glowId})"/>`)
          .join("");
        return `<g class="twinkle twinkle-${group}">${lights}</g>`;
      })
      .join("");
    return {
      width: 1200, height: 1180,
      photo: photoBox(cx, cy, r), clip: heartPath(cx, cy, r), outline: heartPath(cx, cy, r + 90), shadow: heartPath(cx, cy, r + 24),
      front:
        `<path d="${heartPath(cx, cy, r)}" fill="none" stroke="#fffaf0" stroke-width="16"/>` +
        `<g fill="none" stroke-linejoin="round"><path d="${strand(0)}" stroke="#1c2a22" stroke-width="8"/><path d="${strand(3.1)}" stroke="#38513f" stroke-width="6"/></g>${glass}`,
      live: `<defs><radialGradient id="${glowId}"><stop offset="0" stop-color="${lighten(accent, 0.6)}" stop-opacity=".95"/><stop offset=".3" stop-color="${accent}" stop-opacity=".5"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient></defs>${glow}`,
      caption: captionOnPhoto(cx, cy, r, HAND),
    };
  },
};

// --- 7. Felt -----------------------------------------------------------------

export const filz: FrameDesign = {
  id: "filz",
  name: "Stitched felt",
  kind: "heart",
  accent: "#c93f4e",
  draw({ accent }) {
    const [cx, cy, inner, outer] = [600, 590, 385, 535];
    const thread = "#fbf1de";
    const stitches = heartSamples(cx, cy, outer - 26, 92, 0.5)
      .filter((p) => !inNotch(p, cx, cy, 42))
      .map((p) => {
        const [a, b] = [outward(p, 22), outward(p, -22)];
        return `M${n(a.x)} ${n(a.y)}L${n(b.x)} ${n(b.y)}`;
      })
      .join("");
    const running = heartPath(cx, cy, inner + 30);
    const daisy = (petal: string) =>
      `${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="${leaf(38, 9)}" fill="${petal}" transform="rotate(${a})"/>`).join("")}<circle r="10" fill="#f0b63a"/>`;
    const button = (color: string) =>
      `<circle r="31" fill="${color}"/><circle r="22" fill="none" stroke="${darken(color, 0.2)}" stroke-width="3"/>${[[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#3b2a22"/>`).join("")}<path d="M-7 -7L7 7M7 -7L-7 7" stroke="${accent}" stroke-width="3.6"/>`;
    return {
      width: 1200, height: 1190,
      photo: photoBox(cx, cy, inner), clip: heartPath(cx, cy, inner), outline: heartPath(cx, cy, outer),
      front:
        `<defs>${grain("f", "0.11 0.2", 0.4, 9)}${relief("a", { depth: 6, blur: 10, shine: 0.06, gloss: 5 })}${relief("b", { depth: 3, blur: 1.8, shine: 0.2 })}${shadow("s", 2.5, 3, 0.5)}` +
        `<mask id="m"><rect width="1200" height="1190" fill="#fff"/><path d="${heartPath(cx, cy, inner)}" fill="#000"/></mask></defs>` +
        `<g mask="url(#m)"><g filter="url(#a)"><path d="${heartPath(cx, cy, outer)}" fill="${accent}" filter="url(#f)"/></g></g>` +
        `<g filter="url(#s)"><g filter="url(#b)" fill="none" stroke="${thread}" stroke-width="7.5" stroke-linecap="round"><path d="${stitches}"/><path d="${heartPath(cx, cy, outer - 4)}" stroke-width="7"/><path d="${running}" stroke-dasharray="25 17" stroke-width="7"/></g></g>` +
        `<g filter="url(#s)">${place(daisy(thread), cx - 372, cy - 408, 10, 1.05)}${place(daisy(lighten(accent, 0.62)), cx - 298, cy - 452, 30, 0.7)}${place(`<g filter="url(#b)">${button("#f3e3c3")}</g>`, cx + 352, cy - 420, 14)}${place(`<g filter="url(#b)">${button("#86a9a5")}</g>`, cx + 418, cy - 362, 40, 0.74)}</g>`,
      caption: captionOnPhoto(cx, cy, inner, HAND),
    };
  },
};

// --- 8. Pixel ----------------------------------------------------------------

/** # outline, o colour, w highlight, . photo */
const PIXELS = [
  "  ####   ####  ",
  " #oooo# #oooo# ",
  "#ow..oo#oo..oo#",
  "#w....ooo....o#",
  "#o...........o#",
  "#o...........o#",
  "#o...........o#",
  "#oo.........oo#",
  " #oo.......oo# ",
  "  #oo.....oo#  ",
  "   #oo...oo#   ",
  "    #oo.oo#    ",
  "     #ooo#     ",
  "      #o#      ",
  "       #       ",
];

export const pixelherz: FrameDesign = {
  id: "pixelherz",
  name: "Pixel heart",
  kind: "heart",
  accent: "#e8303f",
  draw({ accent }) {
    const [cell, left, top] = [74, 45, 40];
    const at = (x: number, y: number, size = cell) => `M${left + x * cell} ${top + y * cell}h${size}v${size}h${-size}Z`;
    const cells = (match: (c: string) => boolean) =>
      PIXELS.flatMap((row, y) => [...row].map((c, x) => (match(c) ? at(x, y) : ""))).join("");
    // Shaded edge: coloured pixels with the outline below or to the right.
    const shade = PIXELS.flatMap((row, y) => [...row].map((c, x) => (c === "o" && (PIXELS[y + 1]?.[x] === "#" || row[x + 1] === "#") && x > 6 ? at(x, y) : ""))).join("");
    return {
      width: 1200, height: 1190,
      photo: { x: left + cell, y: top + cell * 2, w: cell * 13, h: cell * 10 },
      clip: cells((c) => c === "."), outline: cells((c) => c !== " "),
      front: `<g shape-rendering="crispEdges"><path d="${cells((c) => c === "#")}" fill="#16121c"/><path d="${cells((c) => c === "o" || c === "w")}" fill="${accent}"/><path d="${shade}" fill="${darken(accent, 0.32)}"/><path d="${cells((c) => c === "w")}" fill="#fff"/></g>`,
      caption: { x: 600, y: top + cell * 6.6, width: cell * 10, size: 62, color: "#ffffff", font: '"Cascadia Mono","Consolas",monospace', weight: 700, shadow: ".08em .08em 0 #16121c" },
    };
  },
};

export const HEARTS: readonly FrameDesign[] = [scherenschnitt, rosenkranz, medaillon, neon, lebkuchen, lichterkette, filz, pixelherz];
