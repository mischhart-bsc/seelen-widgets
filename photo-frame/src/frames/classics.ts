import {
  circlePath, darken, grain, leaf, lighten, mix, n, photoSize, place, random, rectPath, relief, ring, shadow,
} from "./draw";
import { type CaptionSlot, type FrameDesign, HAND, SANS, SCRIPT, SERIF } from "./types";

function captionAtBottom(x: number, y: number, w: number, h: number, font: string): CaptionSlot {
  return { x: x + w / 2, y: y + h - 58, width: w * 0.86, size: 52, color: "#ffffff", font, shadow: "0 .06em .3em rgba(0,0,0,.8)" };
}

const svgDefs = (...parts: string[]) => `<defs>${parts.join("")}</defs>`;

// --- Walnut with mat -----------------------------------------------------------

export const nussbaum: FrameDesign = {
  id: "nussbaum",
  name: "Walnut with mat",
  kind: "classic",
  accent: "#6d4529",
  draw({ accent, ratio, hasCaption }) {
    const { w, h } = photoSize(ratio);
    const [margin, wood, mat] = [50, 74, 104];
    const [x, y] = [margin + wood + mat, margin + wood + mat];
    const foot = hasCaption ? 46 : 0;
    const [ow, oh] = [w + 2 * (wood + mat), h + 2 * (wood + mat) + foot];
    const [l, t, rgt, b] = [margin, margin, margin + ow, margin + oh];
    const side = (points: number[][], fill: string) => `<path d="M${points.map((p) => p.join(" ")).join("L")}Z" fill="${fill}"/>`;
    const horizontal =
      side([[l, t], [rgt, t], [rgt - wood, t + wood], [l + wood, t + wood]], lighten(accent, 0.1)) +
      side([[l, b], [rgt, b], [rgt - wood, b - wood], [l + wood, b - wood]], darken(accent, 0.06));
    const vertical =
      side([[l, t], [l + wood, t + wood], [l + wood, b - wood], [l, b]], accent) +
      side([[rgt, t], [rgt - wood, t + wood], [rgt - wood, b - wood], [rgt, b]], darken(accent, 0.14));
    const opening = rectPath(x, y, w, h);
    const matArea = ring(rectPath(l + wood, t + wood, ow - 2 * wood, oh - 2 * wood), opening);
    return {
      width: ow + 2 * margin, height: oh + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: rectPath(l, t, ow, oh),
      front:
        svgDefs(
          grain("gh", "0.006 0.16", 0.75, 7), grain("gv", "0.16 0.006", 0.75, 7), grain("p", "0.8", 0.05),
          `<filter id="in" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="11"/></filter>`,
          `<clipPath id="mat"><path d="${matArea}" clip-rule="evenodd"/></clipPath>`,
        ) +
        `<path d="${matArea}" fill-rule="evenodd" fill="#fbf9f4" filter="url(#p)"/>` +
        `<g clip-path="url(#mat)"><path d="${rectPath(l + wood - 8, t + wood - 8, ow - 2 * wood + 16, oh - 2 * wood + 16)}" fill="none" stroke="#1c0f06" stroke-width="30" opacity=".5" filter="url(#in)"/></g>` +
        `<path d="${rectPath(x - 5, y - 5, w + 10, h + 10)}" fill="none" stroke="#d9d3c6" stroke-width="10"/><path d="M${x - 10} ${y + h + 10}V${y - 10}H${x + w + 10}" fill="none" stroke="#b3ab9b" stroke-width="3"/>` +
        `<g filter="url(#gh)">${horizontal}</g><g filter="url(#gv)">${vertical}</g>` +
        `<path d="M${l} ${t}l${wood} ${wood}M${rgt} ${t}l${-wood} ${wood}M${l} ${b}l${wood} ${-wood}M${rgt} ${b}l${-wood} ${-wood}" stroke="${darken(accent, 0.6)}" stroke-width="2.5" opacity=".8"/>` +
        `<path d="${rectPath(l + 4, t + 4, ow - 8, oh - 8)}" fill="none" stroke="${lighten(accent, 0.45)}" stroke-width="5" opacity=".55"/>` +
        `<path d="${rectPath(l + wood - 5, t + wood - 5, ow - 2 * wood + 10, oh - 2 * wood + 10)}" fill="none" stroke="#c9a15c" stroke-width="9"/><path d="${rectPath(l + wood, t + wood, ow - 2 * wood, oh - 2 * wood)}" fill="none" stroke="#5e431a" stroke-width="2.5"/>`,
      caption: { x: x + w / 2, y: y + h + 72, width: w * 0.9, size: 46, color: "#4b4338", font: SERIF },
    };
  },
};

