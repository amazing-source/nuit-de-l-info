import { describe, expect, it } from 'vitest'
import { bonusDe, cadrages, construire, etatDuCartel, LARGEUR_MAX, libre, mesurer, REGLES, type Mesure } from './niveau'
import { commeElement, element, fauxMusee, outils, texte } from './test/page'

const VUE = { l: 1000, h: 800 }
const relever = (...racines: ReturnType<typeof element>[]) => mesurer(racines.map(commeElement), VUE, outils())
const textes = (mesures: Mesure[]) => mesures.map((m) => m.texte)

describe('le relevé de la page', () => {
  it('coupe un texte en mots, chacun là où le navigateur l’a posé, réduit à son encre', () => {
    const { mesures } = relever(element('P', {}, [texte('On se  pose\nici', 60, 200)]))
    expect(textes(mesures)).toEqual(['On', 'se', 'pose', 'ici'])
    // « se » commence au 4e caractère : 60 + 3 × 10. La ligne de base est aux trois quarts de la ligne.
    expect(mesures[1]).toMatchObject({ genre: 'mot', x: 90, l: 20, y: 203, h: 16, monte: 12, taille: 16, groupe: 0 })
  })

  it('recolle un titre découpé lettre à lettre, mais pas deux mots séparés par un blanc, ni deux polices', () => {
    const lettres = (contenu: string, x: number, style = {}) => element('DIV', { style }, [texte(contenu, x, 100)])
    const titre = element('H1', {}, [lettres('S', 60), lettres('ou', 70), texte(' ', 90, 100), lettres('du', 100), lettres('!', 120, { fontWeight: '700' })])
    const { mesures } = relever(titre)
    expect(textes(mesures)).toEqual(['Sou', 'du', '!'])
    expect(mesures[0]).toMatchObject({ x: 60, l: 30, y: 103, h: 16, monte: 12 })
  })

  it('reconnaît la date du cartel, les majuscules des étiquettes et l’espacement des lettres', () => {
    const { header, etape } = fauxMusee()
    const { mesures, styles } = relever(header, etape)
    const date = mesures.find((m) => m.genre === 'date')
    expect(date).toMatchObject({ texte: '2014', taille: 120, groupe: 1 })
    expect(textes(mesures)).toContain('ARCHIVE,')
    expect(styles[mesures.find((m) => m.texte === 'ARCHIVE,')!.style]).toMatchObject({ espacement: '2px', police: 'normal 400 16px serif' })
    expect(styles[date!.style].espacement).toBe('0px')
  })

  it('fait d’un bouton une seule brique, et d’un arrêt de la frise son point', () => {
    const { header, etape } = fauxMusee()
    const { mesures, styles } = relever(header, etape)
    const point = mesures.find((m) => m.genre === 'point')
    expect(point).toMatchObject({ x: 110, y: 30, l: 10, h: 10, texte: '' })
    expect(styles[point!.style]).toMatchObject({ fond: 'white', bord: 'grey' })
    const boutons = mesures.filter((m) => m.genre === 'bouton')
    expect(textes(boutons)).toEqual(['Pause', 'Ancrer ce souvenir'])
    expect(boutons[0]).toMatchObject({ x: 800, y: 20, l: 80, h: 40, groupe: 0 })
    expect(styles[boutons[0].style]).toMatchObject({ rayon: 999, bord: 'grey' })
    expect(styles[boutons[1].style].bord).toBe('transparent')
  })

  it('ne lit pas ce qui est réservé aux lecteurs d’écran, caché, transparent ou replié', () => {
    const { mesures } = relever(
      element('DIV', {}, [
        element('SPAN', { classes: 'sr-only' }, [texte('lecteur', 0, 0)]),
        element('P', { style: { display: 'none' } }, [texte('absent', 0, 20)]),
        element('P', { style: { visibility: 'hidden' } }, [texte('invisible', 0, 40)]),
        element('P', { style: { opacity: '0.02' } }, [texte('transparent', 0, 60)]),
        element('P', {}, [texte('fantôme', 0, 80, true)]),
        element('DETAILS', {}, [element('SUMMARY', {}, [texte('Titre', 0, 100)]), element('P', {}, [texte('replié', 0, 120)]), texte('aussi', 0, 140)]),
        element('DETAILS', { open: true }, [element('P', {}, [texte('déplié', 0, 160)])]),
      ]),
    )
    expect(textes(mesures)).toEqual(['Titre', 'déplié'])
  })

  it('multiplie les transparences des parents', () => {
    const { mesures, styles } = relever(element('DIV', { style: { opacity: '0.5' } }, [element('P', { style: { opacity: '0.5' } }, [texte('pâle', 0, 0)])]))
    expect(styles[mesures[0].style].alpha).toBeCloseTo(0.25)
  })

  it('lit le libellé d’un bouton sans sa partie pour lecteurs d’écran, et la valeur d’un champ', () => {
    const boite = { left: 10, top: 10, width: 100, height: 30 }
    const { mesures } = relever(
      element('DIV', { style: { textTransform: 'uppercase' } }, [
        element('BUTTON', { boite, style: { textTransform: 'uppercase' } }, [
          element('SPAN', {}, [texte('← ')]),
          element('SPAN', { classes: 'sr-only' }, [texte('Précédent : ')]),
          texte(' 2013 '),
        ]),
        element('INPUT', { boite, champ: { value: 'Ada', placeholder: 'Votre nom' } }),
        element('INPUT', { boite, champ: { value: '', placeholder: 'Votre nom' } }),
      ]),
    )
    expect(textes(mesures)).toEqual(['← 2013', 'Ada', 'Votre nom'])
  })

  it('laisse de côté ce qui est hors de l’écran ou trop étroit, et épaissit un tiret pour que la balle le touche', () => {
    const { mesures } = relever(element('P', {}, [texte('loin', 0, 900), texte('gauche', -100, 0), texte('à', 0, 0), texte('—', 300, 100)]))
    // « à » ne fait qu'un caractère de large (10 px) : il reste. Le tiret, haut de 1 px, passe à 6.
    expect(textes(mesures)).toEqual(['à', '—'])
    expect(mesures[1]).toMatchObject({ h: 6, y: 111.5, monte: 3.5 })
  })

  it('range chaque racine dans son groupe', () => {
    const { mesures } = relever(element('HEADER', {}, [texte('haut', 0, 0)]), element('MAIN', {}, [texte('bas', 0, 100)]))
    expect(mesures.map((m) => m.groupe)).toEqual([0, 1])
  })
})

