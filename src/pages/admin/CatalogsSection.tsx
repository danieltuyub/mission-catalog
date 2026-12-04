import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import Collapsible from '../../components/Collapsible'
import FormSelect from '../../components/FormSelect'
import { useAdminCatalog } from '../../hooks/useRoute'
import { currentLanguage } from '../../i18n'
import {
  CATALOG_KINDS,
  MAX_SKILL_NAME,
  MAX_TRAINING_NAME,
  addCatalogItem,
  deleteCatalogItem,
  editCatalogItem,
  listCatalogs,
  saveCatalogOrder,
  setCatalogItemActive,
  type CatalogItem,
  type CatalogKind,
  type CatalogValues,
  type Catalogs,
} from '../../services/catalogs'
import { showToast } from '../../services/toast'
import Icon from './Icon'
import { ConfirmButton, LoadError, Loading } from './ui'
import { ghostButton, inputClass, primaryButton } from './styles'

interface FormProps {
  kind: CatalogKind
  /** Absent when adding one. */
  item?: CatalogItem
  /** `manual` skills only: every area. */
  areas?: CatalogItem[]
  /** The area a new skill starts in. */
  areaId?: string
  label: string
  save: (values: CatalogValues) => Promise<void>
  onSaved: () => void
  onCancel: () => void
}

