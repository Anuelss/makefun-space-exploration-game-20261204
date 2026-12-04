// Starlight Salvage — a make.fun best-space-exploration-game entry (Node 22,
// standard library only). The game is this repository's game/ folder: plain
// static files a desktop browser loads offline (game/index.html and its ES
// modules, no library, no network request). This program hands it in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (from the kit's RULES.txt): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// ---- local pre-flight: every refusal buildDossier would make, in one report ----

/** One line per problem buildDossier would refuse this output for. */
function refusalReport(dir: string, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  let entries = 0;
  let bytes = 0;
  let indexBytes = -1;
  const walk = (path: string, rel: string): void => {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(p) > 1000) found.push(`dossier cap: game/${p} is a path over 1000 bytes`);
      const full = join(path, e.name);
      if (e.isDirectory()) walk(full, p);
      else if (e.isFile()) {
        const size = lstatSync(full).size;
        bytes += size;
        if (p === 'index.html') indexBytes = size;
      } else found.push(`dossier: game/${p} is a symbolic link or special file`);
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  if (entries > 993) found.push(`dossier cap: game/ has ${n(entries)} files and directories (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/ files come to ${n(bytes)} bytes (max 48 MiB)`);
  if (indexBytes === -1) found.push('dossier: game/index.html is missing');
  else if (indexBytes > 1048576) found.push(`dossier cap: game/index.html is ${n(indexBytes)} bytes (max 1 MiB)`);
  try {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max 4)`);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) found.push(`dossier: screenshots/${name}: bad name`);
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) found.push(`dossier cap: screenshots/${name} is ${n(size)} bytes (max 256 KiB)`);
      const head = readFileSync(join(shotsDir, name)).subarray(0, 8);
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
