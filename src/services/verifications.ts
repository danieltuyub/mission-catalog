import { tError } from '../i18n'
import { SUBJECTS, type Subject } from './profileDetails'
import { supabase } from './supabaseClient'

/** The API returns at most this many rows per request (`max_rows`). */
const BATCH = 1000
/** Ids per request, to keep the URL short. */
const ID_BATCH = 100

type Page = PromiseLike<{ data: unknown[] | null; error: unknown }>

async function readAll<T>(page: (from: number, to: number) => Page): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += BATCH) {
    const { data, error } = await page(from, from + BATCH - 1)
    if (error || !data) throw new Error(tError('loadPendingVerifications'))
    rows.push(...(data as T[]))
    if (data.length < BATCH) return rows
  }
}

export interface PendingVerification {
  userId: string
  subjects: Subject[]
  /** Those of `subjects` that were verified before. */
  again: Subject[]
}

/**
 * Who has content without a current verification, `selfId` aside (nobody verifies themselves).
 * Needs a `profiles.*` permission: without it only the own profile is readable. `inZones`: the viewer verifies
 * only in some countries, and reads sheets they may not verify.
 */
export async function listPendingVerifications(selfId: string, inZones = false): Promise<PendingVerification[]> {
  const [testimonies, spiritual, history] = await Promise.all([
    readAll<{ user_id: string }>((from, to) =>
      supabase.from('profile_details').select('user_id').neq('testimony', '').order('user_id').range(from, to),
    ),
    readAll<{ user_id: string }>((from, to) =>
      supabase
        .from('user_skills')
        .select('user_id, skills!inner(category)')
        .eq('skills.category', 'spiritual')
        .order('user_id')
        .order('skill_id')
        .range(from, to),
    ),
    readAll<{ user_id: string; subject: Subject; invalidated_at: string | null }>((from, to) =>
      supabase.from('profile_verifications').select('user_id, subject, invalidated_at').order('id').range(from, to),
    ),
  ])
  const withContent: Record<Subject, Set<string>> = {
    testimony: new Set(testimonies.map((r) => r.user_id)),
    spiritual_skills: new Set(spiritual.map((r) => r.user_id)),
  }
  const key = (userId: string, subject: Subject) => `${userId} ${subject}`
  const verified = new Set(history.filter((r) => r.invalidated_at === null).map((r) => key(r.user_id, r.subject)))
  const once = new Set(history.map((r) => key(r.user_id, r.subject)))
  const users = new Set(SUBJECTS.flatMap((subject) => [...withContent[subject]]))
  users.delete(selfId)
  const mine = inZones && users.size > 0 ? new Set(await verifiable([...users])) : users
  return [...mine].flatMap((userId) => {
    const subjects = SUBJECTS.filter((s) => withContent[s].has(userId) && !verified.has(key(userId, s)))
    return subjects.length > 0 ? [{ userId, subjects, again: subjects.filter((s) => once.has(key(userId, s))) }] : []
  })
}

/** Of these profiles, the ones the signed-in user may verify. */
export async function verifiable(ids: string[]): Promise<string[]> {
  const { data, error } = await supabase.rpc('profiles_i_verify', { ids })
  if (error) throw new Error(tError('loadPendingVerifications'))
  return data as string[]
}

export interface ZoneReason {
  /** The country of their pin decides; without one, that of their home. */
  byPin: boolean
  countryCode: string
}

/** Why each of these profiles falls to a zone verifier. Only a hint: empty when it cannot be read. */
export async function getZoneReasons(ids: string[]): Promise<Map<string, ZoneReason>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await supabase.rpc('profile_zone_reasons', { ids })
  if (error) return new Map()
  const rows = data as { user_id: string; by_pin: boolean; country_code: string | null }[]
  return new Map(rows.flatMap((r) => (r.country_code ? [[r.user_id, { byPin: r.by_pin, countryCode: r.country_code }]] : [])))
}

/** Full names by id (never emails). Whoever has no name gets an empty one. */
export async function getProfileNames(ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>()
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await supabase
      .from('profiles')
      .select('user_id, first_name, last_name')
      .in('user_id', ids.slice(i, i + ID_BATCH))
    if (error) throw new Error(tError('loadPendingVerifications'))
    for (const r of data as { user_id: string; first_name: string; last_name: string }[]) {
      names.set(r.user_id, `${r.first_name} ${r.last_name}`.trim())
    }
  }
  return names
}
