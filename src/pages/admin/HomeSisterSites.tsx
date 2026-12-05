import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  MAX_SITE_DESCRIPTION,
  MAX_SITE_NAME,
  MAX_SITE_URL,
  deleteSisterSite,
  listSisterSites,
  orderSisterSites,
  saveSisterSite,
  setSisterSiteActive,
  siteUrl,
  type SisterSite,
} from '../../services/sisterSites'
import { showToast } from '../../services/toast'
import { card, ghostButton, inputClass, primaryButton } from './styles'
import { ConfirmButton, Empty, LoadError, Loading } from './ui'

const empty = { name: '', url: '', descriptionEs: '', descriptionEn: '' }

function SiteForm({ site, onSaved, onCancel }: { site?: SisterSite; onSaved: () => void; onCancel?: () => void }) {
  const { t } = useTranslation('admin')
  const [values, setValues] = useState(site ? { name: site.name, url: site.url, descriptionEs: site.descriptionEs, descriptionEn: site.descriptionEn } : empty)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    const url = siteUrl(values.url)
    if (!values.name.trim()) return setError(t('homePage.sites.nameRequired'))
    if (!url) return setError(t('homePage.sites.invalidUrl'))
    setSaving(true)
    setError(null)
    try {
      await saveSisterSite({ id: site?.id, ...values, url })
      if (!site) setValues(empty)
      showToast(t('homePage.saved'))
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error'))
    }
    setSaving(false)
  }

  return (
    <form noValidate onSubmit={submit} aria-label={t(site ? 'homePage.sites.edit' : 'homePage.sites.add')} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t('homePage.sites.name')}
          <input value={values.name} maxLength={MAX_SITE_NAME} onChange={set('name')} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.sites.url')}
          <input type="url" value={values.url} maxLength={MAX_SITE_URL} onChange={set('url')} placeholder="https://…" className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.descriptionEs')}
          <textarea value={values.descriptionEs} maxLength={MAX_SITE_DESCRIPTION} rows={2} onChange={set('descriptionEs')} className={`${inputClass} mt-1 h-auto w-full py-2`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('homePage.descriptionEn')}
          <textarea lang="en" value={values.descriptionEn} maxLength={MAX_SITE_DESCRIPTION} rows={2} onChange={set('descriptionEn')} className={`${inputClass} mt-1 h-auto w-full py-2`} />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className={ghostButton}>
            {t('cancel')}
          </button>
        )}
        <button type="submit" disabled={saving} className={primaryButton}>
          {t(site ? 'homePage.save' : 'homePage.add')}
        </button>
      </div>
    </form>
  )
}

/** The sister sites of the home page: add, edit, order, hide. */
export default function HomeSisterSites() {
  const { t } = useTranslation('admin')
  const [sites, setSites] = useState<SisterSite[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [version, setVersion] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    listSisterSites().then(
      (list) => {
        if (cancelled) return
        setSites(list)
        setFailed(false)
      },
      () => !cancelled && setFailed(true),
    )
    return () => {
      cancelled = true
    }
  }, [version])

  /** One change at a time; what is on screen is read again afterwards. */
  async function run(change: () => Promise<void>) {
    setBusy(true)
    try {
      await change()
      showToast(t('homePage.saved'))
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('error'))
    }
    reload()
    setBusy(false)
  }

  const move = (index: number, to: number) => {
    const ids = (sites ?? []).map((s) => s.id)
    ids.splice(to, 0, ...ids.splice(index, 1))
    return run(() => orderSisterSites(ids))
  }

  return (
    <section aria-labelledby="home-sister-sites" className="space-y-3">
      <h2 id="home-sister-sites" className="text-sm font-semibold text-brand-primary">
        {t('homePage.sites.title')}
      </h2>
      {failed && !sites ? (
        <LoadError message={t('homePage.loadFailed')} onRetry={reload} />
      ) : !sites ? (
        <Loading />
      ) : (
        <>
          <div className={card}>
            <SiteForm onSaved={reload} />
          </div>
          {sites.length === 0 ? (
            <Empty>{t('homePage.sites.none')}</Empty>
          ) : (
            <ol className="space-y-3">
              {sites.map((s, i) => (
                <li key={s.id} className={card}>
                  {editing === s.id ? (
                    <SiteForm
                      site={s}
                      onCancel={() => setEditing(null)}
                      onSaved={() => {
                        setEditing(null)
                        reload()
                      }}
                    />
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm text-brand-primary">{s.name}</h3>
                        <a href={s.url} target="_blank" rel="noreferrer" className="block truncate text-xs text-stone-500 hover:underline">
                          {s.url}
                        </a>
                      </div>
                      {!s.active && <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-600">{t('homePage.sites.hidden')}</span>}
                      <div className="flex flex-wrap gap-2">
                        <button type="button" disabled={busy || i === 0} onClick={() => move(i, i - 1)} aria-label={t('homePage.up', { name: s.name })} className={ghostButton}>
                          ↑
                        </button>
                        <button type="button" disabled={busy || i === sites.length - 1} onClick={() => move(i, i + 1)} aria-label={t('homePage.down', { name: s.name })} className={ghostButton}>
                          ↓
                        </button>
                        <button type="button" disabled={busy} onClick={() => run(() => setSisterSiteActive(s.id, !s.active))} className={ghostButton}>
                          {t(s.active ? 'homePage.hide' : 'homePage.show')}
                        </button>
                        <button type="button" onClick={() => setEditing(s.id)} className={ghostButton}>
                          {t('edit')}
                        </button>
                        <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => run(() => deleteSisterSite(s.id))} />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  )
}
