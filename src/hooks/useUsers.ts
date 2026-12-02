import { tError } from '../i18n'
import { useCallback, useEffect, useState } from 'react'
import { listUsers, type AdminUser } from '../services/adminUsers'

/** Every user with their account data (`users.manage`). For names alone, `useUserDirectory`. */
export function useUsers() {
  const [result, setResult] = useState<{ users: AdminUser[] | null; error: string | null } | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    listUsers().then(
      (users) => !cancelled && setResult({ users, error: null }),
      (e: unknown) => !cancelled && setResult({ users: null, error: e instanceof Error ? e.message : tError('generic') }),
    )
    return () => {
      cancelled = true
    }
  }, [version])

  return { users: result?.users ?? [], loading: result === null, error: result?.error ?? null, reload }
}
