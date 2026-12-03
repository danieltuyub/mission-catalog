import { useEffect, useState } from 'react'
import { countUnseenDecisions, onApplicationsChange } from '../services/applications'
import { can } from '../services/permissions'
import { useAuth } from './useAuth'

/** Decisions on one's applications not looked at yet; 0 for who cannot apply. Reread on returning to the window. */
export function useUnseenDecisions(): number {
  const auth = useAuth()
  const userId = auth.loading || !can(auth, 'projects.apply') ? null : auth.userId
  const [result, setResult] = useState<{ userId: string; count: number } | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    let latest = 0
    const refresh = () => {
      const request = ++latest
      countUnseenDecisions(userId).then(
        (count) => active && request === latest && setResult({ userId, count }),
        () => {}, // a badge is not worth an error
      )
    }
    refresh()
    const stop = onApplicationsChange(refresh)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      stop()
      window.removeEventListener('focus', refresh)
    }
  }, [userId])

  return result && result.userId === userId ? result.count : 0
}
