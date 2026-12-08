import { useSyncExternalStore } from 'react'

export const ROUTES = ['inicio', 'mapa', 'proyectos', 'contacto', 'login', 'cuenta', 'admin'] as const
export type Route = (typeof ROUTES)[number]

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

// Ignore a `?query` (e.g. `#/login?next=...`) when matching routes.
const segments = () => window.location.hash.replace(/^#\/?/, '').split('?')[0].split('/')

function getRouteSnapshot(): Route {
  const [name] = segments()
  return ROUTES.find((r) => r === name) ?? 'inicio'
}

/** Segment of `#/proyectos/<id>/editar` (the edit form). */
const EDIT = 'editar'

/** Segment of `#/proyectos/nuevo` (the create form). */
const NEW_PROJECT = 'nuevo'

function getProjectIdSnapshot(): string | null {
  const [name, id, action] = segments()
  if (name !== 'proyectos' || !id || id === NEW_PROJECT || action === EDIT) return null
  try {
    return decodeURIComponent(id)
  } catch {
    return id
  }
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, getRouteSnapshot)
}

/** `#/proyectos/<id>` -> id; null on any other route. */
export function useProjectId(): string | null {
  return useSyncExternalStore(subscribe, getProjectIdSnapshot)
}

/** True on `#/proyectos/nuevo`. */
export function useIsNewProject(): boolean {
  return useSyncExternalStore(subscribe, () => {
    const [name, id] = segments()
    return name === 'proyectos' && id === NEW_PROJECT
  })
}

/** Sections of the account area, `#/cuenta/<section>`. */
export const ACCOUNT_SECTIONS = ['mensajes', 'solicitudes', 'proyectos', 'postulaciones', 'perfil', 'ficha'] as const
export type AccountSection = (typeof ACCOUNT_SECTIONS)[number]

/** Section of `#/cuenta/<section>`; null on `#/cuenta`, on an unknown section or on any other route. */
export function useAccountSection(): AccountSection | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section] = segments()
    return name === 'cuenta' ? (ACCOUNT_SECTIONS.find((s) => s === section) ?? null) : null
  })
}

/** Lists inside the account's Proyectos section, `#/cuenta/proyectos/<tab>`. */
export const PROJECT_TABS = ['creados', 'guardados'] as const
export type ProjectTab = (typeof PROJECT_TABS)[number]

/** Tab of `#/cuenta/proyectos/<tab>`; null when absent or unknown (the section then picks its default). */
export function useProjectTab(): ProjectTab | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, tab] = segments()
    return name === 'cuenta' && section === 'proyectos' ? (PROJECT_TABS.find((t) => t === tab) ?? null) : null
  })
}

/** Lists inside the account's Postulaciones section, `#/cuenta/postulaciones/<tab>`. */
export const APPLICATION_TABS = ['enviadas', 'recibidas'] as const
export type ApplicationTab = (typeof APPLICATION_TABS)[number]

/** Tab of `#/cuenta/postulaciones/<tab>`; null when absent or unknown (the section then picks its default). */
export function useApplicationTab(): ApplicationTab | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, tab] = segments()
    return name === 'cuenta' && section === 'postulaciones' ? (APPLICATION_TABS.find((t) => t === tab) ?? null) : null
  })
}

/** `#/cuenta/postulaciones/recibidas/<id>` -> the application being reviewed; null otherwise. */
export function useReceivedApplicationId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, tab, id] = segments()
    if (name !== 'cuenta' || section !== 'postulaciones' || tab !== 'recibidas' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/cuenta/mensajes/<id>` -> the open conversation's id; null otherwise. */
export function useConversationId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'cuenta' || section !== 'mensajes' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/proyectos/<id>/editar` -> id; null on any other route. */
export function useEditProjectId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, id, action] = segments()
    if (name !== 'proyectos' || !id || action !== EDIT) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** Sections of the admin area, `#/admin/<section>`. */
export const ADMIN_SECTIONS = ['inicio', 'solicitudes', 'postulaciones', 'validaciones', 'pines', 'proyectos', 'portada', 'usuarios', 'roles', 'zonas', 'catalogos', 'mensajes', 'contacto', 'correos', 'auditoria'] as const
export type AdminSection = (typeof ADMIN_SECTIONS)[number]

/** Section of `#/admin/<section>`; null on `#/admin`, on an unknown section or on any other route. */
export function useAdminSection(): AdminSection | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section] = segments()
    return name === 'admin' ? (ADMIN_SECTIONS.find((s) => s === section) ?? null) : null
  })
}

/** `#/admin/catalogos/<slug>` -> the catalog being shown; null otherwise. */
export function useAdminCatalog(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, slug] = segments()
    return name === 'admin' && section === 'catalogos' ? (slug ?? null) : null
  })
}

/** `#/admin/usuarios/<id>` -> the user whose profile is open; null otherwise. */
export function useAdminUserId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'usuarios' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** Segment of `#/admin/pines/p/<id>` (the detail of a pin). */
const PIN = 'p'

/** `#/admin/pines/p/<id>` -> the pin whose detail is open over the pins; null otherwise. */
export function useAdminPinId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, kind, id] = segments()
    if (name !== 'admin' || section !== 'pines' || kind !== PIN || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/pines/<id>` -> the user whose profile is open over the pins; null otherwise. */
export function useAdminPinUserId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'pines' || !id || id === PIN) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/solicitudes/<id>` -> the requester whose profile is open over the requests; null otherwise. */
export function useAdminRequestUserId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'solicitudes' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/postulaciones/<id>` -> the application being reviewed; null otherwise. */
export function useAdminApplicationId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'postulaciones' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/validaciones/<id>` -> the user whose profile is being reviewed; null otherwise. */
export function useAdminValidationId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'validaciones' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/mensajes/<id>` -> the conversation being read; null otherwise. */
export function useAdminConversationId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'mensajes' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/contacto/<id>` -> the contact message being read; null otherwise. */
export function useAdminContactId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section, id] = segments()
    if (name !== 'admin' || section !== 'contacto' || !id) return null
    try {
      return decodeURIComponent(id)
    } catch {
      return id
    }
  })
}

/** `#/admin/proyectos?editar=<id>` -> the project being edited over the list; null otherwise (the list stays mounted). */
export function useAdminEditProjectId(): string | null {
  return useSyncExternalStore(subscribe, () => {
    const [name, section] = segments()
    if (name !== 'admin' || section !== 'proyectos') return null
    return new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('editar') || null
  })
}

/** `#/admin/proyectos?nuevo` -> the new-project form is open over the list. */
export function useAdminNewProject(): boolean {
  return useSyncExternalStore(subscribe, () => {
    const [name, section] = segments()
    if (name !== 'admin' || section !== 'proyectos') return false
    return new URLSearchParams(window.location.hash.split('?')[1] ?? '').has('nuevo')
  })
}
