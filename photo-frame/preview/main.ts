import { CLASSICS, FRAMES, findFrame, type FrameDesign, HEARTS, registerFrame, ROMANTIC } from "../src/frames";
import { loadOwnFrame } from "../src/frames/own";
import { loadPicture } from "../src/loader";
import { scene } from "../src/sample";
import { type Look, type Picture, Stage } from "../src/stage";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wall = $("wall");
const holder = $("frame");
const [color, own, caption, tilt, shade, size, photo] = ["color", "own", "caption", "tilt", "shade", "size", "photo"].map((id) => $<HTMLInputElement>(id)) as HTMLInputElement[];

let current: FrameDesign = FRAMES[0]!;
let picture: Picture = scene(4 / 3);
const look = (): Look => ({
  frameId: current.id, accent: own!.checked ? color!.value : null, ratio: "photo", shadow: Number(shade!.value) / 100,
  tilt: Number(tilt!.value), focus: 0.35, transition: "fade", animateFrame: true, animatePhoto: false,
});
const stage = new Stage(holder, look());

function sizeNow(): number {
  return Math.round((Math.min(wall.clientWidth, wall.clientHeight) * Number(size!.value)) / 100);
}
function hang(x = 0.5, y = 0.5): void {
  holder.dataset.x = String(x);
  holder.dataset.y = String(y);
  holder.style.left = `${x * 100}%`;
  holder.style.top = `${y * 100}%`;
}
async function resize(settle = true): Promise<void> {
  const s = sizeNow();
  holder.style.width = holder.style.height = `${s}px`;
  await stage.resize(s, settle);
}
const update = () => stage.setLook(look());

async function choose(frame: FrameDesign): Promise<void> {
  current = frame;
  if (!own!.checked) color!.value = frame.accent;
  $("name").textContent = frame.name;
  document.querySelectorAll<HTMLElement>("[data-frame]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.frame === frame.id)));
  await update();
}

async function gallery(list: readonly FrameDesign[], target: HTMLElement): Promise<void> {
  for (const frame of list) {
    const button = document.createElement("button");
    button.dataset.frame = frame.id;
    button.setAttribute("aria-pressed", String(frame === current));
    const view = document.createElement("span");
    view.className = "view";
    const label = document.createElement("span");
    label.textContent = frame.name;
    button.append(view, label);
    button.addEventListener("click", () => {
      void choose(findFrame(frame.id));
      if (wall.getBoundingClientRect().bottom < 200) wall.scrollIntoView({ behavior: "smooth" });
    });
    target.append(button);
    const thumb = new Stage(view, { frameId: frame.id, accent: null, ratio: "photo", shadow: 0.7, tilt: 0, focus: 0.35, transition: "none", animateFrame: false, animatePhoto: false });
    await thumb.resize(view.clientWidth || 200);
    await thumb.show(scene(4 / 3), "");
  }
}

own!.addEventListener("change", () => { if (!own!.checked) color!.value = current.accent; void update(); });
color!.addEventListener("input", () => { own!.checked = true; void update(); });
tilt!.addEventListener("input", () => void update());
shade!.addEventListener("input", () => void update());
size!.addEventListener("input", () => void resize());
caption!.addEventListener("input", () => void stage.show(picture, caption!.value.trim()));

async function usePhoto(file: File | undefined): Promise<void> {
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    picture = (await loadPicture(url, 1200)).picture;
    $("note").textContent = "Your photo stays in this browser and is not uploaded anywhere.";
    await stage.show(picture, caption!.value.trim());
  } catch {
    $("note").textContent = "This image cannot be opened. Use a JPG or PNG.";
  } finally {
    URL.revokeObjectURL(url);
  }
}
const pngFrame = $<HTMLInputElement>("pngframe");
pngFrame.addEventListener("change", async () => {
  const file = pngFrame.files?.[0];
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const frame = await loadOwnFrame("own:preview", file.name.replace(/\.\w+$/, ""), url);
    const unique = { ...frame, id: `own:${Date.now()}` };
    registerFrame(unique);
    await choose(unique);
    $("note").textContent = "Copy this PNG to Pictures\\Frames to use it in the widget.";
  } catch {
    $("note").textContent = "No transparent opening found. The centre of the PNG has to be transparent.";
  } finally {
    URL.revokeObjectURL(url);
    pngFrame.value = "";
  }
});
photo!.addEventListener("change", () => void usePhoto(photo!.files?.[0]));
wall.addEventListener("dragover", (event) => event.preventDefault());
wall.addEventListener("drop", (event) => { event.preventDefault(); void usePhoto(event.dataTransfer?.files[0]); });

holder.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  holder.setPointerCapture(event.pointerId);
  const [x, y] = [Number(holder.dataset.x), Number(holder.dataset.y)];
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const move = (e: PointerEvent) => hang(clamp(x + (e.clientX - event.clientX) / wall.clientWidth), clamp(y + (e.clientY - event.clientY) / wall.clientHeight));
  holder.addEventListener("pointermove", move);
  for (const end of ["pointerup", "pointercancel"]) holder.addEventListener(end, () => holder.removeEventListener("pointermove", move), { once: true });
});

async function start(): Promise<void> {
  hang();
  await resize();
  await choose(current);
  await stage.show(picture, "");
  new ResizeObserver(() => void resize()).observe(wall);
  await gallery(HEARTS, $("hearts"));
  await gallery(ROMANTIC, $("romantic"));
  await gallery(CLASSICS, $("classics"));
}
void start();
