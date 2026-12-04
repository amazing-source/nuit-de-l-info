#!/usr/bin/env node
// GreenSkill : compte les tokens réellement consommés par une session Claude Code,
// à partir de son journal (~/.claude/projects/<projet>/<session>.jsonl).
//
// Usage : node tokens.mjs [journal.jsonl] [--since 2026-12-03T22:10] [--until …] [--out tokens.json]
// Sans journal : prend la session la plus récente du dossier courant.

import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const argv = process.argv.slice(2);
const opt = { file: null, since: null, until: null, out: null };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--since') opt.since = new Date(argv[++i]);
  else if (a === '--until') opt.until = new Date(argv[++i]);
  else if (a === '--out') opt.out = argv[++i];
  else opt.file = a;
}

function latestSession() {
  const root = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), 'projects');
  if (!existsSync(root)) return null;
  const slug = process.cwd().replace(/[^a-zA-Z0-9]/g, '-');
  const dirs = readdirSync(root).map((d) => join(root, d));
  const exact = dirs.filter((d) => d.endsWith(slug));
  const pick = (list) => list
    .flatMap((d) => { try { return readdirSync(d).filter((f) => f.endsWith('.jsonl')).map((f) => join(d, f)); } catch { return []; } })
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  return pick(exact) || pick(dirs);
}

const file = opt.file || latestSession();
if (!file || !existsSync(file)) { console.error('Journal de session introuvable : passer son chemin en argument.'); process.exit(2); }

// Un même message est écrit sur plusieurs lignes (un bloc de contenu par ligne) avec le même usage :
// dédoublonner par identifiant de message.
const seen = new Map();
for (const line of readFileSync(file, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  let e; try { e = JSON.parse(line); } catch { continue; }
  const u = e?.message?.usage;
  if (!u || e.type !== 'assistant') continue;
  const t = e.timestamp ? new Date(e.timestamp) : null;
  if (opt.since && t && t < opt.since) continue;
  if (opt.until && t && t > opt.until) continue;
  seen.set(e.message.id || e.uuid, { u, model: e.message.model });
}

const tot = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0, calls: seen.size };
const models = {};
for (const { u, model } of seen.values()) {
  tot.input += u.input_tokens || 0;
  tot.cacheWrite += u.cache_creation_input_tokens || 0;
  tot.cacheRead += u.cache_read_input_tokens || 0;
  tot.output += u.output_tokens || 0;
  if (model) models[model] = (models[model] || 0) + 1;
}
tot.models = models; // pas le chemin du journal : il contient le nom d'utilisateur local

const n = (x) => x.toLocaleString('fr-FR');
console.log(`Session : ${file}`);
console.log(`${tot.calls} appels au modèle (${Object.entries(models).map(([m, c]) => `${m} ×${c}`).join(', ') || 'modèle inconnu'})`);
console.log(`Entrée : ${n(tot.input)} | écriture cache : ${n(tot.cacheWrite)} | lecture cache : ${n(tot.cacheRead)} | sortie : ${n(tot.output)}`);
console.log(`Total : ${n(tot.input + tot.cacheWrite + tot.cacheRead + tot.output)} tokens`);
if (opt.out) { writeFileSync(opt.out, JSON.stringify(tot, null, 2)); console.log(`Écrit dans ${opt.out}`); }
