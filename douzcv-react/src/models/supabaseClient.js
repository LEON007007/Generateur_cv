import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY)

/**
 * Client Supabase authentifié par la session Clerk (Third-Party Auth).
 * Chaque requête envoie le jeton Clerk ; les règles RLS limitent l'accès aux données de l'utilisateur.
 */
let sharedClient = null

/** Client partagé, authentifié par la session Clerk courante. */
export function getSupabase() {
  if (!sharedClient) sharedClient = createSupabaseClient(() => window.Clerk?.session?.getToken() ?? null)
  return sharedClient
}

export function createSupabaseClient(getToken) {
  if (!isSupabaseConfigured) return null
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => (await getToken()) ?? null
  })
}
