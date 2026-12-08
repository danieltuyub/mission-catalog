import type { AdminSection } from '../hooks/useRoute'
import type { AuthState } from './authService'
import { canAnywhere } from './permissions'

/** The captions of the menu. */
export type AdminGroup = 'revision' | 'contenido' | 'personas' | 'comunicacion' | 'sistema'

export interface AdminTab {
  id: AdminSection
  /** Absent for the home page, which heads the menu. */
  group?: AdminGroup
  permissions: readonly string[]
}

/**
 * The admin panel, in the order of its menu: any one of the permissions opens a section. `'*'` is only
 * held by admins (and admins pass every check), so it marks what nobody else may open.
 */
const TABS: readonly AdminTab[] = [
  { id: 'solicitudes', group: 'revision', permissions: ['pins.approve', 'profiles.authorize_pin'] },
  { id: 'postulaciones', group: 'revision', permissions: ['projects.update_any'] },
  { id: 'validaciones', group: 'revision', permissions: ['profiles.verify'] },
  { id: 'pines', group: 'contenido', permissions: ['pins.write'] },
  { id: 'proyectos', group: 'contenido', permissions: ['projects.update_any', 'projects.delete_any'] },
  { id: 'portada', group: 'contenido', permissions: ['home.manage'] },
  { id: 'catalogos', group: 'contenido', permissions: ['catalogs.manage'] },
  { id: 'usuarios', group: 'personas', permissions: ['users.manage'] },
  { id: 'roles', group: 'personas', permissions: ['*'] },
  { id: 'zonas', group: 'personas', permissions: ['*'] },
  { id: 'mensajes', group: 'comunicacion', permissions: ['messages.moderate'] },
  { id: 'contacto', group: 'comunicacion', permissions: ['messages.moderate'] },
  { id: 'correos', group: 'comunicacion', permissions: ['notifications.manage'] },
  { id: 'auditoria', group: 'sistema', permissions: ['users.manage', 'profiles.audit_read'] },
]

/** Opens along with any other section; it grants no access by itself. */
const HOME: AdminTab = { id: 'inicio', permissions: [] }

export function adminTabsFor(auth: Pick<AuthState, 'permissions' | 'zones'>): AdminTab[] {
  const open = TABS.filter((tab) => tab.permissions.some((p) => canAnywhere(auth, p)))
  return open.length > 0 ? [HOME, ...open] : []
}

/** Someone with at least one tab gets the panel. */
export const hasAdminAccess = (auth: Pick<AuthState, 'permissions' | 'zones'>) => adminTabsFor(auth).length > 0

/** Any of these opens the panel (the route guard). */
export const ADMIN_PERMISSIONS = [...new Set(TABS.flatMap((tab) => tab.permissions))]
