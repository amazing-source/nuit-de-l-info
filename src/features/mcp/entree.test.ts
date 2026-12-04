import { afterEach, describe, expect, it, vi } from 'vitest'

// Le point d'entrée Vercel (api/mcp.ts) : il ne fait que brancher le serveur sur ses réglages.
// Ce test n'est pas rangé dans api/ : Vercel y déploie chaque fichier comme une fonction.
// Ici, aucun réglage : pas de base de données, donc aucun appel au réseau pendant les tests.

afterEach(() => vi.unstubAllEnvs())

async function charger() {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
  vi.stubEnv('MCP_CLE', '')
  vi.resetModules()
  return import('../../../api/mcp')
}

const poster = (corps: unknown) =>
  new Request('https://musee.test/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', 'mcp-protocol-version': '2025-11-25' }, body: JSON.stringify(corps) })

describe('le point d’entrée du serveur MCP', () => {
  it('sert le protocole en POST, et répond aux autres méthodes HTTP', async () => {
    const { DELETE, GET, OPTIONS, POST } = await charger()
    const ouverture = await POST(poster({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } }))
    expect(ouverture.status).toBe(200)
    expect((await ouverture.json()).result.serverInfo.name).toBe('souvenirs-du-futur')
    expect((await GET(new Request('https://musee.test/api/mcp'))).status).toBe(405)
    expect((await DELETE(new Request('https://musee.test/api/mcp', { method: 'DELETE' }))).status).toBe(405)
    expect((await OPTIONS(new Request('https://musee.test/api/mcp', { method: 'OPTIONS' }))).status).toBe(204)
  })

  it('sans base configurée, les outils qui lisent le musée marchent, et la mémoire collective dit qu’elle ne répond pas', async () => {
    const { POST } = await charger()
    const piece = await (await POST(poster({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'lire_une_piece', arguments: { id: 'webb' } } }))).json()
    expect(piece.result.isError).toBe(false)
    expect(piece.result.structuredContent.lien).toBe('https://musee.test/?sansintro&station=webb')
    const memoire = await (await POST(poster({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'lire_la_memoire_collective', arguments: {} } }))).json()
    expect(memoire.result.isError).toBe(true)
  })

  it('garde le même compteur de débit d’une requête à l’autre', async () => {
    const { POST } = await charger()
    let derniere = 200
    for (let i = 0; i < 61; i++) derniere = (await POST(poster({ jsonrpc: '2.0', id: i, method: 'ping' }))).status
    expect(derniere).toBe(429)
  })
})
