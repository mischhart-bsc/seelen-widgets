import { mix, random } from "./frames/draw";
import type { Picture } from "./stage";

/** Painted sample picture (hills at sunset), so the preview works without photos. */
export function scene(ratio: number, seed = 3): Picture {
  const width = Math.round(900 * Math.sqrt(ratio));
  const height = Math.round(900 / Math.sqrt(ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext("2d")!;
  const next = random(seed);

  const sky = c.createLinearGradient(0, 0, 0, height * 0.7);
  [["0", "#37508c"], ["0.45", "#c9829a"], ["0.8", "#f7bb85"], ["1", "#ffe2ab"]].forEach(([stop, color]) => sky.addColorStop(Number(stop), color!));
  c.fillStyle = sky;
  c.fillRect(0, 0, width, height);
  const [sx, sy] = [width * 0.62, height * 0.42];
  const sun = c.createRadialGradient(sx, sy, 0, sx, sy, height * 0.42);
  sun.addColorStop(0, "rgba(255,247,214,1)");
  sun.addColorStop(0.13, "rgba(255,240,196,.95)");
  sun.addColorStop(0.16, "rgba(255,221,160,.5)");
  sun.addColorStop(1, "rgba(255,200,140,0)");
  c.fillStyle = sun;
  c.fillRect(0, 0, width, height);

  for (let layer = 0; layer < 5; layer++) {
    const base = height * (0.5 + layer * 0.095);
    c.fillStyle = mix("#a87d9c", "#1f3a38", layer / 4);
    c.beginPath();
    c.moveTo(0, height);
    const [p1, p2, p3] = [next() * 9, next() * 9, next() * 9];
    for (let x = 0; x <= width; x += 4) {
      const t = (x / width) * 6.3;
      c.lineTo(x, base - height * (0.055 * Math.sin(t * 0.9 + p1) + 0.028 * Math.sin(t * 2.3 + p2) + 0.007 * Math.sin(t * 9 + p3)));
    }
    c.lineTo(width, height);
    c.fill();
  }
  c.fillStyle = "#142624";
  for (let i = 0; i < 46; i++) {
    const x = next() * width;
    if (Math.abs(x - width * 0.45) < width * 0.13) continue;
    const size = height * (0.07 + next() * 0.09);
    const y = height * (0.93 + next() * 0.08);
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const [top, half] = [y - size + k * size * 0.2, size * (0.11 + k * 0.06)];
      c.moveTo(x, top);
      c.lineTo(x + half, top + size * 0.34);
      c.lineTo(x - half, top + size * 0.34);
    }
    c.fill();
  }
  // Two people and a dog on the ridge
  const ground = height * 0.93;
  const u = height * 0.021;
  c.fillStyle = "#0e1b1b";
  c.strokeStyle = "#0e1b1b";
  c.lineCap = "round";
  c.beginPath();
  c.ellipse(width * 0.46, height * 1.02, width * 0.3, height * 0.1, 0, 0, 7);
  c.fill();
  for (const [x, size] of [[width * 0.425, 1.08], [width * 0.475, 1]] as const) {
    const s = u * size;
    c.beginPath();
    c.arc(x, ground - s * 7.4, s * 0.95, 0, 7);
    c.fill();
    c.beginPath();
    c.roundRect(x - s * 1.15, ground - s * 6.3, s * 2.3, s * 3.6, s);
    c.roundRect(x - s, ground - s * 3.2, s * 0.85, s * 3.4, s * 0.3);
    c.roundRect(x + s * 0.15, ground - s * 3.2, s * 0.85, s * 3.4, s * 0.3);
    c.fill();
  }
  c.lineWidth = u * 0.75;
  c.beginPath();
  c.moveTo(width * 0.425 + u, ground - u * 5.6);
  c.lineTo(width * 0.45, ground - u * 3.4);
  c.lineTo(width * 0.475 - u, ground - u * 5.4);
  c.stroke();
  const dog = width * 0.53;
  c.beginPath();
  c.roundRect(dog, ground - u * 2.5, u * 3.4, u * 1.4, u * 0.6);
  for (const leg of [0.1, 0.8, 2.2, 2.8]) c.rect(dog + u * leg, ground - u * 1.4, u * 0.42, u * 1.5);
  c.arc(dog + u * 3.7, ground - u * 2.9, u * 0.8, 0, 7);
  c.fill();
  c.lineWidth = u * 0.4;
  c.beginPath();
  c.moveTo(dog + u * 0.2, ground - u * 2.2);
  c.lineTo(dog - u * 0.9, ground - u * 3.3);
  c.stroke();
  return { canvas, width, height };
}
