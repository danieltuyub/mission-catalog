import { useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminSection } from '../../hooks/useRoute'
import { loadMenuCollapsed, saveMenuCollapsed } from '../../services/adminMenuStorage'
import type { AdminTab } from '../../services/adminTabs'
import Icon from './Icon'

export interface NavBadge {
  count: number
  label: string
}

interface Props {
  tabs: readonly AdminTab[]
  current: AdminSection
  badges: Partial<Record<AdminSection, NavBadge>>
}

/** Tailwind's `xl`: from here the menu starts open. */
const WIDE = '(min-width: 1280px)'

function subscribeWide(onChange: () => void) {
  const query = window.matchMedia?.(WIDE)
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

const isWide = () => window.matchMedia?.(WIDE).matches ?? true

const fade = 'transition-opacity duration-200 motion-reduce:transition-none'

function CountBadge({ count, label, collapsed }: NavBadge & { collapsed: boolean }) {
  return (
    <span
      aria-label={label}
      className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white ${
        collapsed ? 'lg:absolute lg:right-0 lg:top-0' : ''
      }`}
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

/**
 * The admin menu: a button that unfolds it on narrow screens; from `lg` a sidebar that collapses to its
 * icons. Until the user chooses, it is collapsed below `xl`.
 */
export default function AdminNav({ tabs, current, badges }: Props) {
  const { t } = useTranslation('admin')
  /** The unfolded menu of narrow screens. */
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState(loadMenuCollapsed)
  const wide = useSyncExternalStore(subscribeWide, isWide)
  const collapsed = chosen ?? !wide
  const toggleLabel = t(collapsed ? 'menu.expand' : 'menu.collapse')

  function toggle() {
    setChosen(!collapsed)
    saveMenuCollapsed(!collapsed)
  }

  // Consecutive tabs of one group share its caption.
  const groups: { id: AdminTab['group']; tabs: AdminTab[] }[] = []
  for (const tab of tabs) {
    const last = groups.at(-1)
    if (last && last.id === tab.group) last.tabs.push(tab)
    else groups.push({ id: tab.group, tabs: [tab] })
  }
  const hidesBadge = Object.entries(badges).some(([id, badge]) => id !== current && badge.count > 0)

  return (
    <nav
      aria-label={t('title')}
      className={`mb-4 transition-[width] duration-200 ease-out motion-reduce:transition-none lg:mb-0 lg:shrink-0 lg:self-start ${collapsed ? 'lg:w-14' : 'lg:w-52'}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="admin-menu"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-full items-center gap-3 rounded-2xl bg-white px-4 text-sm font-medium text-brand-primary shadow ring-1 ring-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage lg:hidden"
      >
        <Icon name={current} />
        <span className="flex-1 text-left">{t(`tabs.${current}`)}</span>
        {hidesBadge && <span className="size-2 rounded-full bg-rose-500" />}
        <Icon name="down" className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {/* Narrow screens animate the height; `invisible` keeps the folded links out of reach. */}
      <div
        id="admin-menu"
        className={`grid rounded-2xl bg-white shadow ring-1 ring-black/5 transition-[grid-template-rows,margin-top,opacity,visibility] duration-200 ease-out motion-reduce:transition-none lg:visible lg:mt-0 lg:grid-rows-[1fr] lg:opacity-100 ${
          open ? 'visible mt-2 grid-rows-[1fr] opacity-100' : 'invisible mt-0 grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="p-2">
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={toggleLabel}
              title={toggleLabel}
              onClick={toggle}
              className="hidden h-10 w-full items-center justify-end rounded-lg px-[0.6875rem] text-stone-500 hover:bg-stone-100 hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage lg:flex"
            >
              <Icon name="collapse" className={`size-[1.125rem] transition-transform duration-200 motion-reduce:transition-none ${collapsed ? 'rotate-180' : ''}`} />
            </button>
            {groups.map(({ id: group, tabs: grouped }) => (
              <div key={group ?? 'home'}>
                {group && (
                  // Same height either way, so the icons do not jump: the caption turns into a line.
                  <p className="relative whitespace-nowrap px-3 pb-1 pt-3 text-xs text-stone-500">
                    <span className={`${fade} ${collapsed ? 'lg:opacity-0' : ''}`}>{t(`menu.groups.${group}`)}</span>
                    <span aria-hidden="true" className={`absolute inset-x-2 top-1/2 hidden h-px bg-stone-200 lg:block ${fade} ${collapsed ? 'opacity-100' : 'opacity-0'}`} />
                  </p>
                )}
                <ul>
                  {grouped.map(({ id }) => {
                    const active = id === current
                    const badge = badges[id]
                    return (
                      <li key={id}>
                        <a
                          href={`#/admin/${id}`}
                          title={t(`tabs.${id}`)}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                          className={`relative flex h-10 items-center gap-3 rounded-lg px-[0.6875rem] text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage ${
                            active ? 'bg-brand-blush font-medium text-brand-primary' : 'text-stone-600 hover:bg-brand-blush/50 hover:text-brand-primary'
                          }`}
                        >
                          <Icon name={id} className="size-[1.125rem]" />
                          {/* Faded, not removed: it still names the link. */}
                          <span className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${fade} ${collapsed ? 'lg:opacity-0' : ''}`}>{t(`tabs.${id}`)}</span>
                          {badge && badge.count > 0 && <CountBadge {...badge} collapsed={collapsed} />}
                        </a>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </nav>
  )
}
