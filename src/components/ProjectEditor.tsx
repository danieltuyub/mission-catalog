import { useMemo, type ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { useDelayed } from '../hooks/useDelayed'
import { useAuth } from '../hooks/useAuth'
import { useProject } from '../hooks/useProject'
import { useUserDirectory } from '../hooks/useUserDirectory'
import { countryNames } from '../services/countries'
import { can, canEditProject, canIn } from '../services/permissions'
import { updateProjectWithImages } from '../services/projectAdmin'
import { clearFilterOptionsCache } from '../services/projectService'
import type { Project } from '../types'
import { SKELETON_DELAY_MS } from '../pages/projectsConfig'
import ProjectForm, { type ProjectFormData } from './ProjectForm'

/** The form with the owner field, for whoever can edit any project. */
function OwnerProjectForm(props: ComponentProps<typeof ProjectForm>) {
  const { users, nameOf } = useUserDirectory()
  // Who can own a project: whoever can create one, and whoever owns this one now.
  const options = useMemo(() => {
    const current = props.project?.created_by
    return users
      .filter((u) => u.createsProjects || u.id === current)
      .map((u) => ({ id: u.id, name: nameOf(u.id) }))
  }, [users, nameOf, props.project?.created_by])
  // Without the list the field would show an empty owner: keep it out until it is there.
  return <ProjectForm {...props} creator={users.length > 0 ? { options } : undefined} />
}

interface Props {
  id: string
  /** The project was saved. */
  onSaved: (project: Project) => void
  onCancel: () => void
}

/** Loads a project and edits it: the same body for the edit page and for the admin's modal. */
export default function ProjectEditor({ id, onSaved, onCancel }: Props) {
  const { t } = useTranslation('project')
  const { project, loading, error } = useProject(id)
  const auth = useAuth()
  const allowed = !project || canEditProject(auth, project)
  const Form = canIn(auth, 'projects.update_any', project?.country_code) ? OwnerProjectForm : ProjectForm
  // Whoever edits only through zones keeps the project inside them; its creator moves it anywhere.
  const anywhere = can(auth, 'projects.update_any') || (can(auth, 'projects.update_own') && project?.created_by === auth.userId)
  const zoneCountries = useMemo(
    () => (anywhere ? undefined : countryNames(auth.zones?.['projects.update_any'] ?? [])),
    [anywhere, auth.zones],
  )
  const showPlaceholder = useDelayed(loading, SKELETON_DELAY_MS)

  async function save({ project: patch, images, skills }: ProjectFormData) {
    const saved = await updateProjectWithImages(id, patch, images, skills)
    // Country, region or responsible may have changed: refetch the filter options.
    clearFilterOptionsCache()
    onSaved(saved)
  }

  return (
    <>
      {loading && (
        // Reserves the form's space; shown only if loading outlasts the delay (no flash).
        <div
          role="status"
          aria-label={t('loadingLabel')}
          className={`h-[40rem] rounded-2xl bg-stone-200/60 motion-safe:animate-pulse ${showPlaceholder ? '' : 'opacity-0'}`}
        />
      )}
      {error && (
        <p role="alert" className="py-24 text-center text-red-700">
          {t('loadFailed', { error })}
        </p>
      )}
      {!loading && !error && !project && (
        <p className="py-24 text-center text-stone-500">{t('notFound')}</p>
      )}
      {project && !allowed && (
        <p role="alert" className="py-24 text-center text-stone-500">
          {t('noPermission')}
        </p>
      )}
      {project && allowed && (
        <div className="animate-fade-in motion-reduce:animate-none">
          <Form zoneCountries={zoneCountries} project={project} onSubmit={save} onCancel={onCancel} />
        </div>
      )}
    </>
  )
}
