import { authClient, publishableKey, supabaseUrl } from '../auth/session'
import type { ApiResult } from '../../supabase/functions/_shared/contracts'

const messages: Record<string, string> = {
  auth: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.',
  permission: 'Tài khoản chưa có quyền thực hiện thao tác này.',
  conflict: 'Dữ liệu đã thay đổi. Hãy tải lại và kiểm tra phiếu.',
  input: 'Hãy kiểm tra chi nhánh, số lượng, đơn vị và thông tin đã nhập.',
  size: 'Phiếu quá dài. Hãy chia thành nhiều phiếu.',
}
export class RequestError extends Error {
  constructor(public readonly code: string) {
    super(messages[code] ?? 'Chưa xác nhận đã lưu. Hãy kiểm tra mạng và thử lại.')
  }
}

export async function invoke<T>(
  action: string, payload: Record<string, unknown> = {}, requestId?: string, signal?: AbortSignal, expectedActorId?: string,
): Promise<ApiResult<T>> {
  const session = (await authClient?.auth.getSession())?.data.session
  const token = session?.access_token
  if (!token || expectedActorId && session.user.id !== expectedActorId) throw new RequestError('auth')
  const response = await fetch(supabaseUrl + '/functions/v1/inventory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: publishableKey, Authorization: 'Bearer ' + token },
    body: JSON.stringify({ action, payload, requestId }),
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
