import { useEffect, useMemo, useState } from 'react'
import i18n from '../i18n'
import { userLabel } from '../services/adminUsers'
import { can } from '../services/permissions'
import { listUserDirectory, type DirectoryUser } from '../services/userDirectory'
import { useAuth } from './useAuth'

const NOBODY: DirectoryUser[] = []
/** Held everywhere, any of these lists every account (as `admin_user_directory`). */
const LISTS_EVERYONE = [
  'users.manage', 'pins.write', 'pins.approve', 'projects.update_any', 'projects.delete_any', 'messages.moderate', 'profiles.audit_read',
]

/** The names to show next to ids in the admin panel. Empty while loading, or when it cannot be read. */
export function useUserDirectory(enabled = true) {
  const [result, setResult] = useState<DirectoryUser[] | null>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    listUserDirectory().then(
      (users) => !cancelled && setResult(users),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [enabled])

  const auth = useAuth()
  const everyone = LISTS_EVERYONE.some((p) => can(auth, p))
  const loaded = result !== null
  const users = result ?? NOBODY
  const { labelOf, nameOf, fullNameOf } = useMemo(() => {
    const names = new Map(users.map((u) => [u.id, userLabel(u) || i18n.t('user.unnamed')]))
    const full = new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]))
    return {
      /** First and last name only; empty while loading or without one. */
      fullNameOf: (id: string) => full.get(id) ?? '',
      /** The name of a listed user; undefined for anyone else. */
      labelOf: (id: string) => names.get(id),
      /** Empty until the list is read. Only a list of everyone can tell that an account is gone. */
      nameOf: (id: string | null) => {
        if (!id) return i18n.t('user.unassigned')
        if (!loaded) return ''
        return names.get(id) ?? i18n.t(everyone ? 'user.deleted' : 'user.unavailable')
      },
    }
  }, [users, loaded, everyone])

  return { users, labelOf, nameOf, fullNameOf }
}
