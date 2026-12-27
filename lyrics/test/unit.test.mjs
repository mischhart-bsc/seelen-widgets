import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanTitle, findLyrics, firstArtist, lineAt, parseLrc, pickResult } from "../build/lyrics.mjs";
import { choosePlayer, SongClock } from "../build/player.mjs";
import { keepVisible, resize, scale, snap } from "../build/geometry.mjs";
import { parseConfig } from "../build/settings.mjs";

const player = (o = {}) => ({ umid: "Spotify.exe", title: "Song", author: "Band", owner: { name: "Spotify" }, playing: true, default: false, timeline: { end: 200e9, position: 0, lastUpdatedTime: 0 }, ...o });
const T0 = 1_800_000_000_000;
const ticks = (ms) => (ms + 11_644_473_600_000) * 10_000;
const time = (position, at, end = 200) => ({ end: end * 1e9, position: position * 1e9, lastUpdatedTime: ticks(at) });
const near = (a, b) => assert.ok(Math.abs(a - b) < 5, `${a} is not ${b}`);

test("LRC: stamps, repeated lines, word stamps, offset, empty lines", () => {
  const lines = parseLrc("[ar:X]\n[00:10.50]one\n[00:05.00][01:00.00]  chorus  \n[00:20]<00:20.1>two <00:20.9>words\n[00:30.123]\nplain");
  assert.deepEqual(lines, [{ time: 5000, text: "chorus" }, { time: 10500, text: "one" }, { time: 20000, text: "two words" }, { time: 30123, text: "" }, { time: 60000, text: "chorus" }]);
  assert.equal(parseLrc("[offset:500]\n[00:01.00]a")[0].time, 500);
  assert.deepEqual([4999, 5000, 10499, 99999].map((t) => lineAt(lines, t)), [-1, 0, 0, 4]);
  assert.equal(lineAt([], 5), -1);
});

test("titles and artists are cleaned, real titles stay", () => {
  for (const [from, to] of [["Hello - Remastered 2011", "Hello"], ["Hello - 2011 Remaster", "Hello"], ["Hello (feat. A & B)", "Hello"], ["Hello [Live]", "Hello"], ["Live Forever", "Live Forever"], ["(I Can't Get No) Satisfaction", "(I Can't Get No) Satisfaction"], ["Stay - Within", "Stay - Within"], ["Alive (Olive)", "Alive (Olive)"]]) assert.equal(cleanTitle(from), to);
  assert.equal(firstArtist("A, B & C"), "A");
  assert.equal(firstArtist("AC/DC"), "AC/DC");
});

test("search only accepts the same song", () => {
  const song = { title: "Döner", artist: "Band, Guest", duration: 200_000 };
  const entry = (o) => ({ trackName: "Doner", artistName: "Band", duration: 200, syncedLyrics: "[00:01.00]x", ...o });
  assert.equal(pickResult([entry({ duration: 204 }), entry({ duration: 201, id: 2 })], song).id, 2);
  for (const wrong of [{ duration: 230 }, { artistName: "Other" }, { trackName: "Doner 2" }, { syncedLyrics: null }]) assert.equal(pickResult([entry(wrong)], song), null);
});

test("lookup order, 404 and overload", async () => {
  const calls = [];
  globalThis.fetch = async (url) => {
    const u = new URL(url); calls.push(`${u.pathname}|${u.searchParams.get("track_name")}|${u.searchParams.get("duration")}`);
    if (calls.length === 1) return new Response("busy", { status: 503, headers: { "Retry-After": "0.01" } });
    if (u.pathname.endsWith("get")) return new Response("{}", { status: 404 });
    return Response.json([{ trackName: "Hi", artistName: "Band", duration: 100, syncedLyrics: "[00:01.00]x" }]);
  };
  const found = await findLyrics({ title: "Hi (feat. Z)", artist: "Band", duration: 100_000 });
  assert.equal(found.kind, "synced");
  assert.deepEqual(calls, ["/api/get|Hi (feat. Z)|100", "/api/get|Hi (feat. Z)|100", "/api/get|Hi|100", "/api/search|Hi|null"]);
});

test("clock runs on, pauses, seeks", () => {
  const clock = new SongClock();
  clock.update(player({ timeline: time(10, T0 - 2000) }), T0);
  near(clock.at(T0), 12_000); near(clock.at(T0 + 5000), 17_000);
  clock.update(player({ playing: false, timeline: time(10, T0 - 2000) }), T0 + 5000);
  near(clock.at(T0 + 60_000), 17_000);
  clock.update(player({ timeline: time(10, T0 - 2000) }), T0 + 60_000); // resumes without a new report
  near(clock.at(T0 + 61_000), 18_000);
  clock.update(player({ timeline: time(90, T0 + 61_000) }), T0 + 61_000);
  near(clock.at(T0 + 62_000), 91_000);
  near(clock.at(T0 + 900_000), 200_000);
});

test("clock starts a new song at zero even if the old position is still reported", () => {
  const clock = new SongClock();
  clock.update(player({ timeline: time(190, T0) }), T0);
  clock.update(player({ title: "Next", timeline: time(190, T0) }), T0 + 10_000);
  near(clock.at(T0 + 11_000), 1000);
  clock.update(player({ title: "Next", timeline: time(1.5, T0 + 11_500, 180) }), T0 + 11_500);
  near(clock.at(T0 + 12_500), 2500);
});

test("clock ignores nonsense time stamps", () => {
  const clock = new SongClock();
  clock.update(player({ timeline: { end: 200e9, position: 30e9, lastUpdatedTime: 0 } }), T0);
  near(clock.at(T0 + 1000), 31_000);
});

test("player choice", () => {
  const browser = player({ umid: "zen", owner: { name: "Zen" }, default: true });
  assert.equal(choosePlayer([browser, player()], "spotify").umid, "Spotify.exe");
  assert.equal(choosePlayer([browser, player()], "any").umid, "zen");
  assert.equal(choosePlayer([browser, player({ playing: false })], "spotify").umid, "zen");
  assert.equal(choosePlayer([player({ umid: "spotifast.exe", owner: { name: "Spotifast" } }), browser], "spotify").umid, "spotifast.exe");
  assert.equal(choosePlayer([player({ title: " " })], "any"), null);
});

test("window maths and settings", () => {
  const screen = { left: 0, top: 0, right: 1920, bottom: 1080 };
  const r = { left: 500, top: 900, right: 1300, bottom: 1000 };
  assert.deepEqual(resize(r, "se", 100, 20, screen), { left: 500, top: 900, right: 1400, bottom: 1020 });
  assert.deepEqual(resize(r, "nw", 100, 20, screen), { left: 600, top: 920, right: 1300, bottom: 1000 });
  assert.equal(scale(r, 0.01, screen).right - scale(r, 0.01, screen).left, 220);
  assert.equal(snap({ left: 565, top: 5, right: 1365, bottom: 105 }, screen, 12).left, 560);
  assert.ok(keepVisible({ left: 9000, top: 9000, right: 9800, bottom: 9100 }, [screen]).left < 1920);
  const config = parseConfig({ lines: "9", offset: "x", textColor: "#123456", mouse: 3, font: 'A"; }' });
  assert.deepEqual([config.lines, config.offset, config.text, config.mouse, config.font], [2, 0, null, "free", "A"]);
  assert.equal(parseConfig({ offset: 0.25 }).offset, 250);
});
