import type { Sound } from "./catalog";

const STORE = "sounds";
/** Longer files are cut: 4 minutes are looped at most. */
const LIMITS: [RegExp, number][] = [[/\.(mp3|ogg|opus)$/i, 5e6], [/\.wav$/i, 45e6]];
const MAX_BYTES = 45e6;

interface Entry { id: string; name: string; bytes: ArrayBuffer }

const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

/** The user's own recordings, copied into the widget's storage. */
export class OwnSounds {
  #db: Promise<IDBDatabase> | null = null;

  #store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    this.#db ??= (() => {
      const request = indexedDB.open("misch-ambience", 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
      return done(request);
    })();
    return this.#db.then((db) => db.transaction(STORE, mode).objectStore(STORE));
  }

  async list(): Promise<Sound[]> {
    const sounds: Sound[] = [];
    const cursor = (await this.#store("readonly")).openCursor();
    return new Promise((resolve, reject) => {
      cursor.onerror = () => reject(cursor.error);
      cursor.onsuccess = () => {
        const at = cursor.result;
        if (!at) return resolve(sounds.sort((a, b) => a.name.localeCompare(b.name)));
        const { id, name } = at.value as Entry;
        sounds.push({ id, name, short: name, group: "own", kind: "loop", seam: 2 });
        at.continue();
      };
    });
  }

  async bytes(id: string): Promise<ArrayBuffer> {
    const entry = (await done((await this.#store("readonly")).get(id))) as Entry | undefined;
    if (!entry) throw new Error("no longer stored");
    return entry.bytes;
  }

  /** Stores a file after `decode` has accepted it. */
  async add(file: File, decode: (bytes: ArrayBuffer) => Promise<unknown>): Promise<string> {
    const limit = LIMITS.find(([type]) => type.test(file.name))?.[1];
    if (!limit && file.size > MAX_BYTES) throw new Error("larger than 45 MB");
    const bytes = await file.slice(0, limit ?? file.size).arrayBuffer();
    await decode(bytes.slice(0)); // decoding empties the buffer, so it gets a copy
    const id = `own-${crypto.randomUUID()}`;
    const name = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || "Sound";
    await done((await this.#store("readwrite")).put({ id, name, bytes } satisfies Entry));
    return id;
  }

  async remove(id: string): Promise<void> {
    await done((await this.#store("readwrite")).delete(id));
  }
}
