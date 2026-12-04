import { useCallback, useEffect, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../hooks/useAuth'
import { useChatDock } from '../hooks/useChatDock'
import { useConversations } from '../hooks/useConversations'
import { useAccountSection, useEditProjectId, useIsNewProject, useRoute } from '../hooks/useRoute'
import { useUserDirectory } from '../hooks/useUserDirectory'
import { hasAdminAccess } from '../services/adminTabs'
import {
  chatActivity,
  chatDraft,
  chatKey,
  expandChatDock,
  keepChatDraft,
  minimizeChatDock,
  openChat,
  resetChatDock,
  setChatConversation,
  showChatList,
  type ChatTarget,
} from '../services/chatDock'
import type { ConversationSummary } from '../services/messages'
import MessageThread from './MessageThread'

const round =
  'flex size-8 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-brand-sage'

function Glyph({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  )
}

function Unread({ count }: { count: number }) {
  const { t } = useTranslation('account')
  if (count === 0) return null
  return (
    <span
      aria-label={t('unreadBadge', { count })}
      className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white"
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

/** Where the panel can go from its header: the whole page of what it shows, and folding it. */
function Controls({ conversationId }: { conversationId: string | null }) {
  const { t } = useTranslation('account')
  return (
    <div className="flex shrink-0 items-center">
      <a
        href={conversationId ? `#/cuenta/mensajes/${conversationId}` : '#/cuenta/mensajes'}
        onClick={minimizeChatDock}
        aria-label={t('dock.openPage')}
        title={t('dock.openPage')}
        className={round}
      >
        <Glyph path="M7 17L17 7M9 7h8v8" />
      </a>
      <button type="button" onClick={minimizeChatDock} aria-label={t('dock.minimize')} title={t('dock.minimize')} className={round}>
        <Glyph path="M6 9l6 6 6-6" />
      </button>
    </div>
  )
}

function Thread({ target, userId, onChanged }: { target: ChatTarget; userId: string; onChanged: () => void }) {
  const { t } = useTranslation('account')
  return (
    <MessageThread
      autoFocus
      conversationId={target.conversationId}
      to={{ otherId: target.otherId, projectId: target.projectId, pinId: target.pinId }}
      userId={userId}
      initialDraft={chatDraft(target)}
      onDraft={(draft) => keepChatDraft(target, draft)}
      onChanged={onChanged}
      onSent={(id) => setChatConversation(target, id)}
      header={(messages) => {
        const name = messages?.find((m) => m.sender_id !== userId)?.sender_name || target.name
        return (
          <header className="flex items-center gap-1 border-b border-stone-100 px-2 py-2">
            <button type="button" onClick={showChatList} aria-label={t('messages.back')} title={t('messages.back')} className={round}>
              <Glyph path="M15 18l-6-6 6-6" />
            </button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold text-brand-primary">{name || target.about}</h2>
              {name && <p className="truncate text-xs text-stone-500">{target.about}</p>}
            </div>
            <Controls conversationId={target.conversationId} />
          </header>
        )
      }}
    />
  )
}

function List({ conversations, error }: { conversations: ConversationSummary[]; error: string | null }) {
  const { t } = useTranslation('account')
  const auth = useAuth()
  // Someone written to who has not answered has no name here yet: the admin directory knows it.
  const { labelOf } = useUserDirectory(hasAdminAccess(auth))
  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-stone-100 py-2 pl-4 pr-2">
        <h2 className="text-sm font-semibold text-brand-primary">{t('sections.mensajes')}</h2>
        <Controls conversationId={null} />
      </header>
      <div className="flex-1 overflow-y-auto">
        {error && (
          <p role="alert" className="px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <ul className="divide-y divide-stone-100">
          {conversations.map((c) => {
            const about = c.projectName ?? c.pinTitle ?? t('messages.direct')
            const name = c.otherName || (labelOf(c.otherId) ?? '')
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => openChat({ otherId: c.otherId, projectId: c.projectId, pinId: c.pinId, conversationId: c.id, name, about })}
                  className="block w-full px-4 py-3 text-left outline-none hover:bg-stone-50 focus-visible:bg-brand-blush"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm text-brand-primary ${c.unread > 0 ? 'font-semibold' : 'font-medium'}`}>{name || about}</span>
                    <Unread count={c.unread} />
                  </span>
                  {name && <span className="block truncate text-xs text-stone-500">{about}</span>}
                  {c.lastMessage && (
                    <span className="mt-0.5 block truncate text-sm text-stone-500">
                      {c.lastMessage.fromMe ? t('messages.you') : ''}
                      {c.lastMessage.body}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

function Panel({ label, children }: { label: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && minimizeChatDock()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // The whole screen on a phone; anchored to the bottom right from `md`, under the toasts.
  return (
    <aside
      aria-label={label}
      className="fixed inset-0 z-[4000] flex flex-col overflow-hidden bg-white md:inset-auto md:bottom-0 md:right-4 md:z-[1050] md:h-[min(30rem,calc(100dvh-5rem))] md:w-80 md:rounded-t-2xl md:shadow-2xl md:ring-1 md:ring-black/10"
    >
      {children}
    </aside>
  )
}

function Dock({ userId }: { userId: string }) {
  const { t } = useTranslation('account')
  const { open, target } = useChatDock()
  const { conversations, error, reload } = useConversations(userId)
  const route = useRoute()
  const section = useAccountSection()
  const newProject = useIsNewProject()
  const editing = useEditProjectId() !== null

  const changed = useCallback(() => {
    reload()
    chatActivity()
  }, [reload])

  // A page may have just opened a conversation the list does not have yet.
  const shown = target?.conversationId
  useEffect(() => {
    if (shown) reload()
  }, [shown, reload])

  // The messages page is already this, whole.
  if (section === 'mensajes') return null
  if (open)
    return (
      <Panel label={target ? t('dock.with', { name: target.name || target.about }) : t('sections.mensajes')}>
        {target ? <Thread key={chatKey(target)} target={target} userId={userId} onChanged={changed} /> : <List conversations={conversations} error={error} />}
      </Panel>
    )
  // Folded, it would sit on the save bar of the project forms; and with nothing to show there is no bar.
  if (newProject || editing || conversations.length === 0) return null
  const unread = conversations.reduce((sum, c) => sum + c.unread, 0)
  return (
    <>
      {/* Room to scroll the end of the page above the bar. */}
      <div aria-hidden="true" className="hidden h-11 md:block" />
      <button
        type="button"
        aria-expanded={false}
        onClick={expandChatDock}
        className={`fixed right-4 z-[1050] hidden h-11 w-80 items-center gap-2 bg-white px-4 text-sm font-semibold text-brand-primary shadow-lg ring-1 ring-black/10 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage md:flex ${
          // On the map it leaves the attribution in sight.
          route === 'mapa' ? 'bottom-6 rounded-2xl' : 'bottom-0 rounded-t-2xl'
        }`}
      >
        {t('sections.mensajes')}
        <Unread count={unread} />
        <span className="ml-auto text-stone-500">
          <Glyph path="M6 15l6-6 6 6" />
        </span>
      </button>
    </>
  )
}

/** Messages at hand on every page, for who is signed in. */
export default function ChatDock() {
  const { userId } = useAuth()
  useEffect(() => resetChatDock, [userId])
  return userId ? <Dock key={userId} userId={userId} /> : null
}
