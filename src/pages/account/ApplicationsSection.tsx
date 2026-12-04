import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import ApplicationDetail from '../../components/ApplicationDetail'
import { APPLICATION_CHIP } from '../../components/applicationStatus'
import { useAuth } from '../../hooks/useAuth'
import { useApplicationTab, useReceivedApplicationId } from '../../hooks/useRoute'
import { isActive, listMyApplications, markApplicationsSeen, withdrawApplication, type MyApplication } from '../../services/applications'
import { projectUrl } from '../../services/editOrigin'
import { can } from '../../services/permissions'
import { card, dateFormat } from '../admin/styles'
import { Chips, ConfirmButton, Empty, LoadError, Loading } from '../admin/ui'
import ReceivedApplications from './ReceivedApplications'

/** What the user sent, with what was answered. Looking at it clears the news. */
function SentApplications() {
  const { t } = useTranslation('account')
  const { userId } = useAuth()
  const [result, setResult] = useState<{ userId: string; applications: MyApplication[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Marked as new for as long as the section stays open, though the database already knows they were seen. */
  const [fresh, setFresh] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    listMyApplications(userId).then(
      (applications) => {
        if (cancelled) return
        setResult({ userId, applications })
        const unseen = applications.filter((a) => a.unseen).map((a) => a.id)
        if (unseen.length === 0) return
        setFresh((before) => [...new Set([...before, ...unseen])])
        markApplicationsSeen().catch(() => {}) // still new next time
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('applications.error')),
    )
    return () => {
      cancelled = true
    }
  }, [userId, version, t])

  async function withdraw(id: string) {
    setBusy(true)
    setError(null)
    try {
      await withdrawApplication(id)
    } catch (e) {
      setError(e instanceof Error ? e.message : t('applications.error'))
    }
    reload()
    setBusy(false)
  }

  const applications = result?.userId === userId ? result.applications : null
  if (!applications) return error ? <LoadError message={error} onRetry={() => (setError(null), reload())} /> : <Loading />

  return (
    <section aria-label={t('applications.sent')} className="space-y-3">
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {applications.length === 0 ? (
        <Empty>{t('applications.none')}</Empty>
      ) : (
        <ul className="space-y-3">
          {applications.map((a) => (
            <li key={a.id} className={`${card} space-y-2`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-primary">
                  <a href={projectUrl(a.projectId)} className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-sage">
                    {a.projectName ?? t('applications.project')}
                  </a>
                </h3>
                {fresh.includes(a.id) && <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-xs font-semibold text-white">{t('applications.new')}</span>}
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${APPLICATION_CHIP[a.status]}`}>{t(`apply.status.${a.status}`, { ns: 'project' })}</span>
              </div>
              <p className="whitespace-pre-line text-sm text-stone-600">{a.message}</p>
              {a.note && (a.status === 'approved' || a.status === 'rejected') && (
                <p className="whitespace-pre-line text-sm text-stone-800">
                  {t(a.status === 'rejected' ? 'apply.reason' : 'apply.note', { ns: 'project', text: a.note })}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-stone-400">{t('applications.sentOn', { date: dateFormat.format(new Date(a.createdAt)) })}</p>
                {isActive(a.status) && (
                  <ConfirmButton
                    label={t('apply.withdraw', { ns: 'project' })}
                    confirmLabel={t('apply.confirmWithdraw', { ns: 'project' })}
                    disabled={busy}
                    onConfirm={() => void withdraw(a.id)}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** "Postulaciones": the sent ones (who may apply) and the received ones (who created projects and edits them). */
export default function ApplicationsSection() {
  const { t } = useTranslation('account')
  const auth = useAuth()
  const requested = useApplicationTab()
  const openId = useReceivedApplicationId()

  const tabs = [
    ...(can(auth, 'projects.apply') ? [{ id: 'enviadas' as const, label: t('applications.tabs.sent') }] : []),
    ...(can(auth, 'projects.update_own') ? [{ id: 'recibidas' as const, label: t('applications.tabs.received') }] : []),
  ]
  const tab = tabs.find((x) => x.id === requested) ?? tabs[0]
  if (!tab) return null
  if (tab.id === 'recibidas' && openId)
    return <ApplicationDetail key={openId} applicationId={openId} back="#/cuenta/postulaciones/recibidas" />

  return (
    <div className="space-y-4">
      {tabs.length > 1 && (
        <Chips
          label={t('sections.postulaciones')}
          value={tab.id}
          options={tabs.map((x) => ({ ...x, href: `#/cuenta/postulaciones/${x.id}` }))}
        />
      )}
      {tab.id === 'recibidas' ? <ReceivedApplications /> : <SentApplications />}
    </div>
  )
}
