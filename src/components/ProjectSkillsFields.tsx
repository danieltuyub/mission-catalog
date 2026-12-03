import { useTranslation } from 'react-i18next'
import type { Loadable } from '../hooks/useLoad'
import { currentLanguage } from '../i18n'
import { offeredSkills, type Choices, type Skill } from '../services/profileDetails'
import AreaSkills from './profile/AreaSkills'
import { CheckList, Loaded } from './profile/ui'

interface Props {
  state: Loadable<Choices<Skill>>
  /** What is ticked now. */
  selected: string[]
  onChange: (selected: string[]) => void
}

/** The project form's skill pickers: professions and trades by area, and spiritual ones. */
export default function ProjectSkillsFields({ state, selected, onChange }: Props) {
  const { t } = useTranslation('profile')
  return (
    <Loaded state={state}>
      {({ catalog, selected: saved }) => (
        <div className="@container">
          <div className="grid items-start gap-4 @xl:grid-cols-2">
            <AreaSkills skills={offeredSkills(catalog, 'manual', saved)} selected={selected} onChange={onChange} readOnly={false} />
            <CheckList
              legend={t('skills.spiritual')}
              icon="spiritual"
              options={offeredSkills(catalog, 'spiritual', saved).map((s) => ({ id: s.id, label: currentLanguage() === 'en' ? s.nameEn : s.nameEs }))}
              selected={selected}
              onChange={onChange}
            />
          </div>
        </div>
      )}
    </Loaded>
  )
}
