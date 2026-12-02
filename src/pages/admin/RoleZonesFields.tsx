import { useTranslation } from 'react-i18next'
import type { Zoning } from '../../hooks/useZoning'
import { roleName, type Role } from '../../services/roles'
import { zoneName, type RoleZones } from '../../services/zones'
import Icon from './Icon'

interface Props {
  roles: Role[]
  /** Ids of the roles checked. */
  selected: string[]
  zoning: Zoning
  value: RoleZones
  onChange: (value: RoleZones) => void
  disabled?: boolean
}

const chip =
  'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[13px] ring-1 has-disabled:cursor-default has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-sage'

/** Under the roles: where each checked one that can be limited is held. */
export default function RoleZonesFields({ roles, selected, zoning, value, onChange, disabled }: Props) {
  const { t } = useTranslation('admin')
  return (
    <>
      {roles
        .filter((r) => selected.includes(r.id) && zoning.zonable(r))
        .map((role) => {
          const chosen = value[role.id] ?? []
          return (
            <fieldset key={role.id} disabled={disabled} className="text-sm text-stone-600">
              <legend>{t('zones.ofRole', { role: roleName(role) })}</legend>
              {chosen.length === 0 && (
                <p className={`mt-1 text-xs ${role.requiresZone ? 'text-amber-700' : 'text-stone-500'}`}>
                  {role.requiresZone ? t('zones.noAccess') : t('zones.everywhere')}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {zoning.zones
                  .filter((z) => z.active || chosen.includes(z.id))
                  .map((z) => {
                    const on = chosen.includes(z.id)
                    return (
                      <label key={z.id} className={`${chip} ${on ? 'bg-brand-blush font-medium text-brand-primary ring-brand-sage' : 'bg-white text-stone-700 ring-black/10'}`}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => onChange({ ...value, [role.id]: e.target.checked ? [...chosen, z.id] : chosen.filter((id) => id !== z.id) })}
                          className="sr-only"
                        />
                        {on && <Icon name="check" className="size-3.5" />}
                        {zoneName(z)}
                        {!z.active && <span className="text-xs text-stone-500">({t('zones.inactive')})</span>}
                      </label>
                    )
                  })}
              </div>
            </fieldset>
          )
        })}
    </>
  )
}
