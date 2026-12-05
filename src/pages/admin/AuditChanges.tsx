import { useTranslation } from 'react-i18next'
import type { AuditEntry } from '../../services/auditLog'
import { PIN_STATUSES } from '../../services/pinStatus'
import type { PinStatus } from '../../types'

const FIELDS = [
  'name', 'responsible', 'description', 'details', 'started_at', 'country', 'region', 'city', 'phone', 'mail', 'status', 'title', 'kind',
  'languages', 'image_path', 'exact_lat', 'exact_lng', 'first_name', 'last_name', 'language', 'role', 'banned_until', 'contact',
  'requested_by', 'added', 'removed', 'year', 'place', 'email', 'roles', 'household', 'testimony', 'home_country', 'home_description',
  'show_on_map', 'subject', 'permission', 'name_es', 'name_en', 'system', 'requestable', 'position', 'active', 'category',
  'message', 'reason', 'profile_user_id', 'requires_zone', 'countries', 'zones', 'skills', 'accepts_applications', 'note',
] as const
type Field = (typeof FIELDS)[number]
const isField = (key: string): key is Field => (FIELDS as readonly string[]).includes(key)

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

interface ChangesProps {
  entry: AuditEntry
  names: (id: string) => string
  /** A role's name in the current language; its id once deleted. */
  roleName: (id: string) => string
}

export default function AuditChanges({ entry, names, roleName }: ChangesProps) {
  const { t, i18n } = useTranslation('admin')
  const { t: tm } = useTranslation('map')
  const ofPin = entry.entityType === 'pin' || entry.entityType === 'profile_pin'
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const keys = [...new Set([...Object.keys(entry.before ?? {}), ...Object.keys(entry.after ?? {})])]
  if (keys.length === 0) return <p className="text-stone-500">{t('audit.noDetails')}</p>

  const show = (key: string, value: unknown): string => {
    if (value === null || value === undefined || value === '') return t('audit.empty')
    if (ofPin && key === 'status' && PIN_STATUSES.includes(value as PinStatus)) return tm(`status.${value as PinStatus}`)
    if ((key === 'exact_lat' || key === 'exact_lng') && value === 'hidden') return t('audit.hiddenValue')
    if (key === 'role' && typeof value === 'string') return roleName(value)
    if ((key === 'requested_by' || key === 'profile_user_id') && typeof value === 'string') return names(value)
    if (key === 'roles' && Array.isArray(value) && value.length) return value.map((r) => roleName(String(r))).join(', ')
    if (Array.isArray(value)) return value.length ? value.join(', ') : t('audit.empty')
    if (typeof value === 'string' && ISO.test(value)) return when.format(new Date(value))
    return typeof value === 'object' ? JSON.stringify(value) : String(value)
  }

  return (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)]">
      <div aria-hidden="true" className="hidden text-xs font-medium uppercase tracking-wide text-stone-400 sm:contents">
        <span />
        <span>{t('audit.before')}</span>
        <span>{t('audit.after')}</span>
      </div>
      <dl className="contents">
      {keys.map((key) => (
        <div key={key} className="contents">
          <dt className="font-medium text-stone-700">{isField(key) ? t(`audit.fields.${key}`) : key}</dt>
          <dd className="min-w-0 break-words text-stone-500">
            <span className="text-xs text-stone-400 sm:hidden">{t('audit.before')}: </span>
            {show(key, entry.before?.[key])}
          </dd>
          <dd className="min-w-0 break-words text-stone-800">
            <span className="text-xs text-stone-400 sm:hidden">{t('audit.after')}: </span>
            {show(key, entry.after?.[key])}
          </dd>
        </div>
      ))}
      </dl>
    </div>
  )
}
