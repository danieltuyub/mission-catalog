import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { inputClass } from '../../pages/admin/styles'
import { COUNTRIES, isValidCountry, matchCountry } from '../../services/countries'
import { MAX_HOME_DESCRIPTION, getProfileDetails, updateProfileDetails, type ProfileDetails } from '../../services/profileDetails'
import Combobox from '../Combobox'
import { Card, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

const COUNTRY_OPTIONS = COUNTRIES.map((c) => ({ value: c, label: c }))
/** Hidden for now: the text is kept in the database, nobody writes it. */
const SHOW_DESCRIPTION: boolean = false

function OriginForm({ userId, readOnly, initial }: CardProps & { initial: ProfileDetails }) {
  const { t } = useTranslation('profile')
  const id = useId()
  const [saved, setSaved] = useState(initial)
  const [country, setCountry] = useState(initial.homeCountry)
  const [description, setDescription] = useState(initial.homeDescription)
  const status = useCardSave()

  function submit(e: FormEvent) {
    e.preventDefault()
    // Optional, but when written it comes from the list.
    if (country.trim() && !isValidCountry(country, saved.homeCountry)) return status.fail(t('origin.invalidCountry'))
    const next = { homeCountry: matchCountry(country) ?? country.trim(), homeDescription: description.trim() }
    const changes: Partial<ProfileDetails> = {
      ...(next.homeCountry !== saved.homeCountry && { homeCountry: next.homeCountry }),
      ...(next.homeDescription !== saved.homeDescription && { homeDescription: next.homeDescription }),
    }
    void status.save({
      write: async () => {
        await updateProfileDetails(userId, changes)
        setSaved({ ...saved, ...changes })
        setCountry(next.homeCountry)
        setDescription(next.homeDescription)
      },
    })
  }

  return (
    <form noValidate aria-label={t('origin.title')} onSubmit={submit} className="space-y-4">
      <fieldset disabled={readOnly || status.saving} className="space-y-4">
        <div className="text-sm text-gray-700 sm:w-1/2 sm:pr-2">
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
      </fieldset>
      {!readOnly && <SaveBar status={status} />}
    </form>
  )
}

/** Where the user comes from. */
export default function OriginCard(props: CardProps) {
  const { t } = useTranslation('profile')
  const state = useLoad(getProfileDetails, props.userId)
  return (
    <Card title={t('origin.title')}>
      <Loaded state={state}>{(details) => <OriginForm {...props} initial={details} />}</Loaded>
    </Card>
  )
}
