import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const BASE = new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url)
const SKILL = fileURLToPath(BASE)
const HERE = fileURLToPath(new URL('.', import.meta.url))
const load = (p: string) => import(/* @vite-ignore */ new URL(p, BASE).href)

describe('le banc d’essai sur le corpus open source (corpus.mjs)', () => {
  it('épingle chaque dépôt du manifeste sur un commit et ne télécharge que les fichiers source', async () => {
    const { loadCorpus, planCommands, run } = await load('scripts/corpus.mjs')
    const list = loadCorpus()
    expect(list.length).toBeGreaterThanOrEqual(50)
    expect(list.filter((r: { lang: string }) => r.lang === 'cs').length).toBeGreaterThanOrEqual(20)
    for (const r of list) expect(r.commit).toMatch(/^[0-9a-f]{40}$/)
    const plan = planCommands(list.slice(0, 2), 'corpus')
    expect(plan).toContain(`checkout --quiet ${list[0].commit}`)
    expect(plan).toContain("'*.cs'")
    expect(plan.startsWith('#!/usr/bin/env bash')).toBe(true)
    expect(run(['plan', '--dir', 'c'])).toContain("'c/")
    expect(run(['inconnu'])).toMatch(/plan\|scan/)
  })

  it('compte les lignes lues autour des signalements en fusionnant les fenêtres qui se chevauchent', async () => {
    const { windowChars } = await load('scripts/corpus.mjs')
    const lines = Array.from({ length: 100 }, () => 'x'.repeat(9))
    expect(windowChars(lines, [50], 2)).toBe(5 * 10)
    expect(windowChars(lines, [50, 51], 2)).toBe(6 * 10)
    expect(windowChars(lines, [1, 100], 2)).toBe(6 * 10)
  })

  it('analyse un dépôt et mesure le contexte lu avec le skill contre les fichiers entiers', async () => {
    const { scanRepo, aggregate, markdown } = await load('scripts/corpus.mjs')
    const r = scanRepo(join(SKILL, 'examples'))
    expect(r.files).toBe(2)
    expect(r.counts.high).toBeGreaterThan(0)
    expect(r.tokensWhole).toBeGreaterThan(0)
    expect(r.tokensSkillHigh).toBeLessThanOrEqual(r.tokensSkill)
    const rows = [{ repo: 'demo/exemple', lang: 'ts', commit: 'abcdef0123', ...r }, { repo: 'demo/vide', lang: 'cs', commit: '0000000', ...r, lines: 0, findings: [], langLines: {} }]
    const agg = aggregate(rows)
    expect(agg.total.repos).toBe(2)
    expect(agg.rules[0].count).toBeGreaterThan(0)
    expect(agg.linesPerSecond).toBeGreaterThan(0)
    const md = markdown(rows, agg)
    expect(md).toContain('| demo/exemple | ts | abcdef0 |')
    expect(md).not.toContain('demo/vide')
    expect(md).toMatch(/lignes par seconde, 0 token/)
  })

  it('tire toujours le même échantillon pour une graine donnée, par strate de langage', async () => {
    const { seeded, sample, parseStrata, withWindow } = await load('scripts/corpus.mjs')
    const a = seeded(42); const b = seeded(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    const findings = Array.from({ length: 40 }, (_, i) => ({ lang: i % 2 ? 'cs' : 'js', line: i + 1, id: 'r', file: 'f', repo: 'x/y' }))
    const s1 = sample(findings, parseStrata('cs:5,js:3'), 7)
    expect(s1.length).toBe(8)
    expect(s1.filter((f: { lang: string }) => f.lang === 'cs').length).toBe(5)
    expect(sample(findings, { cs: 5, js: 3 }, 7)).toEqual(s1)
    const w = withWindow({ repo: 'n-plus-1', file: 'avant.mjs', line: 9, id: 'js-await-loop', msg: 'm' }, join(SKILL, 'examples'), 2)
    expect(w.key).toBe('n-plus-1/avant.mjs:9:js-await-loop')
    expect(w.code.split('\n').length).toBe(5)
    expect(w.code).toMatch(/^>\s+9 /m)
  })

  it('calcule la précision par langage et par règle à partir des étiquettes', async () => {
    const { precision } = await load('scripts/corpus.mjs')
    const p = precision([
      { key: 'a', id: 'cs-sql-loop', lang: 'cs', label: 'TP' },
      { key: 'b', id: 'cs-sql-loop', lang: 'cs', label: 'FP' },
      { key: 'c', id: 'js-await-loop', lang: 'js', label: 'TP' },
      { key: 'd', id: 'js-await-loop', lang: 'js', label: 'TP' },
    ])
    expect(p).toMatchObject({ n: 4, tp: 3, precision: 0.75 })
    expect(p.byLang.cs.precision).toBe(0.5)
    expect(p.byRule['js-await-loop']).toEqual({ tp: 2, n: 2, precision: 1 })
    expect(precision([]).precision).toBe(0)
  })

  it('relit les étiquettes publiées des échantillons de précision', async () => {
    const { run } = await load('scripts/corpus.mjs')
    const p1 = JSON.parse(run(['precision', '--labels', join(SKILL, 'demo', 'corpus', 'precision-passage1.json')]))
    expect(p1.n).toBe(120)
    expect(Object.keys(p1.byLang).sort((a, b) => a.localeCompare(b))).toEqual(['cs', 'java', 'js', 'php', 'py'])
    const d1 = JSON.parse(run(['precision', '--labels', join(SKILL, 'demo', 'corpus', 'precision-defi-passage1.json')]))
    expect(d1.n).toBe(45)
    // second passage : une autre graine, aucun signalement déjà étiqueté au premier
    const p2 = JSON.parse(run(['precision', '--labels', join(SKILL, 'demo', 'corpus', 'precision-passage2.json')]))
    const d2 = JSON.parse(run(['precision', '--labels', join(SKILL, 'demo', 'corpus', 'precision-defi-passage2.json')]))
    expect([p2.n, p2.tp, d2.n, d2.tp]).toEqual([118, 16, 35, 5])
    const cles = (f: string) => JSON.parse(readFileSync(join(SKILL, 'demo', 'corpus', f), 'utf8')).map((l: { key: string }) => l.key)
    const deja = new Set([...cles('precision-passage1.json'), ...cles('precision-defi-passage1.json')])
    expect([...cles('precision-passage2.json'), ...cles('precision-defi-passage2.json')].filter((k: string) => deja.has(k))).toEqual([])
  })

  it('rejoue le scan et l’échantillonnage d’un mini-corpus depuis la ligne de commande', async () => {
    const { run, scanCorpus } = await load('scripts/corpus.mjs')
    const journal: string[] = []
    const rows = scanCorpus([{ repo: 'examples', lang: 'ts', commit: '0' }, { repo: 'absent/depot', lang: 'cs', commit: '1' }], SKILL, (s: string) => journal.push(s))
    expect(rows.length).toBe(1)
    expect(journal.join('\n')).toMatch(/absent : absent\/depot/)
    const md = run(['scan', '--dir', SKILL, '--list', join(HERE, 'testdata', 'corpus-mini.json')], () => {})
    expect(md).toContain('| examples | ts | 0000000 |')
    const echantillon = JSON.parse(run(['sample', '--findings', join(HERE, 'testdata', 'findings-mini.jsonl'), '--dir', SKILL, '--strata', 'js:1', '--window', '1']))
    expect(echantillon[0].key).toBe('examples/n-plus-1/avant.mjs:17:js-await-loop')
    expect(echantillon[0].code).toMatch(/fetch/)
  })
})

describe('les correctifs mesurés sur du code open source (demo/mesures)', () => {
  const dossiers = readdirSync(join(SKILL, 'demo', 'mesures'))
  it('sont au moins trois, chacun avec son avant, son après et sa mesure', () => {
    expect(dossiers.length).toBeGreaterThanOrEqual(3)
    for (const d of dossiers) expect(readdirSync(join(SKILL, 'demo', 'mesures', d)).sort((a, b) => a.localeCompare(b))).toEqual(['apres.mjs', 'avant.mjs', 'bench.json'])
  })

  it.each(dossiers)('%s : le correctif rend exactement le même résultat, et la mesure publiée le dit', async (d) => {
    const { fingerprint } = await load('scripts/bench.mjs')
    const avant = await load(`demo/mesures/${d}/avant.mjs`)
    const apres = await load(`demo/mesures/${d}/apres.mjs`)
    const attendu = fingerprint(await avant.default(avant.input()))
    expect(fingerprint(await apres.default(apres.input()))).toBe(attendu)
    const mesure = JSON.parse(readFileSync(join(SKILL, 'demo', 'mesures', d, 'bench.json'), 'utf8'))
    expect(mesure.sameResult).toBe(true)
    expect(mesure.after.cpuMs).toBeLessThan(mesure.before.cpuMs)
  })
})
