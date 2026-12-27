// Assembles the preview page from the same frame code the widget uses.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const { outputFiles } = await build({ entryPoints: ["preview/main.ts"], bundle: true, format: "iife", target: "es2022", write: false, charset: "utf8" });
const app = outputFiles[0].text.replaceAll("</script", "<\\/script");
const page = readFileSync("preview/page.html", "utf8").replace("/*STAGE*/", () => readFileSync("src/stage.css", "utf8")).replace("/*APP*/", () => app);
writeFileSync("dist/preview.html", page);
