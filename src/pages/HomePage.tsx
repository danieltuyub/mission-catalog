import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import HeroMap from '../components/HeroMap'
import HomeBackdrop from '../components/HomeBackdrop'
import HomeMap from '../components/HomeMap'
import HomeProjects from '../components/HomeProjects'
import { sectionTitle } from '../components/homeStyles'
import HomeVideoBand from '../components/HomeVideoBand'
import HomeWhy from '../components/HomeWhy'
import RouteThread from '../components/RouteThread'
import { getActiveHomeVideo, listHomeProjects, type HomeVideo } from '../services/home'
import { localized } from '../services/localized'
import { listSisterSites, siteInitials, type SisterSite } from '../services/sisterSites'
import type { Project } from '../types'

const primaryLink =
  'inline-block rounded-full bg-brand-primary px-6 py-2.5 text-sm font-medium text-brand-blush transition-colors hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none'
const secondaryLink =
  'inline-block rounded-full bg-white px-6 py-2.5 text-sm text-brand-primary ring-1 ring-black/10 transition-colors hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none'

/** Rings spreading from the closing pin, fainter the farther out: «you are here». */
const RINGS = ['size-40 opacity-15', 'size-72 opacity-10', 'size-[28rem] opacity-[0.07]', 'size-[40rem] opacity-[0.04]']

/** Faint pins behind the projects, near the edges so the cards stay clear. */
const PROJECT_PINS = ['left-[3%] top-[22%] size-12', 'left-[9%] bottom-[8%] size-6', 'right-[4%] top-[38%] size-8', 'right-[8%] bottom-[10%] size-14']

/** The page column, inside a band that spans the whole width. */
const column = 'mx-auto w-[94%] md:w-4/5'

