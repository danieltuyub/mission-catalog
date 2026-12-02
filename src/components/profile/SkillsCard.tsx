import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { currentLanguage } from '../../i18n'
import {
  SKILL_CATEGORIES,
  getSkillChoices,
  getVerificationStates,
  setUserSkills,
  type Choices,
  type Skill,
  type SkillCategory,
} from '../../services/profileDetails'
import AreaSkills from './AreaSkills'
import { Card, CheckList, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

/** Called once per saved category; `spiritualChanged`: it was the verifiable one. */
type Props = CardProps & { onSaved: (spiritualChanged: boolean) => void }

type FormProps = Props & { initial: Choices<Skill>; editing: boolean; onClose: () => void }

function SkillsForm({ userId, onSaved, initial, editing, onClose }: FormProps) {
  const { t } = useTranslation('profile')
  const [saved, setSaved] = useState(initial.selected)
  const [selected, setSelected] = useState(initial.selected)
  const status = useCardSave()

  const ofCategory = (ids: string[], category: SkillCategory) =>
    ids.filter((id) => initial.catalog.some((s) => s.id === id && s.category === category))
  const changed = (category: SkillCategory) => {
    const before = ofCategory(saved, category)
    const after = ofCategory(selected, category)
    return before.length !== after.length || after.some((id) => !before.includes(id))
  }

  // An inactive skill, or one of an inactive area, can be kept, never added.
  const offered = (category: SkillCategory) =>
    initial.catalog.filter((s) => s.category === category && ((s.active && s.area?.active !== false) || saved.includes(s.id)))

  function submit(confirmed: boolean) {
    void status.save({
      needsWarning:
        !confirmed && changed('spiritual')
          ? async () => (await getVerificationStates(userId)).spiritual_skills === 'verified'
          : undefined,
      write: async () => {
        for (const category of SKILL_CATEGORIES.filter(changed)) {
          const ids = ofCategory(selected, category)
          await setUserSkills(userId, category, ids)
          // Kept per category: the next one may fail.
          setSaved((now) => [...now.filter((id) => !ofCategory(now, category).includes(id)), ...ids])
          onSaved(category === 'spiritual')
        }
        onClose()
      },
    })
  }

  function cancel() {
    setSelected(saved)
    status.cancel()
    onClose()
  }

  return (
    <form
      noValidate
      aria-label={t('skills.title')}
      className="@container space-y-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        submit(false)
      }}
    >
      <fieldset disabled={status.saving}>
        <div className="grid items-start gap-4 @md:grid-cols-2">
          <AreaSkills
            // Opening and closing the card starts the search over.
            key={String(editing)}
            skills={offered('manual')}
            readOnly={!editing}
            selected={selected}
            onChange={setSelected}
          />
          <CheckList
            legend={t('skills.spiritual')}
            icon="spiritual"
            readOnly={!editing}
            options={offered('spiritual').map((s) => ({ id: s.id, label: currentLanguage() === 'en' ? s.nameEn : s.nameEs }))}
            selected={selected}
            onChange={setSelected}
          />
        </div>
      </fieldset>
      <SaveBar status={status} editing={editing} dirty={SKILL_CATEGORIES.some(changed)} onCancel={cancel} onConfirm={() => submit(true)} />
    </form>
  )
}

/** Professions and trades (`manual`) and spiritual skills, from the catalog. */
export default function SkillsCard(props: Props) {
  const { t } = useTranslation('profile')
  const state = useLoad(getSkillChoices, props.userId)
  const [editing, setEditing] = useState(false)
  return (
    <Card title={t('skills.title')} pending={props.pending} editing={editing} onEdit={props.readOnly ? undefined : () => setEditing(true)}>
      <Loaded state={state}>
        {(choices) => <SkillsForm {...props} initial={choices} editing={editing} onClose={() => setEditing(false)} />}
      </Loaded>
    </Card>
  )
}
