import { describe, expect, it } from 'vitest'
import { BASE, mention, milliers, multiplicateur, nettete, note, points } from './score'

// L'espace fine insécable (U+202F) qui sépare les milliers, fabriquée par son code : aucun caractère invisible ici.
const FINE = String.fromCodePoint(0x202f)

describe('le multiplicateur de la série', () => {
  it.each([
    [0, 1],
    [1, 1],
    [4, 1],
    [5, 2],
    [8, 2],
    [9, 3],
    [28, 7],
    [29, 8],
    [1000, 8],
  ])('une série de %i briques multiplie par %i', (serie, attendu) => {
    expect(multiplicateur(serie)).toBe(attendu)
  })

  it('ne redescend jamais quand la série s’allonge', () => {
    for (let serie = 0; serie < 60; serie++) expect(multiplicateur(serie + 1)).toBeGreaterThanOrEqual(multiplicateur(serie))
  })
})

describe('les points d’une brique', () => {
  it.each(Object.keys(BASE) as (keyof typeof BASE)[])('%s : sa valeur de base, multipliée par la série', (genre) => {
    expect(points(genre, 1)).toBe(BASE[genre])
    expect(points(genre, 5)).toBe(BASE[genre] * 2)
    expect(points(genre, 1000)).toBe(BASE[genre] * 8)
  })

  it('la date vaut bien plus qu’un bouton, qui vaut plus qu’un mot', () => {
    expect(points('date', 1)).toBeGreaterThan(points('bouton', 1))
    expect(points('bouton', 1)).toBeGreaterThan(points('point', 1))
    expect(points('point', 1)).toBeGreaterThan(points('mot', 1))
  })
})

describe('la note d’une série', () => {
  it('part du sol et grimpe d’un degré par brique', () => {
    expect(note(1)).toBe(392)
    expect(note(0)).toBe(392)
    for (let serie = 1; serie < 16; serie++) expect(note(serie + 1)).toBeGreaterThan(note(serie))
  })

  it('reste dans la gamme : une octave toutes les cinq briques', () => {
    expect(note(6)).toBeCloseTo(2 * note(1), 9)
    expect(note(11)).toBeCloseTo(4 * note(1), 9)
    expect(note(3) / note(1)).toBeCloseTo(2 ** (4 / 12), 9)
  })

  it('plafonne après trois octaves, pour ne pas devenir stridente', () => {
    expect(note(16)).toBeCloseTo(8 * note(1), 9)
    expect(note(17)).toBe(note(16))
    expect(note(500)).toBe(note(16))
  })
})

describe('la netteté de la page', () => {
  const page = (...vivantes: boolean[]) => vivantes.map((vivante) => ({ vivante }))

  it('est la part des briques encore debout', () => {
    expect(nettete(page(true, true, true, true))).toBe(1)
    expect(nettete(page(true, false, false, false))).toBe(0.25)
    expect(nettete(page(false, false))).toBe(0)
  })

  it('une page sans brique n’a rien de net', () => {
    expect(nettete([])).toBe(0)
  })
})

describe('le verdict de fin de partie', () => {
  it.each([
    [false, 10, 80, 'La mémoire a tenu.'],
    [true, 30, 2, 'Amnésie foudroyante.'],
    [true, 300, 25, 'Amnésie foudroyante.'],
    [true, 60, 3, 'Trou de mémoire.'],
    [true, 150, 3, 'Oubli laborieux.'],
  ])('gagné : %s, en %i s, plus longue série %i → « %s »', (gagne, secondes, serieMax, attendu) => {
    expect(mention(gagne, secondes, serieMax)).toBe(attendu)
  })
})

describe('l’écriture des grands nombres', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, `1${FINE}000`],
    [54321, `54${FINE}321`],
    [1234567, `1${FINE}234${FINE}567`],
    [1234.6, `1${FINE}235`],
  ])('%d s’écrit avec une espace fine insécable entre les milliers', (nombre, attendu) => {
    expect(milliers(nombre)).toBe(attendu)
  })
})
