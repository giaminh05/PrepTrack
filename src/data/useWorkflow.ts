import { useEffect, useRef, useState } from 'react'
import { errorKey, invoke } from './api'
import { useLocale } from '../locale'
import type { MessageKey } from '../messages'

export function useQuery<T>(action: string, scope: string, payload?: Record<string, unknown>) {
  const { t } = useLocale()
  const [state, setState] = useState<{ value?: T; error?: MessageKey }>({})
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void invoke<T>(action, payload ?? {}, undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setState({ value: result.value })
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setState({ error: errorKey(reason) })
    })
    return () => controller.abort()
  }, [action, revision, scope, payload])
  return { value: state.value, loading: state.value === undefined && !state.error,
    error: state.error && t(state.error), reload: () => setRevision(value => value + 1) }
}

export function useMutation(expectedActorId?: string) {
  const { t } = useLocale()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MessageKey | ''>('')
  const running = useRef(false)
  const retry = useRef<{ key: string; id: string } | null>(null)
  async function post<T>(action: string, payload: Record<string, unknown>, requestId?: string, pin?: string) {
    if (running.current) return
    const key = JSON.stringify({ action, payload })
    if (retry.current?.key !== key) retry.current = { key, id: requestId ?? crypto.randomUUID() }
    running.current = true
    setBusy(true)
    setError('')
    try {
      const result = await invoke<T>(action, payload, requestId ?? retry.current.id, undefined, expectedActorId, pin)
      retry.current = null
      return result
    } catch (reason) {
      setError(errorKey(reason))
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { post, busy, error: error && t(error), clearError: () => setError('') }
}
