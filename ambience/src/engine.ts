import { type Levels, type Sound, SOUNDS, THUNDER_CLIPS } from "./catalog";
import { echo, noise, rms, seamless, softCeiling } from "./dsp";
import { Composer } from "./music";
import type { Space, Thunder } from "./state";

const TICK_MS = 500;
/** Unused recordings leave memory after this time. */
const KEEP_MS = 20_000;
const SPACES: Record<Space, { cutoff: number; gain: number }> = {
  outside: { cutoff: 19_000, gain: 1 }, window: { cutoff: 2400, gain: 0.9 }, inside: { cutoff: 750, gain: 0.85 },
};
const GAPS: Record<Thunder, [number, number]> = { rare: [60, 150], normal: [20, 65], often: [7, 24] };
const OWN_LOUDNESS = 0.05;

/** Loudness is felt roughly as the square of the slider. */
export const curve = (value: number): number => value * value;

const between = (min: number, max: number) => min + Math.random() * (max - min);

interface Channel {
  sound: Sound;
  gain: GainNode;
  drift: GainNode;
  pan: StereoPannerNode;
  sources: AudioBufferSourceNode[];
  loading: boolean;
  failed: boolean;
  nextDrift: number;
  idleSince: number | null;
}

export interface EngineEvents {
  /** The browser refuses sound until the widget is clicked. */
  blocked(blocked: boolean): void;
  failed(sound: Sound, error: unknown): void;
  /** Lightning, `strength` 0 to 1. */
  flash(strength: number): void;
  tick(): void;
}

export class Engine {
  #ctx: AudioContext | null = null;
  #levels: Levels = {};
  #playing = false;
  #volume = 0.6;
  #duck = 1;
  #fade = 1;
  #space: Space = "outside";
  #variation = 0.5;
  #thunder: Thunder = "normal";
  #nextStrike = 0;
  #strike: Promise<AudioBuffer> | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  #sleep: ReturnType<typeof setTimeout> | undefined;
  #channels = new Map<string, Channel>();
  #own = new Map<string, Sound>();
  #composer!: Composer;
  #nodes!: { outside: BiquadFilterNode; near: GainNode; master: GainNode; valley: ConvolverNode };

  constructor(
    /** Bytes of a recording by name. */
    private readonly load: (id: string) => Promise<ArrayBuffer>,
    private readonly events: EngineEvents,
  ) {}

