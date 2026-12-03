import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import ApplicationDetail from '../../components/ApplicationDetail'
import { APPLICATION_CHIP } from '../../components/applicationStatus'
import Pagination from '../../components/Pagination'
import Select from '../../components/Select'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { useAdminApplicationId } from '../../hooks/useRoute'
import { listReviewableApplications, type ReceivedApplication } from '../../services/applications'
import { card, dateFormat } from './styles'
import { Chips, Empty, LoadError, Loading } from './ui'

/** Applications per page. */
export const APPLICATIONS_PAGE_SIZE = 10

type Filter = 'pending' | 'history'

const loadPending = () => listReviewableApplications('pending')
const loadHistory = async () => (await listReviewableApplications('history')).reverse()

/** Together by project, keeping the order: the project of the first one goes first. */
function byProject(applications: ReceivedApplication[]) {
  const groups = new Map<string, ReceivedApplication[]>()
  for (const a of applications) groups.set(a.projectId, [...(groups.get(a.projectId) ?? []), a])
  return [...groups.values()]
}

function List({ filter }: { filter: Filter }) {
  const { t } = useTranslation('admin')
  const { userId } = useAuth()
  const state = useLoad(filter === 'pending' ? loadPending : loadHistory, userId ?? '')
  const [project, setProject] = useState('')
  const [page, setPage] = useState(1)

  if (state.error) return <LoadError message={state.error} onRetry={state.reload} />
  if (!state.data) return <Loading />
  if (state.data.length === 0) return <Empty>{t(filter === 'pending' ? 'applications.nonePending' : 'applications.noHistory')}</Empty>

  const name = (a: ReceivedApplication) => a.projectName ?? t('applications.project')
  const projects = byProject(state.data)
    .map((group) => ({ value: group[0].projectId, label: name(group[0]) }))
    .sort((a, b) => a.label.localeCompare(b.label))
  const ordered = byProject(state.data.filter((a) => !project || a.projectId === project)).flat()
  const totalPages = Math.ceil(ordered.length / APPLICATIONS_PAGE_SIZE)
  const shown = byProject(ordered.slice((page - 1) * APPLICATIONS_PAGE_SIZE, page * APPLICATIONS_PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <Select
          label={t('applications.filter')}
          value={project}
          onChange={(next) => {
            setProject(next)
            setPage(1)
          }}
          options={[{ value: '', label: t('applications.allProjects') }, ...projects]}
        />
        {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onChange={setPage} />}
      </div>
      {shown.map((group) => (
        <section key={group[0].projectId} aria-label={name(group[0])} className="space-y-2">
          <h3 className="text-sm font-semibold text-brand-primary">{name(group[0])}</h3>
          <ul className="space-y-2">
            {group.map((a) => (
              <li key={a.id} className={`${card} flex flex-wrap items-center justify-between gap-2`}>
                <div className="min-w-0">
                  <a
                    href={`#/admin/postulaciones/${a.id}`}
                    className="block truncate text-sm font-semibold text-brand-primary hover:underline focus-visible:outline-2 focus-visible:outline-brand-sage"
                  >
                    {a.applicantName || t('view.noName', { ns: 'profile' })}
                  </a>
                  <p className="text-xs text-stone-400">{dateFormat.format(new Date(a.createdAt))}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-medium ${APPLICATION_CHIP[a.status]}`}>{t(`apply.status.${a.status}`, { ns: 'project' })}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** "Postulaciones": what waits and what was answered, in the projects the viewer edits, together by project. */
export default function ApplicationsAdminSection() {
  const { t } = useTranslation('admin')
  const openId = useAdminApplicationId()
  const [filter, setFilter] = useState<Filter>('pending')

  if (openId) return <ApplicationDetail key={openId} applicationId={openId} back="#/admin/postulaciones" />

  return (
    <section aria-label={t('tabs.postulaciones')} className="space-y-4">
      <Chips
        label={t('requests.state')}
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'pending', label: t('requests.pending') },
          { id: 'history', label: t('applications.history') },
        ]}
      />
      <List key={filter} filter={filter} />
    </section>
  )
}
