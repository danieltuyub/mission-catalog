import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLoad } from '../../hooks/useLoad'
import { inputClass } from '../../pages/admin/styles'
import {
  HOUSEHOLDS,
  MAX_TESTIMONY,
  getProfileDetails,
  getVerificationStates,
  updateProfileDetails,
  type ProfileDetails,
} from '../../services/profileDetails'
import { Card, Loaded, SaveBar, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

/** `testimonyChanged`: false when only the household was saved. */
type Props = CardProps & { onSaved: (testimonyChanged: boolean) => void }

function TestimonyForm({ userId, readOnly, onSaved, initial }: Props & { initial: ProfileDetails }) {
  const { t } = useTranslation('profile')
  const id = useId()
  const [saved, setSaved] = useState(initial)
  const [household, setHousehold] = useState(initial.household)
  const [testimony, setTestimony] = useState(initial.testimony)
  const status = useCardSave()

  function submit(confirmed: boolean) {
    const text = testimony.trim()
    const changes: Partial<ProfileDetails> = {
      ...(household !== saved.household && { household }),
      ...(text !== saved.testimony && { testimony: text }),
    }
    void status.save({
      needsWarning:
        !confirmed && changes.testimony !== undefined
          ? async () => (await getVerificationStates(userId)).testimony === 'verified'
          : undefined,
      write: async () => {
        await updateProfileDetails(userId, changes)
        setSaved({ ...saved, ...changes })
        setTestimony(text)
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
        <fieldset>
          <legend className="mb-2 text-sm text-gray-700">{t('testimony.household')}</legend>
          <div className="flex gap-5">
            {HOUSEHOLDS.map((h) => (
              <label key={h} className="inline-flex items-center gap-2 text-sm text-stone-700">
                <input type="radio" name={`${id}-household`} checked={household === h} onChange={() => setHousehold(h)} className="size-4 accent-brand-primary" />
                {t(`testimony.${h}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block text-sm text-gray-700">
          {t('testimony.label')}
          <textarea
            rows={6}
            maxLength={MAX_TESTIMONY}
            value={testimony}
            onChange={(e) => setTestimony(e.target.value)}
            className={`${inputClass} mt-1 h-auto w-full py-2`}
          />
        </label>
      </fieldset>
      {!readOnly && <SaveBar status={status} onConfirm={() => submit(true)} />}
    </form>
  )
}

/** Whether the profile is a person's or a family's, and the testimony. */
export default function TestimonyCard(props: Props) {
  const { t } = useTranslation('profile')
  const state = useLoad(getProfileDetails, props.userId)
  return (
    <Card title={t('testimony.title')} pending={props.pending}>
      <Loaded state={state}>{(details) => <TestimonyForm {...props} initial={details} />}</Loaded>
    </Card>
  )
}
