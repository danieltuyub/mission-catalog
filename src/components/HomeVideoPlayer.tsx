import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { videoText, type HomeVideo } from '../services/home'
import { youtubeEmbed, youtubeThumbnail } from '../services/youtube'

/** A thumbnail until clicked: YouTube's player is only loaded for who wants to watch. */
export default function HomeVideoPlayer({ video }: { video: HomeVideo }) {
  const { t } = useTranslation('home')
  const { title } = videoText(video)
  const [playing, setPlaying] = useState(false)
  /** Not every video has the large thumbnail: YouTube then answers with a tiny placeholder, or an error. */
  const [large, setLarge] = useState(true)
  return (
    <div className="aspect-video overflow-hidden rounded-2xl bg-brand-primary shadow ring-1 ring-black/5">
      {playing ? (
        <iframe
          src={youtubeEmbed(video.youtubeId)}
          title={title}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="size-full"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          aria-label={t('video.play', { title })}
          className="group relative block size-full cursor-pointer focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-brand-sage"
        >
          <img
            src={youtubeThumbnail(video.youtubeId, large ? 'maxresdefault' : 'hqdefault')}
            onLoad={(e) => large && e.currentTarget.naturalWidth > 0 && e.currentTarget.naturalWidth <= 120 && setLarge(false)}
            onError={() => setLarge(false)}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
          <span className="absolute left-1/2 top-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-brand-blush shadow-lg transition-colors group-hover:bg-brand-sage motion-reduce:transition-none">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 fill-brand-primary">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  )
}
