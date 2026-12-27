import { CLASSICS } from "./classics";
import { aquarell, doodle, mixtape } from "./doodles";
import { HEARTS } from "./hearts";
import { LOVE } from "./love";
import type { FrameDesign } from "./types";

export * from "./types";
export { CLASSICS, HEARTS };
export const ROMANTIC: readonly FrameDesign[] = [doodle, aquarell, mixtape, ...LOVE];
export const FRAMES: readonly FrameDesign[] = [...HEARTS, ...ROMANTIC, ...CLASSICS];

/** The user's own image frames, added at runtime. */
const own = new Map<string, FrameDesign>();
export const registerFrame = (frame: FrameDesign) => void own.set(frame.id, frame);

export const findFrame = (id: string): FrameDesign => FRAMES.find((frame) => frame.id === id) ?? own.get(id) ?? FRAMES[0]!;
