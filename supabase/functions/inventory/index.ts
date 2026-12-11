import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { inventoryHandler } from './handler.ts'
import { createPinVerifier } from './pin.ts'

const url = Deno.env.get('SUPABASE_URL') ?? ''
const clientKey = Deno.env.get('PREPTRACK_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
const serviceKey = Deno.env.get('PREPTRACK_SERVER_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const allowedOrigins = (Deno.env.get('PREPTRACK_ALLOWED_ORIGINS') ?? '').split(',').map(value => value.trim()).filter(Boolean)
const auth = createClient(url, clientKey, { auth: { persistSession: false, autoRefreshToken: false } })
const database = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

Deno.serve(inventoryHandler({
  allowedOrigins,
  pinVerifier: createPinVerifier(Deno.env.get('PREPTRACK_PIN_KEY') ?? ''),
  async userId(token) {
    const { data, error } = await auth.auth.getUser(token)
    return error ? null : data.user?.id ?? null
  },
  async command(accountId, requestId, action, payload, pinVerifier) {
    const { data, error } = await database.rpc('preptrack_session_command', {
      account_id: accountId, request_id: requestId, action, payload, pin_verifier: pinVerifier,
    })
    return { data, code: error?.code, message: error?.message }
  },
}))
