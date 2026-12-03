import { tError } from '../i18n'
import { IN_REACH } from './pinRequests'
import { supabase } from './supabaseClient'

export type PendingKind = 'pins' | 'profilePins' | 'roles' | 'applications'

export interface PendingItem {
  kind: PendingKind
  id: string
  createdAt: string
  /** Pin requests: their title. Applications: who applies and to which project. */
  title?: string
  /** Role requests: who asks, and for what. */
  userId?: string
  role?: string
}

interface Row {
  id: string
  created_at: string
  title?: string
  user_id?: string
  role?: string
}

async function oldestApplications(limit: number): Promise<PendingItem[]> {
  const { data, error } = await supabase
    .from('project_applications')
    .select('id, created_at, applicant_name, project:projects(name)')
    .eq('in_my_application_reach', true)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(limit)
  if (error) throw new Error(tError('loadApplications'))
  const rows = data as unknown as { id: string; created_at: string; applicant_name: string; project: { name: string } | null }[]
  return rows.map((r) => ({
    kind: 'applications',
    id: r.id,
    createdAt: r.created_at,
    title: [r.applicant_name, r.project?.name].filter(Boolean).join(' · '),
  }))
}

async function oldest(kind: Exclude<PendingKind, 'applications'>, limit: number): Promise<PendingItem[]> {
  const base =
    kind === 'roles'
      ? supabase.from('role_requests').select('id, created_at, user_id, role')
      : supabase.from('pin_requests').select('id, created_at, title')
  const scoped =
    kind === 'pins'
      ? base.is('profile_user_id', null).eq(IN_REACH, true)
      : kind === 'profilePins'
        ? base.not('profile_user_id', 'is', null).eq(IN_REACH, true)
        : base
  const { data, error } = await scoped.eq('status', 'pending').order('created_at', { ascending: true }).limit(limit)
  if (error) throw new Error(tError('loadRequests'))
  return (data as Row[]).map((r) => ({ kind, id: r.id, createdAt: r.created_at, title: r.title, userId: r.user_id, role: r.role }))
}

/** The requests that have waited longest, across the kinds the viewer reviews. */
export async function listOldestPending(kinds: readonly PendingKind[], limit = 5): Promise<PendingItem[]> {
  const lists = await Promise.all(kinds.map((kind) => (kind === 'applications' ? oldestApplications(limit) : oldest(kind, limit))))
  return lists
    .flat()
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .slice(0, limit)
}
