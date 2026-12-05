import type { LatLngTuple } from 'leaflet'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import AdminPinsMap from '../../components/AdminPinsMap'
import Combobox from '../../components/Combobox'
import Pagination from '../../components/Pagination'
import PinFormModal from '../../components/PinFormModal'
import { useAuth } from '../../hooks/useAuth'
import { useAdminPinId, useAdminPinUserId } from '../../hooks/useRoute'
import { useUserDirectory } from '../../hooks/useUserDirectory'
import { languageLabel } from '../../services/languages'
import { kindLabel } from '../../services/pinKinds'
import { listPinContacts, setPinContact } from '../../services/pinContacts'
import { updatePinWithImage } from '../../services/pinEdit'
import { listPinLocations } from '../../services/pinLocations'
import { placeLabel, placeSuggestions } from '../../services/pinPlace'
import { deletePin, getPins, pinImageUrl } from '../../services/pinService'
import { MAX_HIDE_REASON, listHiddenPins, setPinHidden, type HiddenPin } from '../../services/pinVisibility'
import { countryCode } from '../../services/countries'
import PinStatusChip from '../../components/PinStatusChip'
import { PIN_STATUSES, setPinStatus, statusOf } from '../../services/pinStatus'
import { deleteProfilePin, listProfilePins, type ProfilePin } from '../../services/profilePins'
import { can, canIn, hasProfileAccess } from '../../services/permissions'
import { showToast } from '../../services/toast'
import type { Pin, PinStatus } from '../../types'
import PinDetailView from './PinDetailView'
import UserProfileView from './UserProfileView'
import { Chips, ConfirmButton, Empty, LoadError, Loading, SearchBox } from './ui'
import { card, ghostButton, inputClass, matches } from './styles'

const PAGE_SIZE = 8
const NO_PINS: Pin[] = []
/** Filter value for pins without a country yet. */
const NO_COUNTRY = '\u0000'
const NO_REGION = '\u0000'
const ALL = ''
/** From here on the country filter is searchable instead of a plain list. */
const SEARCHABLE_FROM = 10

/** The map's pins plus the hidden profile ones; `profiles` says which are of a profile, and whether they show. */
async function loadPins(inZones: boolean) {
  // The exact places come only for the pins the viewer manages: in zones, that is the list.
  const [shown, ofProfiles, mine, hidden] = await Promise.all([
    getPins({ withHidden: true }),
    listProfilePins(),
    inZones ? listPinLocations() : null,
    // Only marks: without them the list still works.
    listHiddenPins().catch(() => new Map<string, HiddenPin>()),
  ])
  const ids = new Set(shown.map((p) => p.id))
  return {
    list: [...shown, ...ofProfiles.filter((p) => !ids.has(p.pin.id)).map((p) => p.pin)].filter((p) => !mine || mine.has(p.id)),
    profiles: new Map(ofProfiles.map((p) => [p.pin.id, p])),
    hidden,
  }
}

/** Why a pin is hidden: asked before hiding it. */
function HideForm({ title, busy, onHide, onCancel }: { title: string; busy: boolean; onHide: (reason: string) => void; onCancel: () => void }) {
  const { t } = useTranslation('admin')
  const [reason, setReason] = useState('')
  return (
    <form
      aria-label={t('pins.hideAria', { title })}
      onSubmit={(e) => {
        e.preventDefault()
        if (reason.trim()) onHide(reason)
      }}
      className="mt-3 space-y-2"
    >
      <label className="block text-sm text-stone-600">
        {t('pins.hideReason')}
        <input autoFocus value={reason} maxLength={MAX_HIDE_REASON} onChange={(e) => setReason(e.target.value)} className={`${inputClass} mt-1 w-full`} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={ghostButton}>
          {t('cancel')}
        </button>
        <button type="submit" disabled={busy || !reason.trim()} className={ghostButton}>
          {t('pins.confirmHide')}
        </button>
      </div>
    </form>
  )
}

type Shown = 'all' | 'visible' | 'hidden'

