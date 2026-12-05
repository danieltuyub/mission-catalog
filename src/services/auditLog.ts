import { tError } from '../i18n'
import { supabase } from './supabaseClient'

/** Everything the trail records, in the order the filter lists them. The database writes them (see the audit migrations). */
export const AUDIT_ACTIONS = [
  'auth.login',
  'auth.logout',
  'pin_request.created',
  'pin_request.approved',
  'pin_request.rejected',
  'pin_request.reopened',
  'pin.created',
  'pin.updated',
  'pin.contact_changed',
  'pin.hidden',
  'pin.unhidden',
  'pin.deleted',
  'project.updated',
  'project.images_changed',
  'project.skills_changed',
  'project.deleted',
  'project_application.created',
  'project_application.in_review',
  'project_application.approved',
  'project_application.rejected',
  'project_application.withdrawn',
  'user.created',
  'user.profile_updated',
  'user.role_changed',
  'user.blocked',
  'user.unblocked',
  'user.deleted',
  'profile.updated',
  'profile.skills_changed',
  'profile.trainings_changed',
  'profile.backer_added',
  'profile.backer_updated',
  'profile.backer_removed',
  'profile.sender_added',
  'profile.sender_updated',
  'profile.sender_removed',
  'profile.verified',
  'profile.verification_removed',
  'pin_edit_request.created',
  'pin_edit_request.updated',
  'pin_edit_request.approved',
  'pin_edit_request.rejected',
  'profile_pin_request.created',
  'profile_pin_request.updated',
  'profile_pin_request.approved',
  'profile_pin_request.rejected',
  'profile_pin_request.reopened',
  'profile_pin.created',
  'profile_pin.updated',
  'profile_pin.deleted',
  'role.created',
  'role.updated',
  'role.deleted',
  'role.permission_added',
  'role.permission_removed',
  'role_request.created',
  'role_request.approved',
  'role_request.rejected',
  'skill.created',
  'skill.updated',
  'skill.deleted',
  'skill_area.created',
  'skill_area.updated',
  'skill_area.deleted',
  'training.created',
  'training.updated',
  'training.deleted',
  'zone.created',
  'zone.updated',
  'zone.countries_changed',
  'zone.deleted',
  'user.role_zones_changed',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const PAGE_SIZES = [25, 50, 100] as const

export interface AuditEntry {
  id: number
  createdAt: string
  actorId: string | null
  actorEmail: string | null
  /** Usually one of `AUDIT_ACTIONS`; an older or newer database may hold others. */
  action: string
  entityType: string
  entityId: string | null
  entityLabel: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

export interface AuditRow {
  id: number
  created_at: string
  actor_id: string | null
  actor_email: string | null
  action: string
  entity_type: string
  entity_id: string | null
  entity_label: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

export const toAuditEntry = (r: AuditRow): AuditEntry => ({
  id: r.id,
  createdAt: r.created_at,
  actorId: r.actor_id,
  actorEmail: r.actor_email,
  action: r.action,
  entityType: r.entity_type,
  entityId: r.entity_id,
  entityLabel: r.entity_label,
  before: r.before,
  after: r.after,
})

export interface AuditQuery {
  /** 1-based. */
  page: number
  pageSize: number
  actorId?: string
  action?: string
  /** Local days, `YYYY-MM-DD`, both included. */
  from?: string
  to?: string
}

/** Midnight (local) of a `YYYY-MM-DD` day, plus `days`, as an instant. */
function dayStart(day: string, days = 0): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d + days).toISOString()
}

/** One page of the trail, newest first, and how many entries match in all. */
export async function listAuditLog(query: AuditQuery): Promise<{ entries: AuditEntry[]; total: number }> {
  let request = supabase.from('audit_log').select('*', { count: 'exact' })
  if (query.actorId) request = request.eq('actor_id', query.actorId)
  if (query.action) request = request.eq('action', query.action)
  if (query.from) request = request.gte('created_at', dayStart(query.from))
  if (query.to) request = request.lt('created_at', dayStart(query.to, 1))

  const first = (query.page - 1) * query.pageSize
  const { data, error, count } = await request
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(first, first + query.pageSize - 1)
  if (error) throw new Error(tError('loadAudit'))

  return {
    total: count ?? 0,
    entries: (data as AuditRow[]).map(toAuditEntry),
  }
}
