export type Group = "rain" | "fire" | "wind" | "water" | "nature" | "place" | "noise" | "music" | "own";
export type Levels = Record<string, number>;

export interface Sound {
  id: string;
  name: string;
  /** Word used when a mix is named after its sounds. */
  short: string;
  group: Group;
  kind: "loop" | "thunder" | "noise" | "music";
  /** Two shifted copies of the loop, left and right: wide, and the repetition disappears. */
  dual?: boolean;
  /** Seconds that the end of the recording is blended into its start. */
  seam?: number;
  /** Heard inside the room; everything else is dulled by the window. */
  inside?: boolean;
}

export const GROUPS: Record<Group, string> = {
  rain: "Rain and storm", fire: "Fire", wind: "Wind", water: "Water", nature: "Nature",
  place: "Places", noise: "Steady noise", music: "Calm music", own: "Your sounds",
};

const loop = (id: string, name: string, short: string, group: Group, more: Partial<Sound> = {}): Sound => ({ id, name, short, group, kind: "loop", dual: true, seam: 1.5, ...more });
const inside = { inside: true };

export const SOUNDS: readonly Sound[] = [
  loop("rain-soft", "Soft rain", "Rain", "rain"),
  loop("rain-steady", "Steady rain", "Rain", "rain"),
  loop("rain-roof", "Rain on the roof", "Rain", "rain"),
  loop("rain-downpour", "Downpour", "Downpour", "rain"),
  { id: "thunder", name: "Thunder", short: "Thunder", group: "rain", kind: "thunder" },
  loop("storm-far", "Distant storm", "Storm", "rain", { dual: false }),
  loop("fire-hearth", "Crackling fireplace", "Fire", "fire", inside),
  loop("fire-stove", "Wood stove", "Stove", "fire", inside),
  loop("fire-camp", "Big campfire", "Campfire", "fire", inside),
  loop("wind-soft", "Gusts of wind", "Wind", "wind"),
  loop("wind-howling", "Howling wind", "Wind", "wind"),
  loop("water-waves", "Ocean waves", "Waves", "water", { dual: false }),
  loop("water-stream", "Forest stream", "Stream", "water"),
  loop("water-brook", "Babbling brook", "Brook", "water"),
  loop("water-fall", "Waterfall", "Waterfall", "water"),
  loop("water-under", "Under water", "Deep water", "water", inside),
  loop("night-crickets", "Crickets", "Crickets", "nature"),
  loop("morning-birds", "Birdsong", "Birds", "nature", { dual: false }),
  loop("place-cafe", "Café", "Café", "place", { dual: false, inside: true }),
  loop("place-train", "Train ride", "Train", "place", { dual: false, seam: 0.12, inside: true }),
  loop("place-boat", "Wooden boat", "Boat", "place", { dual: false, inside: true }),
  loop("place-city", "City park", "City", "place", { dual: false }),
  { id: "noise-brown", name: "Brown noise (deep)", short: "Brown noise", group: "noise", kind: "noise", dual: true, inside: true },
  { id: "noise-pink", name: "Pink noise (soft)", short: "Pink noise", group: "noise", kind: "noise", dual: true, inside: true },
  { id: "noise-white", name: "White noise (bright)", short: "White noise", group: "noise", kind: "noise", dual: true, inside: true },
  { id: "music-pads", name: "Warm chords", short: "Chords", group: "music", kind: "music", inside: true },
  { id: "music-piano", name: "Quiet piano", short: "Piano", group: "music", kind: "music", inside: true },
  { id: "music-box", name: "Music box", short: "Music box", group: "music", kind: "music", inside: true },
];

export const THUNDER_CLIPS = 6;

export interface Scene {
  name: string;
  levels: Levels;
}

export const SCENES: readonly Scene[] = [
  { name: "By the fireplace", levels: { "fire-hearth": 0.8, "fire-stove": 0.45, "wind-soft": 0.25 } },
  { name: "Thunderstorm", levels: { "rain-downpour": 0.65, thunder: 0.85, "wind-soft": 0.4 } },
  { name: "Cabin in the storm", levels: { "fire-hearth": 0.8, "rain-roof": 0.6, thunder: 0.6, "wind-howling": 0.25 } },
  { name: "Soft rain", levels: { "rain-soft": 0.7 } },
  { name: "Attic window", levels: { "rain-roof": 0.75, "rain-soft": 0.3, "music-piano": 0.5 } },
  { name: "Campfire night", levels: { "fire-camp": 0.75, "night-crickets": 0.35, "water-brook": 0.25 } },
  { name: "Seaside", levels: { "water-waves": 0.8, "wind-soft": 0.3 } },
  { name: "Forest stream", levels: { "water-stream": 0.65, "morning-birds": 0.5 } },
  { name: "Night train", levels: { "place-train": 0.6, "rain-steady": 0.4, thunder: 0.35 } },
  { name: "Rainy café", levels: { "place-cafe": 0.6, "rain-steady": 0.5, "music-pads": 0.3 } },
  { name: "Below deck", levels: { "place-boat": 0.65, "water-waves": 0.4, "storm-far": 0.4 } },
  { name: "Deep sea", levels: { "water-under": 0.75, "music-pads": 0.45 } },
  { name: "Piano by the fire", levels: { "music-piano": 0.7, "music-pads": 0.35, "fire-hearth": 0.6 } },
  { name: "Deep focus", levels: { "noise-brown": 0.7, "rain-steady": 0.3 } },
];

/** Active sounds, loudest first. */
export const active = (levels: Levels): string[] => Object.keys(levels).filter((id) => levels[id]! > 0).sort((a, b) => levels[b]! - levels[a]!);

export const sameLevels = (a: Levels, b: Levels): boolean => {
  const [x, y] = [active(a), active(b)];
  return x.length === y.length && x.every((id) => Math.abs(a[id]! - (b[id] ?? 0)) < 0.005);
};

/** "Rain, fire and piano" */
export function nameMix(levels: Levels, sounds: readonly Sound[] = SOUNDS): string {
  const words = [...new Set(active(levels).map((id) => sounds.find((s) => s.id === id)?.short).filter((w): w is string => !!w))].slice(0, 3)
    .map((word, i) => (i ? word[0]!.toLowerCase() + word.slice(1) : word));
  if (!words.length) return "Silence";
  return words.length === 1 ? words[0]! : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** One main sound with one to three quieter companions from other groups. */
export function surprise(random: () => number = Math.random): Levels {
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const of = (group: Group) => SOUNDS.filter((s) => s.group === group);
  const mains: Group[] = ["rain", "fire", "water", "rain", "fire", "wind", "place"];
  const main = pick(mains);
  const levels: Levels = { [pick(of(main).filter((s) => s.kind !== "thunder")).id]: 0.6 + random() * 0.25 };
  const others = (["rain", "fire", "wind", "water", "nature", "music"] as Group[]).filter((g) => g !== main).sort(() => random() - 0.5);
  for (const group of others.slice(0, 1 + Math.floor(random() * 3))) levels[pick(of(group)).id] = 0.25 + random() * 0.3;
  if (main === "rain" && random() < 0.6) levels.thunder = 0.4 + random() * 0.4;
  return levels;
}
