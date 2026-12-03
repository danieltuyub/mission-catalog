import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AdminPinsMap from '../../components/AdminPinsMap'
import Pagination from '../../components/Pagination'
import { Loaded } from '../../components/profile/ui'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import { languageLabel } from '../../services/languages'
import { isAdmin, canAnywhere } from '../../services/permissions'
import { kindLabel } from '../../services/pinKinds'
import { placeLabel } from '../../services/pinPlace'
import { getProfileDetails, getVerificationStates } from '../../services/profileDetails'
import {
  PROFILE_PIN_PAGE_SIZE,
  countPendingProfilePins,
  countReviewedProfilePins,
  listProfilePinRequestsPage,
  reviewProfilePin,
  type ProfilePinRequest,
} from '../../services/profilePins'
import { showToast } from '../../services/toast'
import { RequestImage } from '../account/RequestsSection'
import { Chips, ConfirmButton, Empty, LoadError, Loading } from './ui'
import { card, dateFormat, primaryButton } from './styles'

const STATUS_CHIP = { approved: 'bg-green-100 text-green-800', rejected: 'bg-red-100 text-red-800' } as const

/** What the pin would publish: the testimony, and whether it is verified. */
async function loadTestimony(userId: string) {
  const [details, states] = await Promise.all([getProfileDetails(userId), getVerificationStates(userId)])
  return { text: details.testimony, verified: states.testimony === 'verified' }
}

/** What a reviewer looks at before deciding. */
function PendingDetail({ request, busy, onReview }: { request: ProfilePinRequest; busy: boolean; onReview: (approve: boolean) => void }) {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const testimony = useLoad(loadTestimony, request.userId)
  const pins = useMemo(
    () => [{ id: request.id, position: [request.lat, request.lng] as [number, number] }],
    [request.id, request.lat, request.lng],
  )
  const own = request.userId === auth.userId
  return (
    <div className="mt-3 space-y-3">
      <AdminPinsMap pins={pins} selectedId={request.id} onSelect={() => {}} visible className="isolate h-48" />
      {request.imagePath && <RequestImage path={request.imagePath} />}
      <Loaded state={testimony}>
        {({ text, verified }) => (
          <div className="space-y-2 text-sm">
            {text && <p className="line-clamp-4 whitespace-pre-line break-words text-stone-600">{text}</p>}
            {!verified && <p className="rounded-md bg-amber-50 p-3 text-amber-900">{t('profilePins.unverified')}</p>}
          </div>
        )}
      </Loaded>
      {canAnywhere(auth, 'profiles.verify') && !own && (
        <a href={`#/admin/validaciones/${request.userId}`} className="inline-block text-sm text-brand-primary underline">
          {t('profilePins.seeProfile')}
        </a>
      )}
      {own && !isAdmin(auth) ? (
        <p className="text-xs text-stone-500">{t('profilePins.own')}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={() => onReview(true)} className={primaryButton}>
            {t('requests.approve')}
          </button>
          <ConfirmButton label={t('requests.reject')} confirmLabel={t('requests.yesReject')} disabled={busy} onConfirm={() => onReview(false)} />
        </div>
      )}
    </div>
  )
}

/** Who asks to show on the map. Approving publishes (or moves) their pin. */
export default function ProfilePinRequestsSection({ onPending }: { onPending?: (pending: number) => void }) {
  const { t } = useTranslation('admin')
  const { userId } = useAuth()
  const { users } = useUserDirectory()
  const [filter, setFilter] = useState<'pending' | 'reviewed'>('pending')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ requests: ProfilePinRequest[]; total: number; pending: number; reviewed: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listProfilePinRequestsPage(filter, page), countPendingProfilePins(), countReviewedProfilePins()]).then(
      ([{ requests, total }, pending, reviewed]) => {
        if (cancelled) return
        // Reviewing the last request of a page leaves it empty: step back.
        if (requests.length === 0 && page > 1) setPage(Math.max(Math.ceil(total / PROFILE_PIN_PAGE_SIZE), 1))
        else {
          setData({ requests, total, pending, reviewed })
          setError(null)
        }
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [filter, page, version, t])

  const waiting = data?.pending
  useEffect(() => {
    if (waiting !== undefined) onPending?.(waiting)
  }, [waiting, onPending])

  async function review(request: ProfilePinRequest, approve: boolean) {
    setBusy(true)
    try {
      await reviewProfilePin(request, approve)
      showToast(approve ? t('profilePins.approvedToast') : t('requests.rejectedToast'))
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('requests.actionFailed'))
    }
    reload()
    setBusy(false)
  }

  if (error && !data) return <LoadError message={error} onRetry={reload} />
  if (!data) return <Loading />

  const { requests, total, pending, reviewed } = data
  /** The full name; the pin's title (their first name) while it is not known. */
  const heading = (r: ProfilePinRequest) => {
    const person = users.find((u) => u.id === r.userId)
    return (person && `${person.firstName} ${person.lastName}`.trim()) || r.title
  }
  const totalPages = Math.max(Math.ceil(total / PROFILE_PIN_PAGE_SIZE), 1)

  return (
    <section aria-label={t('profilePins.label')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Chips
          label={t('requests.state')}
          value={filter}
          onChange={(next) => {
            setFilter(next)
            setPage(1)
          }}
          options={[
            { id: 'pending', label: t('requests.pending'), count: pending },
            { id: 'reviewed', label: t('requests.reviewed'), count: reviewed },
          ]}
        />
        {totalPages > 1 && <Pagination page={Math.min(page, totalPages)} totalPages={totalPages} onChange={setPage} />}
      </div>
      {requests.length === 0 ? (
        <Empty>{filter === 'pending' ? t('requests.nonePending') : t('requests.noneReviewed')}</Empty>
      ) : (
        <ul className="space-y-3">
          {requests.map((r) => (
            // A replaced request is read again from scratch.
            <li key={`${r.id} ${r.createdAt}`} className={card}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-primary">
                  {heading(r)}
                </h3>
                {r.userId === userId && (
                  <span className="shrink-0 rounded-full bg-brand-blush px-3 py-1 text-xs font-medium text-brand-primary">{t('profilePins.yours')}</span>
                )}
                {r.status !== 'pending' && (
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${STATUS_CHIP[r.status]}`}>
                    {t(`requests.${r.status}`)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[13px] text-stone-500">
                {[kindLabel(r.kind), placeLabel(r), r.languages.map(languageLabel).join(', ')].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-2 text-xs text-stone-400">
                {dateFormat.format(new Date(r.createdAt))} · {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
              </p>
              {r.status === 'pending' && <PendingDetail request={r} busy={busy} onReview={(approve) => review(r, approve)} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