// Une page réduite à ce que le jeu y cherche : le cartel de la station, ou rien.
const pageAvec = (etat: string | null) => ({ querySelector: () => (etat === null ? null : fauxMusee(etat).cartel) }) as unknown as Document

describe('l’état du cartel', () => {
  it.each(['archive', 'fragile', 'ancre', 'efface'] as const)('lit « %s » sur la page', (etat) => {
    expect(etatDuCartel(pageAvec(etat))).toBe(etat)
  })

  it('vaut « lieu » devant une station sans cartel, ou un état inconnu', () => {
    expect(etatDuCartel(pageAvec(null))).toBe('lieu')
    expect(etatDuCartel(pageAvec('autre'))).toBe('lieu')
  })

  it('a une règle et un conseil pour chaque état', () => {
    for (const regle of Object.values(REGLES)) {
      expect(regle.date).toBeGreaterThan(regle.mot)
      expect(regle.conseil.length).toBeGreaterThan(20)
    }
    // Un souvenir ancré résiste plus qu'un souvenir fragile.
    expect(REGLES.ancre.mot).toBeGreaterThan(REGLES.fragile.mot)
    expect(REGLES.ancre.date).toBeGreaterThan(REGLES.fragile.date)
  })
})

describe('les bonus des boutons', () => {
  it.each([
    ['Ancrer ce souvenir', 0, 'ancre'],
    ['PAUSE', 0, 'ralenti'],
    ['Reprendre', 1, 'ralenti'],
    ['EXAMINER DE PRÈS', 1, 'eclats'],
    ['2015 →', 4, 'eclats'],
    ['← 2013', 3, 'ancre'],
  ] as const)('« %s » lâche ce qu’il faisait dans le musée', (libelle, rang, bonus) => {
    expect(bonusDe(libelle, rang)).toBe(bonus)
  })
})

