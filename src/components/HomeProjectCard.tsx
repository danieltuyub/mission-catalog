import { projectUrl } from '../services/editOrigin'
import { projectPhotos } from '../services/projectImages'
import type { Project } from '../types'
import { STATUS_META, useStatusLabel } from './projectStatus'

/** A project as the home page shows it: photo, name, place and a few lines. */
export default function HomeProjectCard({ project }: { project: Project }) {
  const statusLabel = useStatusLabel()
  const cover = projectPhotos(project)[0]
  const place = [project.region, project.country].filter(Boolean).join(', ')
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow ring-1 ring-black/5 transition-shadow hover:shadow-md has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-brand-sage motion-reduce:transition-none">
      <div aria-hidden="true" className="flex aspect-video items-center justify-center bg-stone-200 text-stone-400">
        {cover ? (
          <img src={cover.src} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          <svg viewBox="0 0 24 24" className="size-10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 16l-5-5-8 8" />
          </svg>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold text-brand-primary">
          <a href={projectUrl(project.id)} className="outline-none after:absolute after:inset-0">
            {project.name}
          </a>
        </h3>
        {place && <p className="mt-1 text-xs text-stone-500">{place}</p>}
        {project.description && <p className="mt-2 line-clamp-3 text-sm text-stone-600">{project.description}</p>}
        <div className="mt-auto flex justify-end pt-4">
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_META[project.status].chip}`}>{statusLabel(project.status)}</span>
        </div>
      </div>
    </article>
  )
}
