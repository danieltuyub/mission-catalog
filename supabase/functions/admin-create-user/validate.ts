// Pure input checks, kept apart from the Deno handler so they can be unit-tested with vitest.

/** The shape of a role id; whether the role exists is the database's call. */
const ROLE_ID = /^[a-z][a-z0-9_]{0,49}$/
export const MAX_ROLES = 50

export const MIN_PASSWORD_LENGTH = 8
/** bcrypt, which Supabase Auth uses, ignores everything after 72 bytes. */
export const MAX_PASSWORD_LENGTH = 72
export const MAX_NAME_LENGTH = 80

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export interface NewUserInput {
  email: string
  password: string
  firstName: string
  lastName: string
  /** Always includes `subscriber`, without repeats. */
  roles: string[]
}

export type Validation = { ok: true; value: NewUserInput } | { ok: false; error: string }

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** The request body as the function accepts it; `error` is a stable code the app turns into a message. */
export function validateNewUser(body: unknown): Validation {
  if (typeof body !== 'object' || body === null) return { ok: false, error: 'invalid_body' }
  const b = body as Record<string, unknown>

  const email = text(b.email).toLowerCase()
  if (!EMAIL.test(email) || email.length > 254) return { ok: false, error: 'invalid_email' }

  const password = typeof b.password === 'string' ? b.password : ''
  if (password.length < MIN_PASSWORD_LENGTH || new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH) {
    return { ok: false, error: 'invalid_password' }
  }

  const firstName = text(b.firstName)
  const lastName = text(b.lastName)
  if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) return { ok: false, error: 'invalid_name' }

  // `role` (one) is what the previous app sends; it goes once that version is gone.
  const asked: unknown = b.roles === undefined && b.role !== undefined ? [b.role] : b.roles
  if (!Array.isArray(asked) || asked.length > MAX_ROLES || !asked.every((r) => typeof r === 'string' && ROLE_ID.test(r))) {
    return { ok: false, error: 'invalid_role' }
  }
  const roles = [...new Set(['subscriber', ...(asked as string[])])]

  return { ok: true, value: { email, password, firstName, lastName, roles } }
}
