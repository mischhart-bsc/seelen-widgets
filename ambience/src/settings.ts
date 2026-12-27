export type Layer = "top" | "desktop";
export interface Config {
  theme: "scene" | "dark" | "light";
  size: number;
  idleOpacity: number;
  animate: boolean;
  layer: Layer;
  locked: boolean;
  resume: boolean;
}

export function parseConfig(raw: Record<string, unknown>): Config {
  const percent = (key: string, min: number, max: number) => {
    const value = Number(raw[key] ?? 100);
    return (Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 100) / 100;
  };
  return {
    theme: raw.theme === "dark" || raw.theme === "light" ? raw.theme : "scene",
    size: percent("size", 70, 160),
    idleOpacity: percent("idleOpacity", 15, 100),
    animate: raw.animate !== false,
    layer: raw.layer === "desktop" ? "desktop" : "top",
    locked: raw.locked === true,
    resume: raw.resume !== false,
  };
}
