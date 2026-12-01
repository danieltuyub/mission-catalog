import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import MessageComposer from '../../components/MessageComposer'
import Pagination from '../../components/Pagination'
import { useAuth } from '../../hooks/useAuth'
import { useRoles } from '../../hooks/useRoles'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import {
  ROLE_PAGE_SIZE,
  countPendingRoleRequests,
  countReviewedRoleRequests,
  listRoleRequestsPage,
  reviewRoleRequest,
  type RoleRequest,
} from '../../services/roleRequests'
import { sendReply } from '../../services/messages'
import { can, hasProfileAccess } from '../../services/permissions'
import { showToast } from '../../services/toast'
import { Chips, ConfirmButton, Empty, LoadError, Loading } from './ui'
import { card, dateFormat, ghostButton, primaryButton } from './styles'

const STATUS_CHIP = { approved: 'bg-green-100 text-green-800', rejected: 'bg-red-100 text-red-800' } as const

/** Who asks for which role. Approving gives it to them (admins only, never their own). */
export default function RoleRequestsSection({
  onPending,
  onOpenProfile,
}: {
  onPending?: (pending: number) => void
  onOpenProfile?: () => void
}) {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const { userId } = auth
  const { nameOf } = useUserDirectory()
  const { nameOfRole } = useRoles()
  const [filter, setFilter] = useState<'pending' | 'reviewed'>('pending')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<{ requests: RoleRequest[]; total: number; pending: number; reviewed: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  /** The request whose requester is being written to. */
  const [writing, setWriting] = useState<RoleRequest | null>(null)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listRoleRequestsPage(filter, page), countPendingRoleRequests(), countReviewedRoleRequests()]).then(
      ([{ requests, total }, pending, reviewed]) => {
        if (cancelled) return
        // Reviewing the last request of a page leaves it empty: step back.
        if (requests.length === 0 && page > 1) setPage(Math.max(Math.ceil(total / ROLE_PAGE_SIZE), 1))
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

  async function review(request: RoleRequest, approve: boolean) {
    setBusy(request.id)
    try {
      await reviewRoleRequest(request.id, approve)
      showToast(approve ? t('roleRequests.approvedToast') : t('requests.rejectedToast'))
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('requests.actionFailed'))
    }
    reload()
    setBusy(null)
  }

  if (error && !data) return <LoadError message={error} onRetry={reload} />
  if (!data) return <Loading />

  const { requests, total, pending, reviewed } = data
  const totalPages = Math.max(Math.ceil(total / ROLE_PAGE_SIZE), 1)

  return (
    <section aria-label={t('roleRequests.label')} className="space-y-4">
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
            <li key={r.id} className={card}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 flex-1 truncate font-semibold text-brand-primary">
                  {t('roleRequests.asks', { name: nameOf(r.userId), role: nameOfRole(r.role) })}
                </h3>
                {r.status !== 'pending' && (
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${STATUS_CHIP[r.status]}`}>
                    {t(`requests.${r.status}`)}
                  </span>
                )}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-sm text-stone-500">{r.message}</p>
              <p className="mt-2 text-xs text-stone-400">{dateFormat.format(new Date(r.createdAt))}</p>
              {r.status === 'pending' && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {r.userId === userId ? (
                    <p className="text-xs text-stone-500">{t('roleRequests.own')}</p>
                  ) : (
                    <>
                      <button type="button" disabled={busy !== null} onClick={() => review(r, true)} className={primaryButton}>
                        {t('requests.approve')}
                      </button>
                      <ConfirmButton
                        label={t('requests.reject')}
                        confirmLabel={t('requests.yesReject')}
                        disabled={busy !== null}
                        onConfirm={() => review(r, false)}
                      />
                    </>
                  )}
                  <div className="ml-auto flex flex-wrap gap-2">
                    {r.userId !== userId && can(auth, 'messages.send') && (
                      <button type="button" onClick={() => setWriting(r)} className={ghostButton}>
                        {t('message.send', { ns: 'common' })}
                      </button>
                    )}
                    {hasProfileAccess(auth) && (
                      <a href={`#/admin/solicitudes/${r.userId}`} onClick={onOpenProfile} className={ghostButton}>
                        {t('roleRequests.seeProfile')}
                      </a>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {writing && (
        <MessageComposer
          projectName={t('roleRequests.messageAbout', { name: nameOf(writing.userId), role: nameOfRole(writing.role) })}
          onCancel={() => setWriting(null)}
          onSend={async (body) => {
            // A direct conversation: the requester reads and answers it in their messages.
            await sendReply({ otherId: writing.userId, projectId: null, pinId: null }, body)
            setWriting(null)
            showToast(t('roleRequests.messageSent'), {
              label: t('roleRequests.viewMessages'),
              onClick: () => {
                window.location.hash = '#/cuenta/mensajes'
              },
            })
          }}
        />
      )}
    </section>
  )
}
