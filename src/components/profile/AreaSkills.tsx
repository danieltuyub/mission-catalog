import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from '../../pages/admin/Icon'
import { inputClass } from '../../pages/admin/styles'
import { currentLanguage } from '../../i18n'
import type { Skill, SkillArea } from '../../services/profileDetails'
import { fold } from '../../services/textFold'
import { CheckList } from './ui'

/** With more options than this, there is a search box and the areas open one by one. */
export const LONG_LIST = 25

interface Props {
  /** The `manual` skills to show, in catalog order. */
  skills: Skill[]
  selected: string[]
  onChange: (selected: string[]) => void
  readOnly: boolean
}

/** Professions and trades as chips under their areas. Areas only group: they are not chosen. */
export default function AreaSkills({ skills, selected, onChange, readOnly }: Props) {
  const { t } = useTranslation('profile')
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState<string[]>([])
  const english = currentLanguage() === 'en'
  const nameOf = (x: Skill | SkillArea) => (english ? x.nameEn : x.nameEs)
  const long = !readOnly && skills.length > LONG_LIST
  const wanted = long ? fold(query) : ''

  const groups = new Map<string, { area: SkillArea | null; skills: Skill[] }>()
  for (const skill of skills) {
    const key = skill.area?.id ?? ''
    const group = groups.get(key) ?? { area: skill.area, skills: [] }
    group.skills.push(skill)
    groups.set(key, group)
  }
  const ordered = [...groups].sort(
    ([, a], [, b]) => (a.area?.position ?? 0) - (b.area?.position ?? 0) || (a.area ? nameOf(a.area) : '').localeCompare(b.area ? nameOf(b.area) : ''),
  )

  /** A closed area still shows what is chosen in it. A search matches the skill or its area. */
  const visible = (key: string, area: SkillArea | null, skill: Skill) => {
    if (readOnly) return selected.includes(skill.id)
    if (!long || selected.includes(skill.id)) return true
    if (wanted) return fold(`${nameOf(skill)}\n${area ? nameOf(area) : ''}`).includes(wanted)
    return opened.includes(key)
  }
  const shown = ordered
    .map(([key, group]) => ({ key, ...group, options: group.skills.filter((s) => visible(key, group.area, s)) }))
    // Closed areas stay, to be opened; read only or searching, the ones with nothing to show go.
    .filter((g) => g.options.length > 0 || (long && !wanted))

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 flex items-center gap-2 text-[13px] font-medium text-stone-700">
        <Icon name="skills" />
        {t('skills.manual')}
      </legend>
      <div className="space-y-3">
        {long && (
          <input
            type="search"
            value={query}
            aria-label={t('skills.search')}
            placeholder={t('skills.search')}
            onChange={(e) => setQuery(e.target.value)}
            // Enter would save the card.
            onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
            className={`${inputClass} w-full`}
          />
        )}
        {shown.length === 0 && (
          <p className="text-sm text-stone-500">{t(skills.length === 0 ? 'skills.none' : wanted ? 'skills.noMatches' : 'skills.noneHeld')}</p>
        )}
        {shown.map(({ key, area, skills: all, options }) => {
          const open = opened.includes(key)
          const name = area ? nameOf(area) : ''
          const chosen = all.filter((s) => selected.includes(s.id)).length
          return (
            <CheckList
              key={key}
              subheading
              hideEmpty
              legend={
                long && !wanted ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => setOpened(open ? opened.filter((k) => k !== key) : [...opened, key])}
                    className="flex min-h-8 items-center gap-1.5 rounded font-semibold uppercase tracking-wide hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sage"
                  >
                    <span aria-hidden="true">{open ? '▾' : '▸'}</span>
                    {name}
                    <span className="font-normal">
                      ({chosen}/{all.length})
                    </span>
                  </button>
                ) : (
                  <span className="font-semibold uppercase tracking-wide">{name}</span>
                )
              }
              readOnly={readOnly}
              options={options.map((s) => ({ id: s.id, label: nameOf(s) }))}
              selected={selected}
              onChange={onChange}
            />
          )
        })}
      </div>
    </fieldset>
  )
}
