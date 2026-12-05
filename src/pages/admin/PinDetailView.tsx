import type { LatLngTuple } from 'leaflet'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import PinStatusChip from '../../components/PinStatusChip'
import { useRoles } from '../../hooks/useRoles'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import { AUDIT_ACTIONS, type AuditAction, type AuditEntry } from '../../services/auditLog'
import { languageLabel } from '../../services/languages'
import { listPinHistory } from '../../services/pinHistory'
import { kindLabel } from '../../services/pinKinds'
import { placeLabel } from '../../services/pinPlace'
import { pinImageUrl } from '../../services/pinService'
import { statusOf } from '../../services/pinStatus'
import type { HiddenPin } from '../../services/pinVisibility'
import type { Pin } from '../../types'
import AuditChanges from './AuditChanges'
import { card, ghostButton } from './styles'
import { Chips, Empty, LoadError, Loading } from './ui'

const isAction = (action: string): action is AuditAction => (AUDIT_ACTIONS as readonly string[]).includes(action)

function History({ pinId }: { pinId: string }) {
  const { t, i18n } = useTranslation('admin')
  const { labelOf } = useUserDirectory()
  const { nameOfRole } = useRoles()
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    listPinHistory(pinId).then(
      (list) => {
        if (cancelled) return
        setEntries(list)
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [pinId, version, t])

  if (error && !entries) return <LoadError message={error} onRetry={() => setVersion((v) => v + 1)} />
  if (!entries) return <Loading />
  if (entries.length === 0) return <Empty>{t('pins.detail.noHistory')}</Empty>

  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const names = (id: string) => labelOf(id) ?? t('audit.system')
  return (
    <ol aria-label={t('pins.detail.history')} className="space-y-3">
      {entries.map((e) => (
        <li key={e.id} className={card}>
          <h3 className="text-sm font-semibold text-brand-primary">{isAction(e.action) ? t(`audit.actions.${e.action}`) : t('audit.unknownAction')}</h3>
          <p className="mt-0.5 text-xs text-stone-500">
            {t('audit.by', { who: (e.actorId && labelOf(e.actorId)) || e.actorEmail || t('audit.system') })} ·{' '}
            <time dateTime={e.createdAt}>{when.format(new Date(e.createdAt))}</time>
          </p>
          {(e.before || e.after) && (
            <div className="mt-3 text-sm">
              <AuditChanges entry={e} names={names} roleName={nameOfRole} />
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

interface Props {
  pin: Pin
  title: string
  contact: string
  /** Set when an administrator hid it. */
  hidden?: HiddenPin
  /** A profile pin its person keeps off the map. */
  hiddenByPerson: boolean
  /** The real place, for who may know it. */
  exact?: LatLngTuple
  profileHref?: string
  onOpenProfile: () => void
}

type Tab = 'data' | 'history'

const point = ([lat, lng]: LatLngTuple) => `${lat.toFixed(5)}, ${lng.toFixed(5)}`

/** "Admin → Pines → Ver detalle": what the pin holds now and everything that happened to it. */
export default function PinDetailView({ pin, title, contact, hidden, hiddenByPerson, exact, profileHref, onOpenProfile }: Props) {
  const { t, i18n } = useTranslation('admin')
  const [tab, setTab] = useState<Tab>('data')
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' })
  const rows: [string, ReactNode][] = [
    [t('pins.detail.description'), pin.description || t('audit.empty')],
    [t('pins.detail.type'), kindLabel(pin.kind) || t('audit.empty')],
    [t('pins.detail.place'), placeLabel(pin) || t('pins.noCountry')],
    [t('pins.languages'), pin.languages.map(languageLabel).join(', ') || t('audit.empty')],
    [t('pins.detail.contact'), contact],
    [
      t('pins.visibility'),
      hidden
        ? `${t('pins.hiddenByAdmin')}. ${t('pins.reason', { text: hidden.reason })}`
        : t(hiddenByPerson ? 'pins.hidden' : 'pins.detail.public'),
    ],
    [t('pins.detail.published'), point([pin.lat, pin.lng])],
    ...(exact ? [[t('pins.detail.exact'), point(exact)] as [string, ReactNode]] : []),
    ...(!Number.isNaN(Date.parse(pin.created_at)) ? [[t('pins.detail.created'), date.format(new Date(pin.created_at))] as [string, ReactNode]] : []),
  ]

  return (
    <article aria-label={title} className="max-w-3xl space-y-4">
      <a href="#/admin/pines" className={ghostButton}>
        {t('pins.back')}
      </a>
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-brand-primary">{title}</h2>
        <PinStatusChip status={statusOf(pin)} />
        {profileHref && (
          <a href={profileHref} onClick={onOpenProfile} className="text-sm text-brand-primary underline underline-offset-2">
            {t('pins.seeProfile')}
          </a>
        )}
      </header>
      <Chips label={t('pins.detail.tabs')} value={tab} onChange={setTab} options={(['data', 'history'] as const).map((id) => ({ id, label: t(`pins.detail.${id}`) }))} />
      {tab === 'history' ? (
        <History pinId={pin.id} />
      ) : (
        <div className={`${card} space-y-4`}>
          {pin.image_path && <img src={pinImageUrl(pin.image_path)} alt="" className="max-h-64 rounded-xl object-cover" />}
          <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)]">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="font-medium text-stone-700">{label}</dt>
                <dd className="min-w-0 whitespace-pre-line break-words text-stone-800">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </article>
  )
}
