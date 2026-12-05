import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Combobox from '../../components/Combobox'
import FormSelect from '../../components/FormSelect'
import { STATUS_META, STATUS_ORDER, useStatusLabel } from '../../components/projectStatus'
import {
  MAX_HOME_PROJECTS,
  MAX_VIDEO_DESCRIPTION,
  MAX_VIDEO_TITLE,
  VIDEO_BUTTONS,
  deleteHomeVideo,
  listHomeProjects,
  listHomeVideos,
  saveHomeVideo,
  setHomeProjects,
  setHomeVideoActive,
  type HomeVideo,
  type VideoButton,
} from '../../services/home'
import { listAdminProjects, type AdminProject } from '../../services/projectAdmin'
import { fold } from '../../services/textFold'
import { showToast } from '../../services/toast'
import { youtubeId, youtubeThumbnail, youtubeUrl } from '../../services/youtube'
import type { Project, ProjectStatus } from '../../types'
import HomeSisterSites from './HomeSisterSites'
import { card, ghostButton, inputClass, primaryButton } from './styles'
import { ConfirmButton, Empty, LoadError, Loading } from './ui'

const heading = 'text-sm font-semibold text-brand-primary'

function VideoForm({ video, projects, onSaved, onCancel }: { video?: HomeVideo; projects: AdminProject[]; onSaved: () => void; onCancel?: () => void }) {
  const { t } = useTranslation('admin')
  const [url, setUrl] = useState(video ? youtubeUrl(video.youtubeId) : '')
  const [text, setText] = useState({
    title: video?.title ?? '',
    titleEn: video?.titleEn ?? '',
    description: video?.description ?? '',
    descriptionEn: video?.descriptionEn ?? '',
  })
  const [button, setButton] = useState<VideoButton>(video?.button ?? 'none')
  const [projectId, setProjectId] = useState(video?.buttonProjectId ?? '')
  const set = (key: keyof typeof text) => (e: { target: { value: string } }) => setText((v) => ({ ...v, [key]: e.target.value }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const id = youtubeId(url)
    if (!id) return setError(t('homePage.invalidUrl'))
    if (!text.title.trim()) return setError(t('homePage.titleRequired'))
    if (button === 'project' && !projectId) return setError(t('homePage.buttonProjectRequired'))
    setSaving(true)
    setError(null)
    try {
      await saveHomeVideo({ id: video?.id, ...text, youtubeId: id, button, buttonProjectId: projectId || null })
      if (!video) {
        setUrl('')
        setText({ title: '', titleEn: '', description: '', descriptionEn: '' })
        setButton('none')
        setProjectId('')
      }
      showToast(t('homePage.saved'))
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'))
    }
    setSaving(false)
  }

  return (
    <form noValidate onSubmit={submit} aria-label={t(video ? 'homePage.editVideo' : 'homePage.addVideo')} className="space-y-3">
      <label className="block text-sm text-stone-600">
        {t('homePage.url')}
        <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/…" className={`${inputClass} mt-1 w-full`} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t('homePage.videoTitle')}
          <input value={text.title} maxLength={MAX_VIDEO_TITLE} onChange={set('title')} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.videoTitleEn')}
          <input lang="en" value={text.titleEn} maxLength={MAX_VIDEO_TITLE} onChange={set('titleEn')} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.description')}
          <textarea value={text.description} maxLength={MAX_VIDEO_DESCRIPTION} rows={3} onChange={set('description')} className={`${inputClass} mt-1 h-auto w-full py-2`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.descriptionEn')}
          <textarea lang="en" value={text.descriptionEn} maxLength={MAX_VIDEO_DESCRIPTION} rows={3} onChange={set('descriptionEn')} className={`${inputClass} mt-1 h-auto w-full py-2`} />
        </label>
      </div>
      <p className="text-xs text-stone-500">{t('homePage.englishHint')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t('homePage.button')}
          <div className="mt-1">
            <FormSelect value={button} onChange={(e) => setButton(e.target.value as VideoButton)} className={`${inputClass} w-full`}>
              {VIDEO_BUTTONS.map((b) => (
                <option key={b} value={b}>
                  {t(`homePage.buttons.${b}`)}
                </option>
              ))}
            </FormSelect>
          </div>
        </label>
        {button === 'project' && (
          <label className="block text-sm text-stone-600">
            {t('homePage.buttonProject')}
            <div className="mt-1">
              <FormSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className={`${inputClass} w-full`}>
                <option value="">{t('homePage.chooseProject')}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </FormSelect>
            </div>
          </label>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={ghostButton}>
            {t('cancel')}
          </button>
        )}
        <button type="submit" disabled={saving} className={primaryButton}>
          {t(video ? 'homePage.save' : 'homePage.add')}
        </button>
      </div>
    </form>
  )
}

/** "Página de inicio": which video, projects and sister sites the home page shows. */
export default function HomePageSection() {
  const { t } = useTranslation('admin')
  const [data, setData] = useState<{ videos: HomeVideo[]; chosen: Project[]; all: AdminProject[] } | null>(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  /** Which projects are offered; the open ones unless asked otherwise. */
  const [status, setStatus] = useState<ProjectStatus | 'all'>('open')
  const statusLabel = useStatusLabel()
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listHomeVideos(), listHomeProjects(), listAdminProjects()]).then(
      ([videos, chosen, all]) => {
        if (cancelled) return
        setData({ videos, chosen, all })
        setFailed(false)
      },
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [version])

  /** One change at a time; what is on screen is read again afterwards. */
  async function run(change: () => Promise<void>) {
    setBusy(true)
    try {
      await change()
      showToast(t('homePage.saved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('error'))
    }
    reload()
    setBusy(false)
  }

  if (failed && !data) return <LoadError message={t('homePage.loadFailed')} onRetry={reload} />
  if (!data) return <Loading />

  const { videos, chosen, all } = data
  const ids = chosen.map((p) => p.id)
  const full = ids.length >= MAX_HOME_PROJECTS
  const free = all.filter((p) => !ids.includes(p.id))
  const options = free
    .filter((p) => (status === 'all' || p.status === status) && fold(p.name).includes(fold(search)))
    .map((p) => ({ value: p.id, label: status === 'all' ? `${p.name} · ${statusLabel(p.status)}` : p.name }))
  const notOpen = chosen.filter((p) => p.status !== 'open').map((p) => p.id)
  const move = (index: number, to: number) => {
    const next = [...ids]
    next.splice(to, 0, ...next.splice(index, 1))
    return run(() => setHomeProjects(next))
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="home-videos" className="space-y-3">
        <h2 id="home-videos" className={heading}>
          {t('homePage.videos')}
        </h2>
        <div className={card}>
          <VideoForm projects={data.all} onSaved={reload} />
        </div>
        {videos.length === 0 ? (
          <Empty>{t('homePage.noVideos')}</Empty>
        ) : (
          <ul className="space-y-3">
            {videos.map((v) => (
              <li key={v.id} className={card}>
                {editing === v.id ? (
                  <VideoForm
                    video={v}
                    projects={all}
                    onCancel={() => setEditing(null)}
                    onSaved={() => {
                      setEditing(null)
                      reload()
                    }}
                  />
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <img src={youtubeThumbnail(v.youtubeId)} alt="" loading="lazy" className="h-14 w-24 rounded-md object-cover" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm text-brand-primary">{v.title}</h3>
                      <a href={youtubeUrl(v.youtubeId)} target="_blank" rel="noreferrer" className="block truncate text-xs text-stone-500 hover:underline">
                        {youtubeUrl(v.youtubeId)}
                      </a>
                    </div>
                    {v.active && <span className="rounded-full bg-brand-sage px-3 py-1 text-xs font-medium text-brand-primary">{t('homePage.onShow')}</span>}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => run(() => setHomeVideoActive(v.id, !v.active))} className={ghostButton}>
                        {t(v.active ? 'homePage.hide' : 'homePage.show')}
                      </button>
                      <button type="button" onClick={() => setEditing(v.id)} className={ghostButton}>
                        {t('edit')}
                      </button>
                      <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => run(() => deleteHomeVideo(v.id))} />
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="home-projects" className="space-y-3">
        <h2 id="home-projects" className={heading}>
          {t('homePage.projects')}
        </h2>
        <div className={`${card} space-y-1`}>
          {full ? (
            <p className="text-sm text-stone-500">{t('homePage.full', { max: MAX_HOME_PROJECTS })}</p>
          ) : (
            <>
              <div role="group" aria-label={t('homePage.statusFilter')} className="mb-3 flex flex-wrap gap-2">
                {([...STATUS_ORDER, 'all'] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => setStatus(value)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 focus-visible:outline-2 focus-visible:outline-brand-sage ${
                      status === value ? 'bg-brand-primary text-brand-blush ring-brand-primary' : 'bg-white text-stone-600 ring-black/10 hover:bg-brand-blush'
                    }`}
                  >
                    {value === 'all' ? t('homePage.allStatuses') : statusLabel(value)} ({value === 'all' ? free.length : free.filter((p) => p.status === value).length})
                  </button>
                ))}
              </div>
              <label htmlFor="home-add-project" className="block text-sm text-stone-600">
                {t('homePage.addProject', { max: MAX_HOME_PROJECTS })}
              </label>
              <Combobox
                id="home-add-project"
                text={search}
                onText={setSearch}
                onPick={(id) => {
                  setSearch('')
                  if (!busy) void run(() => setHomeProjects([...ids, id]))
                }}
                options={options}
                inputClassName={`${inputClass} w-full`}
                listLabel={t('homePage.projects')}
              />
            </>
          )}
        </div>
        {notOpen.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <p>{t('homePage.notOpen', { count: notOpen.length })}</p>
            <button type="button" disabled={busy} onClick={() => run(() => setHomeProjects(ids.filter((id) => !notOpen.includes(id))))} className={ghostButton}>
              {t('homePage.removeNotOpen', { count: notOpen.length })}
            </button>
          </div>
        )}
        {chosen.length === 0 ? (
          <Empty>{t('homePage.noProjects')}</Empty>
        ) : (
          <ol className="divide-y divide-stone-100 rounded-2xl bg-white shadow ring-1 ring-black/5">
            {chosen.map((p, i) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 truncate text-sm text-brand-primary">{p.name}</span>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_META[p.status].chip}`}>{statusLabel(p.status)}</span>
                <div className="flex gap-2">
                  <button type="button" disabled={busy || i === 0} onClick={() => move(i, i - 1)} aria-label={t('homePage.up', { name: p.name })} className={ghostButton}>
                    ↑
                  </button>
                  <button type="button" disabled={busy || i === chosen.length - 1} onClick={() => move(i, i + 1)} aria-label={t('homePage.down', { name: p.name })} className={ghostButton}>
                    ↓
                  </button>
                  <button type="button" disabled={busy} onClick={() => run(() => setHomeProjects(ids.filter((id) => id !== p.id)))} aria-label={t('homePage.remove', { name: p.name })} className={`${ghostButton} text-red-700`}>
                    {t('homePage.removeShort')}
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      <HomeSisterSites />
    </div>
  )
}
