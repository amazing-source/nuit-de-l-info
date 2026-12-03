import { createClient } from '@supabase/supabase-js'

// La clé « publishable » est publique par conception : elle finit dans le JavaScript du navigateur.
// La sécurité vient des règles RLS de chaque table (docs/BACKEND.md), jamais de cette clé.
// N'importer ce module que dans les fonctionnalités qui en ont besoin : il reste hors du chunk principal.
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && key ? createClient(url, key) : null
