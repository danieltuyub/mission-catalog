import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { fold } from '../services/textFold'

export interface ComboOption {
  value: string
  label: string
}

interface Props {
  id: string
  /** What the input shows. The parent owns it. */
  text: string
  onText: (text: string) => void
  /** An option was chosen. */
  onPick: (value: string) => void
  options: readonly ComboOption[]
  inputClassName: string
  placeholder?: string
  required?: boolean
  maxLength?: number
  /** Name of the list for screen readers. */
  listLabel: string
  'aria-label'?: string
}

/** Pixels: the tallest the list gets, the shortest it shrinks to, and its distance to the input and the edge. */
const MAX_HEIGHT = 224
const MIN_HEIGHT = 96
const GAP = 8

/** The room above and below `el` that no scrolling or clipping ancestor hides. */
function roomAround(el: HTMLElement) {
  let top = 0
  let bottom = window.innerHeight
  for (let parent = el.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent)
    if (!overflowY || overflowY === 'visible') continue
    const box = parent.getBoundingClientRect()
    top = Math.max(top, box.top)
    bottom = Math.min(bottom, box.bottom)
  }
  const box = el.getBoundingClientRect()
  return { above: box.top - top - GAP, below: bottom - box.bottom - GAP }
}

/** Text input with a searchable list (ignores accents and case): for choices too many for a plain select. */
export default function Combobox({
  id,
  text,
  onText,
  onPick,
  options,
  inputClassName,
  placeholder,
  required,
  maxLength,
  listLabel,
  'aria-label': ariaLabel,
}: Props) {
  const { t } = useTranslation()
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const wanted = fold(text)
  // What starts with the text first, then what only contains it.
  const shown = wanted
    ? [
        ...options.filter((o) => fold(o.label).startsWith(wanted)),
        ...options.filter((o) => !fold(o.label).startsWith(wanted) && fold(o.label).includes(wanted)),
      ]
    : options
  const current = Math.min(active, Math.max(shown.length - 1, 0))

  // The list opens where it fits, so that a scrolling dialog around it never has to move. Decided on
  // opening only: it does not change sides while the text narrows it.
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [place, setPlace] = useState({ up: false, height: MAX_HEIGHT })
  useLayoutEffect(() => {
    if (!open || !input.current || !list.current) return
    const { above, below } = roomAround(input.current)
    const up = below < Math.min(list.current.scrollHeight, MAX_HEIGHT) && above > below
    setPlace({ up, height: Math.max(Math.min(up ? above : below, MAX_HEIGHT), MIN_HEIGHT) })
  }, [open])

  const pick = (option: ComboOption) => {
    onPick(option.value)
    setOpen(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(Math.max(Math.min(i, shown.length - 1) + (e.key === 'ArrowDown' ? 1 : -1), 0), shown.length - 1))
    } else if (e.key === 'Enter' && open && shown[current]) {
      e.preventDefault()
      pick(shown[current])
    } else if (e.key === 'Escape' && open) {
      // Closes the list, not the dialog around it.
      e.stopPropagation()
      setOpen(false)
    }
  }

  return (
    <div className="relative">
      <input
        ref={input}
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[current] ? `${listId}-${current}` : undefined}
        aria-label={ariaLabel}
        autoComplete="off"
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          onText(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={inputClassName}
      />
      {open && (
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={listLabel}
          style={{ maxHeight: place.height }}
          className={`absolute z-20 w-full overflow-y-auto rounded-md bg-white py-1 text-sm text-gray-900 shadow-lg ring-1 ring-black/10 ${place.up ? 'bottom-full mb-1' : 'mt-1'}`}
        >
          {shown.length === 0 && <li className="px-3 py-2 text-gray-500">{t('noResults')}</li>}
          {shown.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === current}
              // Before the input loses focus, so the choice is not lost.
              onMouseDown={(e) => {
                e.preventDefault()
                pick(o)
              }}
              className={`cursor-pointer px-3 py-1.5 ${i === current ? 'bg-brand-blush' : 'hover:bg-stone-50'}`}
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
