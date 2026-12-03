import Combobox from './Combobox'
import FormSelect from './FormSelect'
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../hooks/useLoad'
import { COUNTRIES, isValidCountry, matchCountry } from '../services/countries'
import { validateImage } from '../services/imageUtils'
import type { ImageInput, NewProject } from '../services/projectAdmin'
import { projectImageUrl } from '../services/projectImages'
import { getProjectSkillChoices } from '../services/projectSkills'
import type { Project, ProjectStatus } from '../types'
import ProjectSkillsFields from './ProjectSkillsFields'
import { STATUS_ORDER, useStatusLabel } from './projectStatus'

export const MAX_IMAGES = 10
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface ProjectFormData {
  project: NewProject
  /** In display order: the first one is the cover. */
  images: ImageInput[]
  /** The skills the project looks for; absent when they were not changed. */
  skills?: string[]
}

interface Props {
  /** When set, the form edits this project instead of creating one. */
  project?: Project
  /** Admins editing: who owns the project. A new project always belongs to whoever creates it. */
  creator?: { options: { id: string; name: string }[] }
  /** For who edits through their zones: the only countries the project may be in. */
  zoneCountries?: readonly string[]
  onSubmit: (data: ProjectFormData) => Promise<void>
  onCancel: () => void
}

interface Image {
  id: string
  input: ImageInput
  url: string
}

function initialImages(project?: Project): Image[] {
  return [...(project?.project_images ?? [])]
    .sort((a, b) => a.position - b.position)
    .map((img) => ({
      id: img.id,
      input: { kind: 'existing', id: img.id, path: img.path },
      url: projectImageUrl(img.path),
    }))
}

const revoke = (image: Image) => image.input.kind === 'new' && URL.revokeObjectURL(image.url)

const control =
  'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-gray-900 outline-none focus:border-brand-sage focus:ring-1 focus:ring-brand-sage aria-invalid:border-red-500'

const sectionTitle = 'mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500'

const iconButton =
  'flex size-8 items-center justify-center rounded-full bg-white/90 text-brand-primary shadow hover:bg-white focus-visible:outline-2 focus-visible:outline-brand-sage disabled:opacity-30 disabled:hover:bg-white/90'

