import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Collapsible from '../../components/Collapsible'
import { useRoles } from '../../hooks/useRoles'
import {
  ADMIN_ROLE,
  BASE_ROLE,
  deleteRole,
  listPermissions,
  listRolePermissions,
  permissionDescription,
  permissionName,
  roleName,
  saveRole,
  type Permission,
  type Role, isZonable, setRoleRequiresZone } from '../../services/roles'
import { showToast } from '../../services/toast'
import { ConfirmButton, LoadError, Loading } from './ui'
import { card, ghostButton, inputClass, primaryButton } from './styles'

const MAX_ROLE_NAME = 80

interface EditorProps {
  /** Null creates a role. */
  role: Role | null
  held: string[]
  permissions: Permission[]
  onSaved: () => void
  onCancel: () => void
}

function RoleEditor({ role, held, permissions, onSaved, onCancel }: EditorProps) {
  const { t } = useTranslation('admin')
  const [nameEs, setNameEs] = useState(role?.nameEs ?? '')
  const [nameEn, setNameEn] = useState(role?.nameEn ?? '')
  const [requestable, setRequestable] = useState(role?.requestable ?? false)
  const [chosen, setChosen] = useState<string[]>(held)
  const [requiresZone, setRequiresZone] = useState(role?.requiresZone ?? false)
  const zonable = isZonable(role?.id ?? '', chosen, permissions)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (!nameEs.trim() || !nameEn.trim()) return setError(t('rolesAdmin.namesRequired'))
    setSaving(true)
    setError(null)
    try {
      const lifting = !!role?.requiresZone && !requiresZone
      // Lifted before saving (it may then take any permission); required after (it must only hold limitable ones).
      if (lifting) await setRoleRequiresZone(role.id, false)
      const id = await saveRole({ id: role?.id ?? null, nameEs, nameEn, requestable, permissions: chosen })
      if (requiresZone && !role?.requiresZone) await setRoleRequiresZone(id, true)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('users.saveFailed'))
      setSaving(false)
    }
  }

  // Reviewing alone cannot publish a pin: see the pin requests screen.
  const reviewOnly = chosen.includes('pins.approve') && !chosen.includes('pins.write')

  return (
    <form noValidate onSubmit={submit} aria-label={role ? t('rolesAdmin.formAria', { name: roleName(role) }) : t('rolesAdmin.new')} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600">
          {t('rolesAdmin.nameEs')}
          <input value={nameEs} maxLength={MAX_ROLE_NAME} onChange={(e) => setNameEs(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('rolesAdmin.nameEn')}
          <input value={nameEn} maxLength={MAX_ROLE_NAME} onChange={(e) => setNameEn(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
      </div>
      {role?.id !== BASE_ROLE && (
        <label className="flex items-center gap-2 text-sm text-stone-600">
          <input type="checkbox" checked={requestable} onChange={(e) => setRequestable(e.target.checked)} className="size-4 accent-brand-primary" />
          {t('rolesAdmin.requestable')}
        </label>
      )}
      {role?.id !== BASE_ROLE && (
        <label className="flex items-center gap-2 text-sm text-stone-600 has-disabled:opacity-60">
          <input
            type="checkbox"
            checked={requiresZone}
            disabled={!requiresZone && !zonable}
            onChange={(e) => setRequiresZone(e.target.checked)}
            className="size-4 accent-brand-primary"
          />
          {t('rolesAdmin.requiresZone')}
        </label>
      )}
      <fieldset>
        <legend className="text-sm text-stone-600">{t('rolesAdmin.permissions')}</legend>
        <ul className="mt-2 grid gap-3 sm:grid-cols-2">
          {permissions.map((p) => (
            <li key={p.key}>
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={chosen.includes(p.key)}
                  disabled={requiresZone && !p.scopable && !chosen.includes(p.key)}
                  aria-describedby={`permission-${p.key}`}
                  onChange={(e) => setChosen((list) => (e.target.checked ? [...list, p.key] : list.filter((k) => k !== p.key)))}
                  className="mt-0.5 size-4 accent-brand-primary"
                />
                <span className="text-stone-900">{permissionName(p)}</span>
                {p.scopable && <span className={chip}>{t('rolesAdmin.byZone')}</span>}
              </label>
              <p id={`permission-${p.key}`} className="pl-6 text-xs text-stone-500">
                {permissionDescription(p)}
              </p>
            </li>
          ))}
        </ul>
      </fieldset>
      {reviewOnly && <p className="text-sm text-amber-700">{t('rolesAdmin.approveNeedsWrite')}</p>}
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

const chip = 'rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-600'

/** "Roles": create them and choose what each one can do (admins only). */
export default function RolesSection() {
  const { t } = useTranslation('admin')
  const { roles, loading, error: rolesError, reload: reloadRoles } = useRoles()
  const [catalog, setCatalog] = useState<{ permissions: Permission[]; byRole: Map<string, string[]> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  /** The role being edited; `new` for the one being created. */
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const reload = useCallback(() => {
    reloadRoles()
    setVersion((v) => v + 1)
  }, [reloadRoles])

  useEffect(() => {
    let cancelled = false
    Promise.all([listPermissions(), listRolePermissions()]).then(
      ([permissions, byRole]) => {
        if (cancelled) return
        setCatalog({ permissions, byRole })
        setError(null)
      },
      (e: unknown) => !cancelled && setError(e instanceof Error ? e.message : t('error')),
    )
    return () => {
      cancelled = true
    }
  }, [version, t])

  const failure = rolesError ?? error
  if (failure && (!catalog || roles.length === 0)) return <LoadError message={failure} onRetry={reload} />
  if (loading || !catalog) return <Loading />

  function saved() {
    setEditing(null)
    showToast(t('rolesAdmin.saved'))
    reload()
  }

  async function remove(role: Role) {
    setBusy(true)
    try {
      await deleteRole(role.id)
      showToast(t('rolesAdmin.deleted'))
      reload()
    } catch (e) {
      showToast(e instanceof Error ? e.message : t('requests.actionFailed'))
    }
    setBusy(false)
  }

  return (
    <section aria-label={t('tabs.roles')} className="flex flex-col gap-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => setEditing('new')} disabled={editing === 'new'} className={primaryButton}>
          {t('rolesAdmin.new')}
        </button>
      </div>
      <Collapsible open={editing === 'new'}>
        <div className={card}>
          <RoleEditor role={null} held={[]} permissions={catalog.permissions} onSaved={saved} onCancel={() => setEditing(null)} />
        </div>
      </Collapsible>
      <ul className="space-y-3">
        {roles.map((role) => {
          const held = catalog.byRole.get(role.id) ?? []
          const locked = role.id === ADMIN_ROLE
          return (
            <li key={role.id} className={`${card} flex flex-col gap-4`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-brand-primary">{roleName(role)}</h3>
                    {role.system && <span className={chip}>{t('rolesAdmin.system')}</span>}
                    {role.requestable && <span className={chip}>{t('rolesAdmin.requestableChip')}</span>}
                    {role.requiresZone && <span className={chip}>{t('rolesAdmin.requiresZoneChip')}</span>}
                  </div>
                  <p className="mt-1 text-[13px] text-stone-500">
                    {locked
                      ? t('rolesAdmin.locked')
                      : catalog.permissions
                          .filter((p) => held.includes(p.key))
                          .map(permissionName)
                          .join(', ') || t('rolesAdmin.noPermissions')}
                  </p>
                </div>
                {!locked && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-expanded={editing === role.id}
                      aria-label={t('rolesAdmin.editAria', { name: roleName(role) })}
                      onClick={() => setEditing(editing === role.id ? null : role.id)}
                      className={ghostButton}
                    >
                      {t('edit')}
                    </button>
                    {!role.system && <ConfirmButton label={t('delete')} confirmLabel={t('yesDelete')} disabled={busy} onConfirm={() => remove(role)} />}
                  </div>
                )}
              </div>
              {!locked && (
                <Collapsible open={editing === role.id}>
                  <div className="border-t border-stone-100 pt-4">
                    <RoleEditor role={role} held={held} permissions={catalog.permissions} onSaved={saved} onCancel={() => setEditing(null)} />
                  </div>
                </Collapsible>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
