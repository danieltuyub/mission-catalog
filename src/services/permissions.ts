import type { Project } from '../types'
import type { AuthState } from './authService'

/** Admins hold `'*'`. This only decides what to show: the database enforces every rule. */
export function can(auth: Pick<AuthState, 'permissions'>, permission: string): boolean {
  return auth.permissions.includes('*') || auth.permissions.includes(permission)
}

type Reach = Pick<AuthState, 'permissions' | 'zones'>

/** Held everywhere or in some zone: opens a screen; each record is then asked with `canIn`. */
export function canAnywhere(auth: Reach, permission: string): boolean {
  return can(auth, permission) || !!auth.zones?.[permission]?.length
}

/** Held for something of this country (ISO code). What has none takes the global permission. */
export function canIn(auth: Reach, permission: string, country: string | null | undefined): boolean {
  return can(auth, permission) || (!!country && !!auth.zones?.[permission]?.includes(country))
}

/** The admin role itself (not a permission): roles are managed by admins only. */
export const isAdmin = (auth: Pick<AuthState, 'permissions'>) => auth.permissions.includes('*')

const PROFILE_PERMISSIONS = ['profiles.read_all', 'profiles.verify', 'profiles.edit_any', 'profiles.authorize_pin', 'profiles.audit_read']

/** Any `profiles.*` permission implies reading every profile (as `has_profile_access` in the database). */
export const hasProfileAccess = (auth: Reach) => PROFILE_PERMISSIONS.some((p) => canAnywhere(auth, p))

/**
 * Where the viewer opens this user's profile: their own sheet, or the admin section they can reach.
 * Null when they may not read it.
 */
export function profileHref(auth: Pick<AuthState, 'permissions' | 'zones' | 'userId'>, userId: string): string | null {
  if (userId === auth.userId) return '#/cuenta/ficha'
  if (!hasProfileAccess(auth)) return null
  if (can(auth, 'users.manage')) return `#/admin/usuarios/${userId}`
  return canAnywhere(auth, 'profiles.verify') ? `#/admin/validaciones/${userId}` : null
}

/** Any project for admins; only their own for creators. */
export function canEditProject(
  auth: Pick<AuthState, 'permissions' | 'zones' | 'userId'>,
  project: Pick<Project, 'created_by' | 'country_code'>,
): boolean {
  if (canIn(auth, 'projects.update_any', project.country_code)) return true
  return can(auth, 'projects.update_own') && !!auth.userId && project.created_by === auth.userId
}
