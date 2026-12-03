import { useEffect, useState } from 'react'
import { countPendingApplications } from '../services/applications'
import { canAnywhere, isAdmin } from '../services/permissions'
import { countPendingRequests } from '../services/pinRequests'
import { countPendingProfilePins } from '../services/profilePins'
import { countPendingRoleRequests } from '../services/roleRequests'
import { useAuth } from './useAuth'

/**
 * What waits for the viewer's review in the panel: pin, profile pin and role requests, and applications; 0 for who
 * reviews none. Not live: reread on a new `version` and on returning to the window. Verifications stay out (counting
 * them reads every sheet).
 */
export function useAdminPending(version: number): number {
  const auth = useAuth()
  const userId = auth.loading ? null : auth.userId
  const pins = canAnywhere(auth, 'pins.approve')
  const profilePins = canAnywhere(auth, 'profiles.authorize_pin')
  const roles = isAdmin(auth)
  const applications = canAnywhere(auth, 'projects.update_any')
  const reviews = pins || profilePins || roles || applications
  const [result, setResult] = useState<{ userId: string; count: number } | null>(null)

  useEffect(() => {
    if (!userId || !reviews) return
    let active = true
    let latest = 0
    const refresh = () => {
      const request = ++latest
      Promise.all([
        pins ? countPendingRequests() : 0,
        profilePins ? countPendingProfilePins() : 0,
        roles ? countPendingRoleRequests() : 0,
        applications ? countPendingApplications() : 0,
      ]).then(
        (counts) => active && request === latest && setResult({ userId, count: counts.reduce((sum, n) => sum + n, 0) }),
        () => {}, // a badge is not worth an error
      )
    }
    refresh()
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, reviews, pins, profilePins, roles, applications, version])

  return reviews && result && result.userId === userId ? result.count : 0
}
