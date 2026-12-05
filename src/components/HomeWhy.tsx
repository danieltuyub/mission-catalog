import { useTranslation } from 'react-i18next'
import { sectionTitle } from './homeStyles'

/** The three reasons, in reading order, each with its icon (stroked, 24×24). */
const REASONS = [
  // A question: who is near, where help is needed.
  { id: 'problem', icon: 'M9.1 9a3 3 0 1 1 4.4 2.65c-.96.5-1.5 1.2-1.5 2.35M12 18h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z' },
  // A pin: communities made visible.
  { id: 'answer', icon: 'M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
  // A heart: walking together.
  { id: 'belief', icon: 'M12 20s-8-4.7-8-10.5A4.5 4.5 0 0 1 12 6.7a4.5 4.5 0 0 1 8 2.8C20 15.3 12 20 12 20z' },
] as const

/** "Por qué existe este sitio": need, response and belief as three cards along a dotted line. */
export default function HomeWhy() {
  const { t } = useTranslation('home')
  return (
    <>
      <h2 className={`${sectionTitle} text-center text-brand-primary`}>{t('why.title')}</h2>
      <div className="relative mt-8">
        {/* The line joining the icons: down the middle when stacked, across them side by side. */}
        <span aria-hidden="true" className="pointer-events-none absolute bottom-1/4 left-1/2 top-7 -translate-x-1/2 border-l-4 border-dotted border-brand-sage md:inset-x-[16%] md:bottom-auto md:top-[1.625rem] md:translate-x-0 md:border-l-0 md:border-t-4" />
        <ol className="relative grid gap-8 md:grid-cols-3 md:gap-6">
          {REASONS.map(({ id, icon }) => (
            <li key={id} className="relative flex flex-col items-center text-center">
              <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-brand-primary text-brand-blush ring-8 ring-brand-blush">
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
              </span>
              <div className="mt-4 w-full max-w-md flex-1 rounded-3xl bg-white p-6 shadow ring-1 ring-black/5">
                <h3 className="text-lg font-semibold text-brand-primary">{t(`why.${id}Title`)}</h3>
                <p className="mt-2 leading-relaxed text-stone-600">{t(`why.${id}`)}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
