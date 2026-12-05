import { tError } from '../i18n'
import { supabase } from './supabaseClient'

const TABLE = 'project_applications'

/** The database enforces the same limits. */
export const MAX_DECISION_NOTE = 1000
export const MAX_APPLICATION_MESSAGE = 1000
export const MAX_APPLICATION_PHONE = 40
export const MAX_APPLICATION_EMAIL = 200

export type ApplicationStatus = 'pending' | 'in_review' | 'approved' | 'rejected' | 'withdrawn'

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

/** Not decided yet. */
const WAITING: ApplicationStatus[] = ['pending', 'in_review']
export const isWaiting = (status: ApplicationStatus) => WAITING.includes(status)

/** Can still be withdrawn, and stands in the way of applying again. */
export const isActive = (status: ApplicationStatus) => isWaiting(status) || status === 'approved'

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

/**
 * The phone and email of the user's latest application, to start the next one from; empty when there is none.
 * Filtered by user: who reviews also reads other people's contacts.
 */
export async function getLastContact(userId: string): Promise<Pick<ApplicationInput, 'phone' | 'email'>> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('contact:project_application_contacts(phone, email)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw new Error(tError('loadApplications'))
  const contact = (data as unknown as { contact: { phone: string; email: string } | null } | null)?.contact
  return { phone: contact?.phone ?? '', email: contact?.email ?? '' }
}

const REFUSALS = {
  already_applied: 'alreadyApplied',
  not_accepting: 'notAccepting',
  not_verified: 'notVerified',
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

// --- Review (whoever edits the project, never their own application) --------------------------

/** Computed column: the caller may review it. */
const IN_REACH = 'in_my_application_reach'

export interface ReceivedApplication {
  id: string
  projectId: string
  projectName: string | null
  applicantName: string
  status: ApplicationStatus
  createdAt: string
}

export interface ApplicationEvent {
  actorName: string
  from: ApplicationStatus | null
  to: ApplicationStatus
  note: string
  createdAt: string
}

export interface ApplicationDetails extends ReceivedApplication {
  userId: string
  message: string
  /** Null once rejected or withdrawn: the reviewer loses it. */
  contact: { phone: string; email: string } | null
  /** Oldest first. */
  history: ApplicationEvent[]
}

type ReceivedRow = Pick<Row, 'id' | 'project_id' | 'status' | 'created_at' | 'project'> & { applicant_name: string }

interface EventRow {
  actor_name: string
  from_status: ApplicationStatus | null
  to_status: ApplicationStatus
  note: string
  created_at: string
}

const toReceived = (r: ReceivedRow): ReceivedApplication => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project?.name ?? null,
  applicantName: r.applicant_name,
  status: r.status,
  createdAt: r.created_at,
})

/** What came to the projects this user created, newest first. */
export async function listReceivedApplications(userId: string): Promise<ReceivedApplication[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('id, project_id, applicant_name, status, created_at, project:projects!inner(name, created_by)')
    .eq('project.created_by', userId)
    .eq(IN_REACH, true)
    .order('created_at', { ascending: false })
  if (error) throw new Error(tError('loadApplications'))
  return (data as unknown as ReceivedRow[]).map(toReceived)
}

/** One application as its reviewer sees it; null when it is gone or not theirs to review. */
export async function getApplication(id: string): Promise<ApplicationDetails | null> {
  const [application, contact, events] = await Promise.all([
    supabase
      .from(TABLE)
      .select('id, project_id, user_id, applicant_name, status, message, created_at, project:projects(name)')
      .eq('id', id)
      .eq(IN_REACH, true)
      .maybeSingle(),
    supabase.from('project_application_contacts').select('phone, email').eq('application_id', id).maybeSingle(),
    supabase
      .from('project_application_events')
      .select('actor_name, from_status, to_status, note, created_at')
      .eq('application_id', id)
      .order('id'),
  ])
  if (application.error || contact.error || events.error) throw new Error(tError('loadApplications'))
  if (!application.data) return null
  const row = application.data as unknown as ReceivedRow & { user_id: string; message: string }
  return {
    ...toReceived(row),
    userId: row.user_id,
    message: row.message,
    contact: contact.data as ApplicationDetails['contact'],
    history: (events.data as EventRow[]).map((e) => ({
      actorName: e.actor_name,
      from: e.from_status,
      to: e.to_status,
      note: e.note,
      createdAt: e.created_at,
    })),
  }
}

const REVIEW_REFUSALS = {
  stale: 'applicationStale',
  already_reviewed: 'applicationStale',
  already_applied: 'applicantReapplied',
  note_required: 'noteRequired',
} as const

/** Approves or rejects, also reverting a decision. `expected` is the status the reviewer was looking at. */
export async function reviewApplication(id: string, approve: boolean, note: string, expected: ApplicationStatus): Promise<void> {
  const { error } = await supabase.rpc('review_application', {
    application: id,
    approve,
    note: note.trim(),
    expected_status: expected,
  })
  if (!error) return
  const known = Object.entries(REVIEW_REFUSALS).find(([code]) => error.message.includes(code))
  throw new Error(tError(known ? known[1] : 'reviewFailed'))
}

/** Says someone is looking at a pending one. */
export async function startApplicationReview(id: string): Promise<void> {
  const { error } = await supabase.rpc('start_application_review', { application: id })
  if (error) throw new Error(tError(error.message.includes('stale') ? 'applicationStale' : 'reviewFailed'))
}

/** The API returns at most this many rows per request (`max_rows`). */
const BATCH = 1000

/** Every application the caller may review, undecided (`pending`) or closed, oldest first. For the panel. */
export async function listReviewableApplications(filter: 'pending' | 'history'): Promise<ReceivedApplication[]> {
  const rows: ReceivedRow[] = []
  for (let from = 0; ; from += BATCH) {
    const base = supabase.from(TABLE).select('id, project_id, applicant_name, status, created_at, project:projects(name)').eq(IN_REACH, true)
    const { data, error } = await (filter === 'pending' ? base.in('status', WAITING) : base.not('status', 'in', `(${WAITING.join(',')})`))
      .order('created_at')
      .order('id')
      .range(from, from + BATCH - 1)
    if (error) throw new Error(tError('loadApplications'))
    rows.push(...(data as unknown as ReceivedRow[]))
    if (data.length < BATCH) return rows.map(toReceived)
  }
}

/** How many wait for the caller's review. */
export async function countPendingApplications(): Promise<number> {
  const { count, error } = await supabase
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq(IN_REACH, true)
    .eq('status', 'pending')
  if (error) throw new Error(error.message)
  return count ?? 0
}
