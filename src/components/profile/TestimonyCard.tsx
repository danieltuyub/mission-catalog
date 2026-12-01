import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { inputClass } from '../../pages/admin/styles'
import { COUNTRIES, isValidCountry, matchCountry } from '../../services/countries'
import {
  HOUSEHOLDS,
  MAX_HOME_DESCRIPTION,
  MAX_TESTIMONY,
  getProfileDetails,
  getVerificationStates,
  updateProfileDetails,
  type ProfileDetails,
} from '../../services/profileDetails'
import Combobox from '../Combobox'
import { Card, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

/** `testimonyChanged`: false when only the household was saved. */
type Props = CardProps & { onSaved: (testimonyChanged: boolean) => void }

const COUNTRY_OPTIONS = COUNTRIES.map((c) => ({ value: c, label: c }))
/** Hidden for now: the text is kept in the database, nobody writes it. */
const SHOW_DESCRIPTION: boolean = false

function TestimonyForm({ userId, readOnly, onSaved, initial }: Props & { initial: ProfileDetails }) {
  const { t } = useTranslation('profile')
  const id = useId()
  const [saved, setSaved] = useState(initial)
  const [household, setHousehold] = useState(initial.household)
  const [testimony, setTestimony] = useState(initial.testimony)
  const [country, setCountry] = useState(initial.homeCountry)
  const [description, setDescription] = useState(initial.homeDescription)
  const status = useCardSave()

  const text = testimony.trim()
  const next = { homeCountry: matchCountry(country) ?? country.trim(), homeDescription: description.trim() }
  const changes: Partial<ProfileDetails> = {
    ...(household !== saved.household && { household }),
    ...(text !== saved.testimony && { testimony: text }),
    ...(next.homeCountry !== saved.homeCountry && { homeCountry: next.homeCountry }),
    ...(next.homeDescription !== saved.homeDescription && { homeDescription: next.homeDescription }),
  }

  function submit(confirmed: boolean) {
    // Optional, but when written it comes from the list.
    if (country.trim() && !isValidCountry(country, saved.homeCountry)) return status.fail(t('origin.invalidCountry'))
    void status.save({
      needsWarning:
        !confirmed && changes.testimony !== undefined
          ? async () => (await getVerificationStates(userId)).testimony === 'verified'
          : undefined,
      write: async () => {
        await updateProfileDetails(userId, changes)
        setSaved({ ...saved, ...changes })
        setTestimony(text)
        setCountry(next.homeCountry)
        setDescription(next.homeDescription)
        onSaved(changes.testimony !== undefined)
      },
    })
  }

  return (
    <form
      noValidate
      aria-label={t('testimony.title')}
      className="space-y-4"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        submit(false)
      }}
    >
      <fieldset disabled={readOnly || status.saving} className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <fieldset>
            <legend className="mb-1 text-sm text-gray-700">{t('testimony.household')}</legend>
            <div className="flex h-10 items-center gap-1 rounded-full bg-stone-200/70 p-1">
              {HOUSEHOLDS.map((h) => (
                <label
                  key={h}
                  className="inline-flex h-8 cursor-pointer items-center rounded-full px-4 text-sm text-stone-600 has-[:checked]:bg-white has-[:checked]:font-medium has-[:checked]:text-brand-primary has-[:checked]:shadow-sm has-[:disabled]:cursor-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-sage"
                >
                  <input type="radio" name={`${id}-household`} checked={household === h} onChange={() => setHousehold(h)} className="sr-only" />
                  {t(`testimony.${h}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="min-w-48 max-w-xs flex-1 text-sm text-gray-700">
            <label htmlFor={`${id}-country`}>{t('origin.country')}</label>
            <div className="mt-1">
              <Combobox
                id={`${id}-country`}
                text={country}
                onText={setCountry}
                onPick={setCountry}
                options={COUNTRY_OPTIONS}
                listLabel={t('origin.countries')}
                maxLength={100}
                inputClassName={`${inputClass} w-full`}
              />
            </div>
          </div>
        </div>
        {SHOW_DESCRIPTION && (
          <label className="block text-sm text-gray-700">
            {t('origin.description')}
            <textarea
              rows={3}
              maxLength={MAX_HOME_DESCRIPTION}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={`${inputClass} mt-1 h-auto w-full py-2`}
            />
          </label>
        )}
        <div>
          <label htmlFor={`${id}-testimony`} className="text-sm text-gray-700">
            {t('testimony.label')}
          </label>
          <textarea
            id={`${id}-testimony`}
            aria-describedby={`${id}-count`}
            rows={6}
            maxLength={MAX_TESTIMONY}
            value={testimony}
            onChange={(e) => setTestimony(e.target.value)}
            className={`${inputClass} mt-1 block h-auto w-full py-2`}
          />
          {!readOnly && (
            <p id={`${id}-count`} className="mt-1 text-right text-xs tabular-nums text-stone-500">
              {testimony.length} / {MAX_TESTIMONY}
            </p>
          )}
        </div>
      </fieldset>
      {!readOnly && <SaveBar status={status} dirty={Object.keys(changes).length > 0} onConfirm={() => submit(true)} />}
    </form>
  )
}

/** Whether the profile is a person's or a family's, where they come from, and the testimony. */
export default function TestimonyCard(props: Props) {
  const { t } = useTranslation('profile')
  const state = useLoad(getProfileDetails, props.userId)
  return (
    <Card title={t('testimony.title')} pending={props.pending}>
      <Loaded state={state}>{(details) => <TestimonyForm {...props} initial={details} />}</Loaded>
    </Card>
  )
}
