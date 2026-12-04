import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Ce que la documentation d'Anthropic sur les Agent Skills impose ou recommande, vérifié sans IA :
// nom en minuscules et tirets (64 caractères au plus, égal au dossier), description de 1 024 caractères au plus
// sans balise, corps de SKILL.md sous 500 lignes, références à un seul niveau, et chaque règle du détecteur
// documentée dans la référence que le détecteur demande de charger.
const BASE = new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url)
const SKILL = fileURLToPath(BASE)
const load = (p: string) => import(/* @vite-ignore */ new URL(p, BASE).href)
const lire = (p: string) => readFileSync(join(SKILL, p), 'utf8')

function frontmatter(text: string) {
  const t = text.replaceAll('\r\n', '\n')
  const fin = t.indexOf('\n---\n', 3)
  if (!t.startsWith('---\n') || fin === -1) throw new Error('SKILL.md sans frontmatter en tête')
  const champs: Record<string, string> = {}
  for (const ligne of t.slice(4, fin).split('\n')) {
    const i = ligne.indexOf(':')
    if (i > 0) champs[ligne.slice(0, i).trim()] = ligne.slice(i + 1).trim().replace(/(^")|("$)/g, '')
  }
  return { champs, corps: t.slice(fin + 5) }
}

describe('le skill greenskill-analyser', () => {
  const { champs, corps } = frontmatter(lire('SKILL.md'))

  it('respecte les limites du format Agent Skills', () => {
    expect(champs.name).toBe('greenskill-analyser')
    expect(champs.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    expect(champs.name.length).toBeLessThanOrEqual(64)
    expect(champs.description.length).toBeGreaterThan(100)
    expect(champs.description.length).toBeLessThanOrEqual(1024)
    expect(champs.description).not.toMatch(/[<>]/)
    expect(corps.split('\n').length).toBeLessThan(500)
    expect(champs['argument-hint']).toMatch(/fichier-ou-dossier/)
  })

  it('se déclenche sur les deux formes demandées par le défi', () => {
    expect(champs.description).toContain('« réduis la consommation de [fichier, fonction ou dossier] »')
    expect(champs.description).toContain('/greenskill-analyser')
    expect(corps).toContain('$ARGUMENTS')
    expect(existsSync(fileURLToPath(new URL('../../../.claude/commands/greenskill-analyser.md', import.meta.url)))).toBe(false)
  })

  it('ne renvoie qu’à des références qui existent, toutes à un seul niveau', () => {
    const liens = [...corps.matchAll(/\]\((references\/[\w-]+\.md)\)/g)].map((m) => m[1])
    expect(liens.length).toBeGreaterThanOrEqual(9)
    for (const l of liens) expect(existsSync(join(SKILL, l))).toBe(true)
    const presentes = readdirSync(join(SKILL, 'references')).map((f) => `references/${f}`)
    expect(presentes.sort((a, b) => a.localeCompare(b))).toEqual([...new Set(liens)].sort((a, b) => a.localeCompare(b)))
  })

  it('documente chaque règle du détecteur dans la section que le détecteur fait charger', async () => {
    const { RULES } = await load('scripts/scan.mjs')
    const fichierEntier = [['js-listener-leak', 'js-ts'], ['js-interval-leak', 'js-ts'], ['js-observer-leak', 'js-ts'], ['r3f-dispose', 'react-three'], ['r3f-frameloop', 'react-three'], ['react-effect-no-deps', 'react-three'], ['cs-multiple-enumeration', 'csharp'], ['asset-weight', 'front-assets']]
    const paires: string[][] = [...fichierEntier]
    for (const r of RULES as { id: string; ref: string | Record<string, string> }[]) {
      for (const ref of typeof r.ref === 'string' ? [r.ref] : Object.values(r.ref)) paires.push([r.id, ref])
    }
    const manquantes = paires.filter(([id, ref]) => !lire(`references/${ref}.md`).split(/\r?\n/)
      .some((l) => l.startsWith('## ') && l.slice(3).split('/').map((s) => s.trim()).includes(id)))
    expect(manquantes).toEqual([])
  })

  it('cite les règles Creedengo des deux exemples du défi dans la référence C#', () => {
    const cs = lire('references/csharp.md')
    for (const id of ['GCI75', 'GCI72', 'GCI69', 'GCI86', 'GCI87', 'GCI91']) expect(cs).toContain(id)
    expect(cs).toMatch(/StringBuilder/)
    expect(cs).toMatch(/SaveChanges/)
    expect(cs).toMatch(/HttpClient/)
  })

  it('a des évaluations : au moins trois cas et vingt requêtes de déclenchement équilibrées', async () => {
    const e = JSON.parse(lire('evals/evals.json'))
    expect(e.skill_name).toBe(champs.name)
    expect(e.evals.length).toBeGreaterThanOrEqual(3)
    for (const c of e.evals) for (const f of c.files) expect(existsSync(join(SKILL, f))).toBe(true)
    const oui = e.trigger_evals.filter((q: { should_trigger: boolean }) => q.should_trigger).length
    expect(e.trigger_evals.length).toBeGreaterThanOrEqual(20)
    expect(oui).toBeGreaterThanOrEqual(8)
    expect(e.trigger_evals.length - oui).toBeGreaterThanOrEqual(8)
  })

  it('tient les assertions du premier cas d’évaluation (C# du défi) sans IA', async () => {
    const { run } = await load('scripts/scan.mjs')
    const sortie = run(['--code', 'cs'], () => lire('tests/fixtures/Bad.cs.txt'))
    expect(sortie).toMatch(/cs-str-concat-loop \[GCI75\]\s+extrait:27/)
    for (const l of [51, 52, 54]) expect(sortie).toMatch(new RegExp(String.raw`cs-sql-loop \[GCI72\]\s+extrait:${l}\b`))
    expect(sortie).toMatch(/cs-http-loop\s+extrait:40/)
    expect(run(['--code', 'js'], () => lire('tests/fixtures/ok-musee.tsx.txt'))).toMatch(/0 signalements/)
    expect(() => run(['--code', 'cobol'], () => '')).toThrow(/--code/)
  })
})
