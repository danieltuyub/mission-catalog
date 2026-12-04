import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { APPLICATION_CHIP } from '../../components/applicationStatus'
import Pagination from '../../components/Pagination'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { isWaiting, listReceivedApplications } from '../../services/applications'
import { card, dateFormat } from '../admin/styles'
import { Empty, LoadError, Loading } from '../admin/ui'

/** Applications per page. */
export const RECEIVED_PAGE_SIZE = 10

/** What came to the user's own projects: the ones waiting first, then newest first. */
export default function ReceivedApplications() {
  const { t } = useTranslation('account')
  const { userId } = useAuth()
  const state = useLoad(listReceivedApplications, userId ?? '')
  const [page, setPage] = useState(1)

  if (state.error) return <LoadError message={state.error} onRetry={state.reload} />
  if (!state.data) return <Loading />
  if (state.data.length === 0) return <Empty>{t('applications.noneReceived')}</Empty>

  const sorted = [...state.data].sort((a, b) => Number(isWaiting(b.status)) - Number(isWaiting(a.status)))
  const totalPages = Math.ceil(sorted.length / RECEIVED_PAGE_SIZE)
  const shown = sorted.slice((page - 1) * RECEIVED_PAGE_SIZE, page * RECEIVED_PAGE_SIZE)

  return (
    <section aria-label={t('applications.received')} className="space-y-3">
      {totalPages > 1 && (
        <div className="flex justify-end">
          <Pagination page={page} totalPages={totalPages} onChange={setPage} />
        </div>
      )}
      <ul className="space-y-3">
        {shown.map((a) => (
          <li key={a.id} className={`${card} space-y-2`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-primary">
                <a href={`#/cuenta/postulaciones/recibidas/${a.id}`} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-sage">
                  {a.applicantName || t('view.noName', { ns: 'profile' })}
                </a>
              </h3>
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${APPLICATION_CHIP[a.status]}`}>{t(`apply.status.${a.status}`, { ns: 'project' })}</span>
            </div>
            <p className="text-sm text-stone-600">{a.projectName ?? t('applications.project')}</p>
            <p className="text-xs text-stone-400">{t('applications.receivedOn', { date: dateFormat.format(new Date(a.createdAt)) })}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
