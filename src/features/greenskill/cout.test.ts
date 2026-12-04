import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const BASE = new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url)
const SKILL = fileURLToPath(BASE)
const HERE = fileURLToPath(new URL('.', import.meta.url))
const load = (p: string) => import(/* @vite-ignore */ new URL(p, BASE).href)

const ligne = (id: string, t: string, usage: object, type = 'assistant') => JSON.stringify({ type, timestamp: t, message: { id, model: 'claude-test', usage } })

describe('le compteur de tokens (tokens.mjs)', () => {
  it('additionne les tokens d’une session sans compter deux fois un même message', async () => {
    const { countTokens, formatTokens } = await load('scripts/tokens.mjs')
    const journal = [
      ligne('m1', '2026-12-04T01:00:00Z', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 5 }),
      ligne('m1', '2026-12-04T01:00:00Z', { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 5 }),
      ligne('m2', '2026-12-04T02:00:00Z', { input_tokens: 1, output_tokens: 7 }),
      ligne('u1', '2026-12-04T02:00:00Z', { input_tokens: 999 }, 'user'),
      'pas du JSON',
      '',
    ].join('\n')
    const tot = countTokens(journal)
    expect(tot).toMatchObject({ input: 11, cacheWrite: 100, cacheRead: 1000, output: 12, calls: 2, models: { 'claude-test': 2 } })
    expect(countTokens(journal, { since: new Date('2026-12-04T01:30:00Z') }).calls).toBe(1)
    expect(countTokens(journal, { until: new Date('2026-12-04T01:30:00Z') }).output).toBe(5)
    expect(formatTokens(tot)).toMatch(/Total : 1\s?123 tokens/)
  })

  it('retrouve la session la plus récente et lit un journal donné en argument', async () => {
    const { latestSession, run, parseArgs } = await load('scripts/tokens.mjs')
    const racine = join(HERE, 'testdata', 'projects')
    expect(latestSession('C:/nulle-part', racine)?.replaceAll('\\', '/')).toMatch(/testdata\/projects\/demo\/session\.jsonl$/)
    expect(latestSession('C:/nulle-part', join(HERE, 'absent'))).toBeNull()
    expect(run([join(racine, 'demo', 'session.jsonl')])).toMatch(/2 appels au modèle/)
    expect(() => run([join(racine, 'absent.jsonl')])).toThrow(/introuvable/)
    expect(parseArgs(['--since', '2026-12-04T00:00:00Z', '--out', 't.json']).out).toBe('t.json')
  })
})

describe('le point d’équilibre (breakeven.mjs)', () => {
  it('rembourse les tokens du correctif json-server en quelques dizaines de milliers de requêtes (scénario médian)', async () => {
    const { inputsFrom, computeBreakeven, formatBreakeven } = await load('scripts/breakeven.mjs')
    const demo = join(SKILL, 'demo', 'json-server-embed')
    const x = inputsFrom({ tokens: join(demo, 'tokens.json'), bench: join(demo, 'bench.json'), 'runs-per-day': '1000' })
    const r = computeBreakeven(x)
    expect(r['médian'].runs).toBeGreaterThan(10_000)
    expect(r['médian'].runs).toBeLessThan(50_000)
    expect(r.pessimiste.runs).toBeGreaterThan(r['médian'].runs)
    expect(r.optimiste.runs).toBeLessThan(r['médian'].runs)
    expect(formatBreakeven(x, r)).toMatch(/jours à 1\s?000 exécutions par jour/)
  })

  it('refuse de calculer sans tokens, sans gain, ou si le banc a vu un résultat différent', async () => {
    const { inputsFrom, run, parseArgs } = await load('scripts/breakeven.mjs')
    expect(() => inputsFrom({})).toThrow(/Aucun token/)
    expect(() => inputsFrom({ 'tokens-out': '10' })).toThrow(/Aucun gain/)
    expect(() => inputsFrom({ bench: 'b.json' }, () => ({ sameResult: false }))).toThrow(/comportement différent/)
    expect(parseArgs(['--json', '--share', '0.5'])).toEqual({ json: true, share: '0.5' })
    const json = JSON.parse(run(['--tokens-out', '1000', '--cpu-ms', '10', '--share', '0.5', '--json']))
    expect(json.tokens.share).toBe(0.5)
    expect(run(['--tokens-in', '100', '--requests', '3', '--share', '0.5'])).toMatch(/part imputée : 50 %/)
  })
})
