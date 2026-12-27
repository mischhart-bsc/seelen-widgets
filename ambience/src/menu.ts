import { invoke, SeelenCommand } from "@seelen-ui/lib";
import type { ContextMenuItem } from "@seelen-ui/lib/types";
import { type Scene, SCENES } from "./catalog";
import type { Config } from "./settings";

export const MENU_EVENT = "ambience::menu";
export type MenuAction = { set: Record<string, unknown> } | { scene: string } | { timer: number } | { run: "toggle" | "surprise" | "reset" };

let counter = 0;
const item = (label: string, action: MenuAction, icon: string | null = null): ContextMenuItem =>
  ({ type: "Item", key: `item-${counter++}`, label, icon, value: action as never, callbackEvent: MENU_EVENT });
const submenu = (label: string, icon: string, items: ContextMenuItem[]): ContextMenuItem => ({ type: "Submenu", identifier: crypto.randomUUID(), label, icon, items });
const check = (on: boolean) => (on ? "PiCheckBold" : null);

export async function openMenu(config: Config, now: { playing: boolean; title: string; mixes: readonly Scene[]; timer: boolean }): Promise<void> {
  counter = 0;
  const items: ContextMenuItem[] = [
    item(now.playing ? "Pause" : "Play", { run: "toggle" }, now.playing ? "PiPauseBold" : "PiPlayBold"),
    submenu("Scenes", "PiMountainsBold", [...now.mixes, ...SCENES].map(({ name }) => item(name, { scene: name }, check(name === now.title)))),
    item("Surprise me", { run: "surprise" }, "PiShuffleBold"),
    submenu("Sleep timer", "PiMoonBold", [item("Off", { timer: 0 }, check(!now.timer)), ...[15, 30, 45, 60, 90, 120].map((m) => item(`${m} minutes`, { timer: m }))]),
    { type: "Separator" },
    submenu("Layer", "PiStackBold", [item("Always on top", { set: { layer: "top" } }, check(config.layer === "top")), item("On the desktop, behind windows", { set: { layer: "desktop" } }, check(config.layer === "desktop"))]),
    item(config.locked ? "Unlock position" : "Lock position", { set: { locked: !config.locked } }, "PiLockBold"),
    item("Reset position", { run: "reset" }, "PiCrosshairBold"),
  ];
  await invoke(SeelenCommand.TriggerContextMenu, { menu: { identifier: crypto.randomUUID(), items }, forwardTo: null });
}
