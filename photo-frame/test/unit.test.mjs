import assert from "node:assert/strict";
import { test } from "node:test";
import { FRAMES, HEARTS } from "../build/frames.mjs";
import { keepVisible, resizeCentered, resizeFrom, screenFor, snap } from "../build/geometry.mjs";
import { findOpening } from "../build/frames/own.mjs";
import { exifDate } from "../build/loader.mjs";
import { albums, arrange, dateFromName, describeDate, inAlbum, isMemory, Playlist, toPhotos } from "../build/photos.mjs";
import { parseConfig } from "../build/settings.mjs";
import { fitScale } from "../build/stage.mjs";

const PATHS = [
  "C:\\Users\\you\\Pictures\\Album\\IMG_20240712_183000.jpg",
  "C:\\Users\\you\\Pictures\\Album\\Berge\\PXL_20231225_101010123.jpg",
  "C:\\Users\\you\\Pictures\\Screenshots\\Screenshot 2025-01-02.png",
  "C:\\Users\\you\\Pictures\\Album\\notiz.txt",
  "C:\\Users\\you\\Pictures\\Albumcover\\rock.JPG",
];

test("images only, album matches whole folder names and subfolders", () => {
  const photos = toPhotos(PATHS);
  assert.equal(photos.length, 4);
  assert.equal(inAlbum(photos, "album").length, 2);
  assert.equal(inAlbum(photos, "Album/Berge").length, 1);
  assert.equal(inAlbum(photos, "Album\\Berge\\").length, 1);
  assert.equal(inAlbum(photos, "").length, 4);
  assert.equal(inAlbum(photos, "Berge/Album").length, 0);
  assert.deepEqual(albums(photos).map((a) => a.name).sort(), ["Album", "Albumcover", "Berge", "Screenshots"]);
});

test("date from file names", () => {
  assert.equal(dateFromName("IMG_20240712_1830.jpg").getMonth(), 6);
  assert.equal(dateFromName("2024-02-29.jpg").getDate(), 29);
  assert.equal(dateFromName("2023-02-30.jpg"), null);
  assert.equal(dateFromName("DSC_1234.jpg"), null);
  assert.equal(dateFromName("1720240712999.jpg"), null);
});

test("anniversaries work across New Year", () => {
  const today = new Date(2026, 11, 31);
  assert.ok(isMemory(new Date(2024, 0, 2), today));
  assert.ok(isMemory(new Date(2020, 11, 29), today));
  assert.ok(!isMemory(new Date(2026, 11, 31), today));
  assert.ok(!isMemory(new Date(2024, 0, 9), today));
  assert.ok(!isMemory(null, today));
  assert.equal(describeDate(new Date(2023, 11, 31), today), "3 years ago today");
  assert.equal(describeDate(new Date(2025, 11, 31), today), "One year ago today");
  assert.equal(describeDate(new Date(2023, 6, 12), today), "12 July 2023");
  const order = arrange(toPhotos(PATHS), "memories", new Date(2026, 11, 25));
  assert.equal(order[0].album, "Berge");
});

test("playlist: next, previous, new round without repeats, broken photos drop out", () => {
  const photos = toPhotos(["a/1.jpg", "a/2.jpg", "a/3.jpg"]);
  const list = new Playlist(photos, (p) => [...p]);
  assert.deepEqual([1, 1, -1, 1, 1].map((d) => list.step(d).path), ["a/1.jpg", "a/2.jpg", "a/1.jpg", "a/2.jpg", "a/3.jpg"]);
  const reversed = new Playlist(photos, (p) => [...p].reverse());
  for (let previous = null, i = 0; i < 40; i++) {
    const next = reversed.step(1).path;
    assert.notEqual(next, previous);
    previous = next;
  }
  list.drop(photos[2]);
  assert.equal(list.length, 2);
  assert.equal(list.step(1).path, "a/1.jpg");
  list.drop(photos[0]);
  list.drop(photos[1]);
  assert.equal(list.step(1), null);
});

test("settings: nonsense falls back to safe values", () => {
  const config = parseConfig({ seconds: "abc", opacity: 900, tilt: -99, mouse: "?", accent: "red", ownColor: true, ratio: "wide" });
  assert.equal(config.seconds, 60);
  assert.equal(config.opacity, 1);
  assert.equal(config.look.tilt, -20);
  assert.equal(config.mouse, "free");
  assert.equal(config.look.accent, null);
  assert.equal(config.look.ratio, 16 / 9);
  assert.equal(parseConfig({ seconds: 0 }).seconds, 3);
  assert.equal(parseConfig({ ownColor: true, accent: "#AABBCCff" }).look.accent, "#aabbcc");
});

