import { currentLanguage, tError } from '../i18n'
import { supabase } from './supabaseClient'

export interface Role {
  id: string
  nameEs: string
  nameEn: string
  /** Seeded: cannot be deleted. */
  system: boolean
  /** Users may ask for it. */
  requestable: boolean
  /** Worth nothing without zones. */
  requiresZone?: boolean
}

export interface Permission {
  key: string
  nameEs: string
  nameEn: string
  descriptionEs: string
  descriptionEn: string
  /** Can be limited to zones. */
  scopable?: boolean
}

/** The role every account holds. */
export const BASE_ROLE = 'subscriber'
/** Holds every permission; cannot be edited. */
export const ADMIN_ROLE = 'admin'

export const roleName = (role: Role) => (currentLanguage() === 'en' ? role.nameEn : role.nameEs)
export const permissionName = (p: Permission) => (currentLanguage() === 'en' ? p.nameEn : p.nameEs)
export const permissionDescription = (p: Permission) => (currentLanguage() === 'en' ? p.descriptionEn : p.descriptionEs)

interface RoleRow {
  id: string
  name_es: string
  name_en: string
  system: boolean
  requestable: boolean
  requires_zone: boolean
}

/** Every role, the seeded ones first (signed-in users). */
export async function listRoles(): Promise<Role[]> {
  const { data, error } = await supabase
    .from('roles')
    .select('id, name_es, name_en, system, requestable, requires_zone')
    .order('created_at')
    .order('id')
  if (error) throw new Error(tError('loadRoles'))
  const roles = (data as RoleRow[]).map((r) => ({
    id: r.id,
    nameEs: r.name_es,
    nameEn: r.name_en,
    system: r.system,
    requestable: r.requestable,
    requiresZone: r.requires_zone,
  }))
  // Seeded together, so their creation time does not order them.
  const seeded = [BASE_ROLE, 'creator', 'validator', ADMIN_ROLE]
  const rank = (id: string) => (seeded.includes(id) ? seeded.indexOf(id) : seeded.length)
  return roles.sort((a, b) => rank(a.id) - rank(b.id))
}

export async function listPermissions(): Promise<Permission[]> {
  const { data, error } = await supabase
    .from('permissions')
    .select('key, name_es, name_en, description_es, description_en, scopable')
    .order('key')
  if (error) throw new Error(tError('loadRoles'))
  return (data as { key: string; name_es: string; name_en: string; description_es: string; description_en: string; scopable: boolean }[]).map((p) => ({
    key: p.key,
    nameEs: p.name_es,
    nameEn: p.name_en,
    descriptionEs: p.description_es,
    descriptionEn: p.description_en,
    scopable: p.scopable,
  }))
}

/** The permissions of each role (admins only: others read none). */
export async function listRolePermissions(): Promise<Map<string, string[]>> {
  const { data, error } = await supabase.from('role_permissions').select('role, permission')
  if (error) throw new Error(tError('loadRoles'))
  const byRole = new Map<string, string[]>()
  for (const { role, permission } of data as { role: string; permission: string }[]) {
    byRole.set(role, [...(byRole.get(role) ?? []), permission])
  }
  return byRole
}

export interface RoleInput {
  /** Null creates a role. */
  id: string | null
  nameEs: string
  nameEn: string
  requestable: boolean
  permissions: string[]
}

/** A role can be limited to zones when all it holds can. The base and admin roles never are. */
export const isZonable = (roleId: string, held: readonly string[], permissions: readonly Permission[]) =>
  roleId !== BASE_ROLE && roleId !== ADMIN_ROLE && held.every((k) => permissions.find((p) => p.key === k)?.scopable)

export async function setRoleRequiresZone(id: string, required: boolean): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role_requires_zone', { role_id: id, required })
  if (!error) return
  if (error.message.includes('role_has_unzoned_holders')) throw new Error(tError('roleUnzonedHolders'))
  if (error.message.includes('role_not_scopable')) throw new Error(tError('roleNotScopable'))
  throw new Error(tError('actionFailed'))
}

/** Creates or edits a role, with its permissions as a whole (admins only). Returns its id. */
export async function saveRole(input: RoleInput): Promise<string> {
  const { data, error } = await supabase.rpc('admin_save_role', {
    role_id: input.id,
    role_name_es: input.nameEs.trim(),
    role_name_en: input.nameEn.trim(),
    is_requestable: input.requestable,
    permission_keys: input.permissions,
  })
  if (!error) return data as string
  if (error.message.includes('role_zoned')) throw new Error(tError('roleZoned'))
  throw new Error(tError('actionFailed'))
}

export async function deleteRole(id: string): Promise<void> {
  const { error } = await supabase.rpc('admin_delete_role', { role_id: id })
  if (!error) return
  if (error.message.includes('role_in_use')) throw new Error(tError('roleInUse'))
  throw new Error(tError('actionFailed'))
}
