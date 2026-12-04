#!/usr/bin/env node
// Vérifie que scan.mjs trouve chaque « expect: » des fixtures, et rien d'autre.
// Usage : node tests/run.mjs   (code de sortie 1 en cas d'écart)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, 'fixtures');
const scan = join(here, '..', 'scripts', 'scan.mjs');

const out = JSON.parse(execFileSync(process.execPath, [scan, '--json', '--max', '999', '--all'], { cwd: fixtures, encoding: 'utf8' }));
const found = new Set(out.findings.map((f) => `${f.file}:${f.line}:${f.id}`));

const expected = new Set();
for (const file of readdirSync(fixtures)) {
  readFileSync(join(fixtures, file), 'utf8').split(/\r?\n/).forEach((l, i) => {
    const m = /expect:\s*([\w-]+(?:\s*,\s*[\w-]+)*)/.exec(l);
    if (m) for (const id of m[1].split(',')) expected.add(`${file}:${i + 1}:${id.trim()}`);
  });
}

const missing = [...expected].filter((e) => !found.has(e));
const extra = [...found].filter((f) => !expected.has(f));
console.log(`${expected.size} attendus, ${found.size} trouvés, ${missing.length} manqués, ${extra.length} en trop.`);
for (const m of missing) console.log('  MANQUÉ   ' + m);
for (const e of extra) console.log('  EN TROP  ' + e);
process.exit(missing.length || extra.length ? 1 : 0);
