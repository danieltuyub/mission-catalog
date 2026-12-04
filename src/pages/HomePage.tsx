import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import HomeMap from '../components/HomeMap'
import HomeProjects from '../components/HomeProjects'
import HomeVideoBand from '../components/HomeVideoBand'
import RouteThread from '../components/RouteThread'
import { getActiveHomeVideo, listHomeProjects, type HomeVideo } from '../services/home'
import type { Project } from '../types'

const SISTER_SITES = [{ name: 'The Last Reformation', initials: 'TLR', url: 'https://thelastreformation.com', key: 'sisters.tlr' }] as const

const primaryLink =
  'inline-block rounded-full bg-brand-primary px-6 py-2.5 text-sm font-medium text-brand-blush transition-colors hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none'
const secondaryLink =
  'inline-block rounded-full bg-white px-6 py-2.5 text-sm text-brand-primary ring-1 ring-black/10 transition-colors hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none'

/** The page column, inside a band that spans the whole width. */
const column = 'mx-auto w-[94%] md:w-4/5'

function Band({ id, title, action, tone = '', children }: { id: string; title: string; action?: ReactNode; tone?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`pb-14 md:pb-20 ${tone}`}>
      <RouteThread />
      <div className={`${column} space-y-6 pt-8`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={id} className="text-2xl font-semibold tracking-tight text-brand-primary">
            {title}
          </h2>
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
  /** The video and the projects are extras: while loading, empty or failed their section is not there. */
  const [video, setVideo] = useState<HomeVideo | null>(null)
  const [projects, setProjects] = useState<Project[]>([])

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
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div>
      <div className={`${column} pb-20 pt-12 text-center md:pb-24 md:pt-20`}>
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

      <section aria-labelledby="home-map" className="bg-brand-sage/15">
        <RouteThread start />
        <div className={`${column} flex flex-wrap items-center justify-between gap-3 pb-5 pt-6`}>
          <h2 id="home-map" className="text-2xl font-semibold tracking-tight text-brand-primary">
            {t('map.title')}
          </h2>
          <a href="#/mapa" className={secondaryLink}>
            {t('map.open')}
          </a>
        </div>
        {/* `isolate` keeps Leaflet's z-indexes under the navbar and its menus. */}
        <div className="isolate h-[70svh] max-h-[760px] min-h-[360px]">
          <HomeMap />
        </div>
      </section>

      <div className="bg-brand-blush pb-14 md:pb-20">
        <RouteThread />
        <div className={`${column} pt-8`}>
          <div className="mx-auto max-w-2xl space-y-4 text-center leading-relaxed text-brand-primary">
            <h2 className="text-2xl font-semibold tracking-tight">{t('why.title')}</h2>
            <p>{t('why.problem')}</p>
            <p>{t('why.answer')}</p>
            <p>{t('why.belief')}</p>
          </div>
        </div>
      </div>

      {video && <HomeVideoBand video={video} />}

      {projects.length > 0 && (
        <Band
          id="home-projects"
          title={t('projects.title')}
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
      <section aria-labelledby="home-closing" className="bg-brand-blush pb-14 text-center md:pb-20">
        <RouteThread />
        <span aria-hidden="true" className="mx-auto mt-3 flex size-16 items-center justify-center rounded-full bg-brand-primary shadow-lg shadow-brand-primary/25">
          <svg viewBox="0 0 24 24" className="size-8 fill-brand-blush">
            <path d="M12 2C8.1 2 5 5 5 8.800 5 14 12 22 12 22s7-8 7-13.200C19 5 15.900 2 12 2zm0 9.500a2.700 2.700 0 1 1 0-5.400 2.700 2.700 0 0 1 0 5.400z" />
          </svg>
        </span>
        <h2 id="home-closing" className="mt-5 text-3xl font-semibold tracking-tight text-brand-primary md:text-4xl">
          {t('closing.title')}
        </h2>
        <a href="#/mapa" className={`${primaryLink} mt-7`}>
          {t('closing.map')}
        </a>
      </section>

      {/* Off the route: no thread. */}
      <section aria-labelledby="home-sisters" className="py-12 md:py-16">
        <h2 id="home-sisters" className="sr-only">
          {t('sisters.title')}
        </h2>
        <ul className={`${column} flex flex-wrap justify-center gap-5`}>
          {SISTER_SITES.map((site) => (
            <li key={site.url} className="w-full max-w-3xl flex-1 basis-80">
              <a
                href={site.url}
                target="_blank"
                rel="noreferrer"
                className="group mx-auto flex h-full items-center gap-5 rounded-3xl bg-white p-6 shadow ring-1 ring-black/5 transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none"
              >
                <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-primary text-lg font-semibold text-brand-blush">
                  {site.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium uppercase tracking-wide text-stone-500">{t('sisters.label')}</span>
                  <span className="block text-lg font-semibold text-brand-primary">{site.name}</span>
                  <span className="mt-1 block text-sm text-stone-600">{t(site.key)}</span>
                </span>
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full text-brand-primary ring-1 ring-black/10 transition-colors group-hover:bg-brand-blush motion-reduce:transition-none">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M7 17L17 7M9 7h8v8" />
                  </svg>
                </span>
                <span className="sr-only">{t('sisters.newTab')}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
