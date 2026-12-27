import { struckNote } from "./dsp";

/** Seconds per chord; four bars each. */
const CHORD = 18;
const HORIZON = 2.5;
/** Dmaj9, Bm9, Gmaj9, A6sus: every note of the scale below fits every chord. */
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [45, 52, 59, 62, 66]];
const SCALE = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83];
const BASES = [45, 52, 59, 66, 73, 80, 89];

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const between = (min: number, max: number) => min + Math.random() * (max - min);

interface Part { out: GainNode; echo: GainNode; next: number }

/** Writes endless calm music. All parts share one clock, so they always fit together. */
export class Composer {
  #parts = new Map<string, Part>();
  #notes = new Map<string, AudioBuffer>();
  #step = 4;

  constructor(private readonly ctx: AudioContext, private readonly hall: AudioNode) {}

  start(id: string, target: AudioNode): void {
    if (this.#parts.has(id)) return;
    const out = new GainNode(this.ctx, { gain: 1 });
    out.connect(target);
    // The echo follows the part's level through its own send behind the fader.
    const echo = new GainNode(this.ctx, { gain: id === "music-pads" ? 0.5 : 0.9 });
    const convolver = new ConvolverNode(this.ctx, { buffer: (this.hall as ConvolverNode).buffer });
    out.connect(echo).connect(convolver).connect(target);
    const length = id === "music-pads" ? CHORD : CHORD / 4;
    // Pads start with the present chord, melodies with the next bar.
    const now = this.ctx.currentTime;
    this.#parts.set(id, { out, echo, next: id === "music-pads" ? now + 0.1 : (Math.floor(now / length) + 1) * length });
    this.schedule();
  }

  stop(id: string): void {
    this.#parts.get(id)?.out.disconnect();
    this.#parts.get(id)?.echo.disconnect();
    this.#parts.delete(id);
  }

  schedule(): void {
    const until = this.ctx.currentTime + HORIZON;
    for (const [id, part] of this.#parts) {
      while (part.next < until) {
        const at = Math.max(part.next, this.ctx.currentTime + 0.05);
        const chord = CHORDS[Math.floor((part.next + 0.01) / CHORD) % CHORDS.length]!;
        if (id === "music-pads") {
          const end = (Math.floor((part.next + 0.01) / CHORD) + 1) * CHORD;
          this.#pad(part.out, chord, at, end - at);
          part.next = end;
        } else {
          this.#bar(id === "music-box" ? "box" : "piano", part.out, chord, at, Math.round(part.next / (CHORD / 4)) % 4);
          part.next += CHORD / 4;
        }
      }
    }
  }

  #pad(out: AudioNode, chord: readonly number[], at: number, length: number): void {
    const { ctx } = this;
    const filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 420, Q: 0.5 });
    filter.frequency.setTargetAtTime(between(700, 1100), at, 4);
    filter.frequency.setTargetAtTime(380, at + length * 0.6, 4);
    const swell = new GainNode(ctx, { gain: 0 });
    swell.gain.setValueAtTime(0, at);
    swell.gain.linearRampToValueAtTime(0.032, at + Math.min(5, length * 0.6));
    swell.gain.setValueAtTime(0.032, at + length);
    swell.gain.linearRampToValueAtTime(0, at + length + 6);
    filter.connect(swell).connect(out);
    for (const [i, note] of chord.entries()) {
      const pan = new StereoPannerNode(ctx, { pan: (i / (chord.length - 1) - 0.5) * 1.2 });
      pan.connect(filter);
      for (const detune of [-5, 6]) {
        const osc = new OscillatorNode(ctx, { type: detune < 0 ? "triangle" : "sawtooth", frequency: hertz(note), detune: detune + between(-2, 2) });
        const gain = new GainNode(ctx, { gain: detune < 0 ? 0.9 : 0.3 });
        osc.connect(gain).connect(pan);
        osc.start(at);
        osc.stop(at + length + 6.1);
        osc.onended = () => { gain.disconnect(); pan.disconnect(); swell.disconnect(); };
      }
    }
  }

  #bar(kind: "piano" | "box", out: AudioNode, chord: readonly number[], at: number, bar: number): void {
    const eighth = CHORD / 32;
    if (kind === "piano" && bar === 0) {
      this.#note(kind, out, chord[0]!, at, 0.42, -0.25);
      this.#note(kind, out, chord[1]!, at + eighth * between(1.9, 2.1), 0.28, -0.15);
    }
    if (Math.random() < 0.22) return; // silence belongs to it
    const count = 1 + Math.floor(Math.random() * (kind === "piano" ? 4 : 3));
    const beats = [0, 1, 2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5).slice(0, count).sort((a, b) => a - b);
    for (const beat of beats) {
      this.#step = Math.min(SCALE.length - 1, Math.max(0, this.#step + Math.round(between(-2.4, 2.4))));
      const late = between(0, 0.035);
      this.#note(kind, out, SCALE[this.#step]! + (kind === "box" ? 12 : 0), at + beat * eighth + late, between(0.22, 0.5), between(-0.1, 0.35));
    }
  }

  #note(kind: "piano" | "box", out: AudioNode, midi: number, at: number, strength: number, pan: number): void {
    const { ctx } = this;
    const base = BASES.reduce((best, b) => (Math.abs(b - midi) < Math.abs(best - midi) ? b : best));
    const key = `${kind}${base}`;
    let buffer = this.#notes.get(key);
    if (!buffer) {
      const data = struckNote(kind, hertz(base), ctx.sampleRate);
      buffer = new AudioBuffer({ length: data.length, sampleRate: ctx.sampleRate });
      buffer.copyToChannel(data, 0);
      this.#notes.set(key, buffer);
    }
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: hertz(midi) / hertz(base) });
    // Soft strokes are duller, as on a real instrument.
    const tone = new BiquadFilterNode(ctx, { type: "lowpass", frequency: (kind === "piano" ? 900 : 2500) + strength * 3500, Q: 0.3 });
    const gain = new GainNode(ctx, { gain: strength * (kind === "piano" ? 0.42 : 0.34) });
    const side = new StereoPannerNode(ctx, { pan });
    source.connect(tone).connect(gain).connect(side).connect(out);
    source.start(Math.max(at, ctx.currentTime));
    source.onended = () => side.disconnect();
  }
}
