/** The fields used from Seelen's media sessions. */
export interface Player {
  umid: string;
  title: string;
  author: string;
  owner: { name: string };
  /** Nanoseconds, except lastUpdatedTime: 100 ns ticks since the year 1601. */
  timeline: { end: number; position: number; lastUpdatedTime: number };
  playing: boolean;
  default: boolean;
}

export type Source = "spotify" | "any";

const isSpotify = (player: Player) => /spotif/i.test(`${player.owner.name} ${player.umid}`);

/** The player to follow: playing ones first, Spotify before others if wanted, then the system default. */
export function choosePlayer(players: readonly Player[], source: Source): Player | null {
  const score = (p: Player) => Number(p.playing) * 4 + Number(source === "spotify" && isSpotify(p)) * 2 + Number(p.default);
  return players
    .filter((p) => p.title.trim() !== "")
    .reduce<Player | null>((best, p) => (best && score(best) >= score(p) ? best : p), null);
}

const ticksToUnixMs = (ticks: number) => ticks / 10_000 - 11_644_473_600_000;

/**
 * Knows the position within the song at any moment.
 *
 * Players report their position only now and then, so it is carried on in between. Some also
 * report the old position right after a song change or do not update it when resuming.
 */
export class SongClock {
  #position = 0;
  #at = 0;
  #playing = false;
  #song = "";
  #report = "";
  #duration = 0;

  get duration(): number {
    return this.#duration;
  }

  update(player: Player, now: number): void {
    const { position, end, lastUpdatedTime } = player.timeline;
    const song = `${player.umid}|${player.title}|${player.author}`;
    const report = `${position}|${lastUpdatedTime}`;
    const newSong = song !== this.#song;
    const newReport = report !== this.#report;
    this.#duration = end / 1e6;

    if (newReport) {
      const age = now - ticksToUnixMs(lastUpdatedTime);
      const carried = position / 1e6 + (player.playing && age > 0 ? age : 0);
      const plausible = age < 86_400_000 && (this.#duration === 0 || carried <= this.#duration + 1500);
      this.#set(plausible ? carried : position / 1e6, now);
    } else if (newSong) {
      this.#set(0, now); // the report still belongs to the previous song
    } else if (player.playing !== this.#playing) {
      this.#set(this.at(now), now);
    }
    this.#playing = player.playing;
    this.#song = song;
    this.#report = report;
  }

  /** Position in milliseconds. */
  at(now: number): number {
    const position = this.#position + (this.#playing ? now - this.#at : 0);
    return this.#duration ? Math.min(position, this.#duration) : position;
  }

  #set(position: number, now: number): void {
    this.#position = Math.max(0, position);
    this.#at = now;
  }
}
