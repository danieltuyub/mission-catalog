import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useAdminRequestUserId } from '../../hooks/useRoute'
import { hasProfileAccess, isAdmin, canAnywhere } from '../../services/permissions'
import { countPendingRequests } from '../../services/pinRequests'
import { countPendingProfilePins } from '../../services/profilePins'
import { countPendingRoleRequests } from '../../services/roleRequests'
import PinRequestsSection from './PinRequestsSection'
import ProfilePinRequestsSection from './ProfilePinRequestsSection'
import RoleRequestsSection from './RoleRequestsSection'
import UserProfileView from './UserProfileView'

const CONTENT = { pins: PinRequestsSection, profilePins: ProfilePinRequestsSection, roles: RoleRequestsSection }
const COUNT = { pins: countPendingRequests, profilePins: countPendingProfilePins, roles: countPendingRoleRequests }
type Kind = keyof typeof CONTENT

/** `#/admin/solicitudes?tipo=<kind>` opens that kind. */
const linked = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tipo') as Kind | null

/**
 * "Solicitudes": map pins (`pins.approve`), profile pins (`profiles.authorize_pin`) and roles (admins),
 * each for whoever may review it. One underlined tab per kind, with what is waiting in it.
 */
function Requests({ onOpenProfile }: { onOpenProfile: () => void }) {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const allowed: Record<Kind, boolean> = {
    pins: canAnywhere(auth, 'pins.approve'),
    profilePins: canAnywhere(auth, 'profiles.authorize_pin'),
    roles: isAdmin(auth),
  }
  const kinds = (Object.keys(CONTENT) as Kind[]).filter((k) => allowed[k])
  const [chosen, setChosen] = useState(linked)
  const kind = chosen && allowed[chosen] ? chosen : kinds[0]
  const [counts, setCounts] = useState<Partial<Record<Kind, number>>>({})
  const several = kinds.length > 1
  const list = kinds.join()

  useEffect(() => {
    if (!several) return
    let cancelled = false
    for (const id of list.split(',') as Kind[])
      COUNT[id]().then(
        (n) => !cancelled && setCounts((c) => ({ ...c, [id]: n })),
        () => {},
      )
    return () => {
      cancelled = true
    }
  }, [several, list])

  // The open section reports its own count after every review.
  const onPending = useCallback((n: number) => kind && setCounts((c) => ({ ...c, [kind]: n })), [kind])

  if (!kind) return null
  const Content = CONTENT[kind]
  if (!several) return <Content onPending={onPending} onOpenProfile={onOpenProfile} />
  return (
    <div className="space-y-4">
      <div role="group" aria-label={t('requestKinds.label')} className="flex gap-6 overflow-x-auto border-b border-stone-200">
        {kinds.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === kind}
            onClick={() => setChosen(id)}
            className={`-mb-px inline-flex h-11 shrink-0 items-center gap-2 border-b-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage ${
              id === kind
                ? 'border-brand-primary font-medium text-brand-primary'
                : 'border-transparent text-stone-500 hover:border-stone-300 hover:text-brand-primary'
            }`}
          >
            {t(`requestKinds.${id}`)}
            {!!counts[id] && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white">
                {counts[id]}
              </span>
            )}
          </button>
        ))}
      </div>
      <Content onPending={onPending} onOpenProfile={onOpenProfile} />
    </div>
  )
}

/** A requester's profile opens over the requests, which stay mounted: kind, filter, page and scroll survive the visit. */
export default function RequestsPanel() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const requested = useAdminRequestUserId()
  const profileId = requested && hasProfileAccess(auth) ? requested : null
  /** Where the list was when a profile was opened. */
  const left = useRef<number | null>(null)

  useEffect(() => {
    if (profileId || left.current === null) return
    window.scrollTo(0, left.current)
    left.current = null
  }, [profileId])

  return (
    <>
      {profileId && <UserProfileView key={profileId} userId={profileId} back={{ href: '#/admin/solicitudes', label: t('requestKinds.back') }} />}
      <div hidden={!!profileId}>
        <Requests onOpenProfile={() => (left.current = window.scrollY)} />
      </div>
    </>
  )
}
