import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import MessageThread from '../../components/MessageThread'

interface Props {
  otherId: string
  name: string
  /** What is being talked about, under the name. */
  about: string
  /** Absent for a direct conversation. */
  projectId?: string | null
  conversationId: string | null
  userId: string
  initialDraft: string
  onDraft: (draft: string) => void
  onChanged: () => void
  onSent: (conversationId: string) => void
  onClose: () => void
}

/**
 * One conversation with one person, beside the list that led to it (which stays usable) from `xl`,
 * over it on smaller screens. Open until closed.
 */
export default function MessagePanel({ otherId, name, about, projectId = null, onClose, ...thread }: Props) {
  const { t } = useTranslation('admin')
  const label = t('chat.label', { name })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside
      aria-label={label}
      className="fixed inset-0 z-[4000] flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-black/10 sm:left-auto sm:w-96 xl:sticky xl:inset-auto xl:top-4 xl:z-auto xl:h-[34rem] xl:shrink-0 xl:rounded-2xl xl:shadow"
    >
      <MessageThread
        {...thread}
        autoFocus
        to={{ otherId, projectId, pinId: null }}
        header={() => (
          <header className="flex items-start justify-between gap-3 border-b border-stone-100 px-4 py-3">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-brand-primary">{name}</h2>
              <p className="truncate text-xs text-stone-500">{about}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('chat.close')}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-brand-sage"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </header>
        )}
      />
    </aside>
  )
}
