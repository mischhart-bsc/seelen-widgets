import type { Source } from "./player";

export type Style = "outline" | "glass" | "neon" | "paper";
export type MouseMode = "free" | "locked" | "ghost";
export type Layer = "top" | "desktop";

export interface Config {
  style: Style;
  lines: 1 | 2 | 3;
  /** Null keeps the colours of the style. */
  text: string | null;
  highlight: string | null;
  font: string;
  align: "center" | "left" | "right";
  fill: boolean;
  opacity: number;
  /** Milliseconds; positive shows lyrics earlier. */
  offset: number;
  source: Source;
  paused: "hide" | "show";
  missing: "title" | "hide";
  layer: Layer;
  mouse: MouseMode;
}

type Raw = Record<string, unknown>;

function oneOf<T extends string>(raw: Raw, key: string, options: readonly T[]): T {
  return options.find((option) => option === raw[key]) ?? options[0]!;
}

function number(raw: Raw, key: string, fallback: number, min: number, max: number): number {
  const value = Number(raw[key] ?? fallback);
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function parseConfig(raw: Raw): Config {
  const color = (key: string) => (raw.ownColors === true && /^#[0-9a-f]{6}/i.test(String(raw[key])) ? String(raw[key]).slice(0, 7) : null);
  return {
    style: oneOf(raw, "style", ["outline", "glass", "neon", "paper"]),
    lines: Number(oneOf(raw, "lines", ["2", "1", "3"])) as 1 | 2 | 3,
    text: color("textColor"),
    highlight: color("highlightColor"),
    font: typeof raw.font === "string" ? raw.font.replace(/["\\;{}]/g, "").trim() : "",
    align: oneOf(raw, "align", ["center", "left", "right"]),
    fill: raw.fill !== false,
    opacity: number(raw, "opacity", 100, 20, 100) / 100,
    offset: number(raw, "offset", 0, -10, 10) * 1000,
    source: oneOf(raw, "source", ["spotify", "any"]),
    paused: oneOf(raw, "paused", ["hide", "show"]),
    missing: oneOf(raw, "missing", ["title", "hide"]),
    layer: oneOf(raw, "layer", ["top", "desktop"]),
    mouse: oneOf(raw, "mouse", ["free", "locked", "ghost"]),
  };
}
