import type { LatLngTuple } from 'leaflet'
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { RequestImage } from '../../pages/account/RequestsSection'
import { ghostButton, inputClass, primaryButton } from '../../pages/admin/styles'
import { isValidCountry } from '../../services/countries'
import { languageLabel } from '../../services/languages'
import { validateImage } from '../../services/imageUtils'
import { can } from '../../services/permissions'
import { canonicalPlace, EMPTY_PLACE, placeLabel } from '../../services/pinPlace'
import { getPins } from '../../services/pinService'
import { getProfileDetails } from '../../services/profileDetails'
import { canReadProfilePin, getProfileLocation, setShowOnMap, submitProfilePin, type ProfileLocation } from '../../services/profilePins'
import type { Pin } from '../../types'
import PinAttributeFields from '../PinAttributeFields'
import PlaceFields from '../PlaceFields'
import LocationPicker from './LocationPicker'
import { Card, ErrorText, Loaded, type CardProps } from './ui'
import { useCardSave } from './useCardSave'

type Props = CardProps & { location: ProfileLocation; onChanged: () => void }

/** Appearing on the map: saved as soon as it is toggled. */
function OptIn({ userId, readOnly, location, onChanged }: Props) {
  const { t } = useTranslation('profile')
  const [checked, setChecked] = useState(location.showOnMap)
  const status = useCardSave()
  const own = useAuth().userId === userId

  function toggle(next: boolean) {
    void status.save({
      write: async () => {
        await setShowOnMap(userId, next)
        setChecked(next)
        onChanged()
      },
    })
  }

  return (
    <div className="space-y-1">
      <label className="inline-flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={checked}
          disabled={readOnly || status.saving}
          onChange={(e) => toggle(e.target.checked)}
          className="size-4 accent-brand-primary"
        />
        {t('location.show')}
      </label>
      <p className="text-xs text-stone-500">{t(own ? 'location.showHint' : 'location.showHintOther')}</p>
      {status.error && <ErrorText>{status.error}</ErrorText>}
    </div>
  )
}

/** The pin's photo: the one already sent, a new file, or none. */
function PhotoField({
  sent,
  file,
  onFile,
  onRemove,
}: {
  sent: string | null
  file: File | null
  onFile: (file: File | null) => void
  onRemove: () => void
}) {
  const { t } = useTranslation('profile')
  const [preview, setPreview] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0] ?? null
    const invalid = next ? validateImage(next) : null
    if (invalid) e.target.value = ''
    setProblem(invalid)
    setPreview(next && !invalid ? URL.createObjectURL(next) : null)
    onFile(invalid ? null : next)
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm text-gray-700">
        {t('location.photo')}
        <input
          type="file"
          accept="image/*"
          onChange={choose}
          className="mt-1 block w-full text-sm text-gray-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-blush file:px-3 file:py-2 file:text-sm file:text-brand-primary hover:file:bg-brand-blush/70"
        />
      </label>
      {problem && <ErrorText>{problem}</ErrorText>}
      {file && preview ? (
        <img src={preview} alt={t('location.preview')} className="h-32 rounded-lg object-cover" />
      ) : (
        sent && (
          <div className="flex items-center gap-3">
            <RequestImage path={sent} />
            <button type="button" onClick={onRemove} className={ghostButton}>
              {t('location.removePhoto')}
            </button>
          </div>
        )
      )}
    </div>
  )
}

