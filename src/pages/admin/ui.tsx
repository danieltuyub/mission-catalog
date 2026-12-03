import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { dangerButton, ghostButton, inputClass, primaryButton } from './styles'

export function Loading() {
  const { t } = useTranslation('admin')
  return <p className="py-10 text-center text-stone-500">{t('loading')}</p>
}

export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation('admin')
  return (
    <div role="alert" className="rounded-2xl bg-white p-6 text-sm text-red-700 shadow ring-1 ring-black/5">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${ghostButton} mt-3`}>
          {t('retry')}
        </button>
      )}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-white p-6 text-sm text-stone-500 shadow ring-1 ring-black/5">{children}</p>
}

/** At the foot of a form, before saving something far-reaching: what it will do, and the two ways out. */
export function SaveWarning({
  warnings,
  confirmLabel,
  onConfirm,
  onCancel,
  disabled,
}: {
  warnings: string[]
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation('admin')
  return (
    <div className="space-y-3 rounded-md bg-amber-50 p-3">
      <div role="alert" className="space-y-1 text-sm text-amber-900">
        {warnings.map((w) => (
          <p key={w}>{w}</p>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={disabled} className={ghostButton}>
          {t('cancel')}
        </button>
        <button type="button" onClick={onConfirm} disabled={disabled} className={primaryButton}>
          {confirmLabel}
        </button>
      </div>
    </div>
  )
}

/** A destructive button that asks for confirmation before acting: nothing here can be undone. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  disabled,
}: {
  label: string
  confirmLabel: string
  onConfirm: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation('admin')
  const [asking, setAsking] = useState(false)
  if (!asking)
    return (
      <button type="button" disabled={disabled} onClick={() => setAsking(true)} className={`${ghostButton} text-red-700`}>
        {label}
      </button>
    )
  return (
    <span className="inline-flex items-center gap-2" role="group" aria-label={t('confirm')}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setAsking(false)
          onConfirm()
        }}
        className={dangerButton}
      >
        {confirmLabel}
      </button>
      <button type="button" onClick={() => setAsking(false)} className={ghostButton}>
        {t('cancel')}
      </button>
    </span>
  )
}

/** A segmented control: the choices inside a section. */
export function Chips<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  /** Without `href`s. */
  onChange?: (v: T) => void
  /** With an `href` a chip is a link, and the group a navigation. */
  options: readonly { id: T; label: string; count?: number; href?: string }[]
}) {
  const Group = options.some((o) => o.href) ? 'nav' : 'div'
  return (
    <Group
      role={Group === 'div' ? 'group' : undefined}
      aria-label={label}
      className="inline-flex w-fit flex-wrap gap-1 rounded-full bg-stone-200/70 p-1"
    >
      {options.map((o) => {
        const active = o.id === value
        const className = `inline-flex h-8 items-center gap-2 rounded-full px-3 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sage ${
          active ? 'bg-white font-medium text-brand-primary shadow-sm' : 'text-stone-600 hover:text-brand-primary'
        }`
        const content = (
          <>
            {o.label}
            {o.count !== undefined && <span className="text-xs tabular-nums text-stone-500">{o.count}</span>}
          </>
        )
        return o.href ? (
          <a key={o.id} href={o.href} aria-current={active ? 'page' : undefined} className={className}>
            {content}
          </a>
        ) : (
          <button key={o.id} type="button" aria-pressed={active} onClick={() => onChange?.(o.id)} className={className}>
            {content}
          </button>
        )
      })}
    </Group>
  )
}

export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${inputClass} w-full sm:w-72`}
    />
  )
}
