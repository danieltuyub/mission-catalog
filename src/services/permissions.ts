import type { Project } from '../types'
import type { AuthState } from './authService'

/** Admins hold `'*'`. This only decides what to show: the database enforces every rule. */
export function can(auth: Pick<AuthState, 'permissions'>, permission: string): boolean {
  return auth.permissions.includes('*') || auth.permissions.includes(permission)
}

/** The admin role itself (not a permission): roles are managed by admins only. */
export const isAdmin = (auth: Pick<AuthState, 'permissions'>) => auth.permissions.includes('*')

const PROFILE_PERMISSIONS = ['profiles.read_all', 'profiles.verify', 'profiles.edit_any', 'profiles.authorize_pin', 'profiles.audit_read']

/** Any `profiles.*` permission implies reading every profile (as `has_profile_access` in the database). */
export const hasProfileAccess = (auth: Pick<AuthState, 'permissions'>) => PROFILE_PERMISSIONS.some((p) => can(auth, p))

/**
 * Where the viewer opens this user's profile: their own sheet, or the admin section they can reach.
 * Null when they may not read it.
 */
export function profileHref(auth: Pick<AuthState, 'permissions' | 'userId'>, userId: string): string | null {
  if (userId === auth.userId) return '#/cuenta/ficha'
  if (!hasProfileAccess(auth)) return null
  if (can(auth, 'users.manage')) return `#/admin/usuarios/${userId}`
  return can(auth, 'profiles.verify') ? `#/admin/validaciones/${userId}` : null
}

/** Any project for admins; only their own for creators. */
export function canEditProject(auth: Pick<AuthState, 'permissions' | 'userId'>, project: Pick<Project, 'created_by'>): boolean {
  if (can(auth, 'projects.update_any')) return true
  return can(auth, 'projects.update_own') && !!auth.userId && project.created_by === auth.userId
}
