/** Window maths in screen pixels. The window is always square. */

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Square {
  x: number;
  y: number;
  size: number;
}

export type Corner = "nw" | "ne" | "sw" | "se";

export const MIN_SIZE = 120;

export const toRect = ({ x, y, size }: Square): Rect => ({ left: x, top: y, right: x + size, bottom: y + size });

export const clampSize = (size: number, limit: number) => Math.round(Math.min(Math.max(size, MIN_SIZE), Math.max(limit, MIN_SIZE)));

/** Drags one corner; the opposite one stays put. */
export function resizeFrom(start: Square, corner: Corner, dx: number, dy: number, limit: number): Square {
  const [west, north] = [corner.endsWith("w"), corner.startsWith("n")];
  const grow = ((west ? -dx : dx) + (north ? -dy : dy)) / 2;
  const size = clampSize(start.size + grow, limit);
  return {
    x: west ? start.x + start.size - size : start.x,
    y: north ? start.y + start.size - size : start.y,
    size,
  };
}

/** Resizes around the centre. */
export function resizeCentered(start: Square, factor: number, limit: number): Square {
  const size = clampSize(start.size * factor, limit);
  const shift = Math.round((start.size - size) / 2);
  return { x: start.x + shift, y: start.y + shift, size };
}

/** The screen that contains the centre, otherwise the nearest one. */
export function screenFor(square: Square, screens: readonly Rect[]): Rect | null {
  const [cx, cy] = [square.x + square.size / 2, square.y + square.size / 2];
  const distance = (r: Rect) => Math.hypot(Math.max(r.left - cx, 0, cx - r.right), Math.max(r.top - cy, 0, cy - r.bottom));
  return screens.reduce<Rect | null>((best, r) => (best && distance(best) <= distance(r) ? best : r), null);
}

/** Brings back a lost window: its centre must be on a screen. */
export function keepVisible(square: Square, screens: readonly Rect[]): Square {
  const screen = screenFor(square, screens);
  if (!screen) return square;
  const size = clampSize(square.size, Math.min(screen.right - screen.left, screen.bottom - screen.top));
  const half = size / 2;
  const clamp = (value: number, min: number, max: number) => Math.round(Math.min(Math.max(value, min), max));
  return { size, x: clamp(square.x, screen.left - half, screen.right - half), y: clamp(square.y, screen.top - half, screen.bottom - half) };
}

/** Snaps the visible frame (smaller than the window) to the screen edge. */
export function snap(square: Square, visible: { width: number; height: number }, screen: Rect, reach: number): Square {
  const axis = (start: number, length: number, min: number, max: number) => {
    const inset = (square.size - length) / 2;
    if (Math.abs(start + inset - min) < reach) return Math.round(min - inset);
    if (Math.abs(start + inset + length - max) < reach) return Math.round(max - inset - length);
    return start;
  };
  return {
    size: square.size,
    x: axis(square.x, visible.width, screen.left, screen.right),
    y: axis(square.y, visible.height, screen.top, screen.bottom),
  };
}
