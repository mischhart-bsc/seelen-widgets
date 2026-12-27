import { type Levels, type Scene } from "./catalog";

export type Space = "outside" | "window" | "inside";
export type Thunder = "rare" | "normal" | "often";
export type Others = "keep" | "quieter" | "pause";

/** Everything that is changed in the widget itself; stored in the widget's own file. */
export interface State {
  levels: Levels;
  /** Last level of sounds that were switched off. */
  last: Levels;
  volume: number;
  playing: boolean;
  /** Name shown for the mix; null means it is named after its sounds. */
  title: string | null;
  mixes: Scene[];
  space: Space;
  thunder: Thunder;
  /** 0 = steady, 1 = very lively. */
  variation: number;
  others: Others;
  /** Minutes until another scene starts; 0 = never. */
  wander: number;
  expanded: boolean;
  /** Top left corner of the small widget in screen pixels. */
  place: { x: number; y: number } | null;
}

export const DEFAULT: State = {
  levels: { "fire-hearth": 0.8, "rain-roof": 0.6, thunder: 0.6, "wind-howling": 0.25 }, last: {}, volume: 0.6, playing: false, title: "Cabin in the storm", mixes: [],
  space: "outside", thunder: "normal", variation: 0.5, others: "quieter", wander: 0, expanded: true, place: null,
};

const unit = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback);
const oneOf = <T>(value: unknown, options: readonly T[], fallback: T): T => options.find((o) => o === value) ?? fallback;

function levels(value: unknown): Levels {
  if (typeof value !== "object" || value === null) return {};
  return Object.fromEntries(Object.entries(value).map(([id, v]) => [id, unit(v, 0)] as const).filter(([, v]) => v > 0));
}

/** Accepts any stored text; whatever is damaged falls back to its default. */
export function parseState(text: string | null): State {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(text ?? "{}");
    if (typeof parsed === "object" && parsed !== null) raw = parsed as Record<string, unknown>;
  } catch { /* start fresh */ }
  const place = raw.place as { x?: unknown; y?: unknown } | null | undefined;
  return {
    levels: "levels" in raw ? levels(raw.levels) : { ...DEFAULT.levels },
    last: levels(raw.last),
    volume: unit(raw.volume, DEFAULT.volume),
    playing: raw.playing === true,
    title: typeof raw.title === "string" ? raw.title : "levels" in raw ? null : DEFAULT.title,
    mixes: Array.isArray(raw.mixes) ? raw.mixes.filter((m) => typeof m?.name === "string").map((m) => ({ name: m.name as string, levels: levels(m.levels) })) : [],
    space: oneOf(raw.space, ["outside", "window", "inside"] as const, DEFAULT.space),
    thunder: oneOf(raw.thunder, ["rare", "normal", "often"] as const, DEFAULT.thunder),
    variation: unit(raw.variation, DEFAULT.variation),
    others: oneOf(raw.others, ["keep", "quieter", "pause"] as const, DEFAULT.others),
    wander: oneOf(raw.wander, [0, 15, 30, 60], DEFAULT.wander),
    expanded: raw.expanded !== false,
    place: Number.isFinite(place?.x) && Number.isFinite(place?.y) ? { x: place!.x as number, y: place!.y as number } : null,
  };
}

export function uniqueName(name: string, taken: readonly string[]): string {
  let result = name;
  for (let n = 2; taken.includes(result); n++) result = `${name} ${n}`;
  return result;
}
