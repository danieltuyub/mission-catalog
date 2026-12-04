import { useTranslation } from 'react-i18next'
import MessageThread from '../../components/MessageThread'
import { useAuth } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useConversations'
import { useConversationId } from '../../hooks/useRoute'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import { hasAdminAccess } from '../../services/adminTabs'
import type { ConversationSummary } from '../../services/messages'

const isToday = (date: Date) => date.toDateString() === new Date().toDateString()

/** Short dates in the current language: the time today, the day otherwise. */
function useWhen() {
  const { i18n } = useTranslation()
  const lng = i18n.language
  const time = new Intl.DateTimeFormat(lng, { hour: '2-digit', minute: '2-digit' })
  const day = new Intl.DateTimeFormat(lng, { day: 'numeric', month: 'short' })
  return (iso: string) => (isToday(new Date(iso)) ? time : day).format(new Date(iso))
}

function useTitle() {
  const { t } = useTranslation('account')
  return (c: ConversationSummary) => c.projectName ?? c.pinTitle ?? t('messages.direct')
}

function ConversationList({ conversations, activeId }: { conversations: ConversationSummary[]; activeId: string | null }) {
  const { t } = useTranslation('account')
  const when = useWhen()
  const title = useTitle()
  return (
    <ul className="divide-y divide-stone-100">
      {conversations.map((c) => (
        <li key={c.id}>
          <a
            href={`#/cuenta/mensajes/${c.id}`}
            aria-current={c.id === activeId ? 'page' : undefined}
            className={`block px-4 py-3 outline-none focus-visible:bg-brand-blush ${
              c.id === activeId ? 'bg-brand-blush/70' : 'hover:bg-stone-50'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span title={title(c)} className={`truncate text-sm text-brand-primary ${c.unread > 0 ? 'font-semibold' : 'font-medium'}`}>
                {title(c)}
              </span>
              <span className="shrink-0 text-xs text-stone-400">{when(c.lastMessageAt)}</span>
            </div>
            {c.otherName && <p className="truncate text-xs text-stone-500">{c.otherName}</p>}
            <div className="mt-0.5 flex items-center justify-between gap-2">
              <p className={`truncate text-sm ${c.unread > 0 ? 'text-brand-primary' : 'text-stone-500'}`}>
                {c.lastMessage ? `${c.lastMessage.fromMe ? t('messages.you') : ''}${c.lastMessage.body}` : ''}
              </p>
              {c.unread > 0 && (
                <span
                  aria-label={t('unreadBadge', { count: c.unread })}
                  className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white"
                >
                  {c.unread > 9 ? '9+' : c.unread}
                </span>
              )}
            </div>
          </a>
        </li>
      ))}
    </ul>
  )
}

interface ThreadProps {
  conversation: ConversationSummary
  userId: string
  /** The list should refresh: something was sent or read. */
  onChanged: () => void
}

function Thread({ conversation, userId, onChanged }: ThreadProps) {
  const { t } = useTranslation('account')
  const title = useTitle()

  return (
    <MessageThread
      conversationId={conversation.id}
      to={conversation}
      userId={userId}
      onChanged={onChanged}
      header={(messages) => {
        const theirName = messages?.find((m) => m.sender_id !== userId)?.sender_name || conversation.otherName
        return (
          <header className="flex items-center gap-3 border-b border-stone-100 px-4 py-3">
            <a
              href="#/cuenta/mensajes"
              aria-label={t('messages.back')}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-brand-primary ring-1 ring-black/5 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage md:hidden"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </a>
            <div className="min-w-0">
              <h2 title={title(conversation)} className="truncate text-sm font-semibold text-brand-primary">
                {conversation.projectId || conversation.pinId ? (
                  <a
                    href={conversation.projectId ? `#/proyectos/${conversation.projectId}` : `#/mapa?pin=${conversation.pinId}`}
                    className="hover:underline focus-visible:outline-2 focus-visible:outline-brand-sage"
                  >
                    {title(conversation)}
                  </a>
                ) : (
                  title(conversation)
                )}
              </h2>
              {theirName && <p className="truncate text-xs text-stone-500">{theirName}</p>}
            </div>
          </header>
        )
      }}
    />
  )
}

/** "Mensajes": the inbox. The list and the open conversation side by side from md; one at a time below. */
export default function MessagesSection() {
  const { t } = useTranslation('account')
  const auth = useAuth()
  const { userId } = auth
  const activeId = useConversationId()
  const { conversations: listed, loading, error, reload } = useConversations(userId)
  // Someone written to who has not answered has no name here yet: the admin directory knows it.
  const { labelOf } = useUserDirectory(hasAdminAccess(auth))
  const conversations = listed.map((c) => (c.otherName ? c : { ...c, otherName: labelOf(c.otherId) ?? '' }))
  const active = conversations.find((c) => c.id === activeId)

  if (loading) return <p className="py-10 text-center text-stone-500">{t('loading')}</p>
  if (error && conversations.length === 0)
    return (
      <div role="alert" className="rounded-2xl bg-white p-6 text-sm text-red-700 shadow ring-1 ring-black/5">
        <p>{error}</p>
        <button
          type="button"
          onClick={reload}
          className="mt-3 h-10 rounded-full px-4 text-brand-primary ring-1 ring-black/10 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-brand-sage"
        >
          {t('retry')}
        </button>
      </div>
    )
  if (conversations.length === 0)
    return (
      <div className="rounded-2xl bg-white p-6 text-stone-600 shadow ring-1 ring-black/5">
        <p>{t('messages.emptyTitle')}</p>
        <p className="mt-1 text-sm text-stone-500">{t('messages.emptyHint')}</p>
        <a
          href="#/proyectos"
          className="mt-4 inline-flex h-10 items-center rounded-full bg-white px-4 text-sm text-brand-primary ring-1 ring-black/5 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage"
        >
          {t('messages.seeProjects')}
        </a>
      </div>
    )

  return (
    <div className="grid gap-4 md:grid-cols-[20rem_minmax(0,1fr)]">
      <nav
        aria-label={t('messages.list')}
        className={`${activeId ? 'hidden md:block' : ''} max-h-[34rem] overflow-y-auto rounded-2xl bg-white shadow ring-1 ring-black/5`}
      >
        <ConversationList conversations={conversations} activeId={activeId} />
      </nav>
      <section
        aria-label={t('messages.conversation')}
        className={`${activeId ? 'flex' : 'hidden md:flex'} h-[34rem] flex-col overflow-hidden rounded-2xl bg-white shadow ring-1 ring-black/5`}
      >
        {active && userId ? (
          <Thread key={active.id} conversation={active} userId={userId} onChanged={reload} />
        ) : (
          <p className="m-auto px-6 text-center text-stone-500">
            {activeId ? t('messages.notFound') : t('messages.choose')}
          </p>
        )}
      </section>
    </div>
  )
}
