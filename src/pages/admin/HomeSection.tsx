import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useRoles } from '../../hooks/useRoles'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import { listOldestPending, type PendingItem, type PendingKind } from '../../services/attention'
import { AUDIT_ACTIONS, listAuditLog, type AuditEntry } from '../../services/auditLog'
import { can, isAdmin, profileHref, canAnywhere } from '../../services/permissions'
import { listProfilePins, type ProfilePin } from '../../services/profilePins'
import { ADMIN_NEW_PROJECT_URL } from '../../services/editOrigin'
import Icon, { type IconName } from './Icon'
import { Empty, LoadError, Loading } from './ui'
import { card, ghostButton } from './styles'

const RECENT = 10
const HIDDEN_SHOWN = 5

const heading = 'text-sm font-semibold text-brand-primary'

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

/** `today` or `yesterday` for a local day that is one of them. */
function relativeDay(day: Date): 'today' | 'yesterday' | null {
  const reference = new Date()
  if (day.toDateString() === reference.toDateString()) return 'today'
  reference.setDate(reference.getDate() - 1)
  return day.toDateString() === reference.toDateString() ? 'yesterday' : null
}

/** Consecutive entries of one local day, newest first, under its name. */
function byDay(entries: AuditEntry[], name: (date: Date) => string) {
  const days: { name: string; entries: AuditEntry[] }[] = []
  for (const entry of entries) {
    const day = name(new Date(entry.createdAt))
    const last = days.at(-1)
    if (last && last.name === day) last.entries.push(entry)
    else days.push({ name: day, entries: [entry] })
  }
  return days
}

