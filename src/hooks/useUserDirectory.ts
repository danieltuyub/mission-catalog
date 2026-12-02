import { useEffect, useMemo, useState } from 'react'
import i18n from '../i18n'
import { userLabel } from '../services/adminUsers'
import { listUserDirectory, type DirectoryUser } from '../services/userDirectory'

const NOBODY: DirectoryUser[] = []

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

  const users = result ?? NOBODY
  const { labelOf, nameOf } = useMemo(() => {
    const names = new Map(users.map((u) => [u.id, userLabel(u) || i18n.t('user.unnamed')]))
    return {
      /** The name of a listed user; undefined for anyone else. */
      labelOf: (id: string) => names.get(id),
      nameOf: (id: string | null) => (id ? (names.get(id) ?? i18n.t('user.deleted')) : i18n.t('user.unassigned')),
    }
  }, [users])

  return { users, labelOf, nameOf }
}
