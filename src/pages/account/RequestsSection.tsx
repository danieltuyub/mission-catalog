import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import PinFormModal from '../../components/PinFormModal'
import { useAuth } from '../../hooks/useAuth'
import { kindLabel } from '../../services/pinKinds'
import { listMyPins, submitPinEdit } from '../../services/pinEdits'
import { useHiddenPins } from '../../hooks/useHiddenPins'
import { placeLabel } from '../../services/pinPlace'
import { listMyRequests, MAX_PENDING_REQUESTS, requestImageUrl } from '../../services/pinRequests'
import { getPins } from '../../services/pinService'
import { showToast } from '../../services/toast'
import type { OwnPin, Pin, PinRequest, PinRequestStatus } from '../../types'
import { Chips } from '../admin/ui'

const STATUS: Record<PinRequestStatus, { chip: string }> = {
  pending: { chip: 'bg-yellow-100 text-yellow-800' },
  approved: { chip: 'bg-green-100 text-green-800' },
  rejected: { chip: 'bg-red-100 text-red-800' },
}

/** The private image, through a link that expires: no picture when it cannot be loaded. */
export function RequestImage({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    requestImageUrl(path).then(
      (signed) => !cancelled && setUrl(signed),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [path])
  return (
    <div aria-hidden="true" className="size-20 shrink-0 overflow-hidden rounded-xl bg-stone-200">
      {url && <img src={url} alt="" loading="lazy" className="size-full object-cover" />}
    </div>
  )
}

function RequestItem({ request }: { request: PinRequest }) {
  const { t, i18n } = useTranslation('account')
  const status = STATUS[request.status]
  return (
    <li className="flex gap-4 rounded-2xl bg-white p-4 shadow ring-1 ring-black/5">
      {request.image_path && <RequestImage path={request.image_path} />}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 title={request.title} className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-primary">
            {request.title}
          </h3>
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${status.chip}`}>{t(`requests.${request.status}`)}</span>
        </div>
        {request.description && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{request.description}</p>}
        <p className="mt-2 text-xs text-stone-400">
          {request.pin_id && `${t('requests.editOf')} · `}
          {t('requests.sentOn', { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(request.created_at)) })}
          {!request.pin_id && ` · ${request.lat.toFixed(4)}, ${request.lng.toFixed(4)}`}
        </p>
      </div>
    </li>
  )
}

const card = 'rounded-2xl bg-white p-4 shadow ring-1 ring-black/5'

/** A pin of the user: it can be changed through a proposal that an admin reviews. */
function OwnPinItem({ pin, hidden, onEdit }: { pin: OwnPin; hidden: boolean; onEdit: () => void }) {
  const { t } = useTranslation('account')
  return (
    <li className={`${card} flex flex-wrap items-center gap-3`}>
      <div className="min-w-0 flex-1">
        <h3 title={pin.title} className="truncate text-sm font-semibold text-brand-primary">
          {pin.title}
        </h3>
        <p className="text-sm text-stone-500">{[kindLabel(pin.kind), placeLabel(pin) || t('myPins.noPlace')].filter(Boolean).join(' · ')}</p>
        {hidden && <p className="mr-2 mt-1 inline-block rounded-full bg-stone-200 px-3 py-0.5 text-xs font-medium text-stone-700">{t('myPins.hiddenByAdmin')}</p>}
        {pin.pending && (
          <p className="mt-1 inline-block rounded-full bg-yellow-100 px-3 py-0.5 text-xs font-medium text-yellow-800">{t('myPins.pending')}</p>
        )}
      </div>
      <button
        type="button"
        aria-label={t('myPins.editAria', { title: pin.title })}
        onClick={onEdit}
        className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm text-brand-primary ring-1 ring-black/10 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage"
      >
        {t('myPins.edit')}
      </button>
    </li>
  )
}

type Filter = 'approved' | 'pending' | 'rejected'

interface Loaded {
  userId: string
  requests: PinRequest[]
  pins: OwnPin[]
  error: string | null
}

/**
 * "Pines": the user's pins, in one place. Approved ones (the live pins, which can be changed), those waiting for
 * review (new pins and changes to a pin) and, when there are, the rejected ones.
 */
export default function RequestsSection() {
  const { t } = useTranslation('account')
  const { userId } = useAuth()
  const [result, setResult] = useState<Loaded | null>(null)
  const [version, setVersion] = useState(0)
  /** Until chosen, the approved ones when there are any, and else what waits. */
  const [chosen, setChosen] = useState<Filter | null>(null)
  const [editing, setEditing] = useState<OwnPin | null>(null)
  const [known, setKnown] = useState<Pin[]>([])
  const hiddenPins = useHiddenPins()

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    // The pins come from a newer function: without them the requests still show.
    Promise.all([listMyRequests(userId), listMyPins().catch((): OwnPin[] => [])]).then(
      ([requests, pins]) => !cancelled && setResult({ userId, requests, pins, error: null }),
      (e: unknown) => !cancelled && setResult({ userId, requests: [], pins: [], error: e instanceof Error ? e.message : t('requests.error') }),
    )
    return () => {
      cancelled = true
    }
  }, [userId, t, version])

  // The places already in use are suggested (and their spelling kept).
  useEffect(() => {
    getPins().then(setKnown, () => {})
  }, [])

  const current = result?.userId === userId ? result : null
  if (!current) return <p className="py-10 text-center text-stone-500">{t('loading')}</p>
  if (current.error)
    return (
      <p role="alert" className="rounded-2xl bg-white p-6 text-sm text-red-700 shadow ring-1 ring-black/5">
        {current.error}
      </p>
    )

  const { requests, pins } = current
  const pending = requests.filter((r) => r.status === 'pending')
  const rejected = requests.filter((r) => r.status === 'rejected')
  // Changes to a pin use no slot: the limit counts new pins only.
  const slots = pending.filter((r) => !r.pin_id).length
  const filter: Filter = chosen ?? (pins.length > 0 || pending.length === 0 ? 'approved' : 'pending')

  if (pins.length === 0 && requests.length === 0)
    return (
      <div className="rounded-2xl bg-white p-6 text-stone-600 shadow ring-1 ring-black/5">
        <p>{t('requests.none')}</p>
        <p className="mt-1 text-sm text-stone-500">{t('requests.noneHint')}</p>
        <a
          href="#/mapa"
          className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-4 text-sm text-brand-primary ring-1 ring-black/5 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage"
        >
          {t('requests.goMap')}
        </a>
      </div>
    )

  const options: { id: Filter; label: string; count: number }[] = [
    { id: 'approved', label: t('requests.filter.approved'), count: pins.length },
    { id: 'pending', label: t('requests.filter.pending'), count: pending.length },
  ]
  if (rejected.length > 0) options.push({ id: 'rejected', label: t('requests.filter.rejected'), count: rejected.length })

  return (
    <section aria-label={t('requests.label')} className="space-y-4">
      <Chips label={t('requests.filter.label')} value={filter} onChange={setChosen} options={options} />
      {filter === 'approved' &&
        (pins.length === 0 ? (
          <p className={`${card} text-sm text-stone-500`}>{t('requests.noneApproved')}</p>
        ) : (
          <>
            <p className="text-sm text-stone-500">{t('myPins.hint')}</p>
            <ul className="space-y-3">
              {pins.map((pin) => (
                <OwnPinItem key={pin.id} pin={pin} hidden={hiddenPins.has(pin.id)} onEdit={() => setEditing(pin)} />
              ))}
            </ul>
          </>
        ))}
      {filter === 'pending' &&
        (pending.length === 0 ? (
          <p className={`${card} text-sm text-stone-500`}>{t('requests.nonePending')}</p>
        ) : (
          <>
            <p className="text-sm text-stone-500">{t('requests.slots', { used: slots, max: MAX_PENDING_REQUESTS })}</p>
            <ul className="space-y-3">
              {pending.map((request) => (
                <RequestItem key={request.id} request={request} />
              ))}
            </ul>
          </>
        ))}
      {filter === 'rejected' && (
        <ul className="space-y-3">
          {rejected.map((request) => (
            <RequestItem key={request.id} request={request} />
          ))}
        </ul>
      )}
      {editing && userId && (
        <PinFormModal
          lat={editing.lat}
          lng={editing.lng}
          exactPosition={[editing.lat, editing.lng]}
          pin={editing}
          request
          known={known}
          onCancel={() => setEditing(null)}
          onSubmit={async ({ title, description, country, region, city, kind, languages, image, removeImage }) => {
            await submitPinEdit(userId, editing, { title, description, country, region, city, kind, languages }, image, removeImage)
            setEditing(null)
            setChosen('pending')
            showToast(t('myPins.sent'))
            setVersion((v) => v + 1)
          }}
        />
      )}
    </section>
  )
}
