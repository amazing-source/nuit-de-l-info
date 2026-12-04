import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { fauxNavigateur } from '../../../test/navigateur'

// Le musée est « HTML d'abord » : tout son contenu doit se trouver dans la page, sans 3D et sans JavaScript.
// Ces tests rendent chaque partie de la page en HTML, comme le ferait un serveur, et lisent ce qu'un visiteur y trouverait.

// La scène 3D a besoin de WebGL : ici, on ne s'intéresse qu'à la page.
vi.mock('../scene/Galerie3D', () => ({ default: () => null }))

async function charger(search = '') {
  fauxNavigateur({ search })
  const [stops, pieces] = await Promise.all([import('../data/stops'), import('../data/pieces')])
  return { ...stops, ...pieces }
}

afterEach(() => vi.unstubAllGlobals())

// Le texte d'un HTML, sans les balises : ce qu'on lirait à l'écran.
const texte = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const compter = (html: string, motif: RegExp) => (html.match(motif) ?? []).length

describe('le cartel d’une archive', () => {
  it('donne l’année, le titre, la famille et la source', async () => {
    const { STOPS, FAMILLES } = await charger()
    const { default: Cartel } = await import('./Cartel')
    const stop = STOPS[1]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'archive') throw new Error('la première pièce doit être une archive')
    const html = renderToStaticMarkup(<Cartel stop={stop} index={1} numero={1} />)
    const lu = texte(html)
    expect(lu).toContain(String(stop.piece.year))
    expect(lu).toContain('Archive, réel')
    expect(lu).toContain(FAMILLES[stop.piece.famille])
    expect(html).toContain(`href="${stop.piece.source.url}"`)
    expect(lu).toContain(stop.piece.who)
  })

  it('ne propose pas d’ancrer ce qui est déjà arrivé', async () => {
    const { STOPS } = await charger()
    const { default: Cartel } = await import('./Cartel')
    const stop = STOPS[1]
    if (stop.kind !== 'piece') throw new Error('pièce attendue')
    const html = renderToStaticMarkup(<Cartel stop={stop} index={1} numero={1} />)
    expect(texte(html)).not.toContain('Ancrer ce souvenir')
    expect(html).not.toContain('role="meter"')
  })

  it('mène à la station d’avant et à celle d’après', async () => {
    const { STOPS } = await charger()
    const { default: Cartel } = await import('./Cartel')
    const stop = STOPS[2]
    if (stop.kind !== 'piece') throw new Error('pièce attendue')
    const lu = texte(renderToStaticMarkup(<Cartel stop={stop} index={2} numero={2} />))
    const [avant, apres] = [STOPS[1], STOPS[3]]
    if (avant.kind !== 'piece' || apres.kind !== 'piece') throw new Error('pièces attendues')
    expect(lu).toContain(`Précédent : ${avant.piece.year}`)
    expect(lu).toContain(`Suivant : ${apres.piece.year}`)
  })
})

describe('le cartel d’un souvenir du futur', () => {
  it('dit qu’il est imaginé, montre le fait réel dont il part, et propose de l’ancrer', async () => {
    const { STOPS, PRESENT } = await charger()
    const { default: Cartel } = await import('./Cartel')
    const stop = STOPS[PRESENT + 1]
    if (stop.kind !== 'piece' || stop.piece.kind !== 'souvenir') throw new Error('le premier arrêt du futur doit être un souvenir')
    const html = renderToStaticMarkup(<Cartel stop={stop} index={PRESENT + 1} numero={PRESENT} />)
    const lu = texte(html)
    expect(lu).toContain('Souvenir du futur')
    expect(lu).toContain('imaginé')
    expect(lu).toContain('Déjà réel en 2026')
    expect(html).toContain(`href="${stop.piece.seed.source.url}"`)
    expect(lu).toContain('Ancrer ce souvenir')
    // Au début de la visite, le souvenir est intact.
    expect(html).toContain('aria-valuenow="100"')
    expect(html).toContain('data-etat="fragile"')
  })
})

