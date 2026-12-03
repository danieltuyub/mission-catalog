import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Collapsible from '../../components/Collapsible'
import Combobox from '../../components/Combobox'
import FormSelect from '../../components/FormSelect'
import { showToast } from '../../services/toast'
import { fold } from '../../services/textFold'
import { countryName, deleteZone, listCountries, listUserZones, listZones, saveZone, zoneName, type Country, type RoleZones, type Zone } from '../../services/zones'
import Icon from './Icon'
import { card, ghostButton, inputClass, primaryButton } from './styles'
import { ConfirmButton, Empty, LoadError, Loading, SaveWarning } from './ui'

const MAX_ZONE_NAME = 80
const CONTINENTS = ['africa', 'asia', 'europe', 'north_america', 'oceania', 'south_america', 'antarctica'] as const
/** Countries named on a card before the rest is only counted. */
const PREVIEW = 3
const chip = 'rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600'

interface EditorProps {
  /** Null creates a zone. */
  zone: Zone | null
  countries: Country[]
  /** Users holding a role in this zone. */
  admins?: number
  onSaved: () => void
  onCancel: () => void
}

function ZoneEditor({ zone, countries, admins = 0, onSaved, onCancel }: EditorProps) {
  const { t } = useTranslation('admin')
  const [nameEs, setNameEs] = useState(zone?.nameEs ?? '')
  const [nameEn, setNameEn] = useState(zone?.nameEn ?? '')
  const [active, setActive] = useState(zone?.active ?? true)
  const [chosen, setChosen] = useState<string[]>(zone?.countries ?? [])
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const label = zone ? t('zones.formAria', { name: zoneName(zone) }) : t('zones.new')
  const add = (codes: string[]) => setChosen((list) => [...new Set([...list, ...codes])])
  const listed = countries.filter((c) => chosen.includes(c.code)).sort((a, b) => countryName(a).localeCompare(countryName(b)))
  const options = countries
    .filter((c) => !chosen.includes(c.code) && fold(countryName(c)).includes(fold(search)))
    .map((c) => ({ value: c.code, label: countryName(c) }))

  const [asking, setAsking] = useState(false)
  const removed = zone?.countries.filter((code) => !chosen.includes(code)).length ?? 0
  /** What saving would take away from whoever administers through this zone. */
  const warnings =
    zone?.active && admins > 0
      ? [
          ...(!active ? [t('zones.warnOff', { count: admins })] : []),
          ...(active && removed > 0 ? [t('zones.warnRemoved', { count: removed })] : []),
        ]
      : []

  function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!nameEs.trim() || !nameEn.trim()) return setError(t('rolesAdmin.namesRequired'))
    if (warnings.length > 0) setAsking(true)
    else void save()
  }

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await saveZone({ id: zone?.id ?? null, nameEs, nameEn, active, countries: chosen })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('users.saveFailed'))
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-label={label} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t('rolesAdmin.nameEs')}
          <input value={nameEs} maxLength={MAX_ZONE_NAME} onChange={(e) => setNameEs(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('rolesAdmin.nameEn')}
          <input value={nameEn} maxLength={MAX_ZONE_NAME} onChange={(e) => setNameEn(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm text-stone-600">
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-brand-primary" />
        {t('zones.activeField')}
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm text-stone-600">
          <label htmlFor={`zone-country-${zone?.id ?? 'new'}`}>{t('zones.addCountry')}</label>
          <div className="mt-1">
            <Combobox
              id={`zone-country-${zone?.id ?? 'new'}`}
              text={search}
              onText={setSearch}
              onPick={(code) => {
                add([code])
                setSearch('')
              }}
              options={options}
              listLabel={t('zones.countries')}
              inputClassName={`${inputClass} w-full`}
            />
          </div>
        </div>
        <label className="block text-sm text-stone-600">
          {t('zones.addContinent')}
          <FormSelect
            value=""
            onChange={(e) => add(countries.filter((c) => c.continent === e.target.value).map((c) => c.code))}
            className={`${inputClass} mt-1 w-full`}
          >
            <option value="">{t('zones.chooseContinent')}</option>
            {CONTINENTS.map((c) => (
              <option key={c} value={c}>
                {t(`zones.continent.${c}`)}
              </option>
            ))}
          </FormSelect>
        </label>
      </div>
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-stone-600">{t('zones.countryCount', { count: chosen.length })}</p>
          {chosen.length > 0 && (
            <button type="button" onClick={() => setChosen([])} className={ghostButton}>
              {t('zones.clear')}
            </button>
          )}
        </div>
        <ul aria-label={t('zones.countries')} className="mt-2 flex max-h-48 flex-wrap gap-2 overflow-y-auto">
          {listed.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                aria-label={t('zones.removeCountry', { name: countryName(c) })}
                onClick={() => setChosen((list) => list.filter((code) => code !== c.code))}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-white px-3 text-[13px] text-stone-700 ring-1 ring-black/10 hover:bg-brand-blush focus-visible:outline-2 focus-visible:outline-brand-sage"
              >
                {countryName(c)}
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {asking && warnings.length > 0 ? (
        <SaveWarning
          warnings={warnings}
          confirmLabel={saving ? t('users.saving') : t('users.saveAnyway')}
          disabled={saving}
          onConfirm={() => void save()}
          onCancel={() => setAsking(false)}
        />
      ) : (
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? t('users.saving') : t('users.save')}
          </button>
          <button type="button" onClick={onCancel} className={ghostButton}>
            {t('cancel')}
          </button>
        </div>
      )}
    </form>
  )
}

/** The first countries by name, and how many more. */
function preview(zone: Zone, countries: Country[]) {
  const names = countries
    .filter((c) => zone.countries.includes(c.code))
    .map(countryName)
    .sort((a, b) => a.localeCompare(b))
  const rest = names.length - PREVIEW
  return names.slice(0, PREVIEW).join(', ') + (rest > 0 ? ` +${rest}` : '')
}

/** How many users hold some role in the zone. */
const adminsOf = (zoneId: string, byUser: Map<string, RoleZones>) =>
  [...byUser.values()].filter((roles) => Object.values(roles).some((ids) => ids.includes(zoneId))).length

/** "Zonas": sets of countries a role can be limited to (admins only). */
export default function ZonesSection() {
  const { t } = useTranslation('admin')
  const [data, setData] = useState<{ zones: Zone[]; countries: Country[]; byUser: Map<string, RoleZones> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  /** The zone being edited; `new` for the one being created. */
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listZones(), listCountries(), listUserZones()]).then(
      ([zones, countries, byUser]) => {
        if (cancelled) return
        setData({ zones, countries, byUser })
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [version, t])

  if (error && !data) return <LoadError message={error} onRetry={reload} />
  if (!data) return <Loading />

  function saved() {
    setEditing(null)
    showToast(t('zones.saved'))
    reload()
  }

  async function remove(zone: Zone) {
    setBusy(true)
    try {
      await deleteZone(zone.id)
      showToast(t('zones.deleted'))
      reload()
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('requests.actionFailed'))
    }
    setBusy(false)
  }

  return (
    <section aria-label={t('tabs.zonas')} className="flex flex-col gap-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setEditing('new')} disabled={editing === 'new'} className={primaryButton}>
          {t('zones.new')}
        </button>
      </div>
      <Collapsible open={editing === 'new'}>
        <div className={card}>
          <ZoneEditor zone={null} countries={data.countries} onSaved={saved} onCancel={() => setEditing(null)} />
        </div>
      </Collapsible>
      {data.zones.length === 0 && <Empty>{t('zones.none')}</Empty>}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data.zones.map((zone) => {
          const open = editing === zone.id
          const admins = adminsOf(zone.id, data.byUser)
          return (
            // The one being edited takes the whole row: its form does not fit a column.
            <li key={zone.id} className={`${card} flex min-w-0 flex-col gap-3 ${open ? 'col-span-full' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-brand-primary">{zoneName(zone)}</h3>
                {!zone.active && <span className={chip}>{t('zones.inactive')}</span>}
              </div>
              <div className="flex-1 text-[13px] text-stone-500">
                <p className="font-medium text-stone-600">{t('zones.countryCount', { count: zone.countries.length })}</p>
                {zone.countries.length > 0 && <p className="mt-0.5 line-clamp-2">{preview(zone, data.countries)}</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                <p className="flex items-center gap-1.5 text-xs text-stone-500">
                  <Icon name="usuarios" className="size-3.5" />
                  {admins ? t('zones.adminCount', { count: admins }) : t('zones.noAdmins')}
                </p>
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-label={t('zones.editAria', { name: zoneName(zone) })}
                    onClick={() => setEditing(open ? null : zone.id)}
                    className={ghostButton}
                  >
                    {t('edit')}
                  </button>
                  <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => remove(zone)} />
                </div>
              </div>
              <Collapsible open={open}>
                <div className="border-t border-stone-100 pt-4">
                  {open && <ZoneEditor zone={zone} countries={data.countries} admins={admins} onSaved={saved} onCancel={() => setEditing(null)} />}
                </div>
              </Collapsible>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
