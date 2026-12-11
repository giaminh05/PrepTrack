import { useEffect, useRef, useState } from 'react'
import { errorKey, invoke, RequestError } from '../../data/api'
import { readDevice, updateDevice } from '../../data/deviceStore'
import { useLocale } from '../../locale'
import type { MessageKey } from '../../messages'

export type JarChange = {
  requestId: string
  action: 'report_jar' | 'resolve_jar'
  jarRef: string
  payload: Record<string, unknown>
}

export function useJarChange(actorId: string, storeId: string, confirmed: () => void) {
  const { t } = useLocale()
  const key = 'jar-action:' + actorId + ':' + storeId
  const [pending, setPending] = useState<JarChange | null>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MessageKey | ''>('')
  const running = useRef(false)

  useEffect(() => {
    let mounted = true
    void readDevice<JarChange>(key).then(saved => {
      if (mounted) setPending(saved ?? null)
    }).catch(() => {
      if (mounted) setError('deviceReadFailed')
    })
    return () => { mounted = false }
  }, [key])

  async function clear(change: JarChange) {
    const remaining = await updateDevice<JarChange>(key, saved =>
      saved?.requestId === change.requestId ? undefined : saved)
    setPending(remaining ?? null)
  }

  async function submit(candidate: JarChange, pin?: string) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    try {
      // Reserve one persisted identity before sending, including across tabs on this phone.
      const stored = await updateDevice<JarChange>(key, saved => saved ?? candidate)
      if (!stored) throw new Error('Pending operation was not saved')
      setPending(stored)
      if (stored.requestId !== candidate.requestId) return
      try {
        await invoke(stored.action, stored.payload, stored.requestId, undefined, actorId, pin)
      } catch (reason) {
        if (reason instanceof RequestError && ['input', 'conflict', 'size'].includes(reason.code)) await clear(stored)
        throw reason
      }
      await clear(stored)
      confirmed()
      return true
    } catch (reason) {
      setError(errorKey(reason, reason instanceof RequestError ? 'unconfirmed' : 'deviceSaveFailed'))
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return { pending, busy, error: error && t(error), submit, clearError: () => setError('') }
}