function Band({ id, title, subtitle, action, children }: { id: string; title: string; subtitle: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="relative pb-14 md:pb-20">
      <HomeBackdrop pins={PROJECT_PINS} />
      <RouteThread />
      <div className={`${column} relative space-y-6 pt-8`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id={id} className={`${sectionTitle} text-brand-primary`}>
              {title}
            </h2>
            <p className="mt-1 text-stone-600">{subtitle}</p>
          </div>
          {action}
        </div>
        {children}
      </div>
    </section>
  )
}

/** The landing page in full-width bands: mission, map, why, video, chosen projects, the closing and sister sites. */
export default function HomePage() {
  const { t } = useTranslation('home')
  /** The video, the projects and the sister sites are extras: while loading, empty or failed their section is not there. */
  const [video, setVideo] = useState<HomeVideo | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [sites, setSites] = useState<SisterSite[]>([])

  useEffect(() => {
    let cancelled = false
    getActiveHomeVideo().then(
      (v) => !cancelled && setVideo(v),
      () => {},
    )
    listHomeProjects().then(
      (list) => !cancelled && setProjects(list),
      () => {},
    )
    listSisterSites().then(
      // Whoever manages them also reads the hidden ones.
      (list) => !cancelled && setSites(list.filter((site) => site.active)),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div>
      <div className="relative overflow-hidden">
        <HeroMap />
        <div className={`${column} relative pb-20 pt-12 text-center md:pb-24 md:pt-20`}>
          <div className="mx-auto max-w-3xl">
            <h1 className="text-balance text-4xl font-semibold tracking-tight text-brand-primary md:text-5xl">{t('mission.title')}</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-stone-600">{t('mission.text')}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <a href="#/mapa" className={primaryLink}>
                {t('mission.map')}
              </a>
              <a href="#/proyectos" className={secondaryLink}>
                {t('mission.projects')}
              </a>
            </div>
          </div>
        </div>
      </div>

      <section aria-labelledby="home-map">
        <RouteThread start />
        {/* The route ends on this card, which rests half on the map. Under the thread, so its last dot sits on the edge. */}
        <div className="relative z-[5] -mb-8 -mt-1.5 flex justify-center md:-mb-10">
          <h2 id="home-map" className={`${sectionTitle} w-fit max-w-[94%] rounded-3xl bg-white px-6 py-4 text-center text-brand-primary shadow-lg shadow-brand-primary/15 ring-1 ring-black/5 md:px-10 md:py-5`}>
            {t('map.title')}
          </h2>
        </div>
        {/* `isolate` keeps Leaflet's z-indexes under the navbar and its menus. */}
        <div className="home-map relative isolate h-[70svh] max-h-[760px] min-h-[360px]">
          {/* Away from the zoom buttons (top left) and the attribution (bottom right). */}
          <a
            href="#/mapa"
            aria-label={t('map.open')}
            title={t('map.open')}
            className="absolute right-3 top-12 z-[1000] md:top-3 flex size-11 items-center justify-center rounded-full bg-white text-brand-primary shadow-md ring-1 ring-black/10 transition-colors hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary motion-reduce:transition-none"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </a>
          <HomeMap />
        </div>
      </section>

      <div className="bg-brand-blush pb-14 md:pb-20">
        <RouteThread />
        <div className={`${column} pt-8`}>
          <HomeWhy />
        </div>
      </div>

      {video && <HomeVideoBand video={video} />}

      {projects.length > 0 && (
        <Band
          id="home-projects"
          title={t('projects.title')}
          subtitle={t('projects.subtitle')}
          action={
            <a href="#/proyectos" className={secondaryLink}>
              {t('projects.all')}
            </a>
          }
        >
          <HomeProjects projects={projects} />
        </Band>
      )}

      {/* The route ends here, on the logo's pin. */}
      <section aria-labelledby="home-closing" className="relative bg-brand-blush pb-14 text-center md:pb-20">
        {/* Clipped on their own: the section must let the thread reach above it. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {RINGS.map((ring) => (
            // Centred on the pin: the thread's box, the gap and half the pin below the top.
            <span key={ring} className={`absolute left-1/2 top-[4.5rem] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-primary md:top-[5.25rem] ${ring}`} />
          ))}
        </div>
        <RouteThread />
        <span aria-hidden="true" className="relative mx-auto mt-3 flex size-16 items-center justify-center rounded-full bg-brand-primary shadow-lg shadow-brand-primary/25">
          <svg viewBox="0 0 24 24" className="size-8 fill-brand-blush">
            <path d="M12 2C8.1 2 5 5 5 8.800 5 14 12 22 12 22s7-8 7-13.200C19 5 15.900 2 12 2zm0 9.500a2.700 2.700 0 1 1 0-5.400 2.700 2.700 0 0 1 0 5.400z" />
          </svg>
        </span>
        <h2 id="home-closing" className={`${sectionTitle} relative mt-5 text-brand-primary`}>
          {t('closing.title')}
        </h2>
        <p className="relative mx-auto mt-3 w-[94%] max-w-xl text-balance text-lg text-brand-primary/80">{t('closing.text')}</p>
        <a href="#/mapa" className={`${primaryLink} relative mt-7`}>
          {t('closing.map')}
        </a>
      </section>

      {/* Off the route: no thread. A soft green band between the pink closing and the dark footer. */}
      {sites.length > 0 && (
        <section aria-labelledby="home-sisters" className="bg-brand-sage/10 py-12 md:py-16">
          {/* The title on the left, the cards stacked on the right; one above the other on narrow screens. */}
          <div className={`${column} grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-12`}>
            <div className="text-center lg:text-left">
              <h2 id="home-sisters" className="text-balance text-2xl font-semibold tracking-tight text-brand-primary">
                {t('sisters.title')}
              </h2>
              <p className="mt-2 text-balance text-stone-600">{t('sisters.subtitle')}</p>
            </div>
            <ul className="space-y-5">
              {sites.map((site) => (
                <li key={site.id}>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative flex h-full flex-col items-center gap-5 overflow-hidden rounded-3xl text-center sm:flex-row sm:text-left bg-white p-6 shadow ring-1 ring-black/5 transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none"
                  >
                    {/* The dotted ground and pin of the video band, barely there. */}
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(var(--color-brand-sage)_1px,transparent_1px)] opacity-40 [background-size:16px_16px] [mask-image:linear-gradient(to_right,transparent,black)]" />
                    <svg viewBox="0 0 24 24" aria-hidden="true" className="pointer-events-none absolute -bottom-5 right-1/4 size-24 fill-brand-sage opacity-10">
                      <path d="M12 2C8.1 2 5 5 5 8.8 5 14 12 22 12 22s7-8 7-13.2C19 5 15.9 2 12 2zm0 9.5a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4z" />
                    </svg>
                    <span aria-hidden="true" className="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-primary text-lg font-semibold text-brand-blush">
                      {siteInitials(site.name)}
                    </span>
                    <span className="relative min-w-0 flex-1">
                      <span className="block text-xs font-medium uppercase tracking-wide text-stone-500">{t('sisters.label')}</span>
                      <span className="block text-lg font-semibold text-brand-primary">{site.name}</span>
                      <span className="mt-1 block text-sm text-stone-600">{localized(site.descriptionEs, site.descriptionEn)}</span>
                    </span>
                    <span className="relative inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-brand-primary ring-1 ring-black/10 transition-colors group-hover:bg-brand-blush motion-reduce:transition-none">
                      {t('sisters.visit')}
                      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7 17L17 7M9 7h8v8" />
                      </svg>
                    </span>
                    <span className="sr-only">{t('sisters.newTab')}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  )
}
