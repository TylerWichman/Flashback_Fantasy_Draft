// Copies the season bundles from backend/data_store/seasons into
// public/data/seasons so GitHub Pages serves them as static files, and
// writes an index.json listing the available seasons. Runs automatically
// before `npm run dev` and `npm run build`.

import { mkdirSync, readdirSync, copyFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "backend", "data_store", "seasons");
const dest = join(here, "..", "public", "data", "seasons");

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });

const seasons = [];
for (const f of readdirSync(src)) {
  const m = /^(\d{4})\.json$/.exec(f);
  if (!m) continue;
  copyFileSync(join(src, f), join(dest, f));
  seasons.push(Number(m[1]));
}
seasons.sort((a, b) => a - b);
writeFileSync(join(dest, "index.json"), JSON.stringify({ seasons }));
console.log(`copy-data: ${seasons.length} seasons -> public/data/seasons`);