// --- Baroque ------------------------------------------------------------------

/** Acanthus corner: leaves fan out, two scrolls run along the sides. */
function baroqueCorner(gold: string): string {
  const fan = [-8, 10, 28, 45, 62, 80, 98]
    .map((a, i) => `<path d="${leaf(i === 3 ? 176 : 138 - Math.abs(i - 3) * 10, 21)}" transform="rotate(${a})" fill="${i % 2 ? gold : lighten(gold, 0.18)}"/>`)
    .join("");
  const volute =
    `<path d="M20 26C96 -34 214 -40 262 6C292 40 262 82 226 70C200 60 206 30 228 34" fill="none" stroke="${gold}" stroke-width="21" stroke-linecap="round"/>` +
    [96, 146, 196].map((x, i) => `<path d="${leaf(70 - i * 8, 15)}" transform="translate(${x} ${-6 - i * 3}) rotate(${-46 + i * 9})" fill="${lighten(gold, 0.12)}"/>`).join("") +
    `<path d="${leaf(110, 16)}" transform="translate(262 14) rotate(12)" fill="${gold}"/><circle cx="231" cy="46" r="13" fill="${lighten(gold, 0.25)}"/>`;
  return `${volute}<g transform="matrix(0 1 1 0 0 0)">${volute}</g><g transform="translate(-14 -14)">${fan}</g><circle cx="6" cy="6" r="24" fill="${lighten(gold, 0.25)}"/>`;
}

