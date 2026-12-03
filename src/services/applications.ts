import { tError } from '../i18n'
import { supabase } from './supabaseClient'

const TABLE = 'project_applications'

/** The database enforces the same limits. */
export const MAX_APPLICATION_MESSAGE = 1000
export const MAX_APPLICATION_PHONE = 40
export const MAX_APPLICATION_EMAIL = 200

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'withdrawn'

export interface MyApplication {
  id: string
  projectId: string
  projectName: string | null
  status: ApplicationStatus
  message: string
  /** What the reviewer said; the reason, when rejected. */
  note: string
  createdAt: string
  /** Approved or rejected, and not looked at yet. */
  unseen: boolean
}

export interface ApplicationInput {
  message: string
  phone: string
  email: string
}

interface Row {
  id: string
  project_id: string
  status: ApplicationStatus
  message: string
  decision_note: string
  decision_seen_at: string | null
  created_at: string
  project: { name: string } | null
}

const DECIDED = ['approved', 'rejected']

/** Can still be withdrawn, and stands in the way of applying again. */
export const isActive = (status: ApplicationStatus) => status === 'pending' || status === 'approved'

const listeners = new Set<() => void>()
/** Told when the count of unseen decisions may have changed. */
export function onApplicationsChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const changed = () => listeners.forEach((l) => l())

/**
 * The signed-in user's own applications, newest first; only those of one project when given. Filtered by user:
 * who edits projects also reads other people's.
 */
export async function listMyApplications(userId: string, projectId?: string): Promise<MyApplication[]> {
  let query = supabase
    .from(TABLE)
    .select('id, project_id, status, message, decision_note, decision_seen_at, created_at, project:projects(name)')
    .eq('user_id', userId)
  if (projectId) query = query.eq('project_id', projectId)
  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) throw new Error(tError('loadApplications'))
  // Without generated types the client takes the embedded project for a list.
  return (data as unknown as Row[]).map((r) => ({
    id: r.id,
    projectId: r.project_id,
    projectName: r.project?.name ?? null,
    status: r.status,
    message: r.message,
    note: r.decision_note,
    createdAt: r.created_at,
    unseen: DECIDED.includes(r.status) && !r.decision_seen_at,
  }))
}

const REFUSALS = {
  already_applied: 'alreadyApplied',
  not_accepting: 'notAccepting',
  not_active: 'applicationNotActive',
} as const

function refusal(error: { message: string }): Error {
  const known = Object.entries(REFUSALS).find(([code]) => error.message.includes(code))
  return new Error(tError(known ? known[1] : 'applicationFailed'))
}

/** Applying shares the whole profile with whoever edits the project: the form asks for that consent. */
export async function applyToProject(projectId: string, { message, phone, email }: ApplicationInput): Promise<void> {
  const { error } = await supabase.rpc('apply_to_project', {
    project: projectId,
    message: message.trim(),
    phone: phone.trim(),
    email: email.trim(),
    consent: true,
  })
  if (error) throw refusal(error)
}

export async function withdrawApplication(id: string): Promise<void> {
  const { error } = await supabase.rpc('withdraw_application', { application: id })
  if (error) throw refusal(error)
  changed()
}

export async function markApplicationsSeen(): Promise<void> {
  const { error } = await supabase.rpc('mark_applications_seen')
  if (error) throw new Error(tError('actionFailed'))
  changed()
}

export async function countUnseenDecisions(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('status', DECIDED)
    .is('decision_seen_at', null)
  if (error) throw new Error(error.message)
  return count ?? 0
}