/** The place the pin is asked for: it starts at the last one sent. */
function PlaceForm({ userId, location, onChanged }: Props) {
  const { t } = useTranslation('profile')
  const uploaderId = useAuth().userId
  const last = location.request
  const [position, setPosition] = useState<LatLngTuple | null>(last ? [last.lat, last.lng] : null)
  const [place, setPlace] = useState(last ? { country: last.country, region: last.region, city: last.city } : EMPTY_PLACE)
  const [attrs, setAttrs] = useState({ kind: '', languages: last?.languages ?? [] })
  const [known, setKnown] = useState<Pin[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [removed, setRemoved] = useState(false)
  /** Remounts the file field once its file was sent. */
  const [sends, setSends] = useState(0)
  const sent = removed ? null : (last?.imagePath ?? null)
  const status = useCardSave()

  // The places already in use are suggested (and their spelling kept).
  useEffect(() => {
    let cancelled = false
    getPins().then(
      (pins) => !cancelled && setKnown(pins),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [])

  const valid = position !== null && isValidCountry(place.country, last?.country)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return status.fail(position ? t('location.invalidCountry') : t('location.noPoint'))
    const next = canonicalPlace(place, known)
    void status.save({
      write: async () => {
        await submitProfilePin(
          userId,
          { lat: position[0], lng: position[1], ...next, languages: attrs.languages },
          { upload: file && uploaderId ? { uploaderId, file } : undefined, keep: sent },
        )
        setPlace(next)
        setFile(null)
        setRemoved(false)
        setSends((n) => n + 1)
        onChanged()
      },
    })
  }

  return (
    <form noValidate aria-label={t('location.formLabel')} onSubmit={submit} className="space-y-4">
      <p className="text-sm text-stone-500">{t('location.hint')}</p>
      <LocationPicker position={position} onPick={setPosition} disabled={status.saving} />
      {position && (
        <p className="text-xs text-stone-500">
          {position[0].toFixed(5)}, {position[1].toFixed(5)}
        </p>
      )}
      <fieldset disabled={status.saving} className="space-y-3">
        <PlaceFields
          value={place}
          onChange={setPlace}
          known={known}
          currentCountry={last?.country}
          className="grid gap-3 sm:grid-cols-2"
          labelClassName="block text-sm text-gray-700"
          inputClassName={`${inputClass} mt-1 w-full`}
        />
        <PinAttributeFields
          hideKind
          value={attrs}
          onChange={setAttrs}
          labelClassName="block text-sm text-gray-700"
          inputClassName={`${inputClass} mt-1 w-full bg-white`}
        />
        <PhotoField key={sends} sent={sent} file={file} onFile={setFile} onRemove={() => setRemoved(true)} />
      </fieldset>
      {status.error && <ErrorText>{status.error}</ErrorText>}
      {status.done && (
        <p role="status" className="text-sm text-green-700">
          {t('location.sent')}
        </p>
      )}
      <div className="flex justify-end">
        <button type="submit" disabled={status.saving} className={primaryButton}>
          {status.saving ? t('location.sending') : t('location.send')}
        </button>
      </div>
    </form>
  )
}

/** For who may not see the pin: where they say they live. */
function Residence({ userId }: { userId: string }) {
  const { t } = useTranslation('profile')
  const state = useLoad(getProfileDetails, userId)
  return (
    <Card title={t('location.title')}>
      <Loaded state={state}>
        {({ homeCountry, homeDescription }) => (
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-[13px] text-stone-500">{t('origin.country')}</dt>
              <dd className="mt-1 text-stone-800">{homeCountry || '—'}</dd>
            </div>
            {homeDescription && (
              <div>
                <dt className="text-[13px] text-stone-500">{t('origin.description')}</dt>
                <dd className="mt-1 whitespace-pre-line break-words text-stone-800">{homeDescription}</dd>
              </div>
            )}
          </dl>
        )}
      </Loaded>
    </Card>
  )
}

type LocationProps = CardProps & { version: number }

/** The pin of this profile: whether it shows, and where it is asked to be. `version` changes when the profile was saved. */
function PinCard({ userId, readOnly, version }: LocationProps) {
  const { t } = useTranslation('profile')
  const auth = useAuth()
  const state = useLoad(getProfileLocation, userId, version)
  const [editing, setEditing] = useState(false)
  const own = auth.userId === userId
  // Asking also takes `pins.request`.
  const asks = editing && can(auth, 'pins.request')

  return (
    <Card title={t('location.title')} editing={editing} onEdit={readOnly ? undefined : () => setEditing(true)}>
      <Loaded state={state}>
        {(location) => {
          const props = { userId, readOnly: !editing, location, onChanged: state.reload }
          const sent = location.request
          const summary = sent && [placeLabel(sent), sent.languages.map(languageLabel).join(', ')].filter(Boolean).join(' · ')
          const pin = location.visible ? 'visible' : location.authorized ? 'hidden' : 'none'
          return (
            <div className="space-y-4">
              <div className="space-y-1 text-sm">
                <p className="font-medium text-stone-700">{t(`location.${pin === 'visible' && !own ? 'visibleOther' : pin}`)}</p>
                {location.hidden && <p className="text-amber-800">{t('location.hiddenByAdmin')}</p>}
                {location.request?.status === 'pending' && <p className="text-amber-800">{t('location.pending')}</p>}
                {location.request?.status === 'rejected' && <p className="text-red-700">{t('location.rejected')}</p>}
              </div>
              {!editing && summary && <p className="text-[13px] text-stone-500">{summary}</p>}
              {/* Someone else's box says nothing to who cannot tick it. */}
              {(own || !readOnly) && <OptIn {...props} />}
              {asks && <PlaceForm {...props} />}
              {editing && (
                <div className="flex justify-end">
                  <button type="button" onClick={() => setEditing(false)} className={ghostButton}>
                    {t('done')}
                  </button>
                </div>
              )}
            </div>
          )
        }}
      </Loaded>
    </Card>
  )
}

/** One's own location is always the pin: nothing to ask. */
const always = async () => true

/** The location block: the pin, or only the declared residence for who may not see the pin. */
export default function LocationCard(props: LocationProps) {
  const own = useAuth().userId === props.userId
  const pin = useLoad(own ? always : canReadProfilePin, props.userId)
  if (pin.data === true) return <PinCard {...props} />
  if (pin.data === false) return <Residence userId={props.userId} />
  // No card until it is known which one: swapping one for another would lose the focus.
  return <Loaded state={pin}>{() => null}</Loaded>
}
