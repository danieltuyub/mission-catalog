import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Loadable } from '../../hooks/useLoad'
import { ghostButton, primaryButton } from '../../pages/admin/styles'
import type { CardSave } from './useCardSave'

export interface CardProps {
  userId: string
  readOnly: boolean
  /** For validators: what the card holds waits for a verification. */
  pending?: boolean
}

export function Card({ title, pending, children }: { title: string; pending?: boolean; children: ReactNode }) {
  const { t } = useTranslation('profile')
  const id = useId()
  return (
    <section aria-labelledby={id} className={`rounded-2xl bg-white p-6 shadow ${pending ? 'ring-2 ring-amber-400' : 'ring-1 ring-black/5'}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          {title}
        </h2>
        {pending && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">{t('changes.pending')}</span>}
      </div>
      {children}
    </section>
  )
}

/** Shows `children` once the data is there; before that, the wait or the failure. */
export function Loaded<T>({ state, children }: { state: Loadable<T>; children: (data: T) => ReactNode }) {
  const { t } = useTranslation('profile')
  if (state.error)
    return (
      <div role="alert" className="text-sm text-red-700">
        <p>{state.error}</p>
        <button type="button" onClick={state.reload} className={`${ghostButton} mt-3`}>
          {t('retry')}
        </button>
      </div>
    )
  if (state.data === undefined) return <p className="py-4 text-center text-sm text-stone-500">{t('loading')}</p>
  return <>{children(state.data)}</>
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-red-700">
      {children}
    </p>
  )
}

/** The foot of a card's form: the result, the warning before dropping a verification, and the button. */
export function SaveBar({ status, onConfirm }: { status: CardSave; onConfirm?: () => void }) {
  const { t } = useTranslation('profile')
  return (
    <>
      {status.error && <ErrorText>{status.error}</ErrorText>}
      {status.done && (
        <p role="status" className="text-sm text-green-700">
          {t('saved')}
        </p>
      )}
      {status.asking ? (
        <div className="space-y-3 rounded-md bg-amber-50 p-3">
          <p role="alert" className="text-sm text-amber-900">
            {t('revalidate')}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={status.cancel} className={ghostButton}>
              {t('cancel')}
            </button>
            <button type="button" onClick={onConfirm} className={primaryButton}>
              {t('saveAnyway')}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex justify-end">
          <button type="submit" disabled={status.saving} className={primaryButton}>
            {status.saving ? t('saving') : t('save')}
          </button>
        </div>
      )}
    </>
  )
}

export function CheckList({
  legend,
  options,
  selected,
  onChange,
}: {
  legend?: string
  options: readonly { id: string; label: string }[]
  selected: readonly string[]
  onChange: (selected: string[]) => void
}) {
  const { t } = useTranslation('profile')
  return (
    <fieldset>
      {legend && <legend className="mb-2 text-sm font-medium text-stone-700">{legend}</legend>}
      {options.length === 0 ? (
        <p className="text-sm text-stone-500">{t('skills.none')}</p>
      ) : (
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {options.map((o) => (
            <label key={o.id} className="inline-flex items-center gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={selected.includes(o.id)}
                onChange={(e) => onChange(e.target.checked ? [...selected, o.id] : selected.filter((id) => id !== o.id))}
                className="size-4 accent-brand-primary"
              />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </fieldset>
  )
}
