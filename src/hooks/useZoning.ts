import { useCallback, useEffect, useState } from 'react'
import { isZonable, listPermissions, listRolePermissions, type Role } from '../services/roles'
import { listUserZones, listZones, type RoleZones, type Zone } from '../services/zones'

export interface Zoning {
  zones: Zone[]
  byUser: Map<string, RoleZones>
  /** Whether a role may be limited to zones. */
  zonable: (role: Role) => boolean
}

/** What the role pickers need to offer zones (admins only). Null until read, or when it cannot be. */
export function useZoning(enabled: boolean) {
  const [zoning, setZoning] = useState<Zoning | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    Promise.all([listZones(), listUserZones(), listPermissions(), listRolePermissions()]).then(
      ([zones, byUser, permissions, held]) =>
        !cancelled && setZoning({ zones, byUser, zonable: (r) => isZonable(r.id, held.get(r.id) ?? [], permissions) }),
      () => !cancelled && setZoning(null), // roles are still assignable, without zones
    )
    return () => {
      cancelled = true
    }
  }, [enabled, version])

  return { zoning: enabled ? zoning : null, reload }
}
