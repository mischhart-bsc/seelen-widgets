import type { Order } from "./settings";

export interface Photo {
  path: string;
  /** Name of the folder that holds the photo. */
  album: string;
  /** Day taken according to the file name, if recognisable. */
  date: Date | null;
}

const IMAGE = /\.(jpe?g|png|webp|gif)$/i;
const split = (path: string) => path.split(/[\\/]+/).filter(Boolean);

/** Recognises camera names such as IMG_20240712_1830, PXL_20240712…, 2024-07-12 18.30. */
export function dateFromName(name: string): Date | null {
  const match = /(?<!\d)(19[89]\d|20\d\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?!\d)/.exec(name);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = new Date(year, month, day);
  return date.getMonth() === month ? date : null;
}

export function toPhotos(paths: readonly string[]): Photo[] {
  return paths
    .filter((path) => IMAGE.test(path))
    .map((path) => {
      const parts = split(path);
      return { path, album: parts.at(-2) ?? "", date: dateFromName(parts.at(-1) ?? "") };
    });
}

/** Photos in the album (folder name or partial path such as "Holidays/2024"), subfolders included. */
export function inAlbum(photos: readonly Photo[], album: string): Photo[] {
  const wanted = split(album.toLowerCase());
  if (wanted.length === 0) return [...photos];
  return photos.filter(({ path }) => {
    const folders = split(path.toLowerCase()).slice(0, -1);
    return folders.some((_, start) => wanted.every((name, i) => folders[start + i] === name));
  });
}

/** All folders with photos, largest first. */
export function albums(photos: readonly Photo[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const { album } of photos) counts.set(album, (counts.get(album) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Anniversary: the same days (±3) in earlier years, also across New Year. */
export function isMemory(date: Date | null, today: Date): boolean {
  if (!date || date.getFullYear() >= today.getFullYear()) return false;
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return [-1, 0, 1].some((shift) => {
    const anniversary = new Date(today.getFullYear() + shift, date.getMonth(), date.getDate()).getTime();
    return Math.abs(Math.round((anniversary - day) / 86_400_000)) <= 3;
  });
}

export function arrange(photos: readonly Photo[], order: Order, today = new Date(), random = Math.random): Photo[] {
  if (order === "name") {
    return [...photos].sort((a, b) => a.path.localeCompare(b.path, "en", { numeric: true }));
  }
  const mixed = shuffle(photos, random);
  if (order === "random") return mixed;
  return [...mixed.filter((p) => isMemory(p.date, today)), ...mixed.filter((p) => !isMemory(p.date, today))];
}

/** Photo sequence with next and previous. Unreadable photos are dropped. */
export class Playlist {
  #photos: Photo[] = [];
  #index = -1;
  readonly #arrange: (photos: readonly Photo[]) => Photo[];

  constructor(photos: readonly Photo[], order: (photos: readonly Photo[]) => Photo[]) {
    this.#arrange = order;
    this.#photos = order(photos);
  }

  get length(): number {
    return this.#photos.length;
  }

  step(direction: 1 | -1): Photo | null {
    if (this.#photos.length === 0) return null;
    this.#index += direction;
    if (this.#index >= this.#photos.length) {
      // New round: reshuffle, but do not start with the photo that was just shown.
      const last = this.#photos.at(-1);
      this.#photos = this.#arrange(this.#photos);
      if (this.#photos.length > 1 && this.#photos[0] === last) this.#photos.push(this.#photos.shift()!);
      this.#index = 0;
    }
    if (this.#index < 0) this.#index = this.#photos.length - 1;
    return this.#photos[this.#index]!;
  }

  drop(photo: Photo): void {
    const at = this.#photos.indexOf(photo);
    if (at < 0) return;
    this.#photos.splice(at, 1);
    if (at <= this.#index) this.#index--;
  }
}

/** "12 July 2023", or "3 years ago today" on anniversaries. */
export function describeDate(date: Date, today = new Date()): string {
  const years = today.getFullYear() - date.getFullYear();
  if (years > 0 && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()) {
    return `${years === 1 ? "One year" : `${years} years`} ago today`;
  }
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