describe('le présent et la sortie', () => {
  it('annonce au présent que les souvenirs s’effacent, et permet de couper le chrono avant', async () => {
    await charger()
    const { default: Present } = await import('./Present')
    const html = renderToStaticMarkup(<Present />)
    const lu = texte(html)
    expect(lu).toContain('Vous êtes ici')
    expect(lu).toContain('2026')
    expect(lu).toContain("s'effacent pendant votre visite")
    expect(html).toMatch(/aria-pressed="false"[^>]*>\s*Visiter sans chrono/)
  })

  it('arrête d’abord devant la porte du présent : le bilan, un jeton par souvenir, et le bouton pour la franchir', async () => {
    const { SOUVENIRS } = await charger()
    const { default: Sortie } = await import('./Sortie')
    const html = renderToStaticMarkup(<Sortie />)
    const lu = texte(html)
    expect(lu).toContain('La porte du présent')
    expect(lu).toContain("Vous n'avez encore ancré aucun souvenir")
    expect(lu).toContain('Franchir la porte')
    expect(lu).toContain("Ancrer d'abord ce qui manque")
    // Un jeton par souvenir du futur, lisible aussi par un lecteur d'écran.
    const jetons = html.slice(html.indexOf('class="sortie-jetons"'), html.indexOf('</ul>'))
    expect(compter(jetons, /<li /g)).toBe(SOUVENIRS.length)
    expect(compter(jetons, /data-etat="fragile"/g)).toBe(SOUVENIRS.length)
    expect(compter(jetons, /encore fragile/g)).toBe(SOUVENIRS.length)
    // La feuille de route n'est pas encore là, et le fond du texte reste léger pour laisser briller la porte.
    expect(lu).not.toContain('Imprimer ma feuille de route')
    expect(html).toContain('class="voile voile-porte')
    expect(html).not.toContain('class="sortie present')
  })

  it('liste dans le présent chaque souvenir du futur avec son état', async () => {
    const { SOUVENIRS } = await charger()
    const { default: Sortie } = await import('./Sortie')
    const html = renderToStaticMarkup(<Sortie directe />)
    const lu = texte(html)
    expect(html).toContain('class="sortie present')
    expect(lu).toContain('Le présent · 2026')
    expect(lu).toContain('Ce que vous rapportez')
    expect(lu).toContain("Vous n'avez encore ancré aucun souvenir")
    expect(compter(html, /encore fragile/g)).toBe(SOUVENIRS.length)
    expect(compter(html, /Retourner l(&#x27;|')ancrer/g)).toBe(SOUVENIRS.length)
    // Chaque souvenir y retrouve sa sphère : le rendu de sa maquette, décoratif, et absent de la feuille imprimée.
    expect(compter(html, /<img [^>]*class="sortie-vignette print:hidden"/g)).toBe(SOUVENIRS.length)
    for (const piece of SOUVENIRS) expect(html).toContain(`souvenirs/${piece.id}.webp`)
    expect(html).not.toMatch(/<img [^>]*alt="[^"]+"[^>]*sortie-vignette/)
    expect(lu).toContain('Imprimer ma feuille de route')
    expect(lu).toContain('Recommencer la visite')
    // Ce que le site envoie est dit en toutes lettres.
    expect(lu).toContain('ne dépose aucun cookie')
  })
})

describe('la barre et la frise', () => {
  it('donne un point par station, avec un nom lisible par un lecteur d’écran', async () => {
    const { STOPS, ANNEES } = await charger()
    const { default: Barre } = await import('./Barre')
    const html = renderToStaticMarkup(<Barre />)
    expect(html).toContain('aria-label="Frise du temps : aller à une station"')
    expect(compter(html, /class="frise-arret"/g)).toBe(STOPS.length)
    // L'embarcation part de l'entrée.
    expect(compter(html, /aria-current="step"/g)).toBe(1)
    expect(html).toMatch(/aria-current="step"[^>]*title="L(&#x27;|')entrée du musée"|title="L(&#x27;|')entrée du musée"[^>]*aria-current="step"/)
    expect(html).toContain(`${ANNEES[1]} : `)
    expect(html).toContain('data-genre="present"')
    expect(compter(html, /data-genre="souvenir"/g)).toBe(5)
  })

  it('prévoit le compteur d’années et le nom de l’époque pour le trajet, cachés aux lecteurs d’écran', async () => {
    await charger()
    const { default: Barre } = await import('./Barre')
    const html = renderToStaticMarkup(<Barre />)
    // À l'arrêt, ni l'un ni l'autre n'est visible : ils n'apparaissent que quand l'embarcation roule.
    expect(html).toMatch(/<p aria-hidden="true" class="compteur ?"><\/p>/)
    expect(html).toMatch(/<p aria-hidden="true" class="epoque-traversee ?"><\/p>/)
  })

  it('garde le plan, le son et la pause toujours à portée', async () => {
    await charger()
    const { default: Barre } = await import('./Barre')
    const html = renderToStaticMarkup(<Barre />)
    const lu = texte(html)
    expect(lu).toContain('Plan')
    expect(html).toContain('aria-label="Couper le son"')
    expect(html).toContain('aria-label="Mettre en pause les animations et le temps"')
  })
})

describe('l’intro', () => {
  it('assoit le visiteur devant l’écran d’Obscura : une question, un champ étiqueté, le clavier, et un moyen de passer', async () => {
    await charger()
    const { default: Intro } = await import('./Intro')
    const html = renderToStaticMarkup(<Intro onFin={() => {}} />)
    expect(html).toContain('role="dialog"')
    expect(html).toContain('Que voulez-vous voir')
    expect(html).toMatch(/<label for="intro-champ"[^>]*>La requête tapée à l’IA Obscura/)
    expect(html).toContain('id="intro-champ"')
    expect(html).toContain('Passer l’intro')
    // Le clavier est dessiné en AZERTY, caché aux lecteurs d'écran.
    expect(html).toMatch(/aria-hidden="true" class="intro-clavier"/)
    expect(compter(html, /class="intro-touche ?"/g)).toBe(30)
  })

  it('ouvre le musée sur l’intro quand on la demande, et la page n’apparaît qu’après', async () => {
    await charger('?intro')
    const { default: Musee } = await import('../Musee')
    const html = renderToStaticMarkup(<Musee />)
    expect(html).toContain('class="intro"')
    expect(html).not.toContain('Frise du temps')
  })
})

describe('l’écran de chargement', () => {
  it('dessine la nuit en pixels, le titre, le wagon et une barre de progression lisible, avec ce qui est en train d’arriver', async () => {
    await charger()
    const { default: Chargement } = await import('./Chargement')
    const html = renderToStaticMarkup(<Chargement onFin={() => {}} />)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-label="Chargement du musée"')
    expect(html).toContain('aria-valuenow="0"')
    expect(html).toContain('Souvenirs')
    expect(html).toContain('shape-rendering="crispEdges"')
    for (const annee of [2006, 2016, 2026, 2036, 2046]) expect(html).toContain(`>${annee}<`)
    expect(compter(html, /class="chargement-etoile/g)).toBe(70)
    // La barre : les blocs allumés et la tête de lumière ; dessous, le pourcentage et le vrai état du chargement.
    expect(html).toContain('class="chargement-plein"')
    expect(html).toContain('class="chargement-tete"')
    expect(texte(html)).toContain('000 %')
    expect(texte(html)).toContain('Chargement Code de la scène 3D…')
    expect(html).toContain('Réveil de l’équipe')
    // Tant que tout n'est pas là, pas de porte.
    expect(html).not.toContain('chargement-entrer')
  })

  it('une fois tout chargé, attend le visiteur : « Entrer », ou entrer sans le son', async () => {
    await charger()
    const { Ecran } = await import('./Chargement')
    const choix: boolean[] = []
    const html = renderToStaticMarkup(
      <Ecran pourcent={100} detail="Tout est là." blague="" pret sortie={false} entrer={(avecSon) => choix.push(avecSon)} />,
    )
    expect(html).toContain('class="chargement pret ')
    expect(html).toContain('aria-valuenow="100"')
    expect(texte(html)).toContain('100 %')
    expect(texte(html)).toContain('Prêt Tout est là.')
    expect(compter(html, /<button /g)).toBe(2)
    expect(texte(html)).toContain('Entrer')
    expect(texte(html)).toContain('Entrer sans le son')
    // Toutes les années sont passées, et les messages d'attente ont laissé la place à la porte.
    expect(compter(html, /class="passee"/g)).toBe(5)
    expect(html).not.toContain('chargement-blague')
  })

  it('s’efface quand on a franchi la porte', async () => {
    await charger()
    const { Ecran } = await import('./Chargement')
    const html = renderToStaticMarkup(<Ecran pourcent={100} detail="Tout est là." blague="" pret sortie entrer={() => {}} />)
    expect(html).toContain('class="chargement pret fini"')
  })
})

describe('l’écran piraté', () => {
  it('garde son filtre de distorsion prêt, et ne montre rien tant que la panne n’a pas commencé', async () => {
    await charger()
    const { default: Brouillage } = await import('./Brouillage')
    const html = renderToStaticMarkup(<Brouillage actif={false} fissure={false} />)
    expect(html).toContain('id="intro-brouillage"')
    expect(html).toContain('<feDisplacementMap')
    expect(html).not.toContain('intro-alerte')
  })

  it('pendant la panne : la neige, le rouge, le texte corrompu et l’alerte ; puis le verre se fend', async () => {
    await charger()
    const { default: Brouillage } = await import('./Brouillage')
    const panne = renderToStaticMarkup(<Brouillage actif fissure={false} />)
    for (const morceau of ['intro-neige', 'intro-rouge', 'intro-balayage', 'intro-corrompu', 'Signal perdu', 'erreur temporelle']) expect(panne).toContain(morceau)
    expect(panne).not.toContain('intro-fissure')
    const fendu = renderToStaticMarkup(<Brouillage actif fissure />)
    expect(fendu).toContain('intro-fissure')
    expect(compter(fendu, /<path /g)).toBe(11)
  })
})

describe('le défilé des souvenirs', () => {
  it('commence par l’éclair blanc de la plongée, dans un tunnel de portiques', async () => {
    await charger()
    const { default: Defile } = await import('./Defile')
    const html = renderToStaticMarkup(<Defile sonPermis={() => false} onFin={() => {}} />)
    expect(html).toContain('class="defile"')
    expect(html).toContain('class="defile-eclair"')
    expect(html).toContain('class="defile-tunnel"')
    expect(compter(html, /class="defile-portique"/g)).toBe(6)
    // Décoratif : tout le défilé est caché aux lecteurs d'écran.
    expect(html).toMatch(/class="defile" aria-hidden="true"/)
  })

  it('fait voler chaque pièce du musée avec son année, son titre, son départ et sa couleur', async () => {
    const { PIECES } = await charger()
    const { default: Defile } = await import('./Defile')
    const { planDefile } = await import('../defile')
    const html = renderToStaticMarkup(<Defile sonPermis={() => false} onFin={() => {}} />)
    const plan = planDefile()
    expect(compter(html, /<figure class="defile-vol/g)).toBe(PIECES.length)
    // Une image par pièce, sauf le trou noir, dessiné en CSS.
    expect(compter(html, /<img src="\/souvenirs\/[a-z-]+\.webp"/g)).toBe(PIECES.length - 1)
    expect(html).toContain('class="defile-trou-noir"')
    for (const vol of plan.vols) {
      expect(texte(html)).toContain(`${vol.annee} ${vol.titre.replace(/'/g, "'")}`)
      expect(html).toContain(`--t:${vol.t}ms;--d:${vol.duree}ms;--x:${vol.x}vmin;--y:${vol.y}vmin;--a:${vol.angle}deg;--c:${vol.couleur}`)
    }
    // Le dernier parti est dessiné en premier : les plus proches passent devant.
    const premier = html.slice(html.indexOf('<figure'))
    expect(premier.startsWith(`<figure class="defile-vol partiel" style="--t:${plan.vols.at(-1)!.t}ms`)).toBe(true)
  })

  it('montre les souvenirs du futur à moitié effacés, avec ce qu’il en reste', async () => {
    const { PIECES } = await charger()
    const { default: Defile } = await import('./Defile')
    const html = renderToStaticMarkup(<Defile sonPermis={() => false} onFin={() => {}} />)
    const futurs = PIECES.filter((piece) => piece.kind === 'souvenir').length
    expect(compter(html, /class="defile-vol partiel"/g)).toBe(futurs)
    expect(compter(html, /souvenir partiel · \d+ %/g)).toBe(futurs)
  })

  it('affiche l’année traversée, teinte le tunnel par époque, marque le présent et finit par le retour en 2026', async () => {
    const { PIECES } = await charger()
    const { default: Defile } = await import('./Defile')
    const { planDefile } = await import('../defile')
    const html = renderToStaticMarkup(<Defile sonPermis={() => false} onFin={() => {}} />)
    const plan = planDefile()
    const compteur = html.slice(html.indexOf('class="defile-compteur"'), html.indexOf('class="defile-tunnel"'))
    expect(compter(compteur, /<span /g)).toBe(PIECES.length)
    expect(compter(html, /class="defile-teinte"/g)).toBe(plan.epoques.length)
    expect(html).toContain(`class="defile-present" style="--t:${plan.present}ms"`)
    expect(texte(html)).toContain('2026 · le présent')
    expect(html).toContain(`class="defile-implosion" style="--t:${plan.fin}ms"`)
    expect(html).toContain(`class="defile-retour" style="--t:${plan.fin + 380}ms"`)
    expect(texte(html)).toContain('Retour au présent. Vos souvenirs du futur s’effacent déjà.')
  })
})

describe('le plan du musée', () => {
  it('liste toutes les stations et les réglages', async () => {
    const { STOPS, PIECES } = await charger()
    const { default: Plan } = await import('./Plan')
    const html = renderToStaticMarkup(<Plan />)
    const lu = texte(html)
    for (const piece of PIECES) expect(lu).toContain(String(piece.year))
    expect(lu).toContain('Exposition permanente')
    expect(lu).toContain('Exposition éphémère')
    expect(lu).toContain('Visite guidée')
    expect(html).toContain('href="?texte"')
    // Le musée dit qu'une IA peut le visiter, et où lire comment la brancher.
    expect(lu).toContain('serveur MCP')
    expect(html).toContain('docs/MCP.md')
    expect(compter(html, /<li/g)).toBeGreaterThanOrEqual(STOPS.length)
  })
})

describe('l’entrée', () => {
  it('reprend le sujet, une obscure IA, sans rien à écrire : un bouton pour partir, un lien pour entrer', async () => {
    await charger()
    const { default: Seuil } = await import('./Seuil')
    const html = renderToStaticMarkup(<Seuil />)
    const lu = texte(html)
    expect(lu).toContain("Le musée des réussites de l'Humanité")
    expect(lu).toContain('obscure IA')
    // Aucun champ à remplir à la main (décision de Dilan) : rien ne peut rester en attente d'une saisie.
    expect(html).not.toContain('<input')
    expect(html).not.toContain('<form')
    expect(html).toMatch(/<button type="button" class="bouton-ancrer">Partir/)
    expect(lu).toContain('entrez directement')
  })
})

describe('l’intro, sans saisie', () => {
  it('écrit la requête toute seule : un champ en lecture seule, hors du clavier, sans consigne à suivre', async () => {
    await charger('?intro')
    const { default: Intro } = await import('./Intro')
    const html = renderToStaticMarkup(<Intro onFin={() => {}} />)
    const lu = texte(html)
    expect(html).toMatch(/<input[^>]*id="intro-champ"[^>]*readOnly=""[^>]*tabindex="-1"/i)
    expect(lu).not.toMatch(/Écrivez/)
    expect(html).not.toContain('type="submit"')
    // La sortie de secours reste toujours là.
    expect(lu).toContain('Passer l’intro')
    expect(lu).toContain('Que voulez-vous voir')
  })
})

describe('la page entière', () => {
  it('en version texte, contient toutes les stations sur une seule page, sans toile 3D', async () => {
    const { STOPS } = await charger('?texte')
    const { default: Musee } = await import('../Musee')
    const html = renderToStaticMarkup(<Musee />)
    const lu = texte(html)
    expect(lu).toContain('version texte')
    // Toutes les stations sauf l'entrée, remplacée par le titre de la page.
    expect(compter(html, /<section/g)).toBe(STOPS.length - 1)
    expect(html).not.toContain('<canvas')
    expect(lu).toContain('Visite à bord')
    for (const stop of STOPS) if (stop.kind === 'piece') expect(lu).toContain(stop.piece.who)
  })

  it('en visite à bord, montre l’entrée, la barre, le plan et une zone d’annonces', async () => {
    await charger()
    const { default: Musee } = await import('../Musee')
    const html = renderToStaticMarkup(<Musee />)
    const lu = texte(html)
    expect(compter(html, /<section/g)).toBeGreaterThanOrEqual(1)
    expect(html).toContain('data-genre="seuil"')
    expect(lu).toContain('Partir')
    expect(html).toContain('<dialog')
    expect(html).toContain('aria-live="polite"')
    // La toile 3D n'est qu'un décor : cachée aux lecteurs d'écran.
    expect(html).toMatch(/<div aria-hidden="true" class="fixed inset-0 z-0/)
  })
})
