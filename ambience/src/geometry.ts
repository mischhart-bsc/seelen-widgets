/** Window maths in screen pixels. */
export interface Point { x: number; y: number }
export interface Size { w: number; h: number }
export interface Rect { left: number; top: number; right: number; bottom: number }

export const rectAt = (p: Point, s: Size): Rect => ({ left: p.x, top: p.y, right: p.x + s.w, bottom: p.y + s.h });
const clamp = (value: number, min: number, max: number) => Math.round(Math.min(Math.max(value, min), Math.max(min, max)));

/** The screen that contains the point, otherwise the nearest one. */
export function screenFor(p: Point, screens: readonly Rect[]): Rect {
  const distance = (s: Rect) => Math.hypot(Math.max(s.left - p.x, 0, p.x - s.right), Math.max(s.top - p.y, 0, p.y - s.bottom));
  return screens.reduce((best, s) => (distance(s) < distance(best) ? s : best), screens[0] ?? { left: 0, top: 0, right: 1920, bottom: 1080 });
}
const middle = (p: Point, s: Size): Point => ({ x: p.x + s.w / 2, y: p.y + s.h / 2 });

/** Moves the box fully onto its screen and snaps to edges that are close. */
export function settle(p: Point, size: Size, screens: readonly Rect[], reach = 0): Point {
  const s = screenFor(middle(p, size), screens);
  const pull = (value: number, targets: number[]) => targets.find((t) => Math.abs(t - value) < reach) ?? value;
  return {
    x: clamp(pull(p.x, [s.left, s.right - size.w]), s.left, s.right - size.w),
    y: clamp(pull(p.y, [s.top, s.bottom - size.h]), s.top, s.bottom - size.h),
  };
}

/** Which corner stays put when the widget opens: the one closest to the screen's corner. */
export function anchor(p: Point, small: Size, screens: readonly Rect[]): { right: boolean; bottom: boolean } {
  const m = middle(p, small);
  const s = screenFor(m, screens);
  return { right: m.x > (s.left + s.right) / 2, bottom: m.y > (s.top + s.bottom) / 2 };
}

/** Top left corner of box `to` when it shares the anchor corner with box `from` at `p`. */
export function swap(p: Point, from: Size, to: Size, at: { right: boolean; bottom: boolean }): Point {
  return { x: at.right ? p.x + from.w - to.w : p.x, y: at.bottom ? p.y + from.h - to.h : p.y };
}
