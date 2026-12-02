import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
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

/** One block of the sheet. It reads as text until its pencil (`onEdit`) opens it. */
export function Card({
  title,
  pending,
  editing = false,
  onEdit,
  children,
}: {
  title: string
  pending?: boolean
  editing?: boolean
  /** Absent for who may not edit. */
  onEdit?: () => void
  children: ReactNode
}) {
  const { t } = useTranslation('profile')
  const id = useId()
  const section = useRef<HTMLElement>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  const was = useRef(editing)

  // Focus follows: into the first field on opening, back to the pencil on closing.
  useEffect(() => {
    if (was.current === editing) return
    was.current = editing
    if (editing) section.current?.querySelector<HTMLElement>('input:not([type="file"]), textarea')?.focus()
    else pencil.current?.focus()
  }, [editing])

  return (
    <section ref={section} aria-labelledby={id} className={`rounded-2xl bg-white p-6 shadow ${pending ? 'ring-2 ring-amber-400' : 'ring-1 ring-black/5'}`}>
      <div className="mb-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-xs font-semibold uppercase tracking-wide text-stone-500">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {pending && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">{t('changes.pending')}</span>}
          {onEdit && !editing && (
            <button
              ref={pencil}
              type="button"
              onClick={onEdit}
              aria-label={t('editCard', { title })}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] text-brand-primary ring-1 ring-black/10 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage"
            >
              <Icon name="edit" className="size-3.5" />
              {t('edit')}
            </button>
          )}
        </div>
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
 * The foot of a card's form. Open: the error, the warning before dropping a verification, or the
 * buttons (`dirty`: there is something to save). Closed: only that the changes were saved.
 */
export function SaveBar({
  status,
  editing,
  dirty,
  onCancel,
  onConfirm,
}: {
  status: CardSave
  editing: boolean
  dirty: boolean
  onCancel: () => void
  onConfirm?: () => void
}) {
  const { t } = useTranslation('profile')
  if (!editing)
    return status.done ? (
      <p role="status" className="text-sm text-green-700">
        {t('saved')}
      </p>
    ) : null
  return (
    <>
      {status.error && <ErrorText>{status.error}</ErrorText>}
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
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={status.saving} className={ghostButton}>
            {t('cancel')}
          </button>
          <button type="submit" disabled={status.saving || !dirty} className={primaryButton}>
            {status.saving ? t('saving') : t('save')}
          </button>
        </div>
      )}
    </>
  )
}

const chip = 'inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] ring-1'
const chipOn = 'bg-brand-blush font-medium text-brand-primary ring-brand-sage'
const chipOff = 'bg-white text-stone-700 ring-black/10'

const TIP_WIDTH = 256

/** The place behind a pin: shown on hover or focus, and kept open by a tap or click. */
function PlaceTip({ name, place }: { name: string; place: string }) {
  const { t } = useTranslation('profile')
  const [hovered, setHovered] = useState(false)
  const [pinned, setPinned] = useState(false)
  /** Opens leftwards where it would leave the screen. */
  const [leftwards, setLeftwards] = useState(false)
  const open = hovered || pinned
  const close = () => {
    setHovered(false)
    setPinned(false)
  }
  const show = (button: HTMLElement) => {
    setLeftwards(button.getBoundingClientRect().left + TIP_WIDTH > window.innerWidth)
    setHovered(true)
  }
  return (
    <span className="relative inline-flex" onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setHovered(false)}>
      <button
        type="button"
        aria-label={t('trainings.placeShown', { name, place })}
        aria-expanded={open}
        onClick={() => setPinned((p) => !p)}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={close}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="-mr-1.5 inline-flex size-6 items-center justify-center rounded-full text-brand-primary hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-brand-sage"
      >
        <Icon name="pines" className="size-3.5" />
      </button>
      {open && (
        <span
          aria-hidden="true"
          className={`absolute top-full z-10 mt-2 w-max max-w-64 rounded-lg bg-brand-primary px-3 py-1.5 text-xs font-normal break-words text-brand-blush shadow-lg ${leftwards ? 'right-0' : 'left-0'}`}
        >
          {place}
        </span>
      )}
    </span>
  )
}

/** Checkboxes shown as chips. Read only, just the chosen ones. */
export function CheckList({
  legend,
  icon,
  chipIcon,
  options,
  selected,
  onChange,
  readOnly,
  subheading,
  hideEmpty,
  notes,
  places,
}: {
  legend?: ReactNode
  /** A smaller legend, for a group inside another. */
  subheading?: boolean
  /** Nothing in place of the options when there are none to show. */
  hideEmpty?: boolean
  /** Beside the legend. */
  icon?: IconName
  /** In each chip, until the check takes its place. */
  chipIcon?: IconName
  options: readonly { id: string; label: string }[]
  selected: readonly string[]
  onChange: (selected: string[]) => void
  readOnly?: boolean
  /** Read only: a detail after the label of a chip, by option id. */
  notes?: Readonly<Record<string, string | number>>
  /** Read only: where it happened, behind a pin in the chip, by option id. */
  places?: Readonly<Record<string, string>>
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
        <legend className={`mb-2 flex items-center gap-2 ${subheading ? 'text-xs text-stone-500' : 'text-[13px] font-medium text-stone-700'}`}>
          {icon && <Icon name={icon} />}
          {legend}
        </legend>
      )}
      {shown.length === 0 && hideEmpty ? null : shown.length === 0 ? (
        <p className="text-sm text-stone-500">{t(options.length === 0 ? 'skills.none' : 'skills.noneHeld')}</p>
      ) : readOnly ? (
        <ul className="flex flex-wrap gap-2">
          {shown.map((o) => (
            <li key={o.id} className={`${chip} ${chipOn}`}>
              {mark(true)}
              {o.label}
              {notes?.[o.id] !== undefined && <span className="font-normal tabular-nums text-stone-600">· {notes[o.id]}</span>}
              {places?.[o.id] && <PlaceTip name={o.label} place={places[o.id]} />}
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
