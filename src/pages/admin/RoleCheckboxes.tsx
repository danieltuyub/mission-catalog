import { useTranslation } from 'react-i18next'
import { BASE_ROLE, roleName, type Role } from '../../services/roles'

interface Props {
  roles: Role[]
  selected: string[]
  onChange: (selected: string[]) => void
  disabled?: boolean
  title?: string
}

/** The roles of an account, as checkboxes. The base role is always on. */
export default function RoleCheckboxes({ roles, selected, onChange, disabled, title }: Props) {
  const { t } = useTranslation('admin')
  return (
    <fieldset disabled={disabled} title={title} className="text-sm text-stone-600">
      <legend>{t('users.roles')}</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {roles.map((role) => {
          const base = role.id === BASE_ROLE
          return (
            <label key={role.id} className="inline-flex items-center gap-2 has-disabled:opacity-60">
              <input
                type="checkbox"
                checked={base || selected.includes(role.id)}
                disabled={base}
                onChange={(e) => onChange(e.target.checked ? [...selected, role.id] : selected.filter((id) => id !== role.id))}
                className="size-4 accent-brand-primary"
              />
              {roleName(role)}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
