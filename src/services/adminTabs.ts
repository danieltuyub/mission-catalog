import type { AdminSection } from '../hooks/useRoute'
import type { AuthState } from './authService'
import { can } from './permissions'

/**
 * The admin panel, in the order of its tabs: any one of the permissions opens a tab. `'*'` is only held
 * by admins (and admins pass every check), so it marks what nobody else may open.
 */
const TABS: readonly { id: AdminSection; permissions: readonly string[] }[] = [
  { id: 'solicitudes', permissions: ['pins.approve'] },
  { id: 'pines', permissions: ['pins.write'] },
  { id: 'proyectos', permissions: ['projects.update_any', 'projects.delete_any'] },
  { id: 'usuarios', permissions: ['users.manage'] },
  { id: 'roles', permissions: ['*'] },
  { id: 'mensajes', permissions: ['messages.moderate'] },
  { id: 'contacto', permissions: ['messages.moderate'] },
  { id: 'auditoria', permissions: ['users.manage', 'profiles.audit_read'] },
]

export const adminTabsFor = (auth: Pick<AuthState, 'permissions'>) => TABS.filter((tab) => tab.permissions.some((p) => can(auth, p)))

/** Someone with at least one tab gets the panel. */
export const hasAdminAccess = (auth: Pick<AuthState, 'permissions'>) => adminTabsFor(auth).length > 0

/** Any of these opens the panel (the route guard). */
export const ADMIN_PERMISSIONS = [...new Set(TABS.flatMap((tab) => tab.permissions))]
