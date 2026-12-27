// Builds the finished widget into dist/lyrics.
import { build } from "esbuild";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
const out = "dist/lyrics";
rmSync("dist", { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({ entryPoints: ["src/main.ts"], bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", outfile: `${out}/index.js` });
await build({ entryPoints: ["src/lyrics.ts", "src/player.ts", "src/settings.ts", "src/geometry.ts"], bundle: true, format: "esm", outdir: "build", outExtension: { ".js": ".mjs" } });
copyFileSync("metadata.yml", `${out}/metadata.yml`);
copyFileSync("src/style.css", `${out}/index.css`);
writeFileSync(`${out}/index.html`, '<div id="lyrics"></div>\n');
