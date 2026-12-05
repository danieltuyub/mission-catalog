import { useTranslation } from 'react-i18next'
import { videoButtonHref, videoText, type HomeVideo } from '../services/home'
import HomeBackdrop from './HomeBackdrop'
import { sectionTitle } from './homeStyles'
import HomeVideoPlayer from './HomeVideoPlayer'
import RouteThread from './RouteThread'

/** Faint pins scattered over the dotted ground. */
const PINS = ['left-[4%] top-[18%] size-10', 'left-[38%] bottom-[8%] size-7', 'right-[6%] top-[12%] size-16', 'right-[30%] bottom-[14%] size-6']

/** The video on show, in a dark band: its words beside it (above it on phones). */
export default function HomeVideoBand({ video }: { video: HomeVideo }) {
  const { t } = useTranslation('home')
  const { title, description } = videoText(video)
  const href = videoButtonHref(video)
  return (
    <section aria-labelledby="home-video" className="relative bg-brand-primary pb-14 md:pb-20">
      <HomeBackdrop pins={PINS} />
      <RouteThread />
      <div className="relative mx-auto grid w-[94%] items-center gap-8 pt-8 md:w-[90%] md:grid-cols-3 md:gap-12">
        <div className="space-y-5 text-center md:text-left">
          <h2 id="home-video" className={`${sectionTitle} text-brand-blush`}>
            {title}
          </h2>
          {description && <p className="whitespace-pre-line text-lg leading-relaxed text-brand-blush/80">{description}</p>}
          {href && video.button !== 'none' && (
            <a
              href={href}
              className="inline-block rounded-full bg-brand-blush px-6 py-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-sage focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage motion-reduce:transition-none"
            >
              {t(`video.button.${video.button}`)}
            </a>
          )}
        </div>
        <div className="md:col-span-2">
          <HomeVideoPlayer key={video.id} video={video} />
        </div>
      </div>
    </section>
  )
}
