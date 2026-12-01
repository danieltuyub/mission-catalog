import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { listThread, markConversationRead, MAX_MESSAGE_LENGTH, sendReply } from '../services/messages'
import { subscribeToMessages } from '../services/unreadMessages'
import type { Message } from '../types'

const isToday = (date: Date) => date.toDateString() === new Date().toDateString()

interface Props {
  /** Null until the first message opens it. */
  conversationId: string | null
  /** Who the messages go to, and what the conversation is about. */
  to: { otherId: string; projectId: string | null; pinId: string | null }
  userId: string
  /** Something was sent or read: lists that show this conversation should refresh. */
  onChanged: () => void
  /** A message went out: its conversation. */
  onSent?: (conversationId: string) => void
  /** What was being written, kept by who closes and reopens the thread. */
  initialDraft?: string
  onDraft?: (draft: string) => void
  autoFocus?: boolean
  /** Above the messages; gets them once read. */
  header: (messages: Message[] | null) => ReactNode
}

/** One conversation: its messages and the reply box. Opening it marks it read. */
export default function MessageThread({ conversationId, to, userId, onChanged, onSent, initialDraft = '', onDraft, autoFocus, header }: Props) {
  const { t, i18n } = useTranslation('account')
  const [messages, setMessages] = useState<Message[] | null>(conversationId ? null : [])
  const [version, setVersion] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [body, setBody] = useState(initialDraft)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const text = body.trim()

  useEffect(() => {
    if (!conversationId) return
    let cancelled = false
    listThread(conversationId).then(
      (loaded) => {
        if (cancelled) return
        setMessages(loaded)
        setLoadError(null)
        // Opening the conversation is reading it.
        if (loaded.some((m) => m.recipient_id === userId && !m.read_at)) {
          markConversationRead(conversationId, userId).then(onChanged, () => {})
        }
      },
      (e: unknown) => !cancelled && setLoadError(e instanceof Error ? e.message : t('messages.error')),
    )
    return () => {
      cancelled = true
    }
  }, [conversationId, userId, version, onChanged, t])

  // Messages that arrive while it is open.
  useEffect(() => subscribeToMessages(userId, () => setVersion((v) => v + 1)), [userId])

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages])

  const time = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' })
  const full = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const when = (iso: string) => (isToday(new Date(iso)) ? time : full).format(new Date(iso))

  function write(next: string) {
    setBody(next)
    onDraft?.(next)
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!text || sending) return
    setSending(true)
    setSendError(null)
    try {
      const sent = await sendReply(to, text)
      setMessages((current) => [...(current ?? []), sent])
      write('')
      onSent?.(sent.conversation_id)
      onChanged()
    } catch (err) {
      setSendError(err instanceof Error ? err.message : t('messages.sendFailed'))
    }
    setSending(false)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit()
  }

  return (
    <>
      {header(messages)}

      <div ref={scroller} className="flex-1 space-y-2 overflow-y-auto bg-stone-50 px-4 py-4">
        {loadError && (
          <p role="alert" className="text-sm text-red-700">
            {loadError}
          </p>
        )}
        {!messages && !loadError && <p className="py-6 text-center text-stone-500">{t('loading')}</p>}
        {messages?.length === 0 && <p className="py-6 text-center text-sm text-stone-500">{t('messages.none')}</p>}
        {messages?.map((m) => {
          const mine = m.sender_id === userId
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm ${
                  mine ? 'bg-brand-primary text-brand-blush' : 'bg-white text-stone-800 ring-1 ring-black/5'
                }`}
              >
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={`mt-1 text-right text-[11px] ${mine ? 'text-brand-blush/60' : 'text-stone-400'}`}>{when(m.created_at)}</p>
              </div>
            </div>
          )
        })}
      </div>

      <form onSubmit={submit} aria-label={t('messages.reply')} className="border-t border-stone-100 p-3">
        {sendError && (
          <p role="alert" className="mb-2 text-sm text-red-700">
            {sendError}
          </p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            autoFocus={autoFocus}
            aria-label={t('messages.message')}
            rows={2}
            maxLength={MAX_MESSAGE_LENGTH}
            value={body}
            onChange={(e) => write(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('messages.placeholder')}
            className="min-w-0 flex-1 resize-none rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-sage focus:ring-1 focus:ring-brand-sage"
          />
          <button
            type="submit"
            disabled={sending || !text}
            className="h-10 shrink-0 rounded-full bg-brand-primary px-5 text-sm font-medium text-brand-blush hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage disabled:opacity-50"
          >
            {sending ? t('actions.sending', { ns: 'common' }) : t('actions.send', { ns: 'common' })}
          </button>
        </div>
      </form>
    </>
  )
}