export const barock: FrameDesign = {
  id: "barock",
  name: "Baroque gold",
  kind: "classic",
  accent: "#c08a2c",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, band] = [84, 134];
    const [x, y] = [margin + band, margin + band];
    const [ow, oh] = [w + 2 * band, h + 2 * band];
    const opening = rectPath(x, y, w, h);
    const beads = (inset: number, radius: number, gap: number) => {
      const [bw, bh] = [ow - 2 * inset, oh - 2 * inset];
      const [cols, rows] = [Math.round(bw / gap), Math.round(bh / gap)];
      const dots: string[] = [];
      for (let i = 0; i <= cols; i++) for (const cy of [margin + inset, margin + inset + bh]) dots.push(`<circle cx="${n(margin + inset + (bw * i) / cols)}" cy="${cy}" r="${radius}"/>`);
      for (let i = 1; i < rows; i++) for (const cx of [margin + inset, margin + inset + bw]) dots.push(`<circle cx="${cx}" cy="${n(margin + inset + (bh * i) / rows)}" r="${radius}"/>`);
      return dots.join("");
    };
    const frame = (inset: number, width: number, color: string) =>
      `<path d="${rectPath(margin + inset, margin + inset, ow - 2 * inset, oh - 2 * inset)}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
    const corner = baroqueCorner(accent);
    const [r, b] = [margin + ow, margin + oh];
    const crest = `<path d="M-88 14C-58 -40 -30 -20 0 -58C30 -20 58 -40 88 14C50 40 -50 40 -88 14Z" fill="${accent}"/>${[-54, -27, 0, 27, 54].map((a) => `<path d="${leaf(78 - Math.abs(a) * 0.3, 14)}" transform="rotate(${a - 90})" fill="${lighten(accent, 0.2)}"/>`).join("")}<ellipse cy="10" rx="25" ry="19" fill="${lighten(accent, 0.3)}"/>`;
    return {
      width: ow + 2 * margin, height: oh + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: rectPath(margin - 6, margin - 6, ow + 12, oh + 12, 20),
      front:
        svgDefs(relief("a", { depth: 9, blur: 6, shine: 0.75, gloss: 34, light: "#ffefb8" }), relief("b", { depth: 7, blur: 4, shine: 0.85, gloss: 34, light: "#fff2c4" }), shadow("s", 7, 8, 0.6)) +
        `<path d="${ring(rectPath(margin, margin, ow, oh, 6), opening)}" fill-rule="evenodd" fill="${darken(accent, 0.5)}"/>` +
        `<g filter="url(#a)">${frame(15, 30, accent)}</g><g filter="url(#a)">${frame(66, 44, darken(accent, 0.14))}</g><g filter="url(#a)">${frame(120, 20, lighten(accent, 0.12))}</g>` +
        `<g filter="url(#b)" fill="${lighten(accent, 0.1)}">${beads(38, 7, 23)}${beads(100, 8, 25)}</g>` +
        [[margin + 22, margin + 22, 1, 1], [r - 22, margin + 22, -1, 1], [margin + 22, b - 22, 1, -1], [r - 22, b - 22, -1, -1]]
          // The filter is outermost so that the light falls the same way in all four corners.
          .map(([cx, cy, sx, sy]) => `<g filter="url(#s)"><g filter="url(#b)"><g transform="translate(${cx} ${cy}) scale(${sx} ${sy})">${corner}</g></g></g>`)
          .join("") +
        [[margin + ow / 2, margin + 36, 0], [margin + ow / 2, b - 36, 180]]
          .map(([cx, cy, a]) => `<g filter="url(#s)"><g filter="url(#b)">${place(crest, cx!, cy!, a)}</g></g>`)
          .join(""),
      caption: captionAtBottom(x, y, w, h, SCRIPT),
    };
  },
};

// --- Instant photo ---------------------------------------------------------------

export const sofortbild: FrameDesign = {
  id: "sofortbild",
  name: "Instant photo with tape",
  kind: "classic",
  accent: "#e58a6b",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(Math.min(1.25, Math.max(0.8, ratio)));
    const [mx, my, border, foot] = [60, 100, 52, 196];
    const [x, y] = [mx + border, my + border];
    const card = rectPath(mx, my, w + 2 * border, h + border + foot, 7);
    const opening = rectPath(x, y, w, h, 3);
    const tape = Array.from({ length: 14 }, (_, i) => `<path d="M${-150 + i * 24} -34l-30 68" stroke="#fff" stroke-width="7" opacity=".5"/>`).join("");
    const zigzag = (side: number) => Array.from({ length: 8 }, (_, i) => `L${side * (i % 2 ? 150 : 143)} ${side * (-34 + (i + 0.5) * 8.5)}`).join("");
    return {
      width: w + 2 * border + 2 * mx, height: h + border + foot + my + 60,
      photo: { x, y, w, h }, clip: opening,
      outline: card,
      front:
        svgDefs(grain("p", "0.9", 0.05), shadow("s", 4, 4, 0.3), `<clipPath id="t"><path d="M-150 -34${zigzag(1).replace(/^L/, "H150 L")}H-150${zigzag(-1)}Z"/></clipPath>`) +
        `<path d="${ring(card, opening)}" fill-rule="evenodd" fill="#fdfcf8" filter="url(#p)"/>` +
        `<path d="${opening}" fill="none" stroke="#000" stroke-opacity=".22" stroke-width="3"/>` +
        `<path d="${rectPath(mx + 1.5, my + 1.5, w + 2 * border - 3, h + border + foot - 3, 7)}" fill="none" stroke="#fff" stroke-width="3"/>` +
        `<g filter="url(#s)" opacity=".9">${place(`<g clip-path="url(#t)"><rect x="-160" y="-40" width="320" height="80" fill="${accent}"/>${tape}</g>`, mx + border + w / 2, my + 4, -3)}</g>`,
      caption: { x: x + w / 2, y: y + h + foot / 2 + 2, width: w * 0.96, size: 82, color: "#33363f", font: HAND },
    };
  },
};

// --- Art déco ------------------------------------------------------------------

export const artdeco: FrameDesign = {
  id: "artdeco",
  name: "Art deco",
  kind: "classic",
  accent: "#d6ac5b",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, band, step] = [48, 118, 104];
    const [x, y] = [margin + band, margin + band];
    const [ow, oh] = [w + 2 * band, h + 2 * band];
    /** Rectangle with double-stepped corners. */
    const stepped = (inset: number, s: number) => {
      const [l, t, r, b] = [margin + inset, margin + inset, margin + ow - inset, margin + oh - inset];
      const a = s / 2;
      return `M${l + s} ${t}H${r - s}v${a}h${a}v${a}h${a}V${b - s}h${-a}v${a}h${-a}v${a}H${l + s}v${-a}h${-a}v${-a}h${-a}V${t + s}h${a}v${-a}h${a}Z`;
    };
    const opening = stepped(band, 76);
    const fan =
      Array.from({ length: 9 }, (_, i) => `<path d="M0 0L${n(Math.cos((i * Math.PI) / 16) * (i % 2 ? 78 : 98))} ${n(Math.sin((i * Math.PI) / 16) * (i % 2 ? 78 : 98))}" stroke-width="${i % 2 ? 3 : 5}"/>`).join("") +
      `<path d="M58 0A58 58 0 0 1 0 58M110 0A110 110 0 0 1 0 110" stroke-width="5"/><path d="M22 0A22 22 0 0 1 0 22L0 0Z" fill="${accent}"/>`;
    const [r, b] = [margin + ow, margin + oh];
    const chevrons = (count: number) =>
      Array.from({ length: count }, (_, i) => { const d = (i - (count - 1) / 2) * 25; return `<path d="M${n(d)} -17L${n(d + (d < 0 ? 11 : -11))} 0L${n(d)} 17" stroke-width="5"/>`; }).join("") + `<path d="M0 -29L15 0L0 29L-15 0Z" fill="${accent}"/>`;
    return {
      width: ow + 2 * margin, height: oh + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: stepped(0, step),
      front:
        svgDefs(`<linearGradient id="k" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2f35"/><stop offset=".5" stop-color="#101216"/><stop offset="1" stop-color="#23262c"/></linearGradient>`, relief("g", { depth: 3, blur: 1.5, shine: 0.75, gloss: 18, light: "#fff4d2" })) +
        `<path d="${ring(stepped(0, step), opening)}" fill-rule="evenodd" fill="url(#k)"/>` +
        `<g filter="url(#g)" fill="none" stroke="${accent}"><path d="${stepped(7, step)}" stroke-width="9"/><path d="${stepped(23, step - 2)}" stroke-width="3.5"/><path d="${stepped(band - 5, 76)}" stroke-width="10"/><path d="${stepped(band - 21, 78)}" stroke-width="3.5"/>` +
        [[x, y, 1, 1], [r - band, y, -1, 1], [x, b - band, 1, -1], [r - band, b - band, -1, -1]]
          .map(([cx, cy, sx, sy]) => `<g transform="translate(${cx! - sx! * 48} ${cy! - sy! * 48}) scale(${sx} ${sy})">${fan}</g>`)
          .join("") +
        place(chevrons(11), margin + ow / 2, margin + 60) + place(chevrons(11), margin + ow / 2, b - 60) +
        place(chevrons(9), margin + 60, margin + oh / 2, 90) + place(chevrons(9), r - 60, margin + oh / 2, 90) + `</g>`,
      caption: captionAtBottom(x, y, w, h, SERIF),
    };
  },
};

