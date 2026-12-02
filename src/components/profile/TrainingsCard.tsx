import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import FormSelect from '../FormSelect'
import { inputClass } from '../../pages/admin/styles'
import { getTrainingChoices, setUserTrainings, type TrainingChoices } from '../../services/profileDetails'
import { Card, CheckList, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

type FormProps = CardProps & { initial: TrainingChoices; editing: boolean; onClose: () => void }

const FIRST_YEAR = 1950

function TrainingsForm({ userId, initial, editing, onClose }: FormProps) {
  const { t } = useTranslation('profile')
  const [saved, setSaved] = useState(initial.selected)
  const [selected, setSelected] = useState(initial.selected)
  const [savedYears, setSavedYears] = useState(initial.years)
  const [years, setYears] = useState(initial.years)
  const status = useCardSave()
  const dirty =
    selected.length !== saved.length || selected.some((id) => !saved.includes(id) || years[id] !== savedYears[id])
  // An inactive training can be kept, never added.
  const options = initial.catalog.filter((c) => c.active || saved.includes(c.id)).map((c) => ({ id: c.id, label: c.name }))
  const [thisYear] = useState(() => new Date().getFullYear())
  const yearChoices = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => thisYear - i)

  function setYear(id: string, value: string) {
    const next = { ...years }
    if (value) next[id] = Number(value)
    else delete next[id]
    setYears(next)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void status.save({
      write: async () => {
        const kept = Object.fromEntries(Object.entries(years).filter(([id]) => selected.includes(id)))
        await setUserTrainings(userId, selected, kept)
        setSaved(selected)
        setSavedYears(kept)
        setYears(kept)
        onClose()
      },
    })
  }

  function cancel() {
    setSelected(saved)
    setYears(savedYears)
    status.cancel()
    onClose()
  }

  return (
    <form noValidate aria-label={t('trainings.title')} onSubmit={submit} className="space-y-4">
      <fieldset disabled={status.saving}>
        <CheckList
          chipIcon="training"
          readOnly={!editing}
          options={options}
          selected={selected}
          onChange={setSelected}
          notes={years}
        />
        {editing && selected.length > 0 && (
          <ul className="mt-4 divide-y divide-stone-100">
            {options
              .filter((o) => selected.includes(o.id))
              .map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0 text-sm text-stone-700">{o.label}</span>
                  <FormSelect
                    aria-label={t('trainings.yearOf', { name: o.label })}
                    value={years[o.id] ?? ''}
                    onChange={(e) => setYear(o.id, e.target.value)}
                    className={`${inputClass} w-32`}
                  >
                    <option value="">{t('trainings.noYear')}</option>
                    {yearChoices.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </FormSelect>
                </li>
              ))}
          </ul>
        )}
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
