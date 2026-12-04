import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../hooks/useAuth'
import { useRoles } from '../../hooks/useRoles'
import { createUser } from '../../services/adminUsers'
import { MIN_PASSWORD_LENGTH } from '../../services/accountService'
import { generatePassword } from '../../services/passwords'
import { can, isAdmin } from '../../services/permissions'
import { ADMIN_ROLE, BASE_ROLE } from '../../services/roles'
import { showToast } from '../../services/toast'
import RoleZonesFields from './RoleZonesFields'
import type { Zoning } from '../../hooks/useZoning'
import { setRoleZones, type RoleZones } from '../../services/zones'
import RoleCheckboxes from './RoleCheckboxes'
import { SaveWarning } from './ui'
import { card, ghostButton, inputClass, primaryButton } from './styles'

interface Props {
  /** Null until read: roles are then assigned without zones. */
  zoning?: Zoning | null
  /** An account was created: the list should be read again. */
  onCreated: () => void
  onClose: () => void
}

const MAX_PASSWORD_LENGTH = 72

/** "Nuevo usuario": an account with a temporary password the admin hands over (until emails can be sent). */
export default function NewUserForm({ onCreated, onClose, zoning = null }: Props) {
  const { t } = useTranslation('admin')
  const [email, setEmail] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [selected, setSelected] = useState<string[]>([BASE_ROLE])
  const [zones, setZones] = useState<RoleZones>({})
  // Only admins hand out roles: anyone else creates plain accounts.
  const auth = useAuth()
  const canAssign = isAdmin(auth)
  const canFillProfile = can(auth, 'profiles.edit_any')
  const { roles } = useRoles()
  const [password, setPassword] = useState(() => generatePassword())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // After creating: what to hand over. The password is not stored anywhere else.
  const [created, setCreated] = useState<{ id: string; email: string; password: string } | null>(null)

  const [asking, setAsking] = useState(false)
  const givesAdmin = selected.includes(ADMIN_ROLE)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (password.length < MIN_PASSWORD_LENGTH) return setError(t('newUser.tooShort', { count: MIN_PASSWORD_LENGTH }))
    if (givesAdmin) setAsking(true)
    else void create()
  }

  async function create() {
    setAsking(false)
    setSaving(true)
    setError(null)
    try {
      // A role limited to zones is given with them afterwards, so it is never held everywhere in between.
      const limited = selected.filter((r) => zones[r]?.length)
      const id = await createUser({
        email: email.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        roles: selected.filter((r) => !limited.includes(r)),
        password,
      })
      // The account exists from here on: the password is shown even if a zone fails.
      try {
        for (const role of limited) await setRoleZones(id, role, zones[role])
      } catch {
        showToast(t('zones.notAssigned'))
      }
      setCreated({ id, email: email.trim(), password })
      onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('newUser.failed'))
    }
    setSaving(false)
  }

  function another() {
    setCreated(null)
    setEmail('')
    setFirstName('')
    setLastName('')
    setSelected([BASE_ROLE])
    setZones({})
    setPassword(generatePassword())
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      showToast(t('newUser.copied'))
    } catch {
      showToast(t('newUser.copyFailed'))
    }
  }

  if (created) {
    return (
      <section aria-label={t('newUser.created')} className={`${card} space-y-3`}>
        <h3 className="text-sm font-semibold text-brand-primary">{t('newUser.created')}</h3>
        <p className="text-sm text-stone-600">
          {t('newUser.handOver')} <strong className="font-medium">{t('newUser.passwordOnce')}</strong>
          {t('newUser.handOverEnd')}
        </p>
        <dl className="space-y-2 text-sm">
          {[
            ['email', t('newUser.email'), created.email, t('newUser.copyEmail')],
            ['password', t('newUser.tempPassword'), created.password, t('newUser.copyPassword')],
          ].map(([key, label, value, copyLabel]) => (
            <div key={key} className="flex flex-wrap items-center gap-2">
              <dt className="w-40 text-stone-500">{label}</dt>
              <dd className="rounded-md bg-stone-100 px-2 py-1 font-mono text-stone-900 select-all">{value}</dd>
              <button type="button" onClick={() => copy(value)} aria-label={copyLabel} className={ghostButton}>
                {t('newUser.copy')}
              </button>
            </div>
          ))}
        </dl>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className={primaryButton}>
            {t('newUser.done')}
          </button>
          <button type="button" onClick={another} className={ghostButton}>
            {t('newUser.another')}
          </button>
          {canFillProfile && (
            <a href={`#/admin/usuarios/${created.id}`} className={ghostButton}>
              {t('newUser.completeProfile')}
            </a>
          )}
        </div>
      </section>
    )
  }

  return (
    <form onSubmit={submit} aria-label={t('newUser.title')} className={`${card} space-y-3`}>
      <h3 className="text-sm font-semibold text-brand-primary">{t('newUser.title')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-stone-600 sm:col-span-2">
          {t('newUser.email')}
          <input
            type="email"
            required
            autoFocus
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={`${inputClass} mt-1 w-full`}
          />
        </label>
        <label className="block text-sm text-stone-600">
          {t('newUser.firstName')}
          <input value={firstName} maxLength={80} onChange={(e) => setFirstName(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        <label className="block text-sm text-stone-600">
          {t('newUser.lastName')}
          <input value={lastName} maxLength={80} onChange={(e) => setLastName(e.target.value)} className={`${inputClass} mt-1 w-full`} />
        </label>
        <div className="text-sm text-stone-600">
          <label htmlFor="new-user-password">{t('newUser.tempPassword')}</label>
          <div className="mt-1 flex gap-2">
            <input
              id="new-user-password"
              type="text"
              required
              autoComplete="off"
              maxLength={MAX_PASSWORD_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputClass} min-w-0 flex-1 font-mono`}
            />
            <button type="button" onClick={() => setPassword(generatePassword())} className={ghostButton}>
              {t('newUser.regenerate')}
            </button>
          </div>
        </div>
      </div>
      {canAssign && <RoleCheckboxes roles={roles} selected={selected} onChange={setSelected} />}
      {canAssign && zoning && <RoleZonesFields roles={roles} selected={selected} zoning={zoning} value={zones} onChange={setZones} />}
      <p className="text-xs text-stone-500">
        {t('newUser.note')}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {asking && givesAdmin ? (
        <SaveWarning
          warnings={[t('newUser.warnAdmin')]}
          confirmLabel={t('newUser.createAnyway')}
          onConfirm={() => void create()}
          onCancel={() => setAsking(false)}
        />
      ) : (
        <div className="flex gap-2">
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? t('newUser.creating') : t('newUser.create')}
          </button>
          <button type="button" onClick={onClose} disabled={saving} className={ghostButton}>
            {t('cancel')}
          </button>
        </div>
      )}
    </form>
  )
}