// --- Film strip -----------------------------------------------------------------

export const film: FrameDesign = {
  id: "film",
  name: "Film strip",
  kind: "classic",
  accent: "#f0a33a",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, side, edge] = [40, 34, 112];
    const [ow, oh] = [w + 2 * side, h + 2 * edge];
    const [x, y] = [margin + side, margin + edge];
    const strip = rectPath(margin, margin, ow, oh, 8);
    const opening = rectPath(x, y, w, h, 12);
    const count = Math.round(ow / 88);
    const pitch = ow / count;
    const holes = Array.from({ length: count }, (_, i) =>
      [margin + 42, margin + oh - 86].map((hy) => rectPath(margin + pitch * (i + 0.5) - 20, hy, 40, 44, 9)).join(""),
    ).join("");
    const print = (text: string, tx: number, ty: number) => `<text x="${n(tx)}" y="${n(ty)}">${text}</text>`;
    return {
      width: ow + 2 * margin, height: oh + 2 * margin,
      photo: { x, y, w, h }, clip: opening, outline: strip,
      front:
        svgDefs(`<linearGradient id="f" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#3a2a22"/><stop offset=".4" stop-color="#1d1512"/><stop offset="1" stop-color="#2d201a"/></linearGradient>`) +
        `<path d="${strip}${opening}${holes}" fill-rule="evenodd" fill="url(#f)"/>` +
        `<path d="${holes}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="3"/><path d="${opening}" fill="none" stroke="#000" stroke-width="4"/>` +
        `<path d="${rectPath(margin + 2, margin + 2, ow - 4, oh - 4, 8)}" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="3"/>` +
        `<g fill="${accent}" font-family="Bahnschrift,'Arial Narrow',Arial,sans-serif" font-weight="600" font-size="25" letter-spacing="2">` +
        print("ALBUM 400", margin + 60, margin + 30) + print("▸ 12A", margin + ow - 190, margin + 30) +
        print("12", margin + 60, margin + oh - 12) + print("▸ 13", margin + ow - 170, margin + oh - 12) + `</g>`,
      caption: captionAtBottom(x, y, w, h, SANS),
    };
  },
};

