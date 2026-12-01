import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { getTrainingChoices, setUserTrainings, type Choices, type Training } from '../../services/profileDetails'
import { Card, CheckList, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

type FormProps = CardProps & { initial: Choices<Training>; editing: boolean; onClose: () => void }

function TrainingsForm({ userId, initial, editing, onClose }: FormProps) {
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
    <form noValidate aria-label={t('trainings.title')} onSubmit={submit} className="space-y-4">
      <fieldset disabled={status.saving}>
        <CheckList
          chipIcon="training"
          readOnly={!editing}
          // An inactive training can be kept, never added.
          options={initial.catalog.filter((c) => c.active || saved.includes(c.id)).map((c) => ({ id: c.id, label: c.name }))}
          selected={selected}
          onChange={setSelected}
        />
      </fieldset>
      <SaveBar status={status} editing={editing} dirty={dirty} onCancel={cancel} />
    </form>
  )
}

/** Trainings taken, from the catalog. */
export default function TrainingsCard(props: CardProps) {
  const { t } = useTranslation('profile')
  const state = useLoad(getTrainingChoices, props.userId)
  const [editing, setEditing] = useState(false)
  return (
    <Card title={t('trainings.title')} editing={editing} onEdit={props.readOnly ? undefined : () => setEditing(true)}>
      <Loaded state={state}>
        {(choices) => <TrainingsForm {...props} initial={choices} editing={editing} onClose={() => setEditing(false)} />}
      </Loaded>
    </Card>
  )
}
