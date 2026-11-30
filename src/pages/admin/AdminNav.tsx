import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AdminSection } from '../../hooks/useRoute'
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

function CountBadge({ count, label }: NavBadge) {
  return (
    <span
      aria-label={label}
      className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-semibold leading-none text-white lg:absolute lg:-right-1 lg:-top-1 xl:static"
    >
      {count > 9 ? '9+' : count}
    </span>
  )
}

/**
 * The admin menu: a button that unfolds it on narrow screens, a rail of icons on medium ones and the
 * full sidebar from `xl`.
 */
export default function AdminNav({ tabs, current, badges }: Props) {
  const { t } = useTranslation('admin')
  const [open, setOpen] = useState(false)
  // Consecutive tabs of one group share its caption.
  const groups: { id: AdminTab['group']; tabs: AdminTab[] }[] = []
  for (const tab of tabs) {
    const last = groups.at(-1)
    if (last && last.id === tab.group) last.tabs.push(tab)
    else groups.push({ id: tab.group, tabs: [tab] })
  }
  const hidesBadge = Object.entries(badges).some(([id, badge]) => id !== current && badge.count > 0)

  return (
    <nav aria-label={t('title')} className="mb-4 lg:mb-0 lg:self-start">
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
        <Icon name="down" />
      </button>
      <div id="admin-menu" className={`${open ? 'block' : 'hidden'} mt-2 rounded-2xl bg-white p-2 shadow ring-1 ring-black/5 lg:mt-0 lg:block`}>
        {groups.map(({ id: group, tabs: grouped }) => (
          <div key={group ?? 'home'} className={group ? 'lg:mt-2 lg:border-t lg:border-stone-100 lg:pt-2 xl:mt-0 xl:border-0 xl:pt-0' : undefined}>
            {group && <p className="px-3 pb-1 pt-3 text-xs text-stone-500 lg:hidden xl:block">{t(`menu.groups.${group}`)}</p>}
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
                      className={`relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage lg:justify-center lg:px-0 xl:justify-start xl:px-3 ${
                        active ? 'bg-brand-blush font-medium text-brand-primary' : 'text-stone-600 hover:bg-brand-blush/50 hover:text-brand-primary'
                      }`}
                    >
                      <Icon name={id} className="size-[1.125rem]" />
                      <span className="min-w-0 flex-1 truncate lg:sr-only xl:not-sr-only xl:flex-1">{t(`tabs.${id}`)}</span>
                      {badge && badge.count > 0 && <CountBadge {...badge} />}
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </nav>
  )
}
