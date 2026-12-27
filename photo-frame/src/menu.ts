import { invoke, SeelenCommand } from "@seelen-ui/lib";
import type { ContextMenuItem } from "@seelen-ui/lib/types";
import { CLASSICS, type FrameDesign, HEARTS, ROMANTIC } from "./frames";
import type { Config } from "./settings";

export const MENU_EVENT = "bilderrahmen::menu";

/** What a menu item triggers: a changed setting or an action. */
export type MenuAction =
  | { set: Record<string, unknown> }
  | { size: number }
  | { run: "next" | "previous" | "pause" | "hide" | "explorer" | "add" | "remove" };

export interface MenuState {
  config: Config;
  frame: FrameDesign;
  ownFrames: readonly { id: string; name: string }[];
  albums: readonly { name: string; count: number }[];
  photos: number;
  paused: boolean;
  isExtra: boolean;
}

const CHECK = "PiCheckBold";
let counter = 0;

function item(label: string, action: MenuAction, icon: string | null = null, extra: { disabled?: boolean; danger?: boolean } = {}): ContextMenuItem {
  return { type: "Item", key: `item-${counter++}`, label, icon, value: action as never, callbackEvent: MENU_EVENT, ...extra };
}

function submenu(label: string, icon: string, items: ContextMenuItem[]): ContextMenuItem {
  return { type: "Submenu", identifier: crypto.randomUUID(), label, icon, items };
}

/** Fixed choices for one setting, the current one ticked. */
function choice(key: string, current: unknown, options: readonly (readonly [string, unknown])[]): ContextMenuItem[] {
  return options.map(([label, value]) => item(label, { set: { [key]: value } }, value === current ? CHECK : null));
}

const LINE: ContextMenuItem = { type: "Separator" };

export function buildMenu(state: MenuState): ContextMenuItem[] {
  const { config, frame, ownFrames, albums, photos, paused, isExtra } = state;
  // A manual choice ends the automatic rotation, otherwise it would be gone again right away.
  const frames = (list: readonly FrameDesign[]) =>
    list.map(({ id, name }) => item(name, { set: { frame: id, frameCycle: "off" } }, id === frame.id ? CHECK : null));
  const none = photos === 0;
  return [
    item("Next photo", { run: "next" }, "PiCaretRightBold", { disabled: none }),
    item("Previous photo", { run: "previous" }, "PiCaretLeftBold", { disabled: none }),
    item(paused ? "Resume slideshow" : "Pause slideshow", { run: "pause" }, paused ? "PiPlayBold" : "PiPauseBold", { disabled: none }),
    item("Show photo in Explorer", { run: "explorer" }, "PiFolderOpenBold", { disabled: none }),
    LINE,
    submenu("Hearts", "PiHeartBold", frames(HEARTS)),
    submenu("Romantic", "PiEnvelopeSimpleBold", frames(ROMANTIC)),
    submenu("Classic", "PiFrameCornersBold", frames(CLASSICS)),
    submenu("My frames", "PiImageSquareBold", ownFrames.length ? ownFrames.map(({ id, name }) => item(name, { set: { frame: id, frameCycle: "off" } }, id === frame.id ? CHECK : null)) : [
      item("Put PNG frames into Pictures\\Frames", { run: "next" }, null, { disabled: true }),
    ]),
    submenu("Rotate frames", "PiShuffleBold", choice("frameCycle", config.frameCycle, [
      ["Off", "off"], ["A different heart every day", "hearts-daily"], ["A different frame every day", "all-daily"],
      ["A different heart with every photo", "hearts-photo"], ["A different frame with every photo", "all-photo"],
    ])),
    submenu("Album", "PiImagesBold", [
      ...choice("album", config.album, [["All photos", ""]]),
      ...albums.slice(0, 18).map(({ name, count }) => item(`${name} (${count})`, { set: { album: name } }, name.toLowerCase() === config.album.toLowerCase() ? CHECK : null)),
    ]),
    submenu("Change photo every", "PiTimerBold", choice("seconds", config.seconds, [
      ["10 seconds", 10], ["30 seconds", 30], ["1 minute", 60], ["5 minutes", 300], ["30 minutes", 1800], ["1 hour", 3600], ["1 day", 86400],
    ])),
    LINE,
    submenu("Size", "PiArrowsOutBold", [["Small", 220], ["Medium", 340], ["Large", 500], ["Extra large", 720]].map(([label, size]) => item(String(label), { size: Number(size) }))),
    submenu("Layer", "PiStackBold", choice("layer", config.layer, [["Always on top", "top"], ["On the desktop, behind windows", "desktop"]])),
    submenu("Mouse", "PiCursorBold", choice("mouse", config.mouse, [
      ["Move and resize", "free"], ["Locked", "locked"], ["Click-through (undo in Seelen settings)", "ghost"],
    ])),
    item("Hide for 10 minutes", { run: "hide" }, "PiEyeSlashBold"),
    LINE,
    item("Add another frame", { run: "add" }, "PiPlusBold"),
    ...(isExtra ? [item("Remove this frame", { run: "remove" }, "PiTrashBold", { danger: true })] : []),
  ];
}

export async function openMenu(state: MenuState): Promise<void> {
  counter = 0;
  await invoke(SeelenCommand.TriggerContextMenu, {
    menu: { identifier: crypto.randomUUID(), items: buildMenu(state) },
    forwardTo: null,
  });
}