const mesure = (genre: Mesure['genre'], x: number, y: number, extra: Partial<Mesure> = {}): Mesure => ({
  genre,
  texte: genre,
  style: 0,
  groupe: 0,
  taille: 16,
  monte: 12,
  x,
  y,
  l: 100,
  h: 20,
  ...extra,
})

describe('la construction du niveau', () => {
  it('garde la page à sa taille quand elle laisse la place de jouer, et centre chaque bloc dans le terrain', () => {
    const niveau = construire([mesure('date', 0, 100), mesure('mot', 100, 200)], VUE, 'archive')
    expect(niveau.largeur).toBe(LARGEUR_MAX)
    expect(niveau.ox).toBe((VUE.l - LARGEUR_MAX) / 2)
    // Le bloc allait de 0 à 200 : son milieu vient au milieu du terrain, sans changer de taille.
    expect(niveau.briques[0]).toMatchObject({ x: 360, y: 100, l: 100, h: 20, px: 0, py: 100, pl: 100, ph: 20 })
    expect(niveau.briques[1].x).toBe(460)
  })

  it('fait reculer la page quand elle descend trop bas, sans descendre sous la moitié', () => {
    const bas = libre(VUE)
    const niveau = construire([mesure('date', 400, 0), mesure('mot', 400, bas * 1.25 - 20)], VUE, 'archive')
    expect(niveau.briques[1].h).toBeCloseTo(16)
    expect(niveau.briques[1].y + niveau.briques[1].h).toBeCloseTo(bas)
    // Trop bas même à moitié : la brique ne joue pas. La date, elle, joue toujours.
    const long = construire([mesure('mot', 400, 0), mesure('mot', 400, 3000), mesure('date', 400, 3100)], VUE, 'archive')
    expect(long.briques.map((b) => b.genre)).toEqual(['mot', 'date'])
    expect(long.date).toBe(1)
    expect(long.briques[0].h).toBe(10)
  })

  it('réduit un bloc trop large pour le terrain', () => {
    const cadres = cadrages([mesure('mot', 0, 0), mesure('mot', 1900, 0), mesure('mot', 400, 50, { groupe: 1 })], LARGEUR_MAX, 1)
    expect(cadres[0].milieu).toBe(1000)
    expect(cadres[0].echelle).toBeCloseTo((LARGEUR_MAX - 48) / 2000)
    expect(cadres[1]).toEqual({ milieu: 450, echelle: 1 })
  })

  it('prend pour pièce maîtresse la date du cartel, sinon le mot écrit le plus gros', () => {
    const avecDate = construire([mesure('mot', 0, 0, { taille: 90 }), mesure('date', 0, 50), mesure('date', 0, 100)], VUE, 'archive')
    expect(avecDate.date).toBe(1)
    expect(avecDate.briques.map((b) => b.genre)).toEqual(['mot', 'date', 'mot'])
    const sansDate = construire([mesure('bouton', 0, 0, { taille: 99 }), mesure('mot', 0, 50), mesure('mot', 0, 100, { taille: 40 })], VUE, 'lieu')
    expect(sansDate.date).toBe(2)
    expect(construire([], VUE, 'lieu').date).toBe(-1)
  })

  it('donne à chaque brique sa résistance selon l’état du cartel, et un bonus aux boutons', () => {
    const page = [mesure('date', 0, 0), mesure('mot', 0, 50), mesure('point', 0, 100), mesure('bouton', 0, 150, { texte: 'Ancrer ce souvenir' })]
    const ancre = construire(page, VUE, 'ancre')
    expect(ancre.briques.map((b) => b.pv)).toEqual([REGLES.ancre.date, REGLES.ancre.mot, 1, 2])
    expect(ancre.briques.map((b) => b.bonus)).toEqual([null, null, null, 'ancre'])
    expect(ancre.briques.every((b) => b.vivante && b.pv === b.pvMax && b.retour === 0)).toBe(true)
    const fragile = construire(page, VUE, 'fragile')
    expect(fragile.briques[1].pv).toBe(1)
    expect(fragile.delaiRetour).toBe(REGLES.fragile.retour)
    expect(fragile.conseil).toBe(REGLES.fragile.conseil)
  })
})