interface ListProps {
  /** A profile covers the list: it reads the pins again on the way back (the profile may have changed). */
  away: boolean
  onOpenProfile: (pinId: string) => void
}

function PinList({ away, onOpenProfile }: ListProps) {
  const { t } = useTranslation('admin')
  const { t: tm } = useTranslation('map')
  const [pins, setPins] = useState<Pin[] | null>(null)
  const [profiles, setProfiles] = useState<Map<string, ProfilePin>>(new Map())
  const [hidden, setHidden] = useState<Map<string, HiddenPin>>(new Map())
  const [showing, setShowing] = useState<Shown>('all')
  const [status, setStatus] = useState<PinStatus | typeof ALL>(ALL)
  /** The pin whose reason to hide it is being written. */
  const [hiding, setHiding] = useState<string | null>(null)
  const auth = useAuth()
  const detailId = useAdminPinId()
  /** The pin whose detail was opened: brought back into view on return. */
  const detailed = useRef<string | null>(null)
  const inZones = !can(auth, 'pins.write')
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [country, setCountry] = useState(ALL)
  const [countryText, setCountryText] = useState('')
  const [region, setRegion] = useState(ALL)
  const [editing, setEditing] = useState<Pin | null>(null)
  const { users, nameOf, fullNameOf } = useUserDirectory()
  const [contacts, setContacts] = useState<Map<string, string>>(new Map())
  const [busy, setBusy] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Below `lg` the list and the map take turns.
  const [view, setView] = useState<'list' | 'map'>('list')
  const [exact, setExact] = useState<Map<string, LatLngTuple>>(new Map())
  // A pin chosen on the map: its card is brought into view once its page is showing.
  const reveal = useRef<string | null>(null)

  useEffect(() => {
    if (away) return
    let cancelled = false
    loadPins(inZones).then(
      ({ list, profiles, hidden }) => {
        if (cancelled) return
        setPins(list)
        setProfiles(profiles)
        setHidden(hidden)
        setError(null)
      },
      () => !cancelled && setError(t('pins.loadFailed')),
    )
    return () => {
      cancelled = true
    }
  }, [inZones, version, away, t])

  // Who answers for each pin (private table): when it cannot be read the selectors just start empty.
  useEffect(() => {
    let cancelled = false
    listPinContacts().then(
      (map) => !cancelled && setContacts(map),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [version])

  // The real places (private): when they cannot be read the map falls back to the approximate ones.
  useEffect(() => {
    let cancelled = false
    listPinLocations().then(
      (map) => !cancelled && setExact(map),
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [version])

  useEffect(() => {
    if (reveal.current !== selectedId || !selectedId) return
    reveal.current = null
    document.getElementById(`pin-card-${selectedId}`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId, page])

  useEffect(() => {
    if (detailId) detailed.current = detailId
    else if (detailed.current) {
      document.getElementById(`pin-card-${detailed.current}`)?.scrollIntoView?.({ block: 'center' })
      detailed.current = null
    }
  }, [detailId])

  const all = pins ?? NO_PINS
  /** A profile pin is titled with a first name: here its person goes by the full one. */
  const titleOf = useCallback(
    (pin: Pin) => {
      const profile = profiles.get(pin.id)
      return (profile && fullNameOf(profile.userId)) || pin.title
    },
    [profiles, fullNameOf],
  )
  /** On the public map: neither hidden by an administrator nor, for a profile pin, by its person. */
  const onMap = useCallback((pin: Pin) => !hidden.has(pin.id) && (profiles.get(pin.id)?.visible ?? true), [hidden, profiles])
  // The same filters decide the list and the pins on the map.
  const filtered = useMemo(() => {
    const byVisibility = showing === 'all' ? all : all.filter((p) => onMap(p) === (showing === 'visible'))
    const byState = status === ALL ? byVisibility : byVisibility.filter((p) => statusOf(p) === status)
    const byCountry = country === ALL ? byState : byState.filter((p) => (country === NO_COUNTRY ? !p.country : p.country === country))
    const inCountry = country !== ALL && country !== NO_COUNTRY
    const byRegion = region === ALL || !inCountry ? byCountry : byCountry.filter((p) => (region === NO_REGION ? !p.region : p.region === region))
    return query.trim() ? byRegion.filter((p) => matches(`${titleOf(p)} ${p.description} ${placeLabel(p)}`, query)) : byRegion
  }, [all, showing, status, onMap, country, region, query, titleOf])
  const mapPins = useMemo(
    () => filtered.map((p) => ({ id: p.id, status: p.status, position: exact.get(p.id) ?? ([p.lat, p.lng] as LatLngTuple) })),
    [filtered, exact],
  )

  function selectFromMap(id: string) {
    const index = filtered.findIndex((p) => p.id === id)
    reveal.current = id
    setSelectedId(id)
    if (index >= 0) setPage(Math.floor(index / PAGE_SIZE) + 1)
  }

  function chooseCountry(value: string) {
    setCountry(value)
    setRegion(ALL)
    setPage(1)
  }

  async function changeHidden(pin: Pin, hide: boolean, reason = '') {
    setBusy(pin.id)
    try {
      await setPinHidden(pin.id, hide, reason)
      setHiding(null)
      showToast(t(hide ? 'pins.hiddenDone' : 'pins.shownDone'))
      setVersion((v) => v + 1)
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error'))
    }
    setBusy(null)
  }

  async function changeStatus(pin: Pin, next: PinStatus) {
    setBusy(pin.id)
    try {
      await setPinStatus(pin.id, next)
      setPins((list) => (list ?? []).map((p) => (p.id === pin.id ? { ...p, status: next } : p)))
      showToast(t('pins.saved'))
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('error'))
    }
    setBusy(null)
  }

  async function remove(pin: Pin) {
    setBusy(pin.id)
    try {
      if (profiles.has(pin.id)) await deleteProfilePin(pin)
      else await deletePin(pin)
      setPins((list) => (list ?? []).filter((p) => p.id !== pin.id))
      setSelectedId((id) => (id === pin.id ? null : id))
      showToast(t('pins.deleted'))
    } catch {
      showToast(t('pins.deleteFailed'))
    }
    setBusy(null)
  }

  if (error && !pins) return <LoadError message={error} onRetry={() => setVersion((v) => v + 1)} />
  if (!pins) return <Loading />

  const countries = placeSuggestions(pins, { country: '', region: '', city: '' }).countries
  const withoutCountry = pins.filter((p) => !p.country).length
  const byCountry = country === ALL ? pins : pins.filter((p) => (country === NO_COUNTRY ? !p.country : p.country === country))
  // The state filter only exists inside a country.
  const inCountry = country !== ALL && country !== NO_COUNTRY
  const regions = inCountry ? placeSuggestions(byCountry, { country: '', region: '', city: '' }).regions : []
  const withoutRegion = byCountry.filter((p) => !p.region).length
  const totalPages = Math.max(Math.ceil(filtered.length / PAGE_SIZE), 1)
  const current = Math.min(page, totalPages)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const profileLink = (userId: string) => (userId === auth.userId || hasProfileAccess(auth) ? `#/admin/pines/${userId}` : undefined)
  /** Who manages pins there, or reads that part of the audit trail anyway. */
  const readsDetail = (pin: Pin) =>
    canIn(auth, 'pins.write', pin.country_code ?? countryCode(pin.country)) || can(auth, profiles.has(pin.id) ? 'profiles.audit_read' : 'users.manage')
  const detail = detailId ? pins.find((p) => p.id === detailId && readsDetail(p)) : undefined
  const detailProfile = detail && profiles.get(detail.id)

  return (
    <>
    {detail && (
      <PinDetailView
        key={detail.id}
        pin={detail}
        title={titleOf(detail)}
        contact={contacts.has(detail.id) ? nameOf(contacts.get(detail.id)!) : t('pins.noContact')}
        hidden={hidden.get(detail.id)}
        hiddenByPerson={detailProfile?.visible === false}
        exact={exact.get(detail.id)}
        profileHref={detailProfile && profileLink(detailProfile.userId)}
        onOpenProfile={() => onOpenProfile(detail.id)}
      />
    )}
    {detailId && !detail && (
      <div className="space-y-3">
        <a href="#/admin/pines" className={ghostButton}>
          {t('pins.back')}
        </a>
        <Empty>{t('pins.detail.notFound')}</Empty>
      </div>
    )}
    <section hidden={!!detailId} aria-label={t('pins.label')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <SearchBox
          label={t('pins.search')}
          value={query}
          onChange={(v) => {
            setQuery(v)
            setPage(1)
          }}
        />
        <div className="flex flex-wrap items-center gap-3">
          {countries.length > SEARCHABLE_FROM ? (
            <div className="w-56">
              <Combobox
                id="pins-country-filter"
                aria-label={t('pins.filterCountry')}
                listLabel={t('pins.countriesWithPins')}
                placeholder={t('pins.allCountriesCount', { count: pins.length })}
                text={countryText}
                options={[
                  { value: ALL, label: t('pins.allCountries') },
                  ...countries.map((c) => ({ value: c, label: `${c} (${pins.filter((p) => p.country === c).length})` })),
                  ...(withoutCountry > 0 ? [{ value: NO_COUNTRY, label: t('pins.noCountryCount', { count: withoutCountry }) }] : []),
                ]}
                onText={(text) => {
                  setCountryText(text)
                  // Clearing the text clears the filter.
                  if (!text.trim()) chooseCountry(ALL)
                }}
                onPick={(value) => {
                  setCountryText(value === ALL ? '' : value === NO_COUNTRY ? t('pins.noCountry') : value)
                  chooseCountry(value)
                }}
                inputClassName={`${inputClass} w-full`}
              />
            </div>
          ) : (
            <select
              aria-label={t('pins.filterCountry')}
              value={country}
              onChange={(e) => chooseCountry(e.target.value)}
              className={inputClass}
            >
              <option value={ALL}>{t('pins.allCountriesCount', { count: pins.length })}</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c} ({pins.filter((p) => p.country === c).length})
                </option>
              ))}
              {withoutCountry > 0 && <option value={NO_COUNTRY}>{t('pins.noCountryCount', { count: withoutCountry })}</option>}
            </select>
          )}
          {inCountry && regions.length > 0 && (
            <select
              aria-label={t('pins.filterRegion')}
              value={region}
              onChange={(e) => {
                setRegion(e.target.value)
                setPage(1)
              }}
              className={inputClass}
            >
              <option value={ALL}>{t('pins.allRegions')}</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r} ({byCountry.filter((p) => p.region === r).length})
                </option>
              ))}
              {withoutRegion > 0 && <option value={NO_REGION}>{t('pins.noRegionCount', { count: withoutRegion })}</option>}
            </select>
          )}
          {totalPages > 1 && <Pagination page={current} totalPages={totalPages} onChange={setPage} />}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
      <Chips
        label={t('pins.visibility')}
        value={showing}
        onChange={(value) => {
          setShowing(value)
          setPage(1)
        }}
        options={(['all', 'visible', 'hidden'] as const).map((id) => ({ id, label: t(`pins.show.${id}`) }))}
      />
        <select
          aria-label={t('pins.filterStatus')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as PinStatus | typeof ALL)
            setPage(1)
          }}
          className={inputClass}
        >
          <option value={ALL}>{t('pins.allStatuses')}</option>
          {PIN_STATUSES.map((s) => (
            <option key={s} value={s}>
              {tm(`status.${s}`)}
            </option>
          ))}
        </select>
      </div>
      {/* Below `lg` the list and the map take turns. */}
      <div className="lg:hidden">
        <Chips
          label={t('pins.view')}
          value={view}
          onChange={setView}
          options={[
            { id: 'list', label: t('pins.list') },
            { id: 'map', label: t('pins.map') },
          ]}
        />
      </div>

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className={`space-y-4 ${view === 'map' ? 'hidden lg:block' : ''}`}>
      {shown.length === 0 ? (
        <Empty>{pins.length === 0 ? t('pins.none') : t('pins.noMatch')}</Empty>
      ) : (
        <ul className="space-y-3">
          {shown.map((pin) => {
            const selected = pin.id === selectedId
            const profile = profiles.get(pin.id)
            const mark = hidden.get(pin.id)
            const hides = canIn(auth, 'pins.hide', pin.country_code ?? countryCode(pin.country))
            const faded = onMap(pin) ? '' : 'opacity-60'
            // Opened over this list, so going back returns here.
            const href = profile && profileLink(profile.userId)
            return (
              <li
                key={pin.id}
                id={`pin-card-${pin.id}`}
                // Clicking the card (not its controls) shows the pin on the map.
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('button, select, a, label, input')) setSelectedId(pin.id)
                }}
                className={`${card} flex cursor-pointer gap-4 ${selected ? 'ring-2 ring-brand-sage' : ''}`}
              >
                {pin.image_path && (
                  <img src={pinImageUrl(pin.image_path)} alt="" loading="lazy" className={`size-20 shrink-0 rounded-xl bg-stone-200 object-cover ${faded}`} />
                )}
                <div className="min-w-0 flex-1">
                  <h3 className={`truncate text-sm font-semibold text-brand-primary ${faded}`}>
                    <button
                      type="button"
                      title={t('pins.seeOnMap')}
                      aria-label={t('pins.seeOnMapAria', { title: titleOf(pin) })}
                      aria-pressed={selected}
                      onClick={() => setSelectedId(pin.id)}
                      className="max-w-full truncate text-left hover:underline focus-visible:outline-2 focus-visible:outline-brand-sage"
                    >
                      {titleOf(pin)}
                    </button>
                  </h3>
                  <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-medium">
                    <PinStatusChip status={statusOf(pin)} />
                    {profile && <span className="rounded-full bg-brand-blush/60 px-2.5 py-0.5 text-brand-primary">{t('pins.profile')}</span>}
                    {profile && !profile.visible && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{t('pins.hidden')}</span>}
                    {mark && <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-stone-700">{t('pins.hiddenByAdmin')}</span>}
                  </p>
                  {mark && <p className="mt-1 text-xs text-stone-500">{t('pins.reason', { text: mark.reason })}</p>}
                  {pin.description && <p className="mt-1 line-clamp-2 text-sm text-stone-500">{pin.description}</p>}
                  <p className="mt-2 text-xs text-stone-400">
                    {[kindLabel(pin.kind), placeLabel(pin) || t('pins.noCountry')].filter(Boolean).join(' · ')}
                  </p>
                  {pin.languages.length > 0 && (
                    <ul aria-label={t('pins.languages')} className="mt-1.5 flex flex-wrap gap-1.5">
                      {pin.languages.map((code) => (
                        <li key={code} className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
                          {languageLabel(code)}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-stone-600">
                      {t('pins.contact')}{' '}
                      <span className="text-stone-900">{contacts.has(pin.id) ? nameOf(contacts.get(pin.id)!) : t('pins.noContact')}</span>
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(pin.id)
                          setView('map')
                        }}
                        className={`${ghostButton} lg:hidden`}
                      >
                        {t('pins.seeOnMap')}
                      </button>
                      {readsDetail(pin) && (
                        <a
                          href={`#/admin/pines/p/${pin.id}`}
                          aria-label={t('pins.detail.openAria', { title: titleOf(pin) })}
                          onClick={() => setSelectedId(pin.id)}
                          className={ghostButton}
                        >
                          {t('pins.detail.open')}
                        </a>
                      )}
                      {href && (
                        <a
                          href={href}
                          aria-label={t('pins.seeProfileAria', { title: titleOf(pin) })}
                          onClick={() => {
                            setSelectedId(pin.id)
                            onOpenProfile(pin.id)
                          }}
                          className={ghostButton}
                        >
                          {t('pins.seeProfile')}
                        </a>
                      )}
                      {!profile && (
                        <button type="button" onClick={() => setEditing(pin)} className={ghostButton}>
                          {t('edit')}
                        </button>
                      )}
                      {canIn(auth, 'pins.write', pin.country_code ?? countryCode(pin.country)) && (
                        <select
                          aria-label={t('pins.statusOf', { title: titleOf(pin) })}
                          value={statusOf(pin)}
                          disabled={busy !== null}
                          onChange={(e) => void changeStatus(pin, e.target.value as PinStatus)}
                          className={inputClass}
                        >
                          {PIN_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {tm(`status.${s}`)}
                            </option>
                          ))}
                        </select>
                      )}
                      {hides && (
                        <button
                          type="button"
                          disabled={busy !== null}
                          aria-label={t(mark ? 'pins.unhideAria' : 'pins.hideAria', { title: titleOf(pin) })}
                          onClick={() => (mark ? void changeHidden(pin, false) : setHiding(pin.id))}
                          className={ghostButton}
                        >
                          {t(mark ? 'pins.unhide' : 'pins.hide')}
                        </button>
                      )}
                      <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy !== null} onConfirm={() => remove(pin)} />
                    </div>
                  </div>
                  {hiding === pin.id && !mark && (
                    <HideForm title={titleOf(pin)} busy={busy !== null} onHide={(reason) => void changeHidden(pin, true, reason)} onCancel={() => setHiding(null)} />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
        </div>
        <div className={`${view === 'list' ? 'hidden lg:block' : ''} lg:sticky lg:top-24`}>
          <AdminPinsMap
            pins={mapPins}
            selectedId={selectedId}
            onSelect={selectFromMap}
            visible={view === 'map'}
            className="h-[70vh] lg:h-[calc(100vh-7rem)]"
          />
        </div>
      </div>

      {editing && (
        <PinFormModal
          key={editing.id}
          lat={editing.lat}
          lng={editing.lng}
          exactPosition={exact.get(editing.id)}
          pin={editing}
          known={pins}
          contact={{ value: contacts.get(editing.id) ?? '', options: users.map((u) => ({ id: u.id, name: nameOf(u.id) })) }}
          onCancel={() => setEditing(null)}
          onSubmit={async ({ image, removeImage, contact, ...data }) => {
            const saved = await updatePinWithImage(editing, data, image, removeImage)
            const before = contacts.get(editing.id) ?? ''
            if (contact !== undefined && contact !== before) {
              try {
                await setPinContact(editing.id, contact || null)
                setContacts((map) => {
                  const next = new Map(map)
                  if (contact) next.set(editing.id, contact)
                  else next.delete(editing.id)
                  return next
                })
              } catch {
                // The pin itself is saved: say so instead of failing the whole edit.
                setPins((list) => (list ?? []).map((p) => (p.id === saved.id ? saved : p)))
                setEditing(null)
                showToast(t('pins.savedNoContact'))
                return
              }
            }
            setPins((list) => (list ?? []).map((p) => (p.id === saved.id ? saved : p)))
            setEditing(null)
            showToast(t('pins.saved'))
          }}
        />
      )}
    </section>
    </>
  )
}

/**
 * "Pines": every pin. Edit its text or remove it; a profile's pin follows the profile, so it can only be
 * removed. A profile opens over the list, which stays mounted: filters, page and selection survive the visit.
 */
export default function PinsSection() {
  const { t } = useTranslation('admin')
  const auth = useAuth()
  const requested = useAdminPinUserId()
  const profileId = requested && (requested === auth.userId || hasProfileAccess(auth)) ? requested : null
  /** The pin whose profile was opened: brought back into view on return. */
  const opened = useRef<string | null>(null)

  useEffect(() => {
    if (profileId || !opened.current) return
    document.getElementById(`pin-card-${opened.current}`)?.scrollIntoView?.({ block: 'center' })
    opened.current = null
  }, [profileId])

  return (
    <>
      {profileId && <UserProfileView key={profileId} userId={profileId} back={{ href: '#/admin/pines', label: t('pins.back') }} />}
      <div hidden={!!profileId}>
        <PinList away={!!profileId} onOpenProfile={(id) => (opened.current = id)} />
      </div>
    </>
  )
}
