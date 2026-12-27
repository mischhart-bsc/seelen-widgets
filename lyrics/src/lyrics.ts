export interface Line {
  /** Start in milliseconds. */
  time: number;
  text: string;
}

export interface Song {
  title: string;
  artist: string;
  /** Milliseconds, 0 if unknown. */
  duration: number;
}

export type Lyrics = { kind: "synced"; lines: Line[] } | { kind: "instrumental" } | { kind: "none" };

interface LrclibEntry {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
}

/** Parses LRC text, including several time stamps per line, word stamps and the offset tag. */
export function parseLrc(text: string): Line[] {
  const offset = Number(/^\[offset:\s*([+-]?\d+)\s*\]/im.exec(text)?.[1] ?? 0);
  const lines: Line[] = [];
  for (const row of text.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
    if (stamps.length === 0) continue;
    const words = row.replace(/\[\d{1,3}:[\d.:]+\]/g, "").replace(/<\d{1,3}:[\d.:]+>/g, "").replace(/\s+/g, " ").trim();
    for (const [, minutes, seconds] of stamps) {
      lines.push({ time: Math.max(0, Number(minutes) * 60_000 + Number(seconds!.replace(":", ".")) * 1000 - offset), text: words });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

/** Index of the line being sung, -1 before the first one. */
export function lineAt(lines: readonly Line[], position: number): number {
  let [low, high] = [0, lines.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (lines[middle]!.time <= position) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

/** Removes additions that lyrics databases usually do not carry: "- Remastered 2011", "(feat. X)". */
export function cleanTitle(title: string): string {
  const extra = "remaster(?:ed)?|feat\\.?|ft\\.?|with|live|mono|stereo|deluxe|bonus|radio edit|single version|album version|from";
  const cleaned = title
    .replace(new RegExp(`\\s*[([][^)\\]]*\\b(?:${extra})(?=\\W|$)[^)\\]]*[)\\]]`, "gi"), "")
    .replace(new RegExp(`\\s+[-–]\\s+(?:\\d{4}\\s+)?(?:${extra})(?=\\W|$).*$`, "i"), "")
    .trim();
  return cleaned || title;
}

export const firstArtist = (artist: string) => artist.split(/\s*(?:,|;|&|\bfeat\.?|\bft\.?)\s+/i)[0]!.trim() || artist;

const fold = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Best search hit: same artist, similar title, close in length. A wrong text is worse than none. */
export function pickResult(results: readonly LrclibEntry[], song: Song): LrclibEntry | null {
  const [title, artist] = [fold(cleanTitle(song.title)), fold(firstArtist(song.artist))];
  const gap = (entry: LrclibEntry) => (song.duration && entry.duration ? Math.abs(entry.duration * 1000 - song.duration) : 0);
  return results
    .filter((entry) => {
      const [name, by] = [fold(cleanTitle(entry.trackName ?? "")), fold(entry.artistName ?? "")];
      const sameArtist = artist === "" || (by !== "" && (by.includes(artist) || artist.includes(by)));
      return Boolean(entry.syncedLyrics) && sameArtist && name === title && gap(entry) <= 5000;
    })
    .sort((a, b) => gap(a) - gap(b))[0] ?? null;
}

const API = "https://lrclib.net/api";
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(path: string, query: Record<string, string>): Promise<unknown> {
  const url = `${API}/${path}?${new URLSearchParams(query)}`;
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: { "Lrclib-Client": "Seelen Lyrics Widget 1.0" }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
    if (response?.ok) return response.json();
    if (response?.status === 404) return null;
    if (attempt === 2) throw new Error(response ? `HTTP ${response.status}` : "offline");
    await wait(Math.min(20_000, Number(response?.headers.get("Retry-After")) * 1000 || 1500 * 3 ** attempt));
  }
}

const toLyrics = (entry: LrclibEntry): Lyrics | null => {
  const lines = parseLrc(entry.syncedLyrics ?? "");
  if (lines.length > 0) return { kind: "synced", lines };
  return entry.instrumental ? { kind: "instrumental" } : null;
};

/** Looks for synced lyrics on LRCLIB: exact first, then without title additions, then by search. */
export async function findLyrics(song: Song): Promise<Lyrics> {
  const seconds = Math.round(song.duration / 1000);
  const length: Record<string, string> = seconds >= 1 && seconds <= 3600 ? { duration: String(seconds) } : {};
  const [title, artist] = [cleanTitle(song.title), firstArtist(song.artist)];
  let instrumental = false;

  if (song.artist) {
    const attempts = [[song.title, song.artist], [title, artist]].filter(([t, a], i) => i === 0 || t !== song.title || a !== song.artist);
    for (const [track_name, artist_name] of attempts) {
      const entry = (await request("get", { track_name: track_name!, artist_name: artist_name!, ...length })) as LrclibEntry | null;
      const lyrics = entry && toLyrics(entry);
      if (lyrics?.kind === "synced") return lyrics;
      instrumental ||= lyrics?.kind === "instrumental";
    }
  }
  const results = (await request("search", { track_name: title, ...(artist ? { artist_name: artist } : {}) })) as LrclibEntry[] | null;
  const best = pickResult(results ?? [], song);
  return (best && toLyrics(best)) ?? { kind: instrumental ? "instrumental" : "none" };
}
