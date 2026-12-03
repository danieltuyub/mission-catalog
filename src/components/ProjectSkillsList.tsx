import { useTranslation } from 'react-i18next'
import { useLoad } from '../hooks/useLoad'
import { currentLanguage } from '../i18n'
import { getProjectSkillChoices } from '../services/projectSkills'
import AreaSkills from './profile/AreaSkills'
import { CheckList } from './profile/ui'

const keep = () => {}

/** What the project looks for, read only. Nothing at all while it asks for no skill. For members. */
export default function ProjectSkillsList({ projectId }: { projectId: string }) {
  const { t } = useTranslation('project')
  const { data, error } = useLoad(getProjectSkillChoices, projectId)

  if (!error && !data?.selected.length) return null
  const wanted = data?.catalog.filter((s) => data.selected.includes(s.id)) ?? []
  const manual = wanted.filter((s) => s.category === 'manual')
  const spiritual = wanted.filter((s) => s.category === 'spiritual')

  return (
    <section aria-labelledby="project-skills" className="mt-8 border-t border-stone-100 pt-6">
      <h2 id="project-skills" className="text-lg font-semibold text-brand-primary">
        {t('skills.title')}
      </h2>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : (
        <div className="mt-3 grid max-w-3xl items-start gap-4 sm:grid-cols-2">
          {manual.length > 0 && <AreaSkills skills={manual} selected={data!.selected} onChange={keep} readOnly />}
          {spiritual.length > 0 && (
            <CheckList
              legend={t('skills.spiritual', { ns: 'profile' })}
              icon="spiritual"
              readOnly
              options={spiritual.map((s) => ({ id: s.id, label: currentLanguage() === 'en' ? s.nameEn : s.nameEs }))}
              selected={data!.selected}
              onChange={keep}
            />
          )}
        </div>
      )}
    </section>
  )
}
