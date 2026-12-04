import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Project } from '../types'
import HomeProjectCard from './HomeProjectCard'

/** Up to this many fit side by side; more of them go in a carousel. */
const IN_VIEW = 3

/** Pixels between cards (`gap-5`). */
const GAP = 20

const arrow =
  'absolute top-1/2 z-10 hidden size-14 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-brand-primary text-brand-blush shadow-lg shadow-brand-primary/25 transition-[background-color,color,opacity] hover:bg-brand-sage hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage aria-disabled:cursor-default aria-disabled:opacity-25 aria-disabled:hover:bg-brand-primary aria-disabled:hover:text-brand-blush motion-reduce:transition-none md:flex'

/**
 * The chosen projects: a grid, or from the fourth on a carousel moved by hand: arrows at its sides (from `md`),
 * the position marks below, swipe or keyboard.
 */
export default function HomeProjects({ projects }: { projects: Project[] }) {
  const { t } = useTranslation('home')
  const list = useRef<HTMLUListElement>(null)
  const sliding = projects.length > IN_VIEW
  /** Screenfuls, and the one in view. */
  const [position, setPosition] = useState(() => ({ page: 0, pages: Math.ceil(projects.length / IN_VIEW) }))
  const { page, pages } = position

  const measure = useCallback(() => {
    const el = list.current
    if (!el || el.clientWidth === 0) return
    // A hair less than the exact count: rounding of the card widths must not add an empty screenful.
    const count = Math.max(Math.ceil((el.scrollWidth + GAP) / (el.clientWidth + GAP) - 0.05), 1)
    const max = el.scrollWidth - el.clientWidth
    const current = max > 0 ? Math.round((el.scrollLeft / max) * (count - 1)) : 0
    setPosition((prev) => (prev.page === current && prev.pages === count ? prev : { page: current, pages: count }))
  }, [])

  useEffect(() => {
    if (!sliding) return
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [sliding, projects, measure])

  /** The screenfuls are spread over the whole scroll; the snap points settle on a card. */
  const goTo = (target: number) => {
    const el = list.current
    if (!el || pages < 2) return
    el.scrollTo?.({ left: ((el.scrollWidth - el.clientWidth) * target) / (pages - 1) })
    // Without a measurable layout there is no scroll to read the position from.
    if (el.clientWidth === 0) setPosition({ page: target, pages })
  }

  return (
    <div className="space-y-5">
      <div className="relative">
        <ul
          ref={list}
          onScroll={sliding ? measure : undefined}
          className={
            sliding
              ? '-m-1 flex snap-x snap-mandatory scroll-px-1 gap-5 overflow-x-auto p-1 [scrollbar-width:none] motion-safe:scroll-smooth [&::-webkit-scrollbar]:hidden'
              : 'grid gap-5 sm:grid-cols-2 lg:grid-cols-3'
          }
        >
          {projects.map((p) => (
            <li key={p.id} className={sliding ? 'shrink-0 basis-[85%] snap-start sm:basis-[calc((100%-1.25rem)/2)] lg:basis-[calc((100%-2.5rem)/3)]' : undefined}>
              <HomeProjectCard project={p} />
            </li>
          ))}
        </ul>
        {sliding &&
          ([-1, 1] as const).map((direction) => {
            const disabled = direction < 0 ? page <= 0 : page >= pages - 1
            return (
              <button
                key={direction}
                type="button"
                // `aria-disabled` keeps the focus on the arrow that reaches the end.
                aria-disabled={disabled}
                aria-label={t(direction < 0 ? 'projects.previous' : 'projects.next')}
                onClick={() => !disabled && goTo(page + direction)}
                // In the margin of the page column, clear of the cards.
                className={`${arrow} ${direction < 0 ? '-left-[4.5rem]' : '-right-[4.5rem]'}`}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={direction < 0 ? 'M19 12H5M11 6l-6 6 6 6' : 'M5 12h14M13 6l6 6-6 6'} />
                </svg>
              </button>
            )
          })}
      </div>
      {sliding && pages > 1 && (
        <div className="flex justify-center">
          {Array.from({ length: pages }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t('projects.goTo', { n: i + 1, total: pages })}
              aria-current={i === page ? 'true' : undefined}
              onClick={() => goTo(i)}
              className="group flex h-8 min-w-6 cursor-pointer items-center justify-center px-1 focus-visible:outline-2 focus-visible:outline-brand-sage"
            >
              <span className={`h-2 rounded-full transition-[width,background-color] motion-reduce:transition-none ${i === page ? 'w-7 bg-brand-primary' : 'w-2 bg-stone-300 group-hover:bg-brand-sage'}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
