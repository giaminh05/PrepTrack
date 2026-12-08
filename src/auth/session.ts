import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '')
export const publishableKey = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')

export const authClient = supabaseUrl && publishableKey
  ? createClient(supabaseUrl, publishableKey, {
      auth: { storageKey: 'preptrack:auth', detectSessionInUrl: false },
    })
  : null