function ItemForm({ kind, item, areas = [], areaId: startArea = '', label, save, onSaved, onCancel }: FormProps) {
  const { t } = useTranslation('admin')
  const [nameEs, setNameEs] = useState(item?.nameEs ?? '')
  const [nameEn, setNameEn] = useState(item?.nameEn ?? '')
  const [areaId, setAreaId] = useState(item?.areaId ?? startArea)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Trainings have one name, in whatever language it is.
  const single = kind === 'training'
  const grouped = kind === 'manual'
  const english = currentLanguage() === 'en'
  const maxLength = single ? MAX_TRAINING_NAME : MAX_SKILL_NAME

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!nameEs.trim() || (!single && !nameEn.trim())) return setError(t(single ? 'catalogs.nameRequired' : 'catalogs.namesRequired'))
    if (grouped && !areaId) return setError(t('catalogs.areaRequired'))
    setSaving(true)
    setError(null)
    try {
      await save({ nameEs, nameEn, ...(grouped && { areaId }) })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('users.saveFailed'))
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-label={label} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t(single ? 'catalogs.name' : 'catalogs.nameEs')}
          <input value={nameEs} maxLength={maxLength} onChange={(e) => setNameEs(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        {!single && (
          <label className="block text-sm text-stone-600">
            {t('catalogs.nameEn')}
            <input value={nameEn} maxLength={maxLength} onChange={(e) => setNameEn(e.target.value)} className={`${inputClass} mt-1 w-full`} />
          </label>
        )}
        {grouped && (
          <label className="block text-sm text-stone-600">
            {t('catalogs.area')}
            <FormSelect value={areaId} onChange={(e) => setAreaId(e.target.value)} className={`${inputClass} mt-1 w-full bg-white`}>
              <option value="">{t('catalogs.pickArea')}</option>
              {areas
                .filter((a) => a.active || a.id === item?.areaId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {english ? a.nameEn : a.nameEs}
                  </option>
                ))}
            </FormSelect>
          </label>
        )}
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

const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-full text-stone-600 hover:bg-brand-blush/70 hover:text-brand-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-sage disabled:pointer-events-none disabled:opacity-30'

/** The last segment of `#/admin/catalogos/<slug>`. */
const SLUGS: Record<CatalogKind, string> = { area: 'areas', manual: 'profesiones', spiritual: 'espirituales', training: 'capacitaciones' }
const GROUPS = [
  { id: 'skills', kinds: ['area', 'manual', 'spiritual'] },
  { id: 'training', kinds: ['training'] },
] as const satisfies readonly { id: string; kinds: readonly CatalogKind[] }[]

const hrefOf = (kind: CatalogKind) => `#/admin/catalogos/${SLUGS[kind]}`

/** The catalogs, grouped: a list beside the entries, a select above them where there is no room. */
function CatalogPicker({ current, catalogs }: { current: CatalogKind; catalogs: Catalogs }) {
  const { t } = useTranslation('admin')
  return (
    <>
      <label className="block @2xl:hidden">
        <span className="sr-only">{t('catalogs.pick')}</span>
        <FormSelect
          value={current}
          onChange={(e) => {
            window.location.hash = hrefOf(e.target.value as CatalogKind)
          }}
          className={`${inputClass} w-full bg-white`}
        >
          {GROUPS.map((group) => (
            <optgroup key={group.id} label={t(`catalogs.groups.${group.id}`)}>
              {group.kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`catalogs.short.${kind}`)}
                </option>
              ))}
            </optgroup>
          ))}
        </FormSelect>
      </label>
      <nav aria-label={t('catalogs.list')} className="hidden @2xl:block">
        {GROUPS.map((group) => (
          <div key={group.id} className="mt-3 border-t border-stone-200 pt-3 first:mt-0 first:border-0 first:pt-0">
            <p className="flex items-center gap-2 px-3 pb-1.5 text-[11px] font-medium uppercase tracking-wide text-stone-500">
              <Icon name={group.id} />
              {t(`catalogs.groups.${group.id}`)}
            </p>
            <ul>
              {group.kinds.map((kind) => (
                <li key={kind}>
                  <a
                    href={hrefOf(kind)}
                    aria-current={kind === current ? 'page' : undefined}
                    className={`flex min-h-10 items-center justify-between gap-2 rounded-lg py-1 pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-sage ${
                      kind === current ? 'bg-brand-blush font-medium text-brand-primary' : 'text-stone-600 hover:bg-stone-200/60 hover:text-brand-primary'
                    }`}
                  >
                    {t(`catalogs.short.${kind}`)}
                    <span className="text-xs text-stone-500">{catalogs[kind].length}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  )
}

interface ListProps {
  kind: CatalogKind
  items: CatalogItem[]
  /** From a change until the list is read again: ordering works on what is shown. */
  busy: boolean
  /** The entry being edited. */
  editing: string | null
  onEdit: (id: string | null) => void
  onReorder: (ordered: CatalogItem[]) => void
  onToggle: (item: CatalogItem) => void
  onDelete: (item: CatalogItem) => void
  renderForm: (item: CatalogItem, label: string) => ReactNode
}

/** Entries ordered by dragging their handle, or with the arrow keys on it. */
function EntryList({ kind, items, busy, editing, onEdit, onReorder, onToggle, onDelete, renderForm }: ListProps) {
  const { t } = useTranslation('admin')
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const stopDrag = useRef<() => void>(undefined)
  useEffect(() => () => stopDrag.current?.(), [])

  const english = currentLanguage() === 'en'
  const single = kind === 'training'
  // Under an area's heading, one level down.
  const Name = kind === 'manual' ? 'h4' : 'h3'

  function reorder(from: number, to: number) {
    if (busy || from === to || to < 0 || to >= items.length) return
    const ordered = [...items]
    ordered.splice(to, 0, ...ordered.splice(from, 1))
    onReorder(ordered)
  }

  /** The row at that height; the first or last one beyond the list. */
  function rowAt(y: number) {
    const rows = [...(list.current?.children ?? [])]
    const index = rows.findIndex((row) => y < row.getBoundingClientRect().bottom)
    return index === -1 ? rows.length - 1 : index
  }

  // Pointer events (mouse and touch alike), followed on the window: the pointer leaves the handle.
  function startDrag(e: ReactPointerEvent, from: number) {
    if (busy || e.button !== 0) return
    e.preventDefault()
    let to = from
    const onMove = (event: PointerEvent) => {
      to = rowAt(event.clientY)
      setDrag({ from, to })
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', stop)
      setDrag(null)
    }
    const onUp = () => {
      stop()
      reorder(from, to)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', stop)
    stopDrag.current = stop
    setDrag({ from, to })
  }

  /** Where the dragged entry would land: a line over or under that row. */
  function dragClass(index: number) {
    if (!drag) return ''
    if (index === drag.from) return 'bg-brand-blush/50'
    if (index !== drag.to) return ''
    return drag.to < drag.from ? 'shadow-[inset_0_2px_0_var(--color-brand-sage)]' : 'shadow-[inset_0_-2px_0_var(--color-brand-sage)]'
  }

  return (
    <ul ref={list} className="divide-y divide-stone-100">
      {items.map((item, index) => {
        const name = english ? item.nameEn : item.nameEs
        return (
          <li key={item.id} className={`flex flex-col gap-4 px-2 py-1 ${item.active ? '' : 'bg-stone-50'} ${dragClass(index)}`}>
            <div className="flex min-h-12 items-center gap-2">
              <button
                type="button"
                aria-label={t('catalogs.moveAria', { name })}
                title={t('catalogs.moveAria', { name })}
                // Not `disabled`: it would lose the focus between two arrow presses.
                aria-disabled={busy}
                onPointerDown={(e) => startDrag(e, index)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  reorder(index, index + (e.key === 'ArrowUp' ? -1 : 1))
                }}
                className={`${iconButton} cursor-grab touch-none active:cursor-grabbing`}
              >
                <Icon name="grip" />
              </button>
              <div className={`min-w-0 flex-1 break-words text-sm ${single ? '' : '@md:grid @md:grid-cols-2 @md:gap-3'}`}>
                <div>
                  <Name className={`font-medium ${item.active ? 'text-brand-primary' : 'text-stone-500'}`}>{item.nameEs}</Name>
                  {!item.active && <p className="text-xs text-stone-500">{t('catalogs.inactive')}</p>}
                </div>
                {!single && <p className="self-center text-stone-500">{item.nameEn}</p>}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.active}
                aria-label={t('catalogs.activeAria', { name })}
                title={t(item.active ? 'catalogs.deactivate' : 'catalogs.activate')}
                disabled={busy}
                onClick={() => onToggle(item)}
                className="group flex h-9 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-brand-sage disabled:opacity-50"
              >
                <span className="flex h-5 w-9 rounded-full bg-stone-300 p-0.5 transition-colors group-aria-checked:bg-brand-sage">
                  <span className="size-4 rounded-full bg-white shadow transition-transform group-aria-checked:translate-x-4 motion-reduce:transition-none" />
                </span>
              </button>
              <button
                type="button"
                aria-expanded={editing === item.id}
                aria-label={t('catalogs.editAria', { name })}
                title={t('edit')}
                disabled={busy}
                onClick={() => onEdit(editing === item.id ? null : item.id)}
                className={iconButton}
              >
                <Icon name="edit" />
              </button>
            </div>
            <Collapsible open={editing === item.id}>
              <div className="border-t border-stone-100 px-2 py-3">
                {renderForm(item, t('catalogs.editAria', { name }))}
                {/* For an entry created by mistake: one in use stays, and is deactivated instead. */}
                <div className="mt-3 flex justify-end border-t border-stone-100 pt-3">
                  <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => onDelete(item)} />
                </div>
              </div>
            </Collapsible>
          </li>
        )
      })}
    </ul>
  )
}

/** One catalog's entries; the professions and trades, area by area. */
function CatalogPanel({ kind, items, areas, reload }: { kind: CatalogKind; items: CatalogItem[]; areas: CatalogItem[]; reload: () => Promise<void> }) {
  const { t } = useTranslation('admin')
  /** The entry being edited; `new`, or `new:<area id>` from an area's own button, for the one being added. */
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const english = currentLanguage() === 'en'
  const single = kind === 'training'
  const grouped = kind === 'manual'
  const group = GROUPS.find((g) => (g.kinds as readonly CatalogKind[]).includes(kind))!
  const noArea = grouped && !areas.some((a) => a.active)

  async function change(action: () => Promise<void>) {
    setBusy(true)
    try {
      await action()
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('requests.actionFailed'))
    }
    // Also after a failure: part of a reorder may have been written.
    await reload()
    setBusy(false)
  }

  function saved() {
    setEditing(null)
    showToast(t('catalogs.saved'))
    void change(async () => {})
  }

  /** After the last entry of the catalog, or of that area. */
  const nextPosition = (areaId?: string) => Math.max(0, ...items.filter((i) => i.areaId === areaId).map((i) => i.position)) + 1

  const addForm = (key: string, areaId?: string) => (
    <Collapsible open={editing === key}>
      <ItemForm
        kind={kind}
        areas={areas}
        areaId={areaId}
        label={t('catalogs.add')}
        save={(values) => addCatalogItem(kind, values, nextPosition(values.areaId))}
        onSaved={saved}
        onCancel={() => setEditing(null)}
      />
    </Collapsible>
  )

  const entries = (shown: CatalogItem[]) => (
    <EntryList
      kind={kind}
      items={shown}
      busy={busy}
      editing={editing}
      onEdit={setEditing}
      onReorder={(ordered) => void change(() => saveCatalogOrder(kind, ordered))}
      onToggle={(item) => void change(() => setCatalogItemActive(kind, item.id, !item.active))}
      onDelete={(item) =>
        void change(async () => {
          await deleteCatalogItem(kind, item.id)
          setEditing(null)
          showToast(t('catalogs.deleted'))
        })
      }
      renderForm={(item, label) => (
        <ItemForm
          kind={kind}
          item={item}
          areas={areas}
          label={label}
          // A skill that changes area goes to the end of the new one.
          save={(values) =>
            editCatalogItem(kind, item.id, values.areaId === item.areaId ? values : { ...values, position: nextPosition(values.areaId) })
          }
          onSaved={saved}
          onCancel={() => setEditing(null)}
        />
      )}
    />
  )

  const empty = grouped ? areas.length === 0 : items.length === 0

  return (
    <div className="@container min-w-0 overflow-hidden rounded-2xl bg-white shadow ring-1 ring-black/5">
      <div className="flex flex-col gap-4 border-b border-stone-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-brand-primary">{t(`catalogs.kinds.${kind}`)}</h2>
            <p className="text-xs text-stone-500">{t(`catalogs.groups.${group.id}`)}</p>
          </div>
          <button type="button" onClick={() => setEditing('new')} disabled={busy || noArea || editing === 'new'} className={`${primaryButton} gap-1.5`}>
            <Icon name="plus" />
            {t('catalogs.add')}
          </button>
        </div>
        {noArea && !empty && <p className="text-sm text-stone-500">{t('catalogs.needsArea')}</p>}
        {addForm('new')}
      </div>
      {empty ? (
        <p className="p-6 text-sm text-stone-500">{t(grouped ? 'catalogs.needsArea' : 'catalogs.none')}</p>
      ) : (
        <>
          <div aria-hidden="true" className="hidden items-center gap-2 border-b border-stone-100 px-2 py-2 text-xs text-stone-500 @md:flex">
            <span className="w-9" />
            <div className="grid flex-1 grid-cols-2 gap-3">
              {single ? <span>{t('catalogs.name')}</span> : <><span>{t('catalogs.columnEs')}</span><span>{t('catalogs.columnEn')}</span></>}
            </div>
            <span className="w-11 text-center">{t('catalogs.columnActive')}</span>
            <span className="w-9" />
          </div>
          {grouped
            ? areas.map((area) => {
                const name = english ? area.nameEn : area.nameEs
                const own = items.filter((i) => i.areaId === area.id)
                const key = `new:${area.id}`
                return (
                  <section key={area.id} aria-label={name} className="border-t border-stone-200 first-of-type:border-t-0">
                    <div className="flex flex-col gap-4 bg-stone-50 py-1 pl-4 pr-2">
                      <div className="flex min-h-10 items-center justify-between gap-2">
                        <h3 className="min-w-0 break-words text-xs font-semibold uppercase tracking-wide text-stone-500">
                          {name}
                          {!area.active && <span className="font-normal normal-case"> · {t('catalogs.inactiveArea')}</span>}
                        </h3>
                        {area.active && (
                          <button
                            type="button"
                            aria-label={t('catalogs.addTo', { area: name })}
                            title={t('catalogs.addTo', { area: name })}
                            disabled={busy || editing === key}
                            onClick={() => setEditing(key)}
                            className={iconButton}
                          >
                            <Icon name="plus" />
                          </button>
                        )}
                      </div>
                      {addForm(key, area.id)}
                    </div>
                    {own.length === 0 ? <p className="px-4 py-3 text-sm text-stone-500">{t('catalogs.emptyArea')}</p> : entries(own)}
                  </section>
                )
              })
            : entries(items)}
        </>
      )}
    </div>
  )
}

/** "Catálogos": the skills and trainings a profile picks from. Entries in use are deactivated, not deleted. */
export default function CatalogsSection() {
  const { t } = useTranslation('admin')
  const slug = useAdminCatalog()
  const kind = CATALOG_KINDS.find((k) => SLUGS[k] === slug) ?? 'manual'
  const [catalogs, setCatalogs] = useState<Catalogs | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    () =>
      listCatalogs().then(
        (read) => {
          setCatalogs(read)
          setError(null)
        },
        (e: unknown) => setError(e instanceof Error ? e.message : t('error')),
      ),
    [t],
  )

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <LoadError message={error} onRetry={() => void load()} />
  if (!catalogs) return <Loading />

  return (
    <section aria-label={t('tabs.catalogos')} className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 @2xl:grid-cols-[13rem_minmax(0,1fr)] @2xl:items-start">
        <CatalogPicker current={kind} catalogs={catalogs} />
        <CatalogPanel key={kind} kind={kind} items={catalogs[kind]} areas={catalogs.area} reload={load} />
      </div>
    </section>
  )
}
