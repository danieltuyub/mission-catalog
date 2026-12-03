import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Pagination from '../../components/Pagination'
import { useAuth } from '../../hooks/useAuth'
import { can } from '../../services/permissions'
import { useAdminValidationId } from '../../hooks/useRoute'
import { getProfileNames, getZoneReasons, listPendingVerifications, type PendingVerification, type ZoneReason } from '../../services/verifications'
import UserProfileView from './UserProfileView'
import { Empty, LoadError, Loading } from './ui'
import { card, ghostButton } from './styles'

const PAGE_SIZE = 10

function PendingList() {
  const { t, i18n } = useTranslation('admin')
  const auth = useAuth()
  const { userId } = auth
  const inZones = !can(auth, 'profiles.verify')
  const [rows, setRows] = useState<(PendingVerification & { name: string; reason?: ZoneReason })[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    async function load(self: string) {
      const pending = await listPendingVerifications(self, inZones)
      const ids = pending.map((p) => p.userId)
      const [names, reasons] = await Promise.all([getProfileNames(ids), inZones ? getZoneReasons(ids) : undefined])
      return pending.map((p) => ({ ...p, name: names.get(p.userId) ?? '', reason: reasons?.get(p.userId) }))
    }
    load(userId).then(
      (r) => {
        if (cancelled) return
        setRows(r)
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [userId, inZones, version, t])

  if (error && !rows) return <LoadError message={error} onRetry={reload} />
  if (!rows) return <Loading />

  const regions = new Intl.DisplayNames([i18n.language], { type: 'region' })
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name, i18n.language))
  const totalPages = Math.max(Math.ceil(sorted.length / PAGE_SIZE), 1)
  const current = Math.min(page, totalPages)

  return (
    <section aria-label={t('tabs.validaciones')} className="flex flex-col gap-4">
      {totalPages > 1 && <Pagination page={current} totalPages={totalPages} onChange={setPage} />}
      {sorted.length === 0 ? (
        <Empty>{t('validations.none')}</Empty>
      ) : (
        <ul className="space-y-3">
          {sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((row) => {
            const name = row.name || t('user.unnamed', { ns: 'common' })
            return (
              <li key={row.userId} className={`${card} flex flex-wrap items-center gap-3`}>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold text-brand-primary">{name}</h3>
                  {row.reason && (
                    <p className="mt-0.5 text-xs text-stone-500">
                      {t(row.reason.byPin ? 'validations.byPin' : 'validations.byHome', { country: regions.of(row.reason.countryCode) })}
                    </p>
                  )}
                  <p className="mt-1 flex flex-wrap gap-2">
                    {row.subjects.map((subject) => (
                      <span key={subject} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                        {t(`verification.${subject}`, { ns: 'profile' })} · {t(row.again.includes(subject) ? 'validations.again' : 'validations.first')}
                      </span>
                    ))}
                  </p>
                </div>
                <a href={`#/admin/validaciones/${row.userId}`} aria-label={t('validations.reviewAria', { name })} className={ghostButton}>
                  {t('validations.review')}
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** "Validaciones": profiles waiting for a verification, and each one of them to review. */
export default function ValidationsSection() {
  const { t } = useTranslation('admin')
  const profileId = useAdminValidationId()
  return profileId ? (
    <UserProfileView key={profileId} userId={profileId} back={{ href: '#/admin/validaciones', label: t('validations.back') }} />
  ) : (
    <PendingList />
  )
}
