import { type FrameDesign, HAND } from "./types";

/** Longest side in analysis cells. Fine enough, because the clip edge hides below the frame. */
const GRID = 260;
const LONGEST_SIDE = 1400;
const MARGIN = 40;

export interface Opening {
  /** Cells the photo may fill, already reaching a little below the frame. */
  photo: Uint8Array;
  /** Cells covered by the frame or the photo. */
  solid: Uint8Array;
}

/**
 * Finds the photo opening of a frame: the transparent area around the centre.
 *
 * Frames drawn with broken lines would leak to the outside, so the drawing is thickened step by
 * step until the opening is closed, and the found area is grown back by the same amount.
 * Returns null if there is no opening.
 */
export function findOpening(opaque: Uint8Array, width: number, height: number): Opening | null {
  const maxGap = Math.round(Math.min(width, height) * 0.16);
  for (let gap = 0; gap <= maxGap; gap += gap < 4 ? 1 : 2) {
    const walls = gap ? grow(opaque, width, height, gap) : opaque;
    const area = flood(walls, width, height);
    if (!area) return null;
    if (area === "open") continue;
    if (area.reduce((sum, cell) => sum + cell, 0) < width * height * 0.04) return null;
    const photo = grow(area, width, height, gap + 2);
    return { photo, solid: photo.map((cell, i) => cell | opaque[i]!) };
  }
  return null;
}

/** Fills outwards from the free cell nearest to the centre; "open" if it reaches the border. */
function flood(walls: Uint8Array, width: number, height: number): Uint8Array | "open" | null {
  const [cx, cy] = [Math.floor(width / 2), Math.floor(height / 2)];
  let start = -1;
  search: for (let ring = 0; ring < Math.min(width, height) * 0.25; ring++) {
    for (let y = cy - ring; y <= cy + ring; y++) {
      for (let x = cx - ring; x <= cx + ring; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === ring && !walls[y * width + x]) {
          start = y * width + x;
          break search;
        }
      }
    }
  }
  if (start < 0) return null;
  const area = new Uint8Array(walls.length);
  const stack = [start];
  area[start] = 1;
  while (stack.length) {
    const at = stack.pop()!;
    const x = at % width;
    if (x === 0 || x === width - 1 || at < width || at >= walls.length - width) return "open";
    for (const next of [at - 1, at + 1, at - width, at + width]) {
      if (!walls[next] && !area[next]) {
        area[next] = 1;
        stack.push(next);
      }
    }
  }
  return area;
}

/** Thickens an area by `radius` cells: first along the rows, then along the columns. */
function grow(cells: Uint8Array, width: number, height: number, radius: number): Uint8Array {
  const pass = (from: Uint8Array, lines: number, length: number, step: number, lineStep: number) => {
    const out = new Uint8Array(from.length);
    for (let line = 0; line < lines; line++) {
      let last = -Infinity;
      for (let i = 0; i < length + radius; i++) {
        if (i < length && from[line * lineStep + i * step]) last = i;
        const target = i - radius;
        if (target >= 0 && last >= target - radius) out[line * lineStep + target * step] = 1;
      }
    }
    return out;
  };
  return pass(pass(cells, height, width, 1, width), width, height, width, 1);
}

/** Turns cells into a path made of row runs. */
function cellPath(cells: Uint8Array, width: number, height: number, scale: number, offset: number): string {
  let d = "";
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!cells[y * width + x]) continue;
      const from = x;
      while (x < width && cells[y * width + x]) x++;
      d += `M${(offset + from * scale).toFixed(1)} ${(offset + y * scale).toFixed(1)}h${((x - from) * scale).toFixed(1)}v${(scale + 0.3).toFixed(1)}h${((from - x) * scale).toFixed(1)}Z`;
    }
  }
  return d;
}

const pixels = (source: CanvasImageSource, crop: number[], w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, crop[0]!, crop[1]!, crop[2]!, crop[3]!, 0, 0, w, h);
  return { canvas, data: context.getImageData(0, 0, w, h).data };
};

/** Loads an image with a transparent opening as a frame. */
export async function loadOwnFrame(id: string, name: string, url: string): Promise<FrameDesign> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob());

  // Cut off empty margins, so that size and handles match what is visible.
  const shrink = Math.min(1, GRID / Math.max(bitmap.width, bitmap.height));
  const [sw, sh] = [Math.round(bitmap.width * shrink), Math.round(bitmap.height * shrink)];
  const rough = pixels(bitmap, [0, 0, bitmap.width, bitmap.height], sw, sh).data;
  let [left, top, right, bottom] = [sw, sh, -1, -1];
  for (let i = 0; i < sw * sh; i++) {
    if (rough[i * 4 + 3]! < 24) continue;
    [left, right] = [Math.min(left, i % sw), Math.max(right, i % sw)];
    [top, bottom] = [Math.min(top, Math.floor(i / sw)), Math.max(bottom, Math.floor(i / sw))];
  }
  if (right < 0) throw new Error("The image is empty");
  const crop = [left / shrink, top / shrink, (right - left + 1) / shrink, (bottom - top + 1) / shrink];

  const scale = Math.min(1, LONGEST_SIDE / Math.max(crop[2]!, crop[3]!));
  const [width, height] = [Math.round(crop[2]! * scale), Math.round(crop[3]! * scale)];
  const { canvas } = pixels(bitmap, crop, width, height);
  bitmap.close();

  // One free cell around the image, so an opening at the very edge counts as open.
  const cell = Math.max(width, height) / (GRID - 2);
  const [gw, gh] = [Math.ceil(width / cell) + 2, Math.ceil(height / cell) + 2];
  const small = pixels(canvas, [0, 0, width, height], gw - 2, gh - 2).data;
  const opaque = new Uint8Array(gw * gh);
  for (let y = 0; y < gh - 2; y++) for (let x = 0; x < gw - 2; x++) opaque[(y + 1) * gw + x + 1] = Number(small[(y * (gw - 2) + x) * 4 + 3]! > 110);
  const opening = findOpening(opaque, gw, gh);
  if (!opening) throw new Error("No transparent opening found");

  let [x1, y1, x2, y2] = [gw, gh, 0, 0];
  opening.photo.forEach((filled, i) => {
    if (!filled) return;
    [x1, x2] = [Math.min(x1, i % gw), Math.max(x2, (i % gw) + 1)];
    [y1, y2] = [Math.min(y1, Math.floor(i / gw)), Math.max(y2, Math.floor(i / gw) + 1)];
  });
  const origin = MARGIN - cell;
  const photo = { x: origin + x1 * cell, y: origin + y1 * cell, w: (x2 - x1) * cell, h: (y2 - y1) * cell };
  const image = canvas.toDataURL("image/png");
  const art = {
    width: width + 2 * MARGIN, height: height + 2 * MARGIN, photo,
    clip: cellPath(opening.photo, gw, gh, cell, origin), outline: cellPath(opening.solid, gw, gh, cell, origin),
    front: `<image href="${image}" x="${MARGIN}" y="${MARGIN}" width="${width}" height="${height}"/>`,
    caption: { x: photo.x + photo.w / 2, y: photo.y + photo.h * 0.84, width: photo.w * 0.7, size: photo.h * 0.065, color: "#ffffff", font: HAND, shadow: "0 .06em .3em rgba(0,0,0,.8)" },
  };
  return { id, name, kind: "own", accent: "#ffffff", draw: () => art };
}
