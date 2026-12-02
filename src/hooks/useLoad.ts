import { useCallback, useEffect, useState } from 'react'
import { tError } from '../i18n'

export interface Loadable<T> {
  /** Undefined while loading, and after a failure. */
  data: T | undefined
  error: string | null
  reload: () => void
}

/**
 * Reads something about a user. `load` must be a stable function (module level). A new `version`
 * reads it again, keeping what is shown meanwhile.
 */
export function useLoad<T>(load: (userId: string) => Promise<T>, userId: string, version = 0): Loadable<T> {
  const [result, setResult] = useState<{ userId: string; data?: T; error: string | null } | null>(null)
  const [retries, setRetries] = useState(0)
  const reload = useCallback(() => setRetries((n) => n + 1), [])

  useEffect(() => {
    let cancelled = false
    load(userId).then(
      (data) => !cancelled && setResult({ userId, data, error: null }),
      (e: unknown) => !cancelled && setResult({ userId, error: e instanceof Error ? e.message : tError('generic') }),
    )
    return () => {
      cancelled = true
    }
  }, [load, userId, version, retries])

  const current = result?.userId === userId ? result : null
  return { data: current?.data, error: current?.error ?? null, reload }
}
