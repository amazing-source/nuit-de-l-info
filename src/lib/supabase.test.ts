import { describe, expect, it } from 'vitest'
import { supabase } from './supabase'

describe('accès à la base de données', () => {
  it('crée un client quand les variables publiques du dépôt sont présentes', () => {
    expect(supabase).not.toBeNull()
  })

  // Garde-fou : le dépôt est public. Une clé secrète commitée par erreur ferait échouer ce test.
  it('n’embarque qu’une clé publique, jamais une clé secrète', () => {
    expect(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY).toMatch(/^sb_publishable_/)
    expect(import.meta.env.VITE_SUPABASE_URL).toMatch(/^https:\/\/[a-z0-9]+\.supabase\.co$/)
  })
})
