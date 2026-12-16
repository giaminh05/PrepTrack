type Dependencies = {
  allowedOrigins: string[]
  userId(token: string): Promise<string | null>
  pinVerifier(pin: string): Promise<string>
  command(accountId: string, requestId: string | null, action: string, payload: Record<string, unknown>, pinVerifier: string | null):
    Promise<{ data: unknown; code?: string; message?: string }>
}

const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i

export function inventoryHandler(dependencies: Dependencies) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin')
    const headers = new Headers({ 'Cache-Control': 'private, no-store', Vary: 'Origin' })
    const reply = (status: number, value: unknown) => Response.json(value, { status, headers })
    if (origin) {
      if (!dependencies.allowedOrigins.includes(origin)) return reply(403, { code: 'origin' })
      headers.set('Access-Control-Allow-Origin', origin)
      headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info')
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return reply(405, { code: 'method' })
    const authorization = request.headers.get('authorization')
    if (!authorization?.startsWith('Bearer ')) return reply(401, { code: 'auth' })
    try {
      const account = await dependencies.userId(authorization.slice('Bearer '.length))
      if (!account) return reply(401, { code: 'auth' })
      const body = await request.text()
      if (body.length > 250_000) return reply(413, { code: 'size' })
      let command: Record<string, unknown>
      try { command = JSON.parse(body) } catch { return reply(400, { code: 'input' }) }
      if (!command || typeof command.action !== 'string' || !/^[a-z_]{1,40}$/.test(command.action)
          || (command.requestId != null && (typeof command.requestId !== 'string' || !uuid.test(command.requestId)))
          || !command.payload || typeof command.payload !== 'object' || Array.isArray(command.payload)) {
        return reply(400, { code: 'input' })
      }
      if (command.pin != null && (typeof command.pin !== 'string' || !/^[0-9]{4}$/.test(command.pin))) {
        return reply(422, { code: 'pin_format' })
      }
      const verifier = typeof command.pin === 'string' ? await dependencies.pinVerifier(command.pin) : null
      const result = await dependencies.command(account, command.requestId as string ?? null, command.action,
        command.payload as Record<string, unknown>, verifier)
      if (result.code === '42501') return reply(403, { code: 'permission' })
      if (result.code === 'PTP01') return reply(409, { code: 'pin_in_use' })
      if (result.code === 'PTP02') return reply(409, { code: 'has_stock' })
      if (result.code === 'PTP03') return reply(409, { code: 'duplicate_item' })
      if (['23505', 'P0002', '40001'].includes(result.code ?? '')) return reply(409, { code: 'conflict' })
      if (result.code?.startsWith('22') || result.code?.startsWith('23')) return reply(422, { code: 'input' })
      if (result.code) return reply(503, { code: 'database' })
      const status = (result.data as { status?: string } | null)?.status
      if (status === 'pin_locked') return reply(429, { code: status })
      if (status === 'pin_invalid' || status === 'pin_required') return reply(422, { code: status })
      return reply(200, result.data)
    } catch {
      return reply(503, { code: 'unavailable' })
    }
  }
}
