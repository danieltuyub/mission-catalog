import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { AUDIT_ACTIONS, listAuditLog, type AuditEntry } from '../../services/auditLog'
import { can, isAdmin } from '../../services/permissions'
import Icon, { type IconName } from './Icon'
import { Empty, LoadError, Loading } from './ui'
import { card, ghostButton } from './styles'

const RECENT = 5

function CountCard({ href, icon, label, count }: { href: string; icon: IconName; label: string; count: number | null }) {
  return (
    <li>
      <a href={href} className={`${card} flex h-full flex-col gap-2 hover:bg-brand-blush/40 focus-visible:outline-2 focus-visible:outline-brand-sage`}>
        <span className="flex items-center gap-2 text-sm text-stone-600">
          <Icon name={icon} />
          {label}
        </span>
        <span className="text-3xl font-semibold text-brand-primary">{count ?? '—'}</span>
      </a>
    </li>
  )
}

function RecentActivity() {
  const { t, i18n } = useTranslation('admin')
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    listAuditLog({ page: 1, pageSize: RECENT }).then(
      (r) => {
        if (cancelled) return
        setEntries(r.entries)
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [version, t])

  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-brand-primary">{t('home.activity')}</h2>
        <a href="#/admin/auditoria" className={ghostButton}>
          {t('home.seeAll')}
        </a>
      </div>
      {error ? (
        <LoadError message={error} onRetry={() => setVersion((v) => v + 1)} />
      ) : !entries ? (
        <Loading />
      ) : entries.length === 0 ? (
        <Empty>{t('audit.noneAtAll')}</Empty>
      ) : (
        <ul className="divide-y divide-stone-100 rounded-2xl bg-white shadow ring-1 ring-black/5">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3 px-4 py-3 text-sm">
              <span className="min-w-0 break-words text-brand-primary">
                {(AUDIT_ACTIONS as readonly string[]).includes(e.action)
                  ? t(`audit.actions.${e.action as (typeof AUDIT_ACTIONS)[number]}`)
                  : t('audit.unknownAction')}
                {e.entityLabel && <span className="text-stone-600">: {e.entityLabel}</span>}
              </span>
              <time dateTime={e.createdAt} className="text-xs text-stone-500">
                {when.format(new Date(e.createdAt))}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Inicio": what is waiting and what happened lately, each block by its permission. */
export default function HomeSection({
  pending,
  unverified,
  unreadContacts,
}: {
  pending: number | null
  unverified: number | null
  unreadContacts: number
}) {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const reviews = can(auth, 'pins.approve') || can(auth, 'profiles.authorize_pin') || isAdmin(auth)
  const verifies = can(auth, 'profiles.verify')
  const inbox = can(auth, 'messages.moderate')
  const history = can(auth, 'users.manage') || can(auth, 'profiles.audit_read')

  return (
    <section aria-label={t('tabs.inicio')} className="flex flex-col gap-6">
      {(reviews || verifies || inbox) && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {reviews && <CountCard href="#/admin/solicitudes" icon="solicitudes" label={t('home.pending')} count={pending} />}
          {verifies && <CountCard href="#/admin/validaciones" icon="validaciones" label={t('home.validations')} count={unverified} />}
          {inbox && <CountCard href="#/admin/contacto" icon="contacto" label={t('home.contacts')} count={unreadContacts} />}
        </ul>
      )}
      {history && <RecentActivity />}
      {!reviews && !verifies && !inbox && !history && <Empty>{t('home.none')}</Empty>}
    </section>
  )
}
