import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Loadable } from '../../hooks/useLoad'
import Icon, { type IconName } from '../../pages/admin/Icon'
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

/**
 * The foot of a card's form: the result, the warning before dropping a verification, and the button.
 * `dirty`: there is something to save. With nothing to say either, it takes no room.
 */
export function SaveBar({ status, dirty, onConfirm }: { status: CardSave; dirty: boolean; onConfirm?: () => void }) {
  const { t } = useTranslation('profile')
  const done = status.done && !dirty
  if (!dirty && !done && !status.asking && !status.error) return null
  return (
    <>
      {status.error && <ErrorText>{status.error}</ErrorText>}
      {done && (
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
        (dirty || status.saving) && (
          <div className="flex justify-end">
          <button type="submit" disabled={status.saving} className={primaryButton}>
            {status.saving ? t('saving') : t('save')}
          </button>
          </div>
        )
      )}
    </>
  )
}

const chip = 'inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] ring-1'
const chipOn = 'bg-brand-blush font-medium text-brand-primary ring-brand-sage'
const chipOff = 'bg-white text-stone-700 ring-black/10'

/** Checkboxes shown as chips. Read only, just the chosen ones. */
export function CheckList({
  legend,
  icon,
  chipIcon,
  options,
  selected,
  onChange,
  readOnly,
}: {
  legend?: string
  /** Beside the legend. */
  icon?: IconName
  /** In each chip, until the check takes its place. */
  chipIcon?: IconName
  options: readonly { id: string; label: string }[]
  selected: readonly string[]
  onChange: (selected: string[]) => void
  readOnly?: boolean
}) {
  const { t } = useTranslation('profile')
  const shown = readOnly ? options.filter((o) => selected.includes(o.id)) : options
  const mark = (on: boolean) => {
    const name = on ? 'check' : chipIcon
    return name && <Icon name={name} className="size-3.5" />
  }
  return (
    <fieldset>
      {legend && (
        <legend className="mb-2 flex items-center gap-2 text-[13px] font-medium text-stone-700">
          {icon && <Icon name={icon} />}
          {legend}
        </legend>
      )}
      {shown.length === 0 ? (
        <p className="text-sm text-stone-500">{t(options.length === 0 ? 'skills.none' : 'skills.noneHeld')}</p>
      ) : readOnly ? (
        <ul className="flex flex-wrap gap-2">
          {shown.map((o) => (
            <li key={o.id} className={`${chip} ${chipOn}`}>
              {mark(true)}
              {o.label}
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap gap-2">
          {shown.map((o) => {
            const on = selected.includes(o.id)
            return (
              <label
                key={o.id}
                className={`${chip} ${on ? chipOn : `${chipOff} hover:bg-brand-blush/40`} cursor-pointer has-[:disabled]:cursor-default has-[:disabled]:opacity-60 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-sage`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={(e) => onChange(e.target.checked ? [...selected, o.id] : selected.filter((id) => id !== o.id))}
                  className="sr-only"
                />
                {mark(on)}
                {o.label}
              </label>
            )
          })}
        </div>
      )}
    </fieldset>
  )
}
