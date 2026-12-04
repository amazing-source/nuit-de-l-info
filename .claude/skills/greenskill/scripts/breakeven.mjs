#!/usr/bin/env node
// GreenSkill : point d'équilibre = nombre d'exécutions du code corrigé à partir duquel
// l'énergie économisée rembourse l'énergie dépensée en tokens pour le corriger.
//
// Usage :
//   node breakeven.mjs --tokens tokens.json --bench bench.json [--runs-per-day 1000]
//   node breakeven.mjs --tokens-in 40000 --tokens-cache-read 300000 --tokens-out 6000 --cpu-ms 12 --requests 99
// Autres options : --bytes N (octets économisés par exécution), --share 0.3 (part des tokens imputée à ce correctif),
//                  --grid-llm 400 --grid-exec 50 (gCO2e/kWh), --json
//
// Les facteurs d'énergie sont des HYPOTHÈSES (voir references/mesure.md) : on donne donc
// trois scénarios, et le pessimiste combine le coût des tokens le plus haut et le gain le plus bas.

import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const o = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) continue;
  const k = a.slice(2); const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) o[k] = true; else { o[k] = v; i++; }
}
const num = (k, d = 0) => (o[k] !== undefined ? Number(o[k]) : d);

// ---------- entrées ----------
let tIn = num('tokens-in'); let tCw = num('tokens-cache-write'); let tCr = num('tokens-cache-read'); let tOut = num('tokens-out');
if (o.tokens) {
  const t = JSON.parse(readFileSync(o.tokens, 'utf8'));
  tIn = t.input; tCw = t.cacheWrite; tCr = t.cacheRead; tOut = t.output;
}
let cpuMs = num('cpu-ms'); let requests = num('requests'); let bytes = num('bytes');
if (o.bench) {
  const b = JSON.parse(readFileSync(o.bench, 'utf8'));
  if (!b.sameResult) { console.error('⚠ bench.json indique un comportement différent : point d\'équilibre non calculé.'); process.exit(1); }
  cpuMs = b.savedPerRun.cpuMs; requests = b.savedPerRun.requests;
}
const share = num('share', 1);
const gridLlm = num('grid-llm', 400); // gCO2e/kWh, mix moyen d'un centre de données (hypothèse)
const gridExec = num('grid-exec', 50); // gCO2e/kWh, mix électrique là où le code tourne (France ~ 20 à 60)
const perDay = num('runs-per-day', 0);

if (!(tIn + tCw + tCr + tOut)) { console.error('Aucun token : --tokens tokens.json ou --tokens-in/--tokens-out.'); process.exit(2); }
if (!(cpuMs > 0 || requests > 0 || bytes > 0)) { console.error('Aucun gain mesuré (cpu-ms, requests ou bytes ≤ 0) : pas de point d\'équilibre, le correctif ne rembourse jamais ses tokens.'); process.exit(1); }

// ---------- hypothèses (J = joules) ----------
const PUE = 1.2; // surcoût du centre de données (refroidissement…)
const S = {
  optimiste: { out: 0.1, in: 0.01, cacheRead: 0.001, watts: 20, jPerReq: 5, kwhPerGB: 0.06 },
  médian: { out: 1, in: 0.1, cacheRead: 0.01, watts: 10, jPerReq: 1, kwhPerGB: 0.03 },
  pessimiste: { out: 4, in: 0.4, cacheRead: 0.04, watts: 5, jPerReq: 0.2, kwhPerGB: 0.006 },
};

const res = {};
for (const [name, s] of Object.entries(S)) {
  const costJ = share * PUE * (tOut * s.out + (tIn + tCw) * s.in + tCr * s.cacheRead);
  const gainJ = (cpuMs / 1000) * s.watts + requests * s.jPerReq + (bytes / 1e9) * s.kwhPerGB * 3.6e6;
  const runs = Math.ceil(costJ / gainJ);
  const runsCO2 = Math.ceil((costJ * gridLlm) / (gainJ * gridExec));
  res[name] = { costWh: costJ / 3600, costGCO2: (costJ / 3.6e6) * gridLlm, gainMilliWhPerRun: (gainJ / 3600) * 1000, runs, runsCO2 };
}

if (o.json) { console.log(JSON.stringify({ tokens: { tIn, tCw, tCr, tOut, share }, gainPerRun: { cpuMs, requests, bytes }, scenarios: res }, null, 2)); process.exit(0); }

const n = (x, d = 0) => Number(x).toLocaleString('fr-FR', { maximumFractionDigits: d });
console.log(`Coût : ${n(tIn + tCw)} tokens d'entrée, ${n(tCr)} lus en cache, ${n(tOut)} en sortie${share !== 1 ? ` (part imputée : ${share * 100} %)` : ''}.`);
console.log(`Gain par exécution : ${n(cpuMs, 3)} ms CPU, ${n(requests, 2)} requêtes, ${n(bytes)} octets.\n`);
console.log('| Scénario | Coût tokens | Gain / exécution | Équilibre (énergie) | Équilibre (CO₂) |');
console.log('|---|---|---|---|---|');
for (const [name, r] of Object.entries(res)) {
  const d = r.runs / perDay;
  const days = perDay ? ` (${d < 0.1 ? '< 0,1' : n(d, 1)} j)` : '';
  console.log(`| ${name} | ${n(r.costWh, 2)} Wh · ${n(r.costGCO2, 2)} gCO₂e | ${n(r.gainMilliWhPerRun, 4)} mWh | ${n(r.runs)} exécutions${days} | ${n(r.runsCO2)} exécutions |`);
}
const m = res['médian'];
console.log(`\nÀ retenir (scénario médian) : le correctif est remboursé après ${n(m.runs)} exécutions${perDay ? `, soit ${n(m.runs / perDay, 1)} jours à ${n(perDay)} exécutions par jour` : ''}.`);
console.log('Le temps réel gagné en attente réseau n\'est pas compté comme énergie côté client (le processeur attend) : seules les requêtes évitées le sont.');
