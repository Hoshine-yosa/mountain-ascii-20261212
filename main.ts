// When the Mountain Calls — entry program (Node 22, standard library only).
// Copies the static game (game/) and its screenshots (screenshots/) beside
// this file into the output directory and writes dossier.json with
// make.fun's vendored game library, unchanged, under the gate's caps.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
// Clear only our own previous outputs (never the output dir itself), so a
// re-run cannot hand in stale game files or screenshots beside the new ones.
for (const name of ["game", "screenshots", "dossier.json"]) {
  rmSync(join(out, name), { recursive: true, force: true });
}
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, "dossier.json"), dossier);
console.log(`dossier.json written (${dossier.length} bytes)`);
