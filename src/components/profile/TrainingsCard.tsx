import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import FormSelect from '../FormSelect'
import { inputClass } from '../../pages/admin/styles'
import { getTrainingChoices, MAX_TRAINING_PLACE, setUserTrainings, type TrainingChoices } from '../../services/profileDetails'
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
  const [savedPlaces, setSavedPlaces] = useState(initial.places)
  const [places, setPlaces] = useState(initial.places)
  const status = useCardSave()
  const dirty =
    selected.length !== saved.length ||
    selected.some((id) => !saved.includes(id) || years[id] !== savedYears[id] || (places[id] ?? '').trim() !== (savedPlaces[id] ?? ''))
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
        const keptPlaces = Object.fromEntries(
          Object.entries(places).flatMap(([id, place]) => (selected.includes(id) && place.trim() ? [[id, place.trim()]] : [])),
        )
        await setUserTrainings(userId, selected, kept, keptPlaces)
        setSavedPlaces(keptPlaces)
        setPlaces(keptPlaces)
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
    setPlaces(savedPlaces)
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
          places={places}
        />
        {editing && selected.length > 0 && (
          <ul className="mt-4 divide-y divide-stone-100">
            {options
              .filter((o) => selected.includes(o.id))
              .map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 py-2">
                  <span className="min-w-40 flex-1 text-sm text-stone-700">{o.label}</span>
                  <input
                    aria-label={t('trainings.placeOf', { name: o.label })}
                    placeholder={t('trainings.place')}
                    value={places[o.id] ?? ''}
                    maxLength={MAX_TRAINING_PLACE}
                    onChange={(e) => setPlaces({ ...places, [o.id]: e.target.value })}
                    className={`${inputClass} w-full sm:w-64`}
                  />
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