test("window maths", () => {
  const start = { x: 100, y: 100, size: 400 };
  assert.deepEqual(resizeFrom(start, "se", 50, 50, 2000), { x: 100, y: 100, size: 450 });
  assert.deepEqual(resizeFrom(start, "nw", 50, 50, 2000), { x: 150, y: 150, size: 350 });
  assert.deepEqual(resizeFrom(start, "ne", 40, -40, 2000), { x: 100, y: 60, size: 440 });
  assert.equal(resizeFrom(start, "se", -900, -900, 2000).size, 120);
  assert.equal(resizeCentered(start, 100, 1000).size, 1000);
  const screens = [{ left: 0, top: 0, right: 1920, bottom: 1080 }, { left: 1920, top: 0, right: 3840, bottom: 1080 }];
  assert.equal(screenFor({ x: 2000, y: 0, size: 400 }, screens), screens[1]);
  const lost = keepVisible({ x: 9000, y: -5000, size: 400 }, screens);
  assert.deepEqual([lost.x, lost.y], [3640, -200]);
  assert.equal(snap({ x: 7, y: 500, size: 400 }, { width: 400, height: 300 }, screens[0], 12).x, 0);
  assert.equal(snap({ x: 500, y: -45, size: 400 }, { width: 400, height: 300 }, screens[0], 12).y, -50);
  assert.equal(snap({ x: 500, y: 500, size: 400 }, { width: 400, height: 300 }, screens[0], 12).x, 500);
  assert.equal(fitScale(100, 100, 200, 0), 2);
  assert.ok(fitScale(100, 100, 200, 10) < 2);
});

test("EXIF: both byte orders, broken data gives null", () => {
  for (const little of [true, false]) {
    const view = new DataView(new ArrayBuffer(160));
    view.setUint16(0, 0xffd8); view.setUint16(2, 0xffe1); view.setUint16(4, 150); view.setUint32(6, 0x45786966);
    const t = 12;
    view.setUint16(t, little ? 0x4949 : 0x4d4d); view.setUint16(t + 2, 42, little); view.setUint32(t + 4, 8, little);
    view.setUint16(t + 8, 1, little); view.setUint16(t + 10, 0x8769, little); view.setUint32(t + 18, 40, little);
    view.setUint16(t + 40, 1, little); view.setUint16(t + 42, 0x9003, little); view.setUint32(t + 50, 70, little);
    [..."2021:08:01 12:00:00"].forEach((c, i) => view.setUint8(t + 70 + i, c.charCodeAt(0)));
    assert.deepEqual(exifDate(view.buffer), new Date(2021, 7, 1));
  }
  assert.equal(exifDate(new ArrayBuffer(3)), null);
  assert.equal(exifDate(Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 20, 69, 120]).buffer), null);
});

test("all frames draw clean numbers and stay on their canvas", () => {
  assert.ok(HEARTS.length >= 4);
  assert.equal(new Set(FRAMES.map((f) => f.id)).size, FRAMES.length);
  for (const frame of FRAMES) {
    for (const ratio of [0.6, 1, 1.8]) {
      for (const hasCaption of [true, false]) {
        const art = frame.draw({ accent: "#3366cc", ratio, hasCaption });
        const svg = `${art.back ?? ""}${art.front}${art.live ?? ""}${art.clip}${art.outline}`;
        assert.doesNotMatch(svg, /NaN|undefined|Infinity/, frame.id);
        assert.ok(art.photo.x >= 0 && art.photo.x + art.photo.w <= art.width, frame.id);
        assert.ok(art.photo.y >= 0 && art.photo.y + art.photo.h <= art.height, frame.id);
        for (const id of svg.matchAll(/url\(#([\w-]+)\)/g)) assert.ok(svg.includes(`id="${id[1]}"`), `${frame.id}: ${id[1]}`);
      }
    }
  }
});

test("own frames: finds the opening, closes gaps, rejects solid images", () => {
  const size = 100;
  const draw = (solid) => Uint8Array.from({ length: size * size }, (_, i) => Number(solid(i % size, Math.floor(i / size))));
  const onRing = (x, y) => Math.max(Math.abs(x - 50), Math.abs(y - 50)) <= 40 && Math.max(Math.abs(x - 50), Math.abs(y - 50)) >= 34;
  const at = (cells, x, y) => cells[y * size + x];

  const closed = findOpening(draw(onRing), size, size);
  assert.equal(at(closed.photo, 50, 50), 1);
  assert.equal(at(closed.photo, 5, 5), 0, "outside stays transparent");
  assert.equal(at(closed.photo, 50, 11), 0, "photo ends below the frame");
  assert.equal(at(closed.solid, 50, 11), 1);

  const broken = findOpening(draw((x, y) => onRing(x, y) && !(x < 50 && y > 40 && y < 55)), size, size);
  assert.equal(at(broken.photo, 50, 50), 1);
  assert.equal(at(broken.photo, 3, 47), 0, "photo does not leak through the gap");
  assert.ok(at(broken.photo, 20, 20) && at(broken.photo, 80, 80));

  const heartOnTop = findOpening(draw((x, y) => onRing(x, y) || Math.hypot(x - 50, y - 50) < 6), size, size);
  assert.equal(at(heartOnTop.photo, 30, 30), 1);
  assert.equal(findOpening(draw(() => true), size, size), null);
  assert.equal(findOpening(draw(() => false), size, size), null);
  assert.equal(findOpening(draw((x) => x < 10), size, size), null);
});
