// Harbor Cup — hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ next to this file into
// the output directory and writes output/dossier.json with the vendored
// make.fun library, so the sealed scorer can check the entry.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader MAKEFUN_OUTPUT_DIR is unset and /output is used.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps from the bounty rules: at most 4 screenshots of 256 KiB, game/ at
// most 993 entries and 48 MiB, paths at most 1000 bytes, index.html at most
// 1 MiB, dossier text at most 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(src: string, dest: string): void {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  copyTree(join(repoRoot, 'game'), join(outDir, 'game'));
  const shotsSrc = join(repoRoot, 'screenshots');
  const shotsDest = join(outDir, 'screenshots');
  mkdirSync(shotsDest, { recursive: true });
  if (existsSync(shotsSrc)) copyTree(shotsSrc, shotsDest);

  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: dossier refused: ${err.message}`);
      console.error(listProblems(outDir).join('\n'));
      process.exitCode = 1;
      return;
    }
    throw err;
  }

  const shots = existsSync(shotsDest)
    ? readdirSync(shotsDest).filter((n) => !n.startsWith('.')).sort()
    : [];
  console.log(`main.ts: wrote ${join(outDir, 'dossier.json')} with ${shots.length} screenshot(s): ${shots.join(', ')}`);
}

// Best-effort listing of what the dossier refuses, so a local run names the
// problem instead of only failing. buildDossier stops at the first refusal;
// this walks the same trees and reports every breach it can see.
function listProblems(dir: string): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    problems.push('dossier: game/ is missing');
    return problems;
  }
  let entries = 0;
  let bytes = 0;
  const walk = (d: string, rel: string): void => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      const rp = rel ? `${rel}/${name}` : name;
      const st = statSync(p);
      entries += 1;
      if (Buffer.byteLength(rp) > 1000) problems.push(`dossier cap: game/${rp} path over 1000 bytes`);
      if (st.isDirectory()) walk(p, rp);
      else if (st.isFile()) bytes += st.size;
      else problems.push(`dossier: game/${rp} is not a plain file`);
    }
  };
  walk(gameDir, '');
  if (entries > 993) problems.push(`dossier cap: game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) problems.push(`dossier cap: game/ is ${bytes} bytes (max 50331648)`);
  const index = join(gameDir, 'index.html');
  if (!existsSync(index)) problems.push('dossier: game/index.html is missing');
  else if (statSync(index).size > 1048576) problems.push('dossier cap: game/index.html over 1 MiB');

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing');
    return problems;
  }
  const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image');
  if (shots.length > 4) problems.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name} has an invalid name`);
    }
    if (statSync(join(shotsDir, name)).size > 262144) {
      problems.push(`dossier cap: screenshots/${name} over 256 KiB`);
    }
  }
  return problems;
}

main();
