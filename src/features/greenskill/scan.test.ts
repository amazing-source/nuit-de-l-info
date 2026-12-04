import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// Le skill GreenSkill vit dans .claude/skills/greenskill-analyser (il doit rester copiable tel quel dans un autre projet).
// Ses scripts sont des modules JavaScript sans dépendance : on les teste d'ici, en les important.
const SKILL = fileURLToPath(new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url))
const load = (p: string) => import(/* @vite-ignore */ new URL(p, new URL('../../../.claude/skills/greenskill-analyser/', import.meta.url)).href)

describe('le détecteur GreenSkill (scan.mjs)', () => {
  it('trouve chaque « expect: » des fixtures, et rien d’autre, dans les quatre langages', async () => {
    const { checkFixtures } = await load('scripts/fixtures.mjs')
    const dir = join(SKILL, 'tests', 'fixtures')
    const files = readdirSync(dir).map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))
    const r = checkFixtures(files)
    expect(r.missing).toEqual([])
    expect(r.extra).toEqual([])
    expect(r.expected).toBeGreaterThan(45)
  })

  it('échoue quand un signalement attendu manque ou qu’un signalement est en trop', async () => {
    const { checkFixtures, fixtureLang } = await load('scripts/fixtures.mjs')
    const text = 'class A {\n  void F() { var x = 1; } // expect: cs-sql-loop\n  void G() { GC.Collect(); }\n}\n'
    const r = checkFixtures([{ name: 'Faux.cs.txt', text }, { name: 'notes.md', text: 'expect: rien' }])
    expect(r.missing).toEqual(['Faux.cs.txt:2:cs-sql-loop'])
    expect(r.extra).toEqual(['Faux.cs.txt:3:cs-gc-collect'])
    expect(fixtureLang('Bad.cs.txt')).toBe('cs')
    expect(fixtureLang('bad.py')).toBe('py')
    expect(fixtureLang('notes.md')).toBeNull()
  })

  it('couvre les deux exemples du défi en C# avec les règles Creedengo', async () => {
    const { scanText } = await load('scripts/scan.mjs')
    const code = [
      'foreach (var bail in baux)',
      '{',
      '    texte += bail.Reference + ";";',
      '    var reponse = await _httpClient.GetAsync($"/api/baux/{bail.Id}");',
      '    using var cmd = new SqlCommand("SELECT Id FROM Lot", cnx);',
      '    var n = cmd.ExecuteScalar();',
      '}',
    ].join('\n')
    const { findings, lines } = scanText(code, 'cs', 'Batch.cs')
    const ids = findings.map((f: { id: string; gci?: string }) => `${f.id}${f.gci ? ':' + f.gci : ''}`)
    expect(lines).toBe(7)
    expect(ids).toEqual(expect.arrayContaining(['cs-str-concat-loop:GCI75', 'cs-http-loop', 'cs-sql-loop:GCI72']))
  })

  it('écarte les faux positifs relevés sur le corpus, sans perdre le vrai cas voisin', async () => {
    const { scanText } = await load('scripts/scan.mjs')
    const ids = (code: string[], lang = 'cs') => scanText(code.join('\n'), lang, 'x').findings.map((f: { id: string }) => f.id)
    // SMTP : une connexion ouverte, un envoi par courriel, rien à grouper
    expect(ids(['using MailKit.Net.Smtp;', 'foreach (var m in messages)', '{', '    await client.SendAsync(m);', '}'])).toEqual([])
    expect(ids(['foreach (var m in messages)', '{', '    await client.SendAsync(m);', '}'])).toEqual(['cs-http-loop'])
    // Java : chaque élément parcourt sa propre liste, contre une recherche dans une liste partagée
    expect(ids(['for (Order o : orders) {', '  if (o.getLines().contains(x)) n++;', '}'], 'java')).toEqual([])
    expect(ids(['for (Order o : orders) {', '  if (banned.contains(o)) n++;', '}'], 'java')).toEqual(['java-lookup-loop'])
    // ligne d'en-tête d'un callback : seul son intérieur compte
    expect(ids(['var q = items', '    .Where(x => !x.Providers.Any() || x.Providers.Contains(name))', '    .ToList();'])).toEqual([])
    expect(ids(['var q = items', '    .Where(x => banned.Contains(x.Id))', '    .ToList();'])).toEqual(['cs-linq-loop'])
    expect(ids(['const r = items', '  .filter((x) => x.tags.includes(t));'], 'js')).toEqual([])
    expect(ids(['const r = items', '  .filter((x) => banned.includes(x.id));'], 'js')).toEqual(['js-lookup-loop'])
  })

  it('repère un IEnumerable parcouru deux fois, même avec des génériques imbriqués', async () => {
    const { csEnumerableDecls, csMultipleEnumeration } = await load('scripts/scan.mjs')
    expect(csEnumerableDecls('void F(IEnumerable<KeyValuePair<string, int>> xs, int y)')).toEqual([{ name: 'xs', param: true }])
    expect(csEnumerableDecls('IEnumerable<int> ys = Lire();')).toEqual([{ name: 'ys', param: false }])
    const code = ['void F(IEnumerable<int> xs)', '{', '  if (xs.Any()) {', '    var n = xs.Count();', '  }', '}', 'void G() { xs.Count(); }']
    expect(csMultipleEnumeration(code)).toEqual([{ line: 4, name: 'xs' }])
    expect(csMultipleEnumeration(['void F(IEnumerable<int> xs)', '{', '  var l = xs.ToList();', '}'])).toEqual([])
  })

  it('ignore les projets de test .NET sans ignorer un dossier « requests »', async () => {
    const { isNonProdDir } = await load('scripts/scan.mjs')
    expect(isNonProdDir('Nop.Tests')).toBe(true)
    expect(isNonProdDir('IntegrationTests')).toBe(true)
    expect(isNonProdDir('tests')).toBe(true)
    expect(isNonProdDir('requests')).toBe(false)
    expect(isNonProdDir('Services')).toBe(false)
  })

  it('analyse un dossier, filtre par gravité et produit un rapport texte ou JSON', async () => {
    const { scanPaths, formatReport, summarize } = await load('scripts/scan.mjs')
    const dir = join(SKILL, 'examples')
    const r = scanPaths([dir], { cwd: dir })
    expect(r.scannedFiles).toBe(2)
    expect(r.lines).toBeGreaterThan(10)
    const ids = r.findings.map((f: { id: string }) => f.id)
    expect(ids).toContain('js-await-loop')
    expect(ids).toContain('js-lookup-loop')
    const text = formatReport(r, { min: 'low', max: 1 })
    expect(text).toMatch(/GreenSkill scan : 2 fichiers de code \(JS\/TS 2\)/)
    expect(text).toMatch(/autres masqués/)
    expect(text).toContain('references/js-ts.md')
    const json = JSON.parse(formatReport(r, { json: true, min: 'high' }))
    expect(json.findings.every((f: { sev: string }) => f.sev === 'high')).toBe(true)
    expect(summarize(r, { min: 'medium' }).counts.low).toBe(0)
  })

  it('n’analyse pas les tests, les démos ni les exemples par défaut, et signale les assets lourds', async () => {
    const { listFiles, scanFiles } = await load('scripts/scan.mjs')
    const files = listFiles([SKILL]).map((f: { path: string }) => f.path.replaceAll('\\', '/'))
    expect(files.some((p: string) => p.includes('/scripts/scan.mjs'))).toBe(true)
    expect(files.some((p: string) => /\/(tests|demo|examples)\//.test(p))).toBe(false)
    expect(listFiles([SKILL], { all: true }).length).toBeGreaterThan(files.length)
    const r = scanFiles([{ path: 'public/fond.png', size: 600 * 1024 }, { path: 'public/police.ttf', size: 10 }, { path: 'lib/x.min.js', size: 10 }])
    expect(r.findings.map((f: { id: string; sev: string }) => f.sev)).toEqual(['medium', 'low'])
    expect(r.scannedFiles).toBe(0)
  })

  it('lit la liste des fichiers sur l’entrée standard et refuse une gravité inconnue', async () => {
    const { run, parseArgs, isMain } = await load('scripts/scan.mjs')
    const avant = join(SKILL, 'examples', 'n-plus-1', 'avant.mjs')
    const out = run(['--stdin', '--min', 'high'], () => `${avant}\nabsent.ts\n`)
    expect(out).toMatch(/1 fichiers de code/)
    expect(out).toMatch(/js-await-loop/)
    expect(run(['--help'])).toMatch(/--stdin/)
    expect(() => parseArgs(['--min', 'urgent'])).toThrow(/--min/)
    expect(parseArgs(['src', '--json', '--all', '--max', '5'])).toMatchObject({ paths: ['src'], json: true, all: true, max: 5 })
    expect(isMain(import.meta.url, '')).toBe(false)
    expect(isMain(new URL('../../../.claude/skills/greenskill-analyser/scripts/scan.mjs', import.meta.url).href, join(SKILL, 'scripts', 'scan.mjs'))).toBe(true)
  })
})
