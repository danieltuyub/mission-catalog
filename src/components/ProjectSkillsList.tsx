import { useTranslation } from 'react-i18next'
import { useLoad } from '../hooks/useLoad'
import { currentLanguage } from '../i18n'
import { getSkillChoices, type Skill } from '../services/profileDetails'
import { getProjectSkillChoices } from '../services/projectSkills'
import AreaSkills from './profile/AreaSkills'
import { CheckList } from './profile/ui'

const keep = () => {}

/** The wanted skills, each saying whether the viewer has it. While their own cannot be read, nothing is claimed. */
function Compared({ wanted, userId }: { wanted: Skill[]; userId: string }) {
  const { t } = useTranslation(['project', 'profile'])
  const mine = useLoad(getSkillChoices, userId)
  const english = currentLanguage() === 'en'
  const groups = (['manual', 'spiritual'] as const).map((category) => ({ category, skills: wanted.filter((s) => s.category === category) }))

  return (
    <div className="mt-3 max-w-3xl space-y-4">
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {groups
          .filter((g) => g.skills.length > 0)
          .map(({ category, skills }) => (
            <div key={category}>
              <h3 className="mb-2 text-[13px] font-medium text-stone-700">{t(`skills.${category}`, { ns: 'profile' })}</h3>
              <ul className="space-y-1.5 text-sm">
                {skills.map((s) => {
                  const has = mine.data?.selected.includes(s.id)
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 text-stone-700">
                      {english ? s.nameEn : s.nameEs}
                      {has !== undefined && (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${has ? 'bg-green-100 text-green-800' : 'bg-stone-100 text-stone-600'}`}>
                          {t(has ? 'skills.have' : 'skills.lack')}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
      </div>
      {mine.error && (
        <p role="alert" className="text-sm text-red-700">
          {mine.error}
        </p>
      )}
      <p className="text-sm text-stone-500">
        {t('skills.optional')}{' '}
        <a href="#/cuenta/ficha" className="underline underline-offset-2 hover:text-brand-primary">
          {t('skills.updateProfile')}
        </a>
      </p>
    </div>
  )
}

/**
 * What the project looks for, read only. Nothing at all while it asks for no skill. For members; with
 * `compareWith` (who could apply), each skill says whether they have it.
 */
export default function ProjectSkillsList({ projectId, compareWith }: { projectId: string; compareWith?: string }) {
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
      ) : compareWith ? (
        <Compared wanted={wanted} userId={compareWith} />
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
