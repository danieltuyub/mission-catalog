import type { Role } from '../services/roles'

const role = (id: string, nameEs: string, nameEn: string, requestable = false, system = true): Role => ({ id, nameEs, nameEn, system, requestable })

/** The seeded roles and one an admin created. */
export const ROLES: Role[] = [
  role('subscriber', 'Suscriptor', 'Subscriber'),
  role('creator', 'Creador', 'Creator', true),
  role('validator', 'Validador', 'Validator'),
  role('admin', 'Administrador', 'Administrator'),
  role('helper', 'Ayudante', 'Helper', false, false),
]