  get context(): AudioContext | null { return this.#ctx; }

  setOwn(sounds: readonly Sound[]): void {
    this.#own = new Map(sounds.map((s) => [s.id, s]));
    for (const [id, channel] of this.#channels) if (channel.sound.group === "own" && !this.#own.has(id)) this.#drop(id, channel);
  }

  setLevels(levels: Levels): void {
    this.#levels = levels;
    if (this.#playing) this.#apply();
  }

  setMaster(volume: number, duck: number, fade: number, seconds = 0.25): void {
    [this.#volume, this.#duck, this.#fade] = [volume, duck, fade];
    this.#applyMaster(seconds);
  }

  setCharacter(space: Space, variation: number, thunder: Thunder): void {
    const often = thunder !== this.#thunder;
    [this.#space, this.#variation, this.#thunder] = [space, variation, thunder];
    if (!this.#ctx) return;
    if (often) this.#nextStrike = this.#ctx.currentTime + between(2, 6);
    const { cutoff, gain } = SPACES[space];
    this.#nodes.outside.frequency.setTargetAtTime(cutoff, this.#ctx.currentTime, 0.4);
    this.#nodes.outside.Q.value = 0.3;
    this.#glide(this.#outsideGain.gain, gain, 0.4);
    for (const channel of this.#channels.values()) channel.nextDrift = 0;
  }

  async play(): Promise<void> {
    this.#playing = true;
    clearTimeout(this.#sleep);
    for (const channel of this.#channels.values()) channel.failed = false; // perhaps the internet is back
    const ctx = (this.#ctx ??= this.#create());
    this.#nextStrike = ctx.currentTime + between(3, 8);
    this.#timer ??= setInterval(() => this.#tick(), TICK_MS);
    // Without a click the promise stays open, so the state decides.
    void ctx.resume().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!this.#playing) return;
    this.events.blocked(ctx.state !== "running");
    this.#applyMaster(0.5);
    this.#apply();
  }

  pause(): void {
    this.#playing = false;
    this.events.blocked(false);
    clearInterval(this.#timer);
    this.#timer = undefined;
    const ctx = this.#ctx;
    if (!ctx) return;
    this.#applyMaster(0.2);
    clearTimeout(this.#sleep);
    // A suspended context costs no processor time.
    this.#sleep = setTimeout(() => void ctx.suspend(), 1300);
  }

  /** Called on every click in the widget. */
  unlock(): void {
    if (!this.#playing || !this.#ctx || this.#ctx.state === "running") return;
    void this.#ctx.resume().catch(() => undefined);
  }

  async decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return (this.#ctx ??= this.#create()).decodeAudioData(bytes);
  }

  /** Test and debugging aid. */
  inspect(): { id: string; sources: number; level: number }[] {
    return [...this.#channels.values()].map((c) => ({ id: c.sound.id, sources: c.sources.length, level: c.gain.gain.value }));
  }

  // --- Set-up -------------------------------------------------------------------

  #outsideGain!: GainNode;

  #create(): AudioContext {
    const ctx = new AudioContext({ latencyHint: "playback" });
    ctx.onstatechange = () => { if (ctx.state === "running") this.events.blocked(false); };
    const master = new GainNode(ctx, { gain: 0 });
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -8, knee: 8, ratio: 12, attack: 0.004, release: 0.3 });
    // Rounds off the rare peaks that are too fast for the limiter.
    const ceiling = new WaveShaperNode(ctx, { curve: softCeiling() });
    master.connect(limiter).connect(ceiling).connect(ctx.destination);

    const { cutoff, gain } = SPACES[this.#space];
    const outside = new BiquadFilterNode(ctx, { type: "lowpass", frequency: cutoff, Q: 0.3 });
    this.#outsideGain = new GainNode(ctx, { gain });
    outside.connect(this.#outsideGain).connect(master);

    const near = new GainNode(ctx);
    near.connect(master);

    const valley = this.#echo(ctx, 4.5, 0.93);
    valley.connect(outside);
    const hall = this.#echo(ctx, 3.8, 0.75);
    hall.connect(near);
    this.#nodes = { outside, near, master, valley };
    this.#composer = new Composer(ctx, hall);
    return ctx;
  }

  #echo(ctx: AudioContext, seconds: number, dullness: number): ConvolverNode {
    const buffer = new AudioBuffer({ length: Math.floor(seconds * ctx.sampleRate), numberOfChannels: 2, sampleRate: ctx.sampleRate });
    for (const side of [0, 1]) buffer.copyToChannel(echo(seconds, dullness, ctx.sampleRate), side);
    return new ConvolverNode(ctx, { buffer });
  }

  // --- Levels -------------------------------------------------------------------

  #glide(param: AudioParam, value: number, seconds: number): void {
    const now = this.#ctx!.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, seconds);
  }

  #applyMaster(seconds: number): void {
    if (!this.#ctx) return;
    this.#glide(this.#nodes.master.gain, this.#playing ? curve(this.#volume) * 1.9 * this.#duck * this.#fade : 0, seconds);
  }

  #apply(): void {
    for (const [id, level] of Object.entries(this.#levels)) {
      const sound = SOUNDS.find((s) => s.id === id) ?? this.#own.get(id);
      if (!sound || level <= 0) continue;
      if (id === "thunder") {
        this.#strike ??= this.#prepareStrike();
        continue;
      }
      let channel = this.#channels.get(id);
      if (!channel) this.#channels.set(id, (channel = this.#open(sound)));
      channel.idleSince = null;
      this.#glide(channel.gain.gain, curve(level) * 1.6, 0.35);
      if (!channel.sources.length && !channel.loading && !channel.failed) void this.#fill(channel);
    }
    for (const [id, channel] of this.#channels) {
      if ((this.#levels[id] ?? 0) > 0 || channel.idleSince !== null) continue;
      channel.idleSince = Date.now();
      this.#glide(channel.gain.gain, 0, 0.35);
    }
    if (!(this.#levels.thunder! > 0)) this.#strike = null;
  }

  #open(sound: Sound): Channel {
    const ctx = this.#ctx!;
    const gain = new GainNode(ctx, { gain: 0 });
    const drift = new GainNode(ctx);
    const pan = new StereoPannerNode(ctx);
    drift.connect(pan).connect(gain).connect(sound.inside || sound.group === "own" ? this.#nodes.near : this.#nodes.outside);
    return { sound, gain, drift, pan, sources: [], loading: false, failed: false, nextDrift: 0, idleSince: null };
  }

  #drop(id: string, channel: Channel): void {
    for (const source of channel.sources) source.stop();
    if (channel.sound.kind === "music") this.#composer.stop(id);
    channel.gain.disconnect();
    this.#channels.delete(id);
  }

  async #fill(channel: Channel): Promise<void> {
    const { sound } = channel;
    if (sound.kind === "music") return this.#composer.start(sound.id, channel.drift);
    channel.loading = true;
    try {
      const buffer = await this.#loop(sound);
      if (this.#channels.get(sound.id) !== channel) return;
      const ctx = this.#ctx!;
      const decks = sound.dual ? [{ rate: 1, pan: -0.55, at: 0 }, { rate: 0.96, pan: 0.55, at: buffer.duration * between(0.35, 0.65) }] : [{ rate: 1, pan: 0, at: 0 }];
      const start = between(0, buffer.duration * 0.3);
      for (const deck of decks) {
        const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, playbackRate: deck.rate });
        source.connect(new StereoPannerNode(ctx, { pan: deck.pan })).connect(channel.drift);
        source.start(0, (deck.at + start) % buffer.duration);
        channel.sources.push(source);
      }
    } catch (error) {
      channel.failed = true;
      this.events.failed(sound, error);
    } finally {
      channel.loading = false;
    }
  }

  async #loop(sound: Sound): Promise<AudioBuffer> {
    const ctx = this.#ctx!;
    let sides: Float32Array[];
    if (sound.kind === "noise") sides = [noise(sound.id.slice(6) as "brown", 14 * ctx.sampleRate)];
    else {
      const raw = await ctx.decodeAudioData(await this.load(sound.id));
      const own = sound.group === "own";
      // Long files would fill the memory: 4 minutes are plenty for a loop.
      const length = own ? Math.min(raw.length, 240 * ctx.sampleRate) : raw.length;
      sides = Array.from({ length: Math.min(2, raw.numberOfChannels) }, (_, i) => raw.getChannelData(i).subarray(0, length));
      if (own) {
        const gain = Math.min(6, OWN_LOUDNESS / (rms(sides[0]!) || 1));
        sides = sides.map((side) => side.map((v) => v * gain));
      }
    }
    const looped = sides.map((side) => seamless(side, (sound.seam ?? 1.5) * ctx.sampleRate));
    const buffer = new AudioBuffer({ length: looped[0]!.length, numberOfChannels: looped.length, sampleRate: ctx.sampleRate });
    looped.forEach((side, i) => buffer.copyToChannel(side, i));
    return buffer;
  }

  // --- While playing --------------------------------------------------------------

  #tick(): void {
    const ctx = this.#ctx!;
    this.events.tick();
    // Also brings the sound back after standby or a lost output device.
    if (ctx.state !== "running") return void ctx.resume().catch(() => undefined);
    const now = ctx.currentTime;
    for (const [id, channel] of [...this.#channels]) {
      if (channel.idleSince !== null) {
        if (Date.now() - channel.idleSince > KEEP_MS) this.#drop(id, channel);
        continue;
      }
      if (now < channel.nextDrift) continue;
      const first = channel.nextDrift === 0;
      channel.nextDrift = now + between(6, 16);
      const v = channel.sound.kind === "music" ? 0 : this.#variation;
      channel.drift.gain.setTargetAtTime(1 + v * between(-0.55, 0.4), now, first ? 1 : between(2, 4.5));
      channel.pan.pan.setTargetAtTime(v * between(-0.35, 0.35), now, between(2, 5));
    }
    this.#composer.schedule();
    if (this.#levels.thunder! > 0 && now >= this.#nextStrike) {
      this.#nextStrike = now + between(...GAPS[this.#thunder]);
      void this.#thunderclap(this.#levels.thunder!);
    }
  }

  #clip = 0;
  #prepareStrike(): Promise<AudioBuffer> {
    this.#clip = (this.#clip + 1 + Math.floor(Math.random() * (THUNDER_CLIPS - 1))) % THUNDER_CLIPS; // never the same twice
    const clip = this.load(`thunder-${this.#clip + 1}`).then((bytes) => this.#ctx!.decodeAudioData(bytes));
    clip.catch((error) => this.events.failed(SOUNDS.find((s) => s.id === "thunder")!, error));
    return clip;
  }

  /** Near strikes are loud, bright and follow the flash at once; far ones rumble in later. */
  async #thunderclap(level: number): Promise<void> {
    const ctx = this.#ctx!;
    let buffer: AudioBuffer;
    try {
      buffer = await (this.#strike ?? this.#prepareStrike());
    } catch {
      this.#strike = null; // the next strike tries again
      return;
    }
    this.#strike = this.#prepareStrike();
    const distance = Math.random() ** 0.7;
    this.events.flash(1 - distance * 0.75);
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: between(0.84, 1.08) });
    const air = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 9000 * 0.045 ** distance, Q: 0.2 });
    const gain = new GainNode(ctx, { gain: curve(level) * 1.7 * (1 - 0.6 * distance) });
    const pan = new StereoPannerNode(ctx, { pan: between(-0.7, 0.7) });
    const far = new GainNode(ctx, { gain: 0.25 + distance * 0.6 });
    source.connect(air).connect(gain).connect(pan);
    pan.connect(this.#nodes.outside);
    pan.connect(far).connect(this.#nodes.valley);
    source.start(ctx.currentTime + 0.15 + distance * 2.6);
    source.onended = () => { pan.disconnect(); far.disconnect(); };
  }
}
