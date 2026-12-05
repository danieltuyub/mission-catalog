import { useTranslation } from 'react-i18next'
import { useLoad } from '../hooks/useLoad'
import { currentLanguage } from '../i18n'
import Icon from '../pages/admin/Icon'
import { getSkillChoices, type Skill } from '../services/profileDetails'
import { getProjectSkillChoices } from '../services/projectSkills'

/** A wanted skill. `has` says whether the viewer has it; undefined claims nothing. */
function SkillTile({ skill, has }: { skill: Skill; has?: boolean }) {
  const { t } = useTranslation(['project', 'profile'])
  const english = currentLanguage() === 'en'
  const area = skill.area && (english ? skill.area.nameEn : skill.area.nameEs)

  return (
    <li className={`flex items-start gap-3 rounded-2xl border p-3 ${has ? 'border-brand-sage bg-brand-sage/15' : 'border-stone-200 bg-white'}`}>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${has ? 'bg-brand-primary text-brand-blush' : 'bg-brand-blush text-brand-primary'}`}>
        <Icon name={skill.category === 'spiritual' ? 'spiritual' : 'skills'} className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-brand-primary">{english ? skill.nameEn : skill.nameEs}</p>
        {area && <p className="text-xs text-stone-500">{area}</p>}
        {has !== undefined && (
          <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${has ? 'bg-green-100 text-green-800' : 'bg-stone-100 text-stone-600'}`}>
            {t(has ? 'skills.have' : 'skills.lack')}
          </span>
        )}
      </div>
    </li>
  )
}

/** The wanted skills as tiles, professions and trades apart from spiritual ones. */
function Tiles({ wanted, mine }: { wanted: Skill[]; mine?: string[] }) {
  const { t } = useTranslation('profile')
  const groups = (['manual', 'spiritual'] as const).map((category) => ({
    category,
    // By area, keeping the catalog order inside each one.
    skills: wanted.filter((s) => s.category === category).sort((a, b) => (a.area?.position ?? 0) - (b.area?.position ?? 0)),
  }))

  return (
    <>
      {groups
        .filter((g) => g.skills.length > 0)
        .map(({ category, skills }) => (
          <div key={category}>
            <h3 className="mb-2 text-[13px] font-medium text-stone-700">{t(`skills.${category}`)}</h3>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {skills.map((s) => (
                <SkillTile key={s.id} skill={s} has={mine?.includes(s.id)} />
              ))}
            </ul>
          </div>
        ))}
    </>
  )
}

/** The wanted skills, each saying whether the viewer has it. While their own cannot be read, nothing is claimed. */
function Compared({ wanted, userId }: { wanted: Skill[]; userId: string }) {
  const { t } = useTranslation('project')
  const mine = useLoad(getSkillChoices, userId)

  return (
    <div className="mt-3 max-w-3xl space-y-4">
      <Tiles wanted={wanted} mine={mine.data?.selected} />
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
        <div className="mt-3 max-w-3xl space-y-4">
          <Tiles wanted={wanted} />
        </div>
      )}
    </section>
  )
}
