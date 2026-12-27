import type { Picture } from "./stage";

/** Reads the date taken (DateTimeOriginal) from the EXIF data of a JPEG. */
export function exifDate(buffer: ArrayBuffer): Date | null {
  try {
    const view = new DataView(buffer);
    if (view.getUint16(0) !== 0xffd8) return null;
    let at = 2;
    while (view.getUint8(at) === 0xff && view.getUint8(at + 1) !== 0xda) {
      const size = view.getUint16(at + 2);
      if (view.getUint8(at + 1) === 0xe1 && view.getUint32(at + 4) === 0x45786966) return tiffDate(view, at + 10);
      at += 2 + size;
    }
  } catch {
    // Damaged metadata: carry on without a date.
  }
  return null;
}

function tiffDate(view: DataView, start: number): Date | null {
  const little = view.getUint16(start) === 0x4949;
  const find = (directory: number, tag: number): number | null => {
    const count = view.getUint16(directory, little);
    for (let i = 0; i < count; i++) {
      const entry = directory + 2 + i * 12;
      if (view.getUint16(entry, little) === tag) return start + view.getUint32(entry + 8, little);
    }
    return null;
  };
  const exif = find(start + view.getUint32(start + 4, little), 0x8769);
  const at = exif === null ? null : find(exif, 0x9003);
  if (at === null) return null;
  const text = Array.from({ length: 10 }, (_, i) => String.fromCharCode(view.getUint8(at + i))).join("");
  const [year, month, day] = text.split(":").map(Number);
  return year && month && day ? new Date(year, month - 1, day) : null;
}

/**
 * Loads a photo and scales it down to the size that is needed.
 * A 12 megapixel image then takes about 50 MB only briefly instead of permanently.
 */
export async function loadPicture(url: string, maxPixels: number): Promise<{ picture: Picture; date: Date | null }> {
  let source: ImageBitmap | HTMLImageElement;
  let date: Date | null = null;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    date = exifDate(await blob.slice(0, 131072).arrayBuffer());
    source = await createImageBitmap(blob);
  } catch {
    const image = new Image();
    image.src = url;
    await image.decode();
    source = image;
  }
  const [w, h] = source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
  // Cropping depends on the shorter side, so that is the one to limit.
  const scale = Math.min(1, maxPixels / Math.min(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  if (!(source instanceof HTMLImageElement)) source.close();
  return { picture: { canvas, width: canvas.width, height: canvas.height }, date };
}
