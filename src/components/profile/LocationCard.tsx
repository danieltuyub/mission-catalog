import type { LatLngTuple } from 'leaflet'
import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useLoad } from '../../hooks/useLoad'
import { inputClass, primaryButton } from '../../pages/admin/styles'
import { isValidCountry } from '../../services/countries'
import { can } from '../../services/permissions'
import { canonicalPlace, EMPTY_PLACE } from '../../services/pinPlace'
import { getPins } from '../../services/pinService'
import { getProfileLocation, setShowOnMap, submitProfilePin, type ProfileLocation } from '../../services/profilePins'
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
      <p className="text-xs text-stone-500">{t('location.showHint')}</p>
      {status.error && <ErrorText>{status.error}</ErrorText>}
    </div>
  )
}

/** The place the pin is asked for: it starts at the last one sent. */
function PlaceForm({ userId, location, onChanged }: Props) {
  const { t } = useTranslation('profile')
  const last = location.request
  const [position, setPosition] = useState<LatLngTuple | null>(last ? [last.lat, last.lng] : null)
  const [place, setPlace] = useState(last ? { country: last.country, region: last.region, city: last.city } : EMPTY_PLACE)
  const [attrs, setAttrs] = useState({ kind: '', languages: last?.languages ?? [] })
  const [known, setKnown] = useState<Pin[]>([])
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
        await submitProfilePin(userId, { lat: position[0], lng: position[1], ...next, languages: attrs.languages })
        setPlace(next)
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
          className="grid gap-3 sm:grid-cols-3"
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

/** The pin of this profile: whether it shows, and where it is asked to be. `version` changes when the profile was saved. */
export default function LocationCard({ userId, readOnly, version }: CardProps & { version: number }) {
  const { t } = useTranslation('profile')
  const auth = useAuth()
  const state = useLoad(getProfileLocation, userId, version)
  // Asking also takes `pins.request`.
  const asks = !readOnly && can(auth, 'pins.request')

  return (
    <Card title={t('location.title')}>
      <Loaded state={state}>
        {(location) => {
          const props = { userId, readOnly, location, onChanged: state.reload }
          const pin = location.visible ? 'visible' : location.authorized ? 'hidden' : 'none'
          return (
            <div className="space-y-4">
              <div className="space-y-1 text-sm">
                <p className="font-medium text-stone-700">{t(`location.${pin}`)}</p>
                {location.request?.status === 'pending' && <p className="text-amber-800">{t('location.pending')}</p>}
                {location.request?.status === 'rejected' && <p className="text-red-700">{t('location.rejected')}</p>}
              </div>
              <OptIn {...props} />
              {asks && <PlaceForm {...props} />}
            </div>
          )
        }}
      </Loaded>
    </Card>
  )
}
