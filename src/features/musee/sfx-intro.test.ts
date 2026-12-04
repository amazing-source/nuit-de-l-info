import { afterEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { fauxNavigateur } from '../../test/navigateur'

// Les sons de l'intro et du défilé des souvenirs : ce qui serait joué, lu dans le journal d'un faux contexte audio.
async function charger() {
  fauxNavigateur()
  return import('./sfx')
}

afterEach(() => vi.unstubAllGlobals())

// La note de verre d'une année, comme dans sfx.ts : une octave et demie de 2006 à 2046.
const noteDe = (annee: number) => 330 * 2 ** (((annee - 2006) / 40) * 1.5)

describe('le début de l’intro', () => {
  it('ne joue rien tant que le son n’est pas permis', async () => {
    const journal = fauxAudio()
    const { ouvertureIntro } = await charger()
    const eteindre = ouvertureIntro(false)
    expect(journal.sources + journal.notes.length).toBe(0)
    expect(() => eteindre()).not.toThrow()
  })

  it('allume l’écran, puis installe un fond sonore très bas qu’on peut éteindre une seule fois', async () => {
    const journal = fauxAudio()
    const { ouvertureIntro } = await charger()
    const eteindre = ouvertureIntro(true)
    // L'allumage : un clac (bruit), un grave qui monte, un sifflement à trois partiels. Le fond : trois graves et un souffle.
    expect(journal.sources).toBe(2)
    expect(journal.notes.length).toBe(1 + 3 + 3)
    // Le ronflement : deux graves presque à l'unisson, qui battent, et leur octave.
    expect(journal.notes.slice(-3)).toEqual([110, 110.7, 220.4])
    const arrets = journal.arrets
    eteindre()
    // Les trois graves et le souffle du fond sont arrêtés ; l'éteindre deux fois ne fait rien de plus.
    expect(journal.arrets).toBe(arrets + 4)
    eteindre()
    expect(journal.arrets).toBe(arrets + 4)
  })

  it('reste muet, sans erreur, sur une machine sans audio', async () => {
    const { ouvertureIntro, sonCalcul, sonMontee, sonDefile } = await charger()
    expect(() => ouvertureIntro(true)()).not.toThrow()
    expect(() => sonCalcul()).not.toThrow()
    expect(() => sonMontee()).not.toThrow()
    expect(() => sonDefile([], 0, 0)()).not.toThrow()
  })
})

describe('Obscura qui réfléchit, puis la projection', () => {
  it('fait une rafale de petits bips, toujours les mêmes, dans l’aigu', async () => {
    const journal = fauxAudio()
    const { sonCalcul } = await charger()
    sonCalcul(0.42)
    expect(journal.notes.length).toBe(10)
    expect(journal.types.every((type) => type === 'triangle')).toBe(true)
    expect(journal.notes.every((note) => note >= 900 && note <= 2600)).toBe(true)
    expect(new Set(journal.notes).size).toBeGreaterThan(6)
    const premiere = [...journal.notes]
    journal.notes.length = 0
    sonCalcul(0.42)
    expect(journal.notes).toEqual(premiere)
  })

  it('fait grimper une note de deux octaves pendant que les années défilent', async () => {
    const journal = fauxAudio()
    const { sonMontee } = await charger()
    sonMontee(1.6)
    expect(journal.types).toEqual(['sawtooth'])
    // La hauteur visée à la fin de la montée : deux octaves au-dessus du départ (110 Hz).
    expect(journal.notes).toEqual([440])
  })
})

describe('le son du défilé des souvenirs', () => {
  const vols = [
    { t: 250, duree: 1200, annee: 2008, partiel: false },
    { t: 670, duree: 1100, annee: 2026, partiel: false },
    { t: 1000, duree: 900, annee: 2040, partiel: true },
  ]

  it('donne à chaque souvenir un déclic et sa note d’année ; ceux du futur sonnent voilés, une octave plus bas', async () => {
    const journal = fauxAudio()
    const { sonDefile } = await charger()
    sonDefile(vols, 1000, 1900)
    // Le vent, un déclic par souvenir, l'aspiration de la fin.
    expect(journal.sources).toBe(1 + vols.length + 1)
    // Les archives : une note de verre (trois partiels) à l'octave de leur année.
    for (const vol of vols.filter((v) => !v.partiel)) expect(journal.notes).toContain(noteDe(vol.annee) * 2)
    // Le souvenir du futur : une seule note, triangle, à la hauteur de son année, qui s'affaisse.
    expect(journal.types.filter((type) => type === 'triangle').length).toBe(1)
    expect(journal.notes).toContain(noteDe(2040) * 0.94)
    expect(journal.notes).not.toContain(noteDe(2040) * 2)
  })

  it('fait battre un cœur de plus en plus vite, marque le présent et finit sur la note de 2026', async () => {
    const journal = fauxAudio()
    const { sonDefile } = await charger()
    sonDefile(vols, 1000, 1900)
    // Les coups du cœur finissent tous à 52 Hz : deux par battement, plus celui du présent.
    const coups = journal.notes.filter((note) => note === 52).length
    expect(coups).toBeGreaterThanOrEqual(5)
    expect(coups % 2).toBe(1)
    // La note de verre de 2026, au passage du présent puis seule à la fin.
    expect(journal.notes.filter((note) => note === noteDe(2026)).length).toBe(2)
    expect(journal.notes.filter((note) => note === noteDe(2026) * 2).length).toBe(2)
  })

  it('un défilé plus long fait battre le cœur plus de fois, et tout se coupe d’un geste', async () => {
    const journal = fauxAudio()
    const { sonDefile } = await charger()
    sonDefile(vols, 1000, 1900)
    const court = journal.notes.filter((note) => note === 52).length
    journal.notes.length = 0
    const couper = sonDefile(vols, 1000, 5500)
    expect(journal.notes.filter((note) => note === 52).length).toBeGreaterThan(court)
    const reglages = journal.reglages
    couper()
    expect(journal.reglages).toBe(reglages + 1)
  })
})
