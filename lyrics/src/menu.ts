import { invoke, SeelenCommand } from "@seelen-ui/lib";
import type { ContextMenuItem } from "@seelen-ui/lib/types";
import type { Config } from "./settings";

export const MENU_EVENT = "lyrics::menu";
export type MenuAction = { set: Record<string, unknown> } | { run: "toggle" | "next" | "previous" | "reload" | "reset" };

let counter = 0;
const item = (label: string, action: MenuAction, icon: string | null = null): ContextMenuItem =>
  ({ type: "Item", key: `item-${counter++}`, label, icon, value: action as never, callbackEvent: MENU_EVENT });
const choice = (key: string, current: unknown, options: readonly (readonly [string, unknown])[]) =>
  options.map(([label, value]) => item(label, { set: { [key]: value } }, value === current ? "PiCheckBold" : null));
const submenu = (label: string, icon: string, items: ContextMenuItem[]): ContextMenuItem =>
  ({ type: "Submenu", identifier: crypto.randomUUID(), label, icon, items });

const seconds = (ms: number) => Math.round(ms / 10) / 100;

export async function openMenu(config: Config, playing: boolean): Promise<void> {
  counter = 0;
  const shift = (ms: number) => ({ set: { offset: seconds(config.offset + ms) } });
  const items: ContextMenuItem[] = [
    item(playing ? "Pause" : "Play", { run: "toggle" }, playing ? "PiPauseBold" : "PiPlayBold"),
    item("Next song", { run: "next" }, "PiSkipForwardBold"),
    item("Previous song", { run: "previous" }, "PiSkipBackBold"),
    { type: "Separator" },
    submenu(`Timing (${seconds(config.offset)} s)`, "PiClockBold", [
      item("Lyrics are too late: 0.25 s earlier", shift(250)), item("Much too late: 1 s earlier", shift(1000)),
      item("Lyrics are too early: 0.25 s later", shift(-250)), item("Much too early: 1 s later", shift(-1000)),
      item("Reset timing", { set: { offset: 0 } }),
    ]),
    submenu("Style", "PiPaletteBold", choice("style", config.style, [["Outline", "outline"], ["Glass bar", "glass"], ["Neon", "neon"], ["Paper", "paper"]])),
    submenu("Lines", "PiListBold", choice("lines", String(config.lines), [["Current only", "1"], ["Current and next", "2"], ["Previous, current and next", "3"]])),
    submenu("Layer", "PiStackBold", choice("layer", config.layer, [["Always on top", "top"], ["On the desktop, behind windows", "desktop"]])),
    submenu("Mouse", "PiCursorBold", choice("mouse", config.mouse, [["Move and resize", "free"], ["Locked", "locked"], ["Click-through (undo in Seelen settings)", "ghost"]])),
    { type: "Separator" },
    item("Search lyrics again", { run: "reload" }, "PiArrowClockwiseBold"),
    item("Reset position", { run: "reset" }, "PiCrosshairBold"),
  ];
  await invoke(SeelenCommand.TriggerContextMenu, { menu: { identifier: crypto.randomUUID(), items }, forwardTo: null });
}
