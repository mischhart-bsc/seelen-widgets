/** Pure sound maths, without the browser's audio system. */

/** Blends the end into the start with equal power, so that the result loops without a seam. */
export function seamless(input: Float32Array, fade: number): Float32Array<ArrayBuffer> {
  const f = Math.min(Math.floor(fade), Math.floor(input.length / 3));
  const length = input.length - f;
  const out = new Float32Array(length);
  out.set(input.subarray(0, length));
  for (let i = 0; i < f; i++) {
    const angle = (i / f) * (Math.PI / 2);
    out[i] = input[i]! * Math.sin(angle) + input[length + i]! * Math.cos(angle);
  }
  return out;
}

export const rms = (data: Float32Array): number => {
  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i]! * data[i]!;
  return Math.sqrt(sum / Math.max(1, data.length));
};

function level(data: Float32Array<ArrayBuffer>, target: number): Float32Array<ArrayBuffer> {
  const gain = target / (rms(data) || 1);
  for (let i = 0; i < data.length; i++) data[i]! *= gain;
  return data;
}

export function noise(color: "brown" | "pink" | "white", length: number, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const out = new Float32Array(length);
  let [brown, b0, b1, b2] = [0, 0, 0, 0];
  for (let i = 0; i < length; i++) {
    const white = random() * 2 - 1;
    if (color === "white") out[i] = white;
    else if (color === "brown") out[i] = brown = brown * 0.996 + white * 0.06;
    else {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      out[i] = b0 + b1 + b2 + white * 0.1848;
    }
  }
  return level(out, color === "white" ? 0.028 : 0.05);
}

/** Struck string or tine as a sum of fading partials. */
export function struckNote(kind: "piano" | "box", frequency: number, rate: number): Float32Array<ArrayBuffer> {
  const seconds = kind === "piano" ? 5 : 3.5;
  const out = new Float32Array(Math.floor(seconds * rate));
  const partials = kind === "piano"
    ? Array.from({ length: 9 }, (_, i) => {
        const k = i + 1;
        return { f: frequency * k * Math.sqrt(1 + 0.0004 * k * k), a: (Math.abs(Math.sin((Math.PI * k) / 7.3)) + 0.05) / k ** 2.1, t: (1.7 * (220 / frequency) ** 0.45) / (1 + 0.6 * i) };
      })
    : [{ f: frequency, a: 1, t: 1.1 }, { f: frequency * 2.01, a: 0.25, t: 0.55 }, { f: frequency * 5.4, a: 0.12, t: 0.09 }, { f: frequency * 8.9, a: 0.04, t: 0.04 }];
  for (const { f, a, t } of partials) {
    if (f > rate * 0.4) continue;
    for (const detune of [0.9997, 1.0003]) {
      const step = (2 * Math.PI * f * detune) / rate;
      for (let i = 0; i < out.length; i++) out[i]! += a * Math.sin(step * i) * Math.exp(-i / (t * rate));
    }
  }
  const attack = (kind === "piano" ? 0.012 : 0.002) * rate;
  const release = 0.4 * rate;
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    out[i]! *= Math.min(1, i / attack) * Math.min(1, (out.length - i) / release);
    peak = Math.max(peak, Math.abs(out[i]!));
  }
  for (let i = 0; i < out.length; i++) out[i]! /= peak;
  return out;
}

/** Decaying noise that gets duller, as the echo of a room or a valley. */
export function echo(seconds: number, dullness: number, rate: number, random: () => number = Math.random): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(seconds * rate));
  let low = 0;
  for (let i = 0; i < out.length; i++) {
    const at = i / out.length;
    const smooth = Math.max(0.02, (1 - dullness) * (1 - at) + 0.03);
    low += smooth * (random() * 2 - 1 - low);
    out[i] = (low / Math.sqrt(smooth)) * (1 - at) ** 3 * Math.min(1, i / (0.01 * rate));
  }
  return level(out, 0.02);
}

/** Transfer curve for -1 to 1: untouched up to 0.75, then gently bent so that 0.95 is never passed. */
export function softCeiling(points = 4097): Float32Array<ArrayBuffer> {
  return Float32Array.from({ length: points }, (_, i) => {
    const x = (i / (points - 1)) * 2 - 1;
    const over = Math.abs(x) - 0.75;
    return over <= 0 ? x : Math.sign(x) * (0.75 + 0.2 * Math.tanh(over / 0.2));
  });
}
