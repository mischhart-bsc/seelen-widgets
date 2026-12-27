import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { active, nameMix, sameLevels, SCENES, SOUNDS, surprise, THUNDER_CLIPS } from "../build/catalog.mjs";
import { noise, rms, seamless, softCeiling, struckNote } from "../build/dsp.mjs";
import { anchor, settle, swap } from "../build/geometry.mjs";
import { parseConfig } from "../build/settings.mjs";
import { DEFAULT, parseState, uniqueName } from "../build/state.mjs";

test("every recording exists and is credited", () => {
  const credits = readFileSync("SOUND-CREDITS.txt", "utf8");
  for (const { id, kind } of SOUNDS) if (kind === "loop") { assert.ok(existsSync(`sounds/${id}.ogg`), id); assert.ok(credits.includes(id), id); }
  for (let i = 1; i <= THUNDER_CLIPS; i++) assert.ok(existsSync(`sounds/thunder-${i}.ogg`));
});
test("scenes use known sounds, unique names", () => {
  const ids = new Set(SOUNDS.map((s) => s.id));
  assert.equal(ids.size, SOUNDS.length);
  for (const { levels } of SCENES) for (const [id, v] of Object.entries(levels)) assert.ok(ids.has(id) && v > 0 && v <= 1, id);
  assert.equal(new Set(SCENES.map((s) => s.name)).size, SCENES.length);
});
test("mix names", () => {
  assert.equal(nameMix({}), "Silence");
  assert.equal(nameMix({ "rain-soft": 0.5, "rain-roof": 0.4 }), "Rain");
  assert.equal(nameMix({ "fire-hearth": 0.5, "rain-soft": 0.8, "music-piano": 0.1 }), "Rain, fire and piano");
  assert.deepEqual(active({ a: 0, b: 0.2, c: 0.9 }), ["c", "b"]);
  assert.ok(sameLevels({ a: 0.5, b: 0 }, { a: 0.501 }) && !sameLevels({ a: 0.5 }, { a: 0.5, b: 0.1 }));
  assert.equal(uniqueName("Rain", ["Rain", "Rain 2"]), "Rain 3");
});
test("surprise always gives a playable mix", () => {
  for (let i = 0; i < 500; i++) { const l = surprise(); const n = active(l).length; assert.ok(n >= 2 && n <= 5); assert.ok(Object.values(l).every((v) => v > 0 && v <= 1)); }
});
test("damaged state falls back", () => {
  assert.deepEqual(parseState("{oops"), DEFAULT);
  assert.deepEqual(parseState("null"), DEFAULT);
  const s = parseState(JSON.stringify({ levels: { x: 7, y: "a", z: -1 }, volume: "loud", mixes: [null, { name: "A", levels: { q: 0.4 } }], place: { x: "1" }, space: "moon" }));
  assert.deepEqual([s.levels, s.volume, s.mixes, s.place, s.space], [{ x: 1 }, 0.6, [{ name: "A", levels: { q: 0.4 } }], null, "outside"]);
  assert.deepEqual(parseState(JSON.stringify({ levels: {} })).levels, {});
  assert.deepEqual([parseConfig({ size: 900 }).size, parseConfig({ size: "x" }).size], [1.6, 1]);
});
test("loop has no seam", () => {
  const input = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 17));
  const out = seamless(input, 4800);
  assert.equal(out.length, 43200);
  assert.ok(Math.abs(out[0] - input[43200]) < 1e-6 && Math.abs(out.at(-1) - out[0]) < 0.07);
});
test("generated sounds are clean", () => {
  for (const c of ["brown", "pink", "white"]) { const n = noise(c, 96000); assert.ok(n.every(Number.isFinite)); assert.ok(rms(n) > 0.02 && rms(n) < 0.06); assert.ok(Math.abs(n.reduce((a, b) => a + b) / n.length) < 0.02, c); }
  for (const k of ["piano", "box"]) { const n = struckNote(k, 440, 48000); assert.ok(n.every((v) => Math.abs(v) <= 1.0001)); assert.ok(Math.abs(n[0]) < 0.01 && Math.abs(n.at(-1)) < 0.01); }
  assert.ok(softCeiling().every((v) => Math.abs(v) <= 0.95));
});
test("opens towards the middle and back", () => {
  const screens = [{ left: 0, top: 0, right: 1920, bottom: 1080 }], small = { w: 288, h: 76 }, big = { w: 348, h: 580 };
  for (const p of [{ x: 0, y: 0 }, { x: 1632, y: 1004 }, { x: 900, y: 100 }]) {
    const at = anchor(p, small, screens), open = swap(p, small, big, at);
    assert.deepEqual(swap(open, big, small, at), p);
    assert.deepEqual(settle(open, big, screens), open);
  }
  assert.deepEqual(settle({ x: 9999, y: -50 }, small, screens), { x: 1632, y: 0 });
});
