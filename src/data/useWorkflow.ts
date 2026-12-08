import { useEffect, useRef, useState } from 'react'
import { invoke } from './api'

export function useQuery<T>(action: string, scope: string) {
  const [state, setState] = useState<{ value?: T; error?: string }>({})
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    void invoke<T>(action, {}, undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setState({ value: result.value })
    }).catch((reason: Error) => {
      if (!controller.signal.aborted) setState({ error: reason.message })
    })
    return () => controller.abort()
  }, [action, revision, scope])
  return { ...state, reload: () => setRevision(value => value + 1) }
}

export function useMutation() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const running = useRef(false)
  const retry = useRef<{ key: string; id: string } | null>(null)
  async function post<T>(action: string, payload: Record<string, unknown>, requestId?: string) {
    if (running.current) return
    const key = JSON.stringify({ action, payload })
    if (retry.current?.key !== key) retry.current = { key, id: requestId ?? crypto.randomUUID() }
    running.current = true
    setBusy(true)
    setError('')
    try {
      const result = await invoke<T>(action, payload, requestId ?? retry.current.id)
      retry.current = null
      return result
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa xác nhận đã lưu.')
    } finally {
      running.current = false
      setBusy(false)
    }
  }
  return { post, busy, error }
}
