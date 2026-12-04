#!/usr/bin/env node
// GreenSkill : banc d'essai avant / après, reproductible.
// Chaque version tourne dans un processus Node neuf (tas vierge), mesure le temps CPU, le temps réel,
// le pic mémoire (maxRSS) et le nombre d'appels réseau, puis vérifie que les DEUX versions
// renvoient exactement le même résultat (sinon le correctif a changé le comportement).
//
// Usage : node bench.mjs avant.mjs apres.mjs [--runs 30] [--warmup 3] [--latency 20] [--out bench.json]
//
// Module attendu :
//   export const input = () => ({ ... })      // facultatif : données d'entrée (identiques pour les deux versions)
//   export default async function (input) {}  // le code mesuré ; sa valeur de retour est comparée
//   export function mockFetch(url, init) {}   // facultatif : réponse simulée (objet JSON) ; fetch est compté
// Compteur libre dans le code mesuré : globalThis.greenskill.count('io')

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const argv = process.argv.slice(2);

// ---------- processus enfant : mesure une version ----------
if (argv[0] === '--child') {
  const [, file, runsS, warmupS, latencyS] = argv;
  const runs = Number(runsS); const warmup = Number(warmupS); const latency = Number(latencyS);
  const mod = await import(pathToFileURL(file).href);
  const counters = {};
  globalThis.greenskill = { count: (k, n = 1) => { counters[k] = (counters[k] || 0) + n; } };
  globalThis.fetch = async (url, init) => {
    globalThis.greenskill.count('fetch');
    if (latency) await new Promise((r) => setTimeout(r, latency));
    const body = mod.mockFetch ? await mod.mockFetch(String(url), init) : {};
    return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
  };
  const makeInput = typeof mod.input === 'function' ? mod.input : () => mod.input;
  const fn = mod.default;

  let result;
  for (let i = 0; i < warmup; i++) result = await fn(makeInput());
  // Temps CPU : total sur toutes les exécutions divisé par leur nombre, car l'horloge CPU
  // de Windows avance par pas d'environ 15 ms (une médiane par exécution serait 0 ou 15).
  const wall = []; let cpuTotal = 0;
  for (const k of Object.keys(counters)) delete counters[k];
  for (let i = 0; i < runs; i++) {
    const inp = makeInput();
    globalThis.gc?.();
    const c0 = process.cpuUsage(); const t0 = performance.now();
    result = await fn(inp);
    const t1 = performance.now(); const c1 = process.cpuUsage(c0);
    wall.push(t1 - t0); cpuTotal += (c1.user + c1.system) / 1000;
  }
  const cpu = [cpuTotal / runs];
  const per = {};
  for (const [k, v] of Object.entries(counters)) per[k] = v / runs;
  const hash = createHash('sha256').update(stableStringify(result)).digest('hex').slice(0, 16);
  process.stdout.write(JSON.stringify({
    wallMs: median(wall), cpuMs: median(cpu), wallP90: pct(wall, 0.9),
    maxRssMB: process.resourceUsage().maxRSS / 1024, counters: per, hash,
  }));
  process.exit(0);
}

// ---------- processus parent ----------
const files = []; const opt = { runs: 30, warmup: 3, latency: 20, out: null };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--runs') opt.runs = Number(argv[++i]);
  else if (a === '--warmup') opt.warmup = Number(argv[++i]);
  else if (a === '--latency') opt.latency = Number(argv[++i]);
  else if (a === '--out') opt.out = argv[++i];
  else files.push(a);
}
if (files.length !== 2) {
  console.error('Usage : node bench.mjs avant.mjs apres.mjs [--runs 30] [--warmup 3] [--latency 20] [--out bench.json]');
  process.exit(2);
}

const self = fileURLToPath(import.meta.url);
function measure(file) {
  const r = spawnSync(process.execPath, ['--expose-gc', self, '--child', resolve(file), opt.runs, opt.warmup, opt.latency], { encoding: 'utf8', maxBuffer: 1e7 });
  if (r.status !== 0) { console.error(`Échec de ${file} :\n${r.stderr}`); process.exit(2); }
  return JSON.parse(r.stdout);
}

// Note : maxRSS inclut le socle de Node (~40 Mo) ; c'est l'écart avant/après qui compte.
const before = measure(files[0]);
const after = measure(files[1]);
const same = before.hash === after.hash;

const gain = (a, b) => (a > 0 ? (1 - b / a) * 100 : 0);
const fmt = (n, d = 2) => Number(n).toFixed(d);
const rows = [
  ['Temps CPU moyen (ms)', before.cpuMs, after.cpuMs],
  ['Temps réel médian (ms)', before.wallMs, after.wallMs],
  ['Pic mémoire du processus (Mo)', before.maxRssMB, after.maxRssMB],
];
const keys = new Set([...Object.keys(before.counters), ...Object.keys(after.counters)]);
for (const k of keys) rows.push([`Appels ${k} par exécution`, before.counters[k] || 0, after.counters[k] || 0]);

console.log(`GreenSkill bench : ${opt.runs} exécutions mesurées (+${opt.warmup} de chauffe), latence réseau simulée ${opt.latency} ms, Node ${process.version}.`);
console.log(`| Mesure | Avant | Après | Gain |\n|---|---|---|---|`);
for (const [label, a, b] of rows) console.log(`| ${label} | ${fmt(a)} | ${fmt(b)} | ${fmt(gain(a, b), 1)} % |`);
console.log(same
  ? `\nComportement identique : même résultat (empreinte ${before.hash}).`
  : `\n⚠ RÉSULTATS DIFFÉRENTS (avant ${before.hash}, après ${after.hash}) : le correctif change le comportement, ne pas l'appliquer tel quel.`);

const summary = {
  date: new Date().toISOString(), node: process.version, platform: `${process.platform} ${process.arch}`,
  runs: opt.runs, warmup: opt.warmup, latencyMs: opt.latency, before, after, sameResult: same,
  savedPerRun: {
    cpuMs: before.cpuMs - after.cpuMs,
    wallMs: before.wallMs - after.wallMs,
    requests: (before.counters.fetch || 0) - (after.counters.fetch || 0),
  },
};
if (opt.out) { writeFileSync(opt.out, JSON.stringify(summary, null, 2)); console.log(`Résultats écrits dans ${opt.out}`); }
process.exit(same ? 0 : 1);

// ---------- utilitaires ----------
function median(a) { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function pct(a, p) { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; }
function stableStringify(v) {
  return JSON.stringify(v, (_k, x) => {
    if (x instanceof Map) return { __map: [...x.entries()] };
    if (x instanceof Set) return { __set: [...x.values()] };
    if (x && typeof x === 'object' && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
    if (typeof x === 'number' && !Number.isFinite(x)) return String(x);
    if (x === undefined) return '__undefined';
    return x;
  }) ?? 'undefined';
}
