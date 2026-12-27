/** Window maths in screen pixels. */
export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type Corner = "nw" | "ne" | "sw" | "se";

export const MIN_WIDTH = 220;
export const MIN_HEIGHT = 44;

export const width = (r: Rect) => r.right - r.left;
export const height = (r: Rect) => r.bottom - r.top;
export const same = (a: Rect, b: Rect) => a.left === b.left && a.top === b.top && a.right === b.right && a.bottom === b.bottom;

export const move = (r: Rect, dx: number, dy: number): Rect => ({ left: r.left + dx, top: r.top + dy, right: r.right + dx, bottom: r.bottom + dy });

const clamp = (value: number, min: number, max: number) => Math.round(Math.min(Math.max(value, min), Math.max(min, max)));

/** Drags one corner; the opposite one stays put. */
export function resize(r: Rect, corner: Corner, dx: number, dy: number, screen: Rect): Rect {
  const west = corner.endsWith("w");
  const north = corner.startsWith("n");
  const w = clamp(width(r) + (west ? -dx : dx), MIN_WIDTH, width(screen));
  const h = clamp(height(r) + (north ? -dy : dy), MIN_HEIGHT, height(screen) / 2);
  return {
    left: west ? r.right - w : r.left, right: west ? r.right : r.left + w,
    top: north ? r.bottom - h : r.top, bottom: north ? r.bottom : r.top + h,
  };
}

/** Scales around the centre. */
export function scale(r: Rect, factor: number, screen: Rect): Rect {
  const w = clamp(width(r) * factor, MIN_WIDTH, width(screen));
  const h = clamp(height(r) * factor, MIN_HEIGHT, height(screen) / 2);
  const left = Math.round((r.left + r.right - w) / 2);
  const top = Math.round((r.top + r.bottom - h) / 2);
  return { left, top, right: left + w, bottom: top + h };
}

/** The screen that contains the centre, otherwise the nearest one. */
export function screenFor(r: Rect, screens: readonly Rect[]): Rect {
  const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
  const distance = (s: Rect) => Math.hypot(Math.max(s.left - x, 0, x - s.right), Math.max(s.top - y, 0, y - s.bottom));
  return screens.reduce((best, s) => (distance(s) < distance(best) ? s : best), screens[0] ?? { left: 0, top: 0, right: 1920, bottom: 1080 });
}

/** Keeps the centre on a screen, so the lyrics can never get lost. */
export function keepVisible(r: Rect, screens: readonly Rect[]): Rect {
  const s = screenFor(r, screens);
  const w = clamp(width(r), MIN_WIDTH, width(s));
  const h = clamp(height(r), MIN_HEIGHT, height(s) / 2);
  const left = clamp(r.left, s.left - w / 2, s.right - w / 2);
  const top = clamp(r.top, s.top - h / 2, s.bottom - h / 2);
  return { left, top, right: left + w, bottom: top + h };
}

/** Snaps to the horizontal centre and to the screen edges. */
export function snap(r: Rect, screen: Rect, reach: number): Rect {
  const [w, h] = [width(r), height(r)];
  const pull = (value: number, targets: number[]) => targets.find((t) => Math.abs(t - value) < reach) ?? value;
  const left = Math.round(pull(r.left, [(screen.left + screen.right - w) / 2, screen.left, screen.right - w]));
  const top = Math.round(pull(r.top, [screen.top, screen.bottom - h]));
  return { left, top, right: left + w, bottom: top + h };
}

/** Lower middle of the main screen, above the dock. */
export function startRect(screen: Rect): Rect {
  const [w, h] = [Math.round(width(screen) * 0.46), Math.round(height(screen) * 0.13)];
  const left = Math.round((screen.left + screen.right - w) / 2);
  const top = Math.round(screen.bottom - height(screen) * 0.12 - h);
  return { left, top, right: left + w, bottom: top + h };
}
