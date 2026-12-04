// Hasard reproductible : une sculpture, un décor ou une intro ont la même forme à chaque visite.
// À part du reste de la scène, pour que l'intro et l'écran de chargement l'utilisent sans charger three.js.
export function prng(seed: number) {
  return () => {
    seed = Math.trunc(seed + 0x6d2b79f5) % 0x100000000
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
