import { tError } from '../i18n'
import { supabase } from './supabaseClient'

const TABLE = 'role_requests'

export const MAX_ROLE_MESSAGE = 500
/** Requests per page in the review list. */
export const ROLE_PAGE_SIZE = 10

export type RoleRequestStatus = 'pending' | 'approved' | 'rejected'

export interface RoleRequest {
  id: string
  userId: string
  role: string
  message: string
  status: RoleRequestStatus
  createdAt: string
}

interface Row {
  id: string
  user_id: string
  role: string
  message: string
  status: RoleRequestStatus
  created_at: string
}

const COLUMNS = 'id, user_id, role, message, status, created_at'

const toRequest = (r: Row): RoleRequest => ({
  id: r.id,
  userId: r.user_id,
  role: r.role,
  message: r.message,
  status: r.status,
  createdAt: r.created_at,
})

// --- The user's own ---------------------------------------------------------------------------

/** The roles the signed-in user holds, and what they have asked for (newest first). */
export async function getMyRoleState(userId: string): Promise<{ held: string[]; requests: RoleRequest[] }> {
  const [roles, requests] = await Promise.all([
    supabase.from('user_roles').select('role').eq('user_id', userId),
    supabase.from(TABLE).select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: false }),
  ])
  if (roles.error || requests.error) throw new Error(tError('loadMyRoleRequests'))
  return {
    held: (roles.data as { role: string }[]).map((r) => r.role),
    requests: (requests.data as Row[]).map(toRequest),
  }
}

export async function createRoleRequest(role: string, message: string): Promise<void> {
  const { error } = await supabase.from(TABLE).insert({ role, message: message.trim() })
  if (!error) return
  // 23505: the one-pending-request index.
  throw new Error(tError(error.code === '23505' ? 'roleRequestPending' : 'roleRequestFailed'))
}

// --- Review (admins) --------------------------------------------------------------------------

export async function listRoleRequestsPage(
  filter: 'pending' | 'reviewed',
  page: number,
): Promise<{ requests: RoleRequest[]; total: number }> {
  const base = supabase.from(TABLE).select(COLUMNS, { count: 'exact' })
  const from = (page - 1) * ROLE_PAGE_SIZE
  const { data, error, count } = await (filter === 'pending' ? base.eq('status', 'pending') : base.neq('status', 'pending'))
    .order('created_at', { ascending: false })
    .range(from, from + ROLE_PAGE_SIZE - 1)
  if (error) throw new Error(tError('loadRequests'))
  return { requests: (data as Row[]).map(toRequest), total: count ?? 0 }
}

async function count(pending: boolean): Promise<number> {
  const base = supabase.from(TABLE).select('id', { count: 'exact', head: true })
  const { count: n, error } = await (pending ? base.eq('status', 'pending') : base.neq('status', 'pending'))
  if (error) throw new Error(error.message)
  return n ?? 0
}

export const countPendingRoleRequests = () => count(true)
export const countReviewedRoleRequests = () => count(false)

export async function reviewRoleRequest(id: string, approve: boolean): Promise<void> {
  const { error } = await supabase.rpc('review_role_request', { request_id: id, approve })
  if (!error) return
  if (error.message.includes('already_reviewed')) throw new Error(tError('alreadyReviewed'))
  if (error.message.includes('own_role')) throw new Error(tError('ownRole'))
  throw new Error(tError('reviewFailed'))
}
