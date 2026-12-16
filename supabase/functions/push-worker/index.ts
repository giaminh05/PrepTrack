import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
// @ts-types="npm:@types/web-push@3.6.4"
import { generateRequestDetails } from 'npm:web-push@4.0.0'
import { deliverPushBatch, type Delivery } from './worker.ts'

const server = createClient(Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('PREPTRACK_SERVER_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { autoRefreshToken: false, persistSession: false } })
const scheduleSecret = Deno.env.get('PREPTRACK_SCHEDULE_SECRET') ?? ''
const vapid = {
  subject: Deno.env.get('PREPTRACK_VAPID_SUBJECT') ?? '',
  publicKey: Deno.env.get('PREPTRACK_VAPID_PUBLIC') ?? '',
  privateKey: Deno.env.get('PREPTRACK_VAPID_PRIVATE') ?? '',
}

async function sameValue(left: string, right: string) {
  const encode = new TextEncoder()
  const [a, b] = await Promise.all([left, right].map(text => crypto.subtle.digest('SHA-256', encode.encode(text))))
  return new Uint8Array(a).reduce((delta, value, i) => delta | (value ^ new Uint8Array(b)[i]), 0) === 0
}

Deno.serve(async request => {
  const supplied = request.headers.get('x-preptrack-schedule') ?? ''
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  if (scheduleSecret.length < 32 || !await sameValue(supplied, scheduleSecret)) return new Response(null, { status: 401 })
  if (!vapid.subject || !vapid.publicKey || !vapid.privateKey) return new Response(null, { status: 503 })
  const { data, error } = await server.rpc('preptrack_claim_push', { batch_limit: 20 })
  if (error || !Array.isArray(data)) return new Response(null, { status: 503 })
  try {
    const attempts = await deliverPushBatch(data as Delivery[], async delivery => {
      const requestDetails = generateRequestDetails({
        endpoint: delivery.endpoint, keys: { p256dh: delivery.p256dh, auth: delivery.auth },
      }, JSON.stringify({
        title: delivery.title, body: delivery.body, tag: delivery.tag, recipient: delivery.recipient,
      }), { vapidDetails: vapid, TTL: 900 })
      const headers = new Headers()
      for (const [key, value] of Object.entries(requestDetails.headers)) headers.set(key, String(value))
      const response = await fetch(delivery.endpoint, {
        method: 'POST', headers, body: requestDetails.body ? new Uint8Array(requestDetails.body) : undefined,
        redirect: 'error', signal: AbortSignal.timeout(8000),
      })
      await response.body?.cancel()
      return response.status
    }, async (id, token, status) => {
      const { error: failure } = await server.rpc('preptrack_finish_push', {
        delivery_id: id, delivery_token: token, status_code: status,
      })
      if (failure) throw new Error('Delivery status could not be recorded')
    })
    return Response.json({ attempts }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 503 })
  }
})
