import type { Look, Transition } from "./stage";

export type Library = "Pictures" | "Downloads" | "Documents" | "Desktop";
export type Order = "random" | "memories" | "name";
export type CaptionMode = "none" | "text" | "date" | "album";
export type Layer = "top" | "desktop";
/** free: move and resize; locked: menu and double-click only; ghost: clicks pass through. */
export type MouseMode = "free" | "locked" | "ghost";
export type FrameCycle = "off" | "hearts-daily" | "all-daily" | "hearts-photo" | "all-photo";

export interface Config {
  library: Library;
  album: string;
  order: Order;
  seconds: number;
  frame: string;
  frameCycle: FrameCycle;
  captionMode: CaptionMode;
  captionText: string;
  opacity: number;
  layer: Layer;
  mouse: MouseMode;
  look: Omit<Look, "frameId">;
}

type Raw = Record<string, unknown>;

function oneOf<T extends string>(raw: Raw, key: string, options: readonly T[]): T {
  const value = raw[key];
  return options.find((option) => option === value) ?? options[0]!;
}

function number(raw: Raw, key: string, fallback: number, min: number, max: number): number {
  const value = Number(raw[key] ?? fallback);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

const text = (raw: Raw, key: string) => (typeof raw[key] === "string" ? raw[key].trim() : "");

const RATIOS: Record<string, number> = { square: 1, portrait: 3 / 4, landscape: 4 / 3, wide: 16 / 9 };

/** Turns the stored Seelen settings into a validated configuration. */
export function parseConfig(raw: Raw): Config {
  const color = text(raw, "accent");
  const motion = oneOf(raw, "motion", ["frame", "off", "all"]);
  return {
    library: oneOf(raw, "library", ["Pictures", "Downloads", "Documents", "Desktop"]),
    album: text(raw, "album"),
    order: oneOf(raw, "order", ["random", "memories", "name"]),
    seconds: number(raw, "seconds", 60, 3, 86400),
    frame: text(raw, "frame") || "scherenschnitt",
    frameCycle: oneOf(raw, "frameCycle", ["off", "hearts-daily", "all-daily", "hearts-photo", "all-photo"]),
    captionMode: oneOf(raw, "captionMode", ["none", "text", "date", "album"]),
    captionText: text(raw, "captionText"),
    opacity: number(raw, "opacity", 100, 20, 100) / 100,
    layer: oneOf(raw, "layer", ["top", "desktop"]),
    mouse: oneOf(raw, "mouse", ["free", "locked", "ghost"]),
    look: {
      accent: raw.ownColor === true && /^#[0-9a-f]{6}/i.test(color) ? color.slice(0, 7).toLowerCase() : null,
      ratio: RATIOS[text(raw, "ratio")] ?? "photo",
      shadow: number(raw, "shadow", 70, 0, 100) / 100,
      tilt: number(raw, "tilt", 0, -20, 20),
      focus: number(raw, "focus", 35, 0, 100) / 100,
      transition: oneOf<Transition>(raw, "transition", ["fade", "zoom", "none"]),
      animateFrame: motion !== "off",
      animatePhoto: motion === "all",
    },
  };
}
