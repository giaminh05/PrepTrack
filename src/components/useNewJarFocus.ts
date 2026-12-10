import { useEffect, useLayoutEffect, useState } from 'react'

export function useNewJarFocus() {
  const [newJar, setNewJar] = useState<{ inputId: string } | null>(null)
  useLayoutEffect(() => {
    if (!newJar) return
    const input = document.getElementById(newJar.inputId)
    input?.focus({ preventScroll: true })
    input?.scrollIntoView({ block: 'center' })
  }, [newJar])
  useEffect(() => {
    if (!newJar) return
    const timeout = window.setTimeout(() => setNewJar(null), 1800)
    return () => window.clearTimeout(timeout)
  }, [newJar])
  return { newJarInput: newJar?.inputId, revealJar: (inputId: string) => setNewJar({ inputId }) }
}
