// Builds the finished widget into dist/ambience.
import { build } from "esbuild";
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
const out = "dist/ambience";
rmSync("dist", { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({ entryPoints: ["src/main.ts"], bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", outfile: `${out}/index.js` });
await build({ entryPoints: ["src/catalog.ts", "src/state.ts", "src/geometry.ts", "src/dsp.ts", "src/engine.ts", "src/settings.ts"], bundle: true, format: "esm", outdir: "build", outExtension: { ".js": ".mjs" } });
copyFileSync("metadata.yml", `${out}/metadata.yml`);
copyFileSync("src/style.css", `${out}/index.css`);
copyFileSync("SOUND-CREDITS.txt", `${out}/SOUND-CREDITS.txt`);
cpSync("sounds", `${out}/sounds`, { recursive: true });
writeFileSync(`${out}/index.html`, '<div id="ambience"></div>\n');
