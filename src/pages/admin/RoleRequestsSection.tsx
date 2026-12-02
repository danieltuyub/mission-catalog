import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { listDirectThreads } from '../../services/messages'
import { can, hasProfileAccess } from '../../services/permissions'
import { showToast } from '../../services/toast'
import { subscribeToMessages } from '../../services/unreadMessages'
import MessagePanel from './MessagePanel'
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
  /** The request whose requester's conversation is open. */
  const [writing, setWriting] = useState<RoleRequest | null>(null)
  const [threads, setThreads] = useState<Awaited<ReturnType<typeof listDirectThreads>>>(new Map())
  const [heard, setHeard] = useState(0)
  /** What was being written to each person: read when a panel opens, so changing it renders nothing. */
  const [drafts] = useState(() => new Map<string, string>())
  const writes = can(auth, 'messages.send')
  const hear = useCallback(() => setHeard((v) => v + 1), [])

  // Which requesters already have a conversation, and what they sent that is unread.
  useEffect(() => {
    if (!writes || !userId) return
    let cancelled = false
    listDirectThreads(userId).then(
      (found) => !cancelled && setThreads(found),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [writes, userId, heard])

  useEffect(() => (writes && userId ? subscribeToMessages(userId, hear) : undefined), [writes, userId, hear])

  const close = useCallback(() => {
    setWriting((open) => {
      if (open) document.getElementById(`messages-${open.id}`)?.focus()
      return null
    })
  }, [])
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
    <section aria-label={t('roleRequests.label')} className="flex items-start gap-4">
      <div className="min-w-0 flex-1 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Chips
          label={t('requests.state')}
          value={filter}
          onChange={(next) => {
            setFilter(next)
            setPage(1)
            setWriting(null)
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
            <li key={r.id} className={`${card} ${writing?.id === r.id ? 'outline-2 outline-brand-sage' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-brand-primary">
                  {t('roleRequests.asks', { name: nameOf(r.userId), role: nameOfRole(r.role) })}
                </h3>
                {r.status !== 'pending' && (
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${STATUS_CHIP[r.status]}`}>
                    {t(`requests.${r.status}`)}
                  </span>
                )}
              </div>
              <p className="mt-1 whitespace-pre-line break-words text-[13px] text-stone-500">{r.message}</p>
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
                    {r.userId !== userId && writes && (
                      <button
                        type="button"
                        id={`messages-${r.id}`}
                        aria-expanded={writing?.id === r.id}
                        onClick={() => setWriting(r)}
                        className={`${ghostButton} gap-2`}
                      >
                        {t('chat.open')}
                        {!!threads.get(r.userId)?.unread && (
                          <span
                            aria-label={t('chat.unread', { count: threads.get(r.userId)!.unread })}
                            className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white"
                          >
                            {threads.get(r.userId)!.unread}
                          </span>
                        )}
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
      </div>
      {writing && userId && (
        <MessagePanel
          key={writing.userId}
          otherId={writing.userId}
          name={nameOf(writing.userId)}
          about={t('chat.about', { role: nameOfRole(writing.role) })}
          conversationId={threads.get(writing.userId)?.id ?? null}
          userId={userId}
          initialDraft={drafts.get(writing.userId) ?? ''}
          onDraft={(draft) => drafts.set(writing.userId, draft)}
          onChanged={hear}
          onSent={(id) => setThreads((now) => new Map(now).set(writing.userId, { id, unread: 0 }))}
          onClose={close}
        />
      )}
    </section>
  )
}
