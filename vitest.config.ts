import { defineConfig } from 'vitest/config'

// Les tests tournent sous Node, sans navigateur : ils visent la logique (qualité adaptative, données, état).
// La couverture est mesurée par la chaîne Toyota (défi « Développez façon TPS »), qui ajoute ses propres options.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Le premier test d'un fichier paie le chargement de ses modules : sur une machine occupée, cinq secondes ne suffisent pas.
    testTimeout: 20000,
  },
})
