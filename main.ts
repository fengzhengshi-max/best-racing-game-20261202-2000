// Ember Coast GP — make.fun entrypoint (program/v1).
// Copies game/ and screenshots/ from this repository into the output
// directory and writes the dossier the gate scorer reads. Standard
// library only; no network; deterministic — two runs write the same bytes.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_DIR = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function copyTree(src: string, dest: string, label: string): void {
  if (!existsSync(src) || !statSync(src).isDirectory()) fail(`missing ${label} directory: ${src}`);
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    const st = statSync(from);
    if (!st.isFile() && !st.isDirectory()) fail(`${label}/${name} is not a plain file or directory`);
    cpSync(from, to, { recursive: true });
  }
}

function main(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyTree(join(REPO_DIR, 'game'), join(OUTPUT_DIR, 'game'), 'game');
  copyTree(join(REPO_DIR, 'screenshots'), join(OUTPUT_DIR, 'screenshots'), 'screenshots');

  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);

  const gameFiles = readdirSync(join(OUTPUT_DIR, 'game')).length;
  const shots = readdirSync(join(OUTPUT_DIR, 'screenshots'));
  console.log(`main.ts: wrote ${OUTPUT_DIR} (game entries: ${gameFiles}, screenshots: ${shots.join(', ')}, dossier: ${dossier.length} bytes)`);
}

main();
