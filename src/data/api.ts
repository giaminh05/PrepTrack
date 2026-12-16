import { authClient, publishableKey, supabaseUrl } from '../auth/session'
import type { ApiResult } from '../../supabase/functions/_shared/contracts'
import type { MessageKey } from '../messages'

const messages: Record<string, MessageKey> = {
  auth: 'authError', permission: 'permissionError', conflict: 'conflictError',
  has_stock: 'hasStockError', duplicate_item: 'duplicateItemError',
  input: 'inputError', size: 'tooLarge',
  pin_required: 'pinRequired', pin_format: 'pinFormat', pin_invalid: 'pinInvalid', pin_locked: 'pinLocked', pin_in_use: 'pinInUse',
  pushUnsupported: 'pushUnsupported', pushPermission: 'pushPermission', pushRegistration: 'pushRegistration',
  pushKeys: 'pushKeys', pushSessionChanged: 'pushSessionChanged',
}
export class RequestError extends Error {
  constructor(public readonly code: string) {
    super(code)
  }
}

export function errorKey(error: unknown, fallback: MessageKey = 'unconfirmed'): MessageKey {
  return error instanceof RequestError && Object.hasOwn(messages, error.code) ? messages[error.code] : fallback
}

export async function invoke<T>(
  action: string, payload: Record<string, unknown> = {}, requestId?: string, signal?: AbortSignal, expectedActorId?: string, pin?: string,
): Promise<ApiResult<T>> {
  const session = (await authClient?.auth.getSession())?.data.session
  const token = session?.access_token
  if (!token || expectedActorId && session.user.id !== expectedActorId) throw new RequestError('auth')
  const response = await fetch(supabaseUrl + '/functions/v1/inventory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: 'Bearer ' + token },
    body: JSON.stringify({ action, payload, requestId, pin }),
    cache: 'no-store',
    signal,
  }).catch((error: unknown) => {
    if (signal?.aborted) throw error
    throw new RequestError('network')
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result || !['committed', 'needs_review'].includes(result.status)) {
    throw new RequestError(result?.code ?? 'unavailable')
  }
  return result as ApiResult<T>
}
