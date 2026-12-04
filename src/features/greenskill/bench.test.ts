import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const BASE = new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url)
const SKILL = fileURLToPath(BASE)
const load = (p: string) => import(/* @vite-ignore */ new URL(p, BASE).href)

describe('le banc d’essai GreenSkill (bench.mjs)', () => {
  it('mesure l’exemple N+1 : même résultat, 200 requêtes ramenées à une', async () => {
    const { measureModule } = await load('scripts/bench.mjs')
    const avant = await load('examples/n-plus-1/avant.mjs')
    const apres = await load('examples/n-plus-1/apres.mjs')
    const a = await measureModule(avant, { runs: 1, warmup: 0, latency: 0 })
    const b = await measureModule(apres, { runs: 1, warmup: 0, latency: 0 })
    expect(a.hash).toBe(b.hash)
    expect(a.counters.fetch).toBe(200)
    expect(b.counters.fetch).toBe(1)
  })

  it('le correctif de json-server rend exactement le même résultat que l’original', async () => {
    const { fingerprint } = await load('scripts/bench.mjs')
    const avant = await load('demo/json-server-embed/avant.mjs')
    const apres = await load('demo/json-server-embed/apres.mjs')
    expect(fingerprint(await apres.default(apres.input()))).toBe(fingerprint(await avant.default(avant.input())))
  })

  it('refuse un correctif qui change le résultat', async () => {
    const { compare, formatBench } = await load('scripts/bench.mjs')
    const v = (hash: string, cpuMs: number, fetch?: number) => ({ cpuMs, wallMs: cpuMs, maxRssMB: 50, counters: fetch === undefined ? {} : { fetch }, hash })
    const opt = { runs: 3, warmup: 1, latency: 0 }
    const ok = compare(v('aa', 10, 5), v('aa', 2, 1), opt)
    expect(ok.same).toBe(true)
    expect(ok.summary.savedPerRun).toMatchObject({ cpuMs: 8, requests: 4 })
    expect(formatBench(ok)).toMatch(/Comportement identique/)
    const ko = compare(v('aa', 10), v('bb', 0), opt)
    expect(ko.same).toBe(false)
    expect(formatBench(ko)).toMatch(/RÉSULTATS DIFFÉRENTS/)
  })

  it('compare des résultats sans dépendre de l’ordre des clés, et calcule médiane et centile', async () => {
    const { stableStringify, median, pct } = await load('scripts/bench.mjs')
    expect(stableStringify({ b: 1, a: 2 })).toBe(stableStringify({ a: 2, b: 1 }))
    expect(stableStringify(new Map([[1, 2]]))).toBe('{"__map":[[1,2]]}')
    expect(stableStringify(new Set([3]))).toBe('{"__set":[3]}')
    expect(stableStringify([Number.NaN, undefined])).toBe('["NaN","__undefined"]')
    expect(stableStringify(undefined)).toBe('"__undefined"')
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(pct([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.9)).toBe(10)
  })

  it('lance chaque version dans un processus neuf et écrit le tableau', async () => {
    const { run, parseArgs } = await load('scripts/bench.mjs')
    const ex = join(SKILL, 'examples', 'n-plus-1')
    const { text, same } = run([join(ex, 'avant.mjs'), join(ex, 'apres.mjs'), '--runs', '1', '--warmup', '0', '--latency', '0'])
    expect(same).toBe(true)
    expect(text).toMatch(/Appels fetch par exécution \| 200\.00 \| 1\.00/)
    expect(() => parseArgs(['seul.mjs'])).toThrow(/Usage/)
    expect(() => run([join(ex, 'absent.mjs'), join(ex, 'apres.mjs'), '--runs', '1'])).toThrow(/Échec/)
  })
})