function Field({
  id,
  label,
  error,
  hint,
  className = '',
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={`text-sm text-gray-700 ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-stone-500">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

export default function ProjectForm({ project, creator, zoneCountries, onSubmit, onCancel }: Props) {
  const { t } = useTranslation(['project', 'map'])
  const statusLabel = useStatusLabel()
  const [values, setValues] = useState({
    name: project?.name ?? '',
    responsible: project?.responsible ?? '',
    description: project?.description ?? '',
    details: project?.details ?? '',
    started_at: project?.started_at ?? '',
    country: project?.country ?? '',
    region: project?.region ?? '',
    phone: project?.phone ?? '',
    mail: project?.mail ?? '',
    status: (project?.status ?? 'open') as ProjectStatus,
  })
  const [creatorId, setCreatorId] = useState(project?.created_by ?? '')
  const [accepts, setAccepts] = useState(project?.accepts_applications ?? false)
  const skills = useLoad(getProjectSkillChoices, project?.id ?? '')
  /** Null while untouched. */
  const [pickedSkills, setPickedSkills] = useState<string[] | null>(null)
  const savedSkills = skills.data?.selected ?? []
  const selectedSkills = pickedSkills ?? savedSkills
  const skillsChanged =
    pickedSkills !== null && (pickedSkills.length !== savedSkills.length || pickedSkills.some((id) => !savedSkills.includes(id)))
  const [errors, setErrors] = useState<{ name?: string; mail?: string; country?: string }>({})
  const [images, setImages] = useState<Image[]>(() => initialImages(project))
  const [imageError, setImageError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Object URLs are released when an image is removed and when the form goes away.
  const latest = useRef(images)
  useEffect(() => {
    latest.current = images
  }, [images])
  useEffect(() => () => latest.current.forEach(revoke), [])

  const set = (key: keyof typeof values) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }))

  function addImages(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    let problem: string | null = null
    const accepted: Image[] = []
    for (const file of files) {
      const invalid = validateImage(file)
      if (invalid) problem = `${file.name}: ${invalid}`
      else if (images.length + accepted.length >= MAX_IMAGES) problem = t('form.maxPhotos', { max: MAX_IMAGES })
      else accepted.push({ id: crypto.randomUUID(), input: { kind: 'new', file }, url: URL.createObjectURL(file) })
    }
    setImageError(problem)
    if (accepted.length > 0) setImages((prev) => [...prev, ...accepted])
  }

  const removeImage = (id: string) => {
    const image = images.find((i) => i.id === id)
    if (image) revoke(image)
    setImages((prev) => prev.filter((i) => i.id !== id))
    setImageError(null)
  }

  const moveImage = (index: number, delta: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev]
      const target = index + delta
      if (target < 0 || target >= next.length) return prev
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const name = values.name.trim()
    const mail = values.mail.trim()
    const country = values.country.trim()
    // The country the project already had stays valid, however it was spelled.
    const kept = !!country && country === project?.country
    const listed = matchCountry(country)
    const countryError = zoneCountries
      ? kept || (listed && zoneCountries.includes(listed))
        ? undefined
        : t('form.countryOutsideZones')
      : !country || isValidCountry(country, project?.country ?? '')
        ? undefined
        : t('map:fields.chooseCountry')
    const found = {
      country: countryError,
      name: name ? undefined : t('form.nameRequired'),
      mail: mail && !EMAIL.test(mail) ? t('form.mailInvalid') : undefined,
    }
    setErrors(found)
    if (found.name || found.mail || found.country) return

    const text = (v: string) => v.trim() || null
    setSaving(true)
    setError(null)
    try {
      await onSubmit({
        project: {
          name,
          responsible: text(values.responsible),
          description: text(values.description),
          details: text(values.details),
          started_at: values.started_at || null,
          country: kept ? country : (listed ?? text(country)),
          region: text(values.region),
          phone: text(values.phone),
          mail: text(mail),
          status: values.status,
          // Only sent when an admin changed it.
          ...(project && creator && creatorId !== (project.created_by ?? '') ? { created_by: creatorId || null } : {}),
          ...(accepts !== (project?.accepts_applications ?? false) ? { accepts_applications: accepts } : {}),
        },
        images: images.map((i) => i.input),
        ...(skillsChanged ? { skills: selectedSkills } : {}),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : t('form.saveFailed'))
      setSaving(false)
    }
  }

  const invalid = (id: string, message?: string) =>
    message ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : {}

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-label={project ? t('edit') : t('new')}
      className="space-y-5 rounded-2xl bg-white p-6 shadow ring-1 ring-black/5"
    >
      <section aria-labelledby="section-data">
        <h2 id="section-data" className={sectionTitle}>
          {t('form.data')}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Field id="project-name" label={t('form.name')} error={errors.name} className="md:col-span-2">
            <input
              id="project-name"
              autoFocus
              required
              value={values.name}
              onChange={set('name')}
              className={control}
              {...invalid('project-name', errors.name)}
            />
          </Field>

          <Field id="project-status" label={t('form.status')}>
            <FormSelect id="project-status" value={values.status} onChange={set('status')} className={control}>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
            </FormSelect>
          </Field>

          <Field id="project-responsible" label={t('form.responsible')}>
            <input id="project-responsible" value={values.responsible} onChange={set('responsible')} className={control} />
          </Field>

          {project && creator && (
            <Field id="project-creator" label={t('form.creator')} hint={t('form.creatorHint')}>
              <FormSelect id="project-creator" value={creatorId} onChange={(e) => setCreatorId(e.target.value)} className={control}>
                <option value="">{t('form.unassigned')}</option>
                {creator.options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </FormSelect>
            </Field>
          )}

          <Field id="project-started" label={t('form.started')}>
            <input id="project-started" type="date" value={values.started_at} onChange={set('started_at')} className={control} />
          </Field>

          <Field id="project-description" label={t('form.description')} className="md:col-span-3">
            <textarea id="project-description" rows={3} value={values.description} onChange={set('description')} className={`${control} resize-y`} />
          </Field>

          <Field
            id="project-details"
            label={t('form.details')}
            hint={t('form.detailsHint')}
            className="md:col-span-3"
          >
            <textarea id="project-details" rows={5} value={values.details} onChange={set('details')} className={`${control} resize-y`} />
          </Field>
        </div>
      </section>

      <section aria-labelledby="section-contact" className="border-t border-stone-200 pt-5">
        <h2 id="section-contact" className={sectionTitle}>
          {t('form.place')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="project-country" label={t('form.country')} hint={zoneCountries && t('form.zoneCountriesHint')} error={errors.country}>
            <Combobox
              id="project-country"
              text={values.country}
              onText={(country) => setValues((v) => ({ ...v, country }))}
              onPick={(country) => setValues((v) => ({ ...v, country }))}
              options={(zoneCountries ?? COUNTRIES).map((c) => ({ value: c, label: c }))}
              listLabel={t('map:fields.countries')}
              inputClassName={control}
            />
          </Field>

          <Field id="project-region" label={t('form.region')}>
            <input id="project-region" value={values.region} onChange={set('region')} className={control} />
          </Field>

          <Field id="project-phone" label={t('form.phone')}>
            <input id="project-phone" type="tel" autoComplete="off" value={values.phone} onChange={set('phone')} className={control} />
          </Field>

          <Field id="project-mail" label={t('form.mail')} error={errors.mail}>
            <input
              id="project-mail"
              type="email"
              autoComplete="off"
              value={values.mail}
              onChange={set('mail')}
              className={control}
              {...invalid('project-mail', errors.mail)}
            />
          </Field>
        </div>
      </section>

      <section aria-labelledby="section-wanted" className="space-y-4 border-t border-stone-200 pt-5">
        <div>
          <h2 id="section-wanted" className="text-xs font-semibold uppercase tracking-wide text-stone-500">
            {t('skills.title')}
          </h2>
          <p className="text-xs text-stone-500">{t('form.skillsHint')}</p>
        </div>
        <div className="text-sm text-gray-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={accepts}
              onChange={(e) => setAccepts(e.target.checked)}
              aria-describedby="project-accepts-hint"
              className="size-4 accent-brand-primary"
            />
            {t('form.accepts')}
          </label>
          <p id="project-accepts-hint" className="mt-1 text-xs text-stone-500">
            {t('form.acceptsHint')}
          </p>
        </div>
        <ProjectSkillsFields state={skills} selected={selectedSkills} onChange={setPickedSkills} />
      </section>

      <fieldset className="border-t border-stone-200 pt-5">
        <legend className="sr-only">{t('form.photos')}</legend>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t('form.photos')}</h2>
            <p className="text-xs text-stone-500">{t('form.photosHint', { max: MAX_IMAGES })}</p>
          </div>
          <label className="inline-flex h-10 cursor-pointer items-center rounded-full bg-white px-4 text-sm text-brand-primary ring-1 ring-black/5 hover:bg-brand-blush has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-brand-sage">
            {t('form.addPhotos')}
            <input type="file" accept="image/*" multiple onChange={addImages} className="sr-only" disabled={images.length >= MAX_IMAGES} />
          </label>
        </div>

        {imageError && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {imageError}
          </p>
        )}

        {images.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {images.map((image, i) => (
              <li key={image.id} className="relative aspect-4/3 overflow-hidden rounded-xl bg-stone-200">
                <img src={image.url} alt={t('form.photo', { n: i + 1 })} className="size-full object-cover" />
                {i === 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-brand-primary/80 px-2 py-0.5 text-xs text-white">{t('form.cover')}</span>
                )}
                <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
                  <div className="flex gap-1">
                    <button type="button" aria-label={t('form.moveUp', { n: i + 1 })} disabled={i === 0} onClick={() => moveImage(i, -1)} className={iconButton}>
                      <Icon d="M15 18l-6-6 6-6" />
                    </button>
                    <button type="button" aria-label={t('form.moveDown', { n: i + 1 })} disabled={i === images.length - 1} onClick={() => moveImage(i, 1)} className={iconButton}>
                      <Icon d="M9 6l6 6-6 6" />
                    </button>
                  </div>
                  <button type="button" aria-label={t('form.remove', { n: i + 1 })} onClick={() => removeImage(image.id)} className={iconButton}>
                    <Icon d="M6 6l12 12M18 6L6 18" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="sticky bottom-0 z-10 -mx-6 -mb-6 flex justify-end gap-2 rounded-b-2xl border-t border-stone-200 bg-white px-6 py-4 shadow-[0_-6px_10px_-6px_rgba(0,0,0,0.12)]">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="h-10 rounded-full px-5 text-sm text-brand-primary hover:bg-brand-blush/70 focus-visible:outline-2 focus-visible:outline-brand-sage disabled:opacity-50"
        >
          {t('form.cancel')}
        </button>
        <button
          type="submit"
          disabled={saving}
          className="h-10 rounded-full bg-brand-primary px-6 text-sm font-medium text-brand-blush hover:bg-brand-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage disabled:opacity-50"
        >
          {saving ? t('form.saving') : project ? t('form.saveChanges') : t('form.saveNew')}
        </button>
      </div>
    </form>
  )
}
