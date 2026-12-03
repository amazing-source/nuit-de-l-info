import { defineConfig } from 'vitest/config'

// Les tests tournent sous Node, sans navigateur : ils visent la logique (qualité adaptative, données, état).
// La couverture est mesurée par la chaîne Toyota (défi « Développez façon TPS »), qui ajoute ses propres options.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // Le premier test d'un fichier paie le chargement de ses modules : sur une machine occupée, cinq secondes ne suffisent pas.
    testTimeout: 20000,
    // React Three Fiber doit partager le même three.js que le code du site : on le fait passer par Vite,
    // sinon Node lui charge une seconde copie de three.js et les objets ne se reconnaissent plus.
    server: { deps: { inline: [/@react-three\/fiber/] } },
  },
})