function RecentActivity() {
  const { t, i18n } = useTranslation('admin')
  const { labelOf } = useUserDirectory()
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

  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' })
  const dayName = (day: Date) => {
    const relative = relativeDay(day)
    return relative ? t(`home.${relative}`) : date.format(day)
  }
  const who = (e: AuditEntry) => (e.actorId && labelOf(e.actorId)) || e.actorEmail || t('audit.system')

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className={heading}>{t('home.activity')}</h2>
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
        <div className="overflow-hidden rounded-2xl bg-white shadow ring-1 ring-black/5">
          {byDay(entries, dayName).map((day) => (
            <section key={day.name} aria-label={day.name}>
              <h3 className="bg-stone-100/70 px-4 py-1.5 text-xs font-medium text-stone-500">{day.name}</h3>
              <ul className="divide-y divide-stone-100">
                {day.entries.map((e) => (
                  <li key={e.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="break-words text-[13px] font-medium text-brand-primary">
                        {(AUDIT_ACTIONS as readonly string[]).includes(e.action)
                          ? t(`audit.actions.${e.action as (typeof AUDIT_ACTIONS)[number]}`)
                          : t('audit.unknownAction')}
                        {e.entityLabel && <span className="font-normal text-stone-600">: {e.entityLabel}</span>}
                      </p>
                      <p className="text-xs text-stone-500">{t('audit.by', { who: who(e) })}</p>
                    </div>
                    <time dateTime={e.createdAt} className="shrink-0 text-xs tabular-nums text-stone-500">
                      {time.format(new Date(e.createdAt))}
                    </time>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

const row = 'flex items-baseline justify-between gap-3 px-4 py-2.5 text-[13px]'
const rowLink = `${row} hover:bg-brand-blush/40 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage`

/** What waits longest, and the profile pins nobody sees. `kinds`: what the viewer reviews. */
function Attention({ kinds, seesPins }: { kinds: PendingKind[]; seesPins: boolean }) {
  const { t, i18n } = useTranslation('admin')
  const auth = useAuth()
  const { nameOf } = useUserDirectory()
  const { nameOfRole } = useRoles()
  const [data, setData] = useState<{ pending: PendingItem[]; hidden: ProfilePin[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const list = kinds.join()

  useEffect(() => {
    let cancelled = false
    Promise.all([
      listOldestPending(list ? (list.split(',') as PendingKind[]) : []),
      seesPins ? listProfilePins() : [],
    ]).then(
      ([pending, pins]) => {
        if (cancelled) return
        setData({ pending, hidden: pins.filter((p) => !p.visible) })
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [list, seesPins, version, t])

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
  const title = (item: PendingItem) =>
    item.kind === 'roles'
      ? t('roleRequests.asks', { name: nameOf(item.userId ?? null), role: nameOfRole(item.role ?? '') })
      : item.title

  return (
    <div className="flex flex-col gap-3">
      <h2 className={`${heading} flex h-9 items-center`}>{t('home.attention')}</h2>
      {error ? (
        <LoadError message={error} onRetry={() => setVersion((v) => v + 1)} />
      ) : !data ? (
        <Loading />
      ) : data.pending.length === 0 && data.hidden.length === 0 ? (
        <Empty>{t('home.attentionNone')}</Empty>
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow ring-1 ring-black/5">
          {data.pending.length > 0 && (
            <section aria-label={t('home.oldest')}>
              <h3 className="bg-stone-100/70 px-4 py-1.5 text-xs font-medium text-stone-500">{t('home.oldest')}</h3>
              <ul className="divide-y divide-stone-100">
                {data.pending.map((item) => (
                  <li key={item.id}>
                    <a href={item.kind === 'applications' ? `#/admin/postulaciones/${item.id}` : `#/admin/solicitudes?tipo=${item.kind}`} className={rowLink}>
                      <span className="min-w-0">
                        <span className="block break-words font-medium text-brand-primary">{title(item)}</span>
                        <span className="block text-xs text-stone-500">{t(`requestKinds.${item.kind}`)}</span>
                      </span>
                      <time dateTime={item.createdAt} className="shrink-0 text-xs text-stone-500">
                        {date.format(new Date(item.createdAt))}
                      </time>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {data.hidden.length > 0 && (
            <section aria-label={t('home.hidden')}>
              <h3 className="bg-stone-100/70 px-4 py-1.5 text-xs font-medium text-stone-500">{t('home.hidden')}</h3>
              <ul className="divide-y divide-stone-100">
                {data.hidden.slice(0, HIDDEN_SHOWN).map(({ userId, pin }) => {
                  const href = profileHref(auth, userId)
                  const name = <span className="min-w-0 break-words font-medium text-brand-primary">{pin.title}</span>
                  return (
                    <li key={pin.id}>
                      {href ? (
                        <a href={href} className={rowLink}>
                          {name}
                        </a>
                      ) : (
                        <p className={row}>{name}</p>
                      )}
                    </li>
                  )
                })}
              </ul>
              {data.hidden.length > HIDDEN_SHOWN && (
                <p className="px-4 py-2 text-xs text-stone-500">{t('home.more', { count: data.hidden.length - HIDDEN_SHOWN })}</p>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}

/** The things most often created, each by its permission. */
function QuickActions() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const actions = [
    { href: '#/admin/usuarios?nuevo', label: t('users.new'), allowed: can(auth, 'users.manage') },
    {
      href: ADMIN_NEW_PROJECT_URL,
      label: t('projects.new'),
      // The form opens over the projects section, which takes one of its permissions.
      allowed: can(auth, 'projects.create') && (canAnywhere(auth, 'projects.update_any') || canAnywhere(auth, 'projects.delete_any')),
    },
    // Pins are placed on the map itself.
    { href: '#/mapa', label: t('home.newPin'), allowed: canAnywhere(auth, 'pins.write') },
  ].filter((a) => a.allowed)
  if (actions.length === 0) return null
  return (
    <ul aria-label={t('home.actions')} className="flex flex-wrap gap-2">
      {actions.map((a) => (
        <li key={a.href}>
          <a href={a.href} className={`${ghostButton} gap-2`}>
            <Icon name="plus" />
            {a.label}
          </a>
        </li>
      ))}
    </ul>
  )
}

/** "Inicio": what is waiting and what happened lately, each block by its permission. */
export default function HomeSection({
  pending,
  unverified,
  unreadContacts,
  applications,
}: {
  applications: number | null
  pending: number | null
  unverified: number | null
  unreadContacts: number
}) {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const reviews = canAnywhere(auth, 'pins.approve') || canAnywhere(auth, 'profiles.authorize_pin') || isAdmin(auth)
  const verifies = canAnywhere(auth, 'profiles.verify')
  const takes = canAnywhere(auth, 'projects.update_any')
  const inbox = can(auth, 'messages.moderate')
  const history = can(auth, 'users.manage') || can(auth, 'profiles.audit_read')
  const kinds: PendingKind[] = [
    ...(canAnywhere(auth, 'pins.approve') ? ['pins' as const] : []),
    ...(canAnywhere(auth, 'profiles.authorize_pin') ? ['profilePins' as const] : []),
    ...(isAdmin(auth) ? ['roles' as const] : []),
    ...(takes ? ['applications' as const] : []),
  ]
  const seesPins = canAnywhere(auth, 'pins.write') || canAnywhere(auth, 'profiles.authorize_pin')
  const attends = kinds.length > 0 || seesPins

  return (
    <section aria-label={t('tabs.inicio')} className="@container flex flex-col gap-6">
      {(reviews || takes || verifies || inbox) && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {reviews && <CountCard href="#/admin/solicitudes" icon="solicitudes" label={t('home.pending')} count={pending} />}
          {takes && <CountCard href="#/admin/postulaciones" icon="postulaciones" label={t('home.applications')} count={applications} />}
          {verifies && <CountCard href="#/admin/validaciones" icon="validaciones" label={t('home.validations')} count={unverified} />}
          {inbox && <CountCard href="#/admin/contacto" icon="contacto" label={t('home.contacts')} count={unreadContacts} />}
        </ul>
      )}
      <QuickActions />
      {(history || attends) && (
        <div className="grid items-start gap-6 @4xl:grid-cols-3">
          {history && (
            <div className={`min-w-0 ${attends ? '@4xl:col-span-2' : '@4xl:col-span-3'}`}>
              <RecentActivity />
            </div>
          )}
          {attends && (
            <div className={`min-w-0 ${history ? '' : '@4xl:col-span-3'}`}>
              <Attention kinds={kinds} seesPins={seesPins} />
            </div>
          )}
        </div>
      )}
      {!reviews && !takes && !verifies && !inbox && !history && !attends && <Empty>{t('home.none')}</Empty>}
    </section>
  )
}
