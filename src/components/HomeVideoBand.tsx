import { useTranslation } from 'react-i18next'
import type { HomeVideo } from '../services/home'
import { sectionTitle } from './homeStyles'
import HomeVideoPlayer from './HomeVideoPlayer'
import RouteThread from './RouteThread'

const PIN = 'M12 2C8.1 2 5 5 5 8.8 5 14 12 22 12 22s7-8 7-13.2C19 5 15.9 2 12 2zm0 9.5a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4z'
/** Faint pins scattered over the dotted ground. */
const PINS = ['left-[4%] top-[18%] size-10', 'left-[38%] bottom-[8%] size-7', 'right-[6%] top-[12%] size-16', 'right-[30%] bottom-[14%] size-6']

/** The video on show, in a dark band: its words beside it (above it on phones). */
export default function HomeVideoBand({ video }: { video: HomeVideo }) {
  const { t } = useTranslation('home')
  return (
    <section aria-labelledby="home-video" className="relative bg-brand-primary pb-14 md:pb-20">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(var(--color-brand-sage)_1px,transparent_1px)] opacity-20 [background-size:22px_22px]" />
        {PINS.map((place) => (
          <svg key={place} viewBox="0 0 24 24" className={`absolute fill-brand-sage opacity-20 ${place}`}>
            <path d={PIN} />
          </svg>
        ))}
      </div>
      <RouteThread />
      <div className="relative mx-auto grid w-[94%] items-center gap-8 pt-8 md:w-[90%] md:grid-cols-3 md:gap-12">
        <div className="space-y-5 text-center md:text-left">
          <h2 id="home-video" className={`${sectionTitle} text-brand-blush`}>
            {video.title}
          </h2>
          {video.description && <p className="whitespace-pre-line text-lg leading-relaxed text-brand-blush/80">{video.description}</p>}
          <a
            href="#/proyectos"
            className="inline-block rounded-full bg-brand-blush px-6 py-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-sage focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none"
          >
            {t('video.projects')}
          </a>
        </div>
        <div className="md:col-span-2">
          <HomeVideoPlayer key={video.id} video={video} />
        </div>
      </div>
    </section>
  )
}
