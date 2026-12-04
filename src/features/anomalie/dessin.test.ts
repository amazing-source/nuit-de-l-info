import { describe, expect, it } from 'vitest'
import { COULEURS, dessiner } from './dessin'
import { creerPartie } from './partie'
import { PERIODES } from './periodes'
import { fabrique, fauxPinceau, memoire, niveau } from './test/niveaux'

function partie(total = 2) {
  const un = () => niveau([{ memoire: memoire('a'), n: 3, x: 100, y: 100 }])
  return creerPartie(800, 600, total, fabrique([un, un]))
}

describe('le dessin', () => {
  it('pose le fond, puis le vrai texte des briques cassées et la corruption des autres', () => {
    const p = partie()
    p.niveau.briques[0].vivante = false
    const { ctx, appels, textes } = fauxPinceau()
    dessiner(ctx, p, 0, true)
    expect(appels[0]).toMatchObject({ nom: 'fillRect', args: [0, 0, 800, 600], style: COULEURS.nuit })
    expect(textes()).toContain('mot0')
    expect(textes().filter((t) => t === '▓▓▓▓')).toHaveLength(2)
  })

  it('fait défiler les glyphes brouillés, sauf si le visiteur demande moins d’animations', () => {
    const p = partie()
    p.niveau.briques[1].brouille = 'abcd'
    const anime = fauxPinceau()
    dessiner(anime.ctx, p, 0.25, false)
    expect(anime.textes()).toContain('cdab')
    const calme = fauxPinceau()
    dessiner(calme.ctx, p, 0.25, true)
    expect(calme.textes()).toContain('abcd')
  })

  it('dessine les capsules, le dispositif élargi et la sphère qui traverse', () => {
    const p = partie()
    p.capsules.push({ x: 200, y: 300, pouvoir: 'traverse' })
    p.pouvoirs.traverse = 5
    p.pouvoirs.large = 5
    const { ctx, appels, textes } = fauxPinceau()
    dessiner(ctx, p, 0, true)
    expect(textes()).toContain('➝')
    expect(appels.some((a) => a.nom === 'fill' && a.style === COULEURS.fiction)).toBe(true)
    const r = p.raquette
    expect(appels.some((a) => a.nom === 'fillRect' && a.args[0] === r.x - r.l / 2 && a.style === COULEURS.blanc)).toBe(true)
  })

  it('encadre un souvenir libéré', () => {
    const p = partie()
    const avant = fauxPinceau()
    dessiner(avant.ctx, p, 0, true)
    expect(avant.appels.some((a) => a.nom === 'strokeRect')).toBe(false)
    p.niveau.cartels[0].libere = true
    const apres = fauxPinceau()
    dessiner(apres.ctx, p, 0, true)
    expect(apres.appels.some((a) => a.nom === 'strokeRect')).toBe(true)
  })

  it('entre deux étapes, annonce la période suivante ; après la dernière, le terminus', () => {
    const p = partie(2)
    p.phase = 'transition'
    const milieu = fauxPinceau()
    dessiner(milieu.ctx, p, 0, true)
    expect(milieu.textes()).toEqual(expect.arrayContaining(['ÉTAPE 2 / 2', `${PERIODES[1].debut}–${PERIODES[1].fin}`, PERIODES[1].nom]))
    p.etape = 1
    const fin = fauxPinceau()
    dessiner(fin.ctx, p, 0, true)
    expect(fin.textes()).toEqual(expect.arrayContaining(['TERMINUS', '2046']))
  })
})
