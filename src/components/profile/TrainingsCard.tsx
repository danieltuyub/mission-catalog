import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { getTrainingChoices, setUserTrainings, type Choices, type Training } from '../../services/profileDetails'
import { Card, CheckList, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

function TrainingsForm({ userId, readOnly, initial }: CardProps & { initial: Choices<Training> }) {
  const { t } = useTranslation('profile')
  const [saved, setSaved] = useState(initial.selected)
  const [selected, setSelected] = useState(initial.selected)
  const status = useCardSave()
  const dirty = selected.length !== saved.length || selected.some((id) => !saved.includes(id))

  function submit(e: FormEvent) {
    e.preventDefault()
    void status.save({
      write: async () => {
        await setUserTrainings(userId, selected)
        setSaved(selected)
      },
    })
  }

  return (
    <form noValidate aria-label={t('trainings.title')} onSubmit={submit} className="space-y-4">
      <fieldset disabled={readOnly || status.saving}>
        <CheckList
          chipIcon="training"
          readOnly={readOnly}
          // An inactive training can be kept, never added.
          options={initial.catalog.filter((c) => c.active || saved.includes(c.id)).map((c) => ({ id: c.id, label: c.name }))}
          selected={selected}
          onChange={setSelected}
        />
      </fieldset>
      {!readOnly && <SaveBar status={status} dirty={dirty} />}
    </form>
  )
}

/** Trainings taken, from the catalog. */
export default function TrainingsCard(props: CardProps) {
  const { t } = useTranslation('profile')
  const state = useLoad(getTrainingChoices, props.userId)
  return (
    <Card title={t('trainings.title')}>
      <Loaded state={state}>{(choices) => <TrainingsForm {...props} initial={choices} />}</Loaded>
    </Card>
  )
}
