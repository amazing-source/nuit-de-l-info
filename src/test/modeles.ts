import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three'

// De faux fichiers .glb pour les tests de la scène : des objets nommés comme dans Blender.

// Un objet du fichier : un groupe, et une boîte par matière. Le nom de la matière compte :
// le mobilier fait briller celles dont le nom commence par « Lueur » ou « Lisere ».
export function objet(nom: string, matieres: string[]) {
  const groupe = new Group()
  groupe.name = nom
  for (const nomDeMatiere of matieres) {
    const matiere = new MeshStandardMaterial({ color: '#888888' })
    matiere.name = nomDeMatiere
    groupe.add(new Mesh(new BoxGeometry(), matiere))
  }
  return groupe
}

// voie.glb et mobilier.glb réunis : l'embarcation, les rails, les socles, les projecteurs et les portiques.
// Comme dans le fichier exporté, chaque objet est rangé à côté du précédent. `sauf` : les objets qui manquent.
export function fauxMobilier(sauf: string[] = []) {
  const scene = new Group()
  const objets = [
    objet('wagon', ['Coque']),
    objet('rail_troncon', ['Rail']),
    objet('traverse', ['Bois']),
    objet('socle', ['Socle']),
    objet('projecteur', ['Projecteur', 'Lueur_projecteur']),
    objet('portique_montant', ['Montant', 'Lisere_montant']),
    objet('portique_traverse', ['Poutre', 'Lisere_traverse']),
  ].filter((o) => !sauf.includes(o.name))
  objets.forEach((o, i) => {
    o.position.x = (i + 1) * 3
    scene.add(o)
  })
  return scene
}
