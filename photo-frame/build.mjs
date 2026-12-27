// Builds the finished widget into dist/bilderrahmen.
import { build } from "esbuild";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const out = "dist/bilderrahmen";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({ entryPoints: ["src/main.ts"], bundle: true, format: "esm", target: "es2022", minify: true, legalComments: "none", outfile: `${out}/index.js` });
await build({ entryPoints: ["src/frames/index.ts"], bundle: true, format: "esm", outfile: "build/frames.mjs" });
await build({ entryPoints: ["src/photos.ts", "src/settings.ts", "src/geometry.ts", "src/loader.ts", "src/stage.ts", "src/frames/own.ts"], bundle: true, format: "esm", outdir: "build", outbase: "src", outExtension: { ".js": ".mjs" } });

const { FRAMES } = await import(`./build/frames.mjs?${Date.now()}`);
const options = JSON.stringify(FRAMES.map(({ id, name, kind }) => ({ value: id, label: kind === "heart" ? `Heart: ${name}` : kind === "romantic" ? `Romantic: ${name}` : name })));
writeFileSync(`${out}/metadata.yml`, readFileSync("metadata.template.yml", "utf8").replace("%FRAMES%", options));
writeFileSync(`${out}/index.css`, readFileSync("src/widget.css", "utf8") + readFileSync("src/stage.css", "utf8"));
writeFileSync(`${out}/index.html`, '<div id="bilderrahmen"></div>\n');
