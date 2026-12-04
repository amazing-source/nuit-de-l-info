import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fauxAudio } from '../../test/audio'
import { fauxNavigateur } from '../../test/navigateur'

// Le plan du défilé : qui passe, quand, où, et de quelle couleur.
type Module = typeof import('./defile')
let m: Module
beforeEach(async () => {
  fauxNavigateur()
  m = await import('./defile')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('le plan du défilé', () => {
  it('fait passer toutes les pièces du musée, de la plus ancienne à la plus lointaine, de plus en plus vite', async () => {
    const { PIECES } = await import('./data/pieces')
    const { vols } = m.planDefile()
    expect(vols.length).toBe(PIECES.length)
    expect(vols.map((vol) => vol.annee)).toEqual([...PIECES].map((piece) => piece.year).sort((a, b) => a - b))
    // Le premier part après l'éclair blanc de la plongée ; ensuite les départs se suivent, de plus en plus rapprochés.
    expect(vols[0].t).toBe(250)
    const ecarts = vols.slice(1).map((vol, i) => vol.t - vols[i].t)
    expect(ecarts.every((ecart) => ecart > 0)).toBe(true)
    expect(ecarts.every((ecart, i) => i === 0 || ecart <= ecarts[i - 1])).toBe(true)
    expect(ecarts[0]).toBe(420)
    expect(ecarts.at(-1)).toBeLessThan(110)
  })

  it('garde plusieurs souvenirs en l’air en même temps, chacun assez longtemps pour être reconnu', () => {
    const { vols } = m.planDefile()
    for (const vol of vols) expect(vol.duree).toBeGreaterThanOrEqual(600)
    // Le premier vole encore quand le deuxième part.
    expect(vols[0].t + vols[0].duree).toBeGreaterThan(vols[1].t)
    // Chaque année reste affichée jusqu'au souvenir suivant ; la dernière, jusqu'à ce que son souvenir soit passé.
    vols.slice(0, -1).forEach((vol, i) => expect(vol.suivant).toBe(vols[i + 1].t - vol.t))
    expect(vols.at(-1)!.suivant).toBe(vols.at(-1)!.duree)
  })

  it('fait passer chaque souvenir à côté du centre, d’un côté différent du précédent', () => {
    const { vols } = m.planDefile()
    for (const vol of vols) {
      // Ni au centre (on ne verrait pas l'année), ni hors de l'écran.
      expect(Math.hypot(vol.x / 1.5, vol.y / 0.6)).toBeGreaterThan(19)
      expect(Math.abs(vol.x)).toBeLessThanOrEqual(42)
      expect(Math.abs(vol.y)).toBeLessThanOrEqual(17)
      expect(Math.abs(vol.angle)).toBeLessThanOrEqual(8)
    }
    const direction = (vol: (typeof vols)[number]) => Math.atan2(vol.y / 0.6, vol.x / 1.5)
    vols.slice(1).forEach((vol, i) => {
      const ecart = Math.abs(Math.atan2(Math.sin(direction(vol) - direction(vols[i])), Math.cos(direction(vol) - direction(vols[i]))))
      expect(ecart).toBeGreaterThan(1.5)
    })
  })

  it('marque les souvenirs du futur comme partiels, avec ce qu’il en reste ; les archives sont entières', async () => {
    const { PIECES } = await import('./data/pieces')
    const { vols } = m.planDefile()
    const futurs = new Set(PIECES.filter((piece) => piece.kind === 'souvenir').map((piece) => piece.id))
    expect(futurs.size).toBeGreaterThan(0)
    for (const vol of vols) {
      expect(vol.partiel).toBe(futurs.has(vol.id))
      if (vol.partiel) {
        expect(vol.reste).toBeGreaterThanOrEqual(22)
        expect(vol.reste).toBeLessThanOrEqual(62)
      } else expect(vol.reste).toBe(100)
    }
  })

  it('donne à chaque souvenir la couleur de son époque, et teinte le tunnel époque après époque', async () => {
    const { epoqueDe } = await import('./epoques')
    const { vols, epoques, fin } = m.planDefile()
    for (const vol of vols) expect(vol.couleur).toBe(epoqueDe(vol.annee).accent)
    expect(epoques.length).toBe(new Set(vols.map((vol) => vol.couleur)).size)
    expect(epoques[0].t).toBe(vols[0].t)
    epoques.slice(1).forEach((epoque, i) => {
      expect(epoque.t).toBeGreaterThan(epoques[i].t)
      // Une époque déborde un peu sur la suivante : les couleurs se fondent.
      expect(epoques[i].t + epoques[i].duree).toBe(epoque.t + 500)
    })
    expect(epoques.at(-1)!.t + epoques.at(-1)!.duree).toBe(fin + 500)
  })

  it('sait quand on dépasse le présent, quand tout est passé, et quand passer à la suite', () => {
    const { vols, present, fin, total } = m.planDefile()
    expect(present).toBe(vols.find((vol) => vol.partiel)!.t)
    expect(fin).toBe(vols.at(-1)!.t + vols.at(-1)!.duree)
    expect(total).toBe(fin + m.RETOUR)
    // Le tout tient en une dizaine de secondes.
    expect(total).toBeGreaterThan(6000)
    expect(total).toBeLessThan(10000)
  })

  it('est le même à chaque visite, et tient debout sans aucune pièce', () => {
    expect(m.planDefile()).toEqual(m.planDefile())
    expect(m.planDefile([])).toEqual({ vols: [], epoques: [], present: 250, fin: 250, total: 250 + m.RETOUR })
    // Sans souvenir du futur, le présent n'est jamais dépassé.
    const sansFutur = m.planDefile([{ id: 'a', year: 2010, title: 'A', kind: 'archive' }])
    expect(sansFutur.present).toBe(sansFutur.fin)
  })
})

describe('le défilé qui se joue', () => {
  it('programme le son s’il est permis, et passe à la suite quand tout est passé', () => {
    vi.useFakeTimers()
    const journal = fauxAudio()
    const plan = m.planDefile()
    let fini = 0
    m.jouerDefile(plan, true, () => fini++)
    // Le vent du tunnel, un déclic par souvenir et l'aspiration finale ; des notes pour chaque souvenir.
    expect(journal.sources).toBe(plan.vols.length + 2)
    expect(journal.notes.length).toBeGreaterThan(plan.vols.length)
    vi.advanceTimersByTime(plan.total - 1)
    expect(fini).toBe(0)
    vi.advanceTimersByTime(1)
    expect(fini).toBe(1)
  })

  it('reste muet si le son n’est pas permis, mais passe quand même à la suite', () => {
    vi.useFakeTimers()
    const journal = fauxAudio()
    const plan = m.planDefile()
    let fini = 0
    m.jouerDefile(plan, false, () => fini++)
    expect(journal.sources + journal.notes.length).toBe(0)
    vi.advanceTimersByTime(plan.total)
    expect(fini).toBe(1)
  })

  it('s’arrête net si l’on passe l’intro : plus de suite, et le son est coupé', () => {
    vi.useFakeTimers()
    const journal = fauxAudio()
    const plan = m.planDefile()
    let fini = 0
    const arreter = m.jouerDefile(plan, true, () => fini++)
    const reglages = journal.reglages
    arreter()
    expect(journal.reglages).toBe(reglages + 1)
    vi.advanceTimersByTime(plan.total * 2)
    expect(fini).toBe(0)
  })
})
