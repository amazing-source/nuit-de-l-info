import { describe, expect, it } from 'vitest'
import { cadenceDefile, DEMANDES, demandeDe, introVoulue, nettoyer, RANGEES, REPONSE, requeteDe, rythme, toucheDe } from './intro'

describe('la demande tapée pour le visiteur', () => {
  it('change avec la minute et reste toujours une des demandes prévues', () => {
    for (const minute of [0, 1, 7, 59, -3, 12.6]) expect(DEMANDES).toContain(demandeDe(minute))
    // Une minute impossible ne laisse jamais la main sans rien à taper.
    for (const minute of [Number.NaN, Infinity, -Infinity]) expect(demandeDe(minute)).toBe(DEMANDES[0])
    expect(demandeDe(0)).not.toBe(demandeDe(1))
    expect(demandeDe(DEMANDES.length)).toBe(demandeDe(0))
  })

  it('est banale : n’importe quoi, comme le dit le sujet, et tient dans le champ', () => {
    for (const demande of DEMANDES) expect(nettoyer(demande)).toBe(demande)
    expect(REPONSE[0]).toContain('incomprise')
    expect(REPONSE[1]).toContain('20 ans')
  })
})

describe('le rythme de la frappe', () => {
  it('donne un délai par caractère, toujours le même pour la même demande', () => {
    const demande = 'il fera beau demain ?'
    expect(rythme(demande)).toHaveLength([...demande].length)
    expect(rythme(demande)).toEqual(rythme(demande))
    expect(rythme(demande, 1)).not.toEqual(rythme(demande, 2))
  })

  it('reste humain : ni trop vite ni trop lent, et marque un temps après une ponctuation', () => {
    const lettres = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    const simples = rythme(lettres)
    for (const delai of simples) {
      expect(delai).toBeGreaterThanOrEqual(55)
      expect(delai).toBeLessThanOrEqual(55 + 70 + 220)
    }
    // Après une virgule, le délai moyen est nettement plus long qu'après une lettre.
    const apresVirgule = Array.from({ length: 40 }, (_, graine) => rythme('a,b', graine)[2])
    const apresLettre = Array.from({ length: 40 }, (_, graine) => rythme('aab', graine)[2])
    const moyenne = (valeurs: number[]) => valeurs.reduce((somme, v) => somme + v, 0) / valeurs.length
    expect(moyenne(apresVirgule) - moyenne(apresLettre)).toBeGreaterThan(120)
    // Et un peu plus long après une espace.
    const apresEspace = Array.from({ length: 40 }, (_, graine) => rythme('a b', graine)[2])
    expect(moyenne(apresEspace) - moyenne(apresLettre)).toBeGreaterThan(25)
  })

  it('compte les caractères accentués pour un seul caractère', () => {
    expect(rythme('écris')).toHaveLength(5)
  })
})

describe('les touches du clavier dessiné', () => {
  it('allume la lettre tapée, sans accent ni majuscule', () => {
    expect(toucheDe('a')).toBe('a')
    expect(toucheDe('Z')).toBe('z')
    expect(toucheDe('é')).toBe('e')
    expect(toucheDe('ç')).toBe('c')
    for (const rangee of RANGEES) for (const lettre of rangee) expect(toucheDe(lettre)).toBe(lettre)
  })

  it('connaît l’espace, Entrée, l’effacement, la majuscule et la ponctuation d’un clavier AZERTY', () => {
    expect(toucheDe(' ')).toBe('espace')
    expect(toucheDe('Enter')).toBe('entree')
    expect(toucheDe('Backspace')).toBe('effacer')
    expect(toucheDe('Shift')).toBe('maj')
    expect(toucheDe('?')).toBe(',')
    expect(toucheDe('.')).toBe(';')
  })

  it('n’allume rien pour une touche qui n’est pas dessinée', () => {
    expect(toucheDe('7')).toBeNull()
    expect(toucheDe('ArrowLeft')).toBeNull()
    expect(toucheDe('’')).toBeNull()
  })
})

describe('une requête venue de l’adresse (le lien que donne le serveur MCP)', () => {
  it('est lue dans ?requete=, nettoyée et bornée comme ce qu’on tape dans le champ', () => {
    expect(requeteDe('?intro&requete=la%20recette%20de%20la%20raclette')).toBe('la recette de la raclette')
    expect(requeteDe('?requete=%20%20bonjour%20%20')).toBe('bonjour')
    expect(requeteDe(`?requete=${'x'.repeat(200)}`)).toHaveLength(80)
    // Les caractères de contrôle deviennent des espaces : rien d'invisible n'arrive dans le champ.
    expect(requeteDe('?requete=a%00b%0Ac')).toBe('a b c')
  })

  it('n’existe pas si l’adresse n’en donne pas, ou la donne vide', () => {
    expect(requeteDe('')).toBeNull()
    expect(requeteDe('?intro')).toBeNull()
    expect(requeteDe('?requete=')).toBeNull()
    expect(requeteDe('?requete=%20%20')).toBeNull()
  })

  it('lance l’intro, même sans navigateur, sauf si on demande à la sauter', () => {
    expect(introVoulue('?requete=bonjour', true)).toBe(true)
    expect(introVoulue('?requete=bonjour', false)).toBe(true)
    expect(introVoulue('?requete=', false)).toBe(false)
    expect(introVoulue('?sansintro&requete=bonjour', true)).toBe(false)
  })
})

describe('quand jouer l’intro', () => {
  it('à chaque chargement dans un navigateur : c’est le premier abord du site, même au deuxième passage', () => {
    expect(introVoulue('', true)).toBe(true)
    expect(introVoulue('?station=webb', true)).toBe(true)
    expect(introVoulue('?salle', true)).toBe(true)
  })

  it('se saute avec ?sansintro (liens directs) ou dans la version texte, et ?intro la force', () => {
    expect(introVoulue('?sansintro', true)).toBe(false)
    expect(introVoulue('?sansintro&station=webb', true)).toBe(false)
    expect(introVoulue('?texte', true)).toBe(false)
    expect(introVoulue('?intro&sansintro', true)).toBe(false)
    expect(introVoulue('?intro', true)).toBe(true)
  })

  it('sans navigateur (rendu côté serveur, tests), ne se joue que si l’adresse la demande', () => {
    expect(introVoulue('', false)).toBe(false)
    expect(introVoulue('?intro', false)).toBe(true)
  })

  it('nettoie la requête : sans espaces autour, 80 caractères au plus', () => {
    expect(nettoyer('  bonjour  ')).toBe('bonjour')
    expect(nettoyer('x'.repeat(200))).toHaveLength(80)
  })
})

describe('le défilé des souvenirs', () => {
  it('accélère : chaque image dure moins longtemps que la précédente, de 330 à 85 ms', () => {
    const durees = cadenceDefile(23)
    expect(durees).toHaveLength(23)
    expect(durees[0]).toBe(330)
    expect(durees[22]).toBe(85)
    for (let i = 1; i < durees.length; i++) expect(durees[i]).toBeLessThan(durees[i - 1])
  })

  it('tient en quelques secondes pour tout le musée', () => {
    const total = cadenceDefile(23).reduce((somme, d) => somme + d, 0)
    expect(total).toBeGreaterThan(3000)
    expect(total).toBeLessThan(5500)
  })

  it('ne casse pas avec une ou zéro image', () => {
    expect(cadenceDefile(1)).toEqual([330])
    expect(cadenceDefile(0)).toEqual([])
  })
})