// --- Porthole -------------------------------------------------------------------

export const bullauge: FrameDesign = {
  id: "bullauge",
  name: "Porthole",
  kind: "classic",
  accent: "#b07a34",
  draw({ accent }) {
    const [c, r] = [600, 390];
    const bolts = Array.from({ length: 8 }, (_, i) => {
      const a = ((i * 45 + 22.5) * Math.PI) / 180;
      return place(`<circle r="27" fill="${darken(accent, 0.12)}"/><path d="M15 0L7.5 13H-7.5L-15 0L-7.5 -13H7.5Z" fill="${lighten(accent, 0.22)}"/>`, c + Math.cos(a) * (r + 88), c + Math.sin(a) * (r + 88), i * 37);
    }).join("");
    return {
      width: 1200, height: 1200,
      photo: { x: c - r, y: c - r, w: 2 * r, h: 2 * r }, clip: circlePath(c, c, r), outline: circlePath(c, c, r + 146),
      front:
        svgDefs(
          relief("a", { depth: 10, blur: 10, shine: 0.9, gloss: 40, light: "#ffedc4" }), relief("b", { depth: 6, blur: 3.5, shine: 1, gloss: 40, light: "#fff3d6" }), shadow("s", 4, 5, 0.55), grain("k", "0.6", 0.06, 3),
          `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".36"/><stop offset=".32" stop-color="#fff" stop-opacity=".05"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
        ) +
        `<path d="M${c - r * 0.9} ${c + r * 0.3}A${r * 0.95} ${r * 0.95} 0 0 1 ${c + r * 0.42} ${c - r * 0.85}Q${c - r * 0.25} ${c - r * 0.42} ${c - r * 0.9} ${c + r * 0.3}Z" fill="url(#g)"/>` +
        `<g filter="url(#a)"><circle cx="${c}" cy="${c}" r="${r + 88}" fill="none" stroke="${accent}" stroke-width="116" filter="url(#k)"/></g>` +
        `<g filter="url(#a)"><circle cx="${c}" cy="${c}" r="${r + 16}" fill="none" stroke="${lighten(accent, 0.12)}" stroke-width="44"/></g>` +
        `<circle cx="${c}" cy="${c}" r="${r + 1}" fill="none" stroke="#1a130a" stroke-width="9" opacity=".75"/>` +
        `<g filter="url(#s)"><g filter="url(#b)">${bolts}</g></g>`,
      caption: { x: c, y: c + r * 0.62, width: r * 1.25, size: 50, color: "#ffffff", font: SERIF, shadow: "0 .06em .3em rgba(0,0,0,.8)" },
    };
  },
};

// --- Forest floor -----------------------------------------------------------------

function mushroom(cap: string, spots: boolean): string {
  const dots = spots ? [[-34, -92, 8], [-6, -112, 10], [28, -98, 8], [48, -78, 6], [-56, -72, 6], [8, -84, 6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r! * 0.75}" fill="#fff6e6"/>`).join("") : "";
  return (
    `<path d="M-15 4C-12 -22 -12 -42 -14 -64H14C12 -42 14 -22 18 4C10 10 -8 10 -15 4Z" fill="#f1e4cb"/><path d="M4 6C8 -20 6 -44 8 -62H14C12 -42 14 -22 18 4C14 7 10 8 4 6Z" fill="#cdb994"/>` +
    `<path d="M-70 -60C-50 -50 50 -50 70 -60L60 -52C30 -42 -30 -42 -60 -52Z" fill="#dcc7a0"/>` +
    `<path d="M-74 -58C-72 -100 -38 -126 0 -126S72 -100 74 -58C40 -47 -40 -47 -74 -58Z" fill="${cap}"/><path d="M-62 -74C-56 -100 -34 -114 -12 -116C-34 -106 -48 -92 -52 -70Z" fill="${lighten(cap, 0.35)}" opacity=".7"/>${dots}`
  );
}

function fern(length: number): string {
  const fronds = Array.from({ length: 11 }, (_, i) => {
    const at = 14 + (i * (length - 18)) / 11;
    const size = 46 * (1 - i / 13);
    return `<path d="${leaf(size, 7)}" transform="translate(${n(at)} ${n(-((at / length) ** 2) * 26)}) rotate(-58)"/><path d="${leaf(size, 7)}" transform="translate(${n(at)} ${n(-((at / length) ** 2) * 26)}) rotate(48)"/>`;
  }).join("");
  return `<path d="M0 0Q${length * 0.5} 0 ${length} -26" fill="none" stroke="#3d6332" stroke-width="4.5"/>${fronds}`;
}

export const waldboden: FrameDesign = {
  id: "waldboden",
  name: "Forest floor",
  kind: "classic",
  accent: "#b9402f",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [mx, my, foot] = [116, 92, 128];
    const next = random(23);
    const opening = rectPath(mx, my, w, h, 6);
    const [r, b] = [mx + w, my + h];
    const twig = (length: number, tone: string) =>
      `<rect x="${-length / 2}" y="-17" width="${length}" height="34" rx="16" fill="${tone}"/>` +
      Array.from({ length: Math.round(length / 62) }, () => `<path d="M${n((next() - 0.5) * (length - 60))} ${n(-15 + next() * 20)}q${n(8 + next() * 10)} ${n(3 + next() * 4)} ${n(22 + next() * 16)} 0" stroke="#3a302a" stroke-width="${n(3 + next() * 3)}" fill="none" stroke-linecap="round"/>`).join("");
    const birch = "#ddd5c8";
    const sticks =
      place(twig(w + 190, birch), mx + w / 2, my - 10, -0.9) + place(twig(w + 170, darken(birch, 0.12)), mx + w / 2, b + 12, 0.8) +
      place(twig(h + 190, darken(birch, 0.06)), mx - 10, my + h / 2, 90.8) + place(twig(h + 180, birch), r + 10, my + h / 2, 89.1);
    const rope = [[mx - 10, my - 10], [r + 10, my - 10], [mx - 10, b + 12], [r + 10, b + 12]]
      .map(([x, y]) => place([-14, -5, 4, 13].map((o) => `<path d="M${o - 22} ${o + 22}L${o + 22} ${o - 22}" stroke="#b08a55" stroke-width="7.5" stroke-linecap="round"/>`).join(""), x!, y!))
      .join("");
    const greens = ["#4d6b2f", "#64843a", "#3c5628", "#7d9a48"];
    const moss = Array.from({ length: 230 }, () => {
      const t = next();
      const hill = Math.sin(t * Math.PI) * 14 + Math.sin(t * 17) * 9;
      const x = mx - 88 + t * (w + 176);
      return `<circle cx="${n(x)}" cy="${n(b + 74 - hill * next() - next() * 38 + next() * 20)}" r="${n(12 + next() * 17)}" fill="${greens[Math.floor(next() * 4)]}"/>`;
    }).join("");
    const plants =
      place(fern(190), mx - 30, b + 48, -66) + place(fern(150), mx + 4, b + 50, -38) + place(`<g transform="scale(1 -1)">${fern(180)}</g>`, r + 34, b + 48, -112) + place(`<g transform="scale(1 -1)">${fern(130)}</g>`, r - 8, b + 48, -140);
    const brown = mix(accent, "#8a6238", 0.85);
    const fungi =
      place(mushroom(accent, true), mx + 74, b + 72, -5, 1.28) + place(mushroom(accent, true), mx + 172, b + 78, 7, 0.78) + place(mushroom(brown, false), r - 86, b + 74, 4, 1.05) + place(mushroom(brown, false), r - 172, b + 80, -8, 0.66) + place(mushroom(lighten(brown, 0.25), false), r - 10, b + 80, 10, 0.6);
    return {
      width: w + 2 * mx, height: h + my + foot + 24,
      photo: { x: mx, y: my, w, h }, clip: opening,
      outline: rectPath(mx - 28, my - 28, w + 56, h + 130, 20),
      front:
        svgDefs(relief("t", { depth: 5, blur: 5, shine: 0.12, gloss: 8 }), relief("m", { depth: 4, blur: 4, shine: 0.18, gloss: 12 }), shadow("s", 5, 6, 0.5)) +
        `<path d="${opening}" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="22"/>` +
        `<g filter="url(#s)"><g filter="url(#t)">${sticks}</g></g><g filter="url(#s)"><g filter="url(#t)">${rope}</g></g>` +
        `<g filter="url(#s)" fill="#58823c">${plants}</g><g filter="url(#t)">${moss}</g><g filter="url(#s)"><g filter="url(#m)">${fungi}</g></g>`,
      caption: { ...captionAtBottom(mx, my, w, h, HAND), y: my + h - 110, width: w * 0.5 },
    };
  },
};

// --- Plain -----------------------------------------------------------------------

export const schlicht: FrameDesign = {
  id: "schlicht",
  name: "Plain",
  kind: "classic",
  accent: "#ffffff",
  draw({ accent, ratio }) {
    const { w, h } = photoSize(ratio);
    const [margin, line] = [44, 20];
    const [x, y] = [margin + line, margin + line];
    const outer = rectPath(margin, margin, w + 2 * line, h + 2 * line, 58);
    const opening = rectPath(x, y, w, h, 40);
    return {
      width: w + 2 * (margin + line), height: h + 2 * (margin + line),
      photo: { x, y, w, h }, clip: opening, outline: outer,
      front: `<path d="${ring(outer, opening)}" fill-rule="evenodd" fill="${accent}"/>`,
      caption: captionAtBottom(x, y, w, h, SANS),
    };
  },
};

export const CLASSICS: readonly FrameDesign[] = [nussbaum, barock, sofortbild, artdeco, film, bullauge, waldboden, schlicht];
