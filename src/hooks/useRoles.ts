import { useCallback, useEffect, useState } from 'react'
import { tError } from '../i18n'
import { listRoles, roleName, type Role } from '../services/roles'

const NONE: Role[] = []

/** Every role, and the name of one by its id (the id itself while unknown). */
export function useRoles() {
  const [result, setResult] = useState<{ roles: Role[] | null; error: string | null } | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    listRoles().then(
      (roles) => !cancelled && setResult({ roles, error: null }),
      (e: unknown) => !cancelled && setResult({ roles: null, error: e instanceof Error ? e.message : tError('generic') }),
    )
    return () => {
      cancelled = true
    }
  }, [version])

  const roles = result?.roles ?? NONE
  const nameOfRole = (id: string) => {
    const role = roles.find((r) => r.id === id)
    return role ? roleName(role) : id
  }

  return { roles, loading: result === null, error: result?.error ?? null, reload, nameOfRole }
}
