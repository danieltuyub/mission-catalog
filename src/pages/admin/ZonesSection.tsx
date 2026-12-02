import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Collapsible from '../../components/Collapsible'
import Combobox from '../../components/Combobox'
import FormSelect from '../../components/FormSelect'
import { showToast } from '../../services/toast'
import { fold } from '../../services/textFold'
import { countryName, deleteZone, listCountries, listZones, saveZone, zoneName, type Country, type Zone } from '../../services/zones'
import { card, ghostButton, inputClass, primaryButton } from './styles'
import { ConfirmButton, Empty, LoadError, Loading } from './ui'

const MAX_ZONE_NAME = 80
const CONTINENTS = ['africa', 'asia', 'europe', 'north_america', 'oceania', 'south_america', 'antarctica'] as const
const chip = 'rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600'

interface EditorProps {
  /** Null creates a zone. */
  zone: Zone | null
  countries: Country[]
  onSaved: () => void
  onCancel: () => void
}

function ZoneEditor({ zone, countries, onSaved, onCancel }: EditorProps) {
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

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!nameEs.trim() || !nameEn.trim()) return setError(t('rolesAdmin.namesRequired'))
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
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className={primaryButton}>
          {saving ? t('users.saving') : t('users.save')}
        </button>
        <button type="button" onClick={onCancel} className={ghostButton}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}

/** "Zonas": sets of countries a role can be limited to (admins only). */
export default function ZonesSection() {
  const { t } = useTranslation('admin')
  const [data, setData] = useState<{ zones: Zone[]; countries: Country[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  /** The zone being edited; `new` for the one being created. */
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    Promise.all([listZones(), listCountries()]).then(
      ([zones, countries]) => {
        if (cancelled) return
        setData({ zones, countries })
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
      <ul className="space-y-3">
        {data.zones.map((zone) => (
          <li key={zone.id} className={`${card} flex flex-col gap-4`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-brand-primary">{zoneName(zone)}</h3>
                  {!zone.active && <span className={chip}>{t('zones.inactive')}</span>}
                </div>
                <p className="mt-1 text-[13px] text-stone-500">{t('zones.countryCount', { count: zone.countries.length })}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-expanded={editing === zone.id}
                  aria-label={t('zones.editAria', { name: zoneName(zone) })}
                  onClick={() => setEditing(editing === zone.id ? null : zone.id)}
                  className={ghostButton}
                >
                  {t('edit')}
                </button>
                <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => remove(zone)} />
              </div>
            </div>
            <Collapsible open={editing === zone.id}>
              <div className="border-t border-stone-100 pt-4">
                {editing === zone.id && <ZoneEditor zone={zone} countries={data.countries} onSaved={saved} onCancel={() => setEditing(null)} />}
              </div>
            </Collapsible>
          </li>
        ))}
      </ul>
    </section>
  )
}
