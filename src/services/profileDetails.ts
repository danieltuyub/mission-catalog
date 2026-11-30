import { tError } from '../i18n'
import { supabase } from './supabaseClient'

export const MAX_TESTIMONY = 2000
export const MAX_HOME_DESCRIPTION = 500
export const MAX_BACKERS = 5

export const HOUSEHOLDS = ['person', 'family'] as const
export type Household = (typeof HOUSEHOLDS)[number]

export interface ProfileDetails {
  household: Household
  testimony: string
  homeCountry: string
  homeDescription: string
}

export const SKILL_CATEGORIES = ['manual', 'spiritual'] as const
export type SkillCategory = (typeof SKILL_CATEGORIES)[number]

export interface Skill {
  id: string
  category: SkillCategory
  nameEs: string
  nameEn: string
  active: boolean
}

export interface Training {
  id: string
  name: string
  active: boolean
}

/** A catalog and what the user holds of it. */
export interface Choices<T> {
  catalog: T[]
  selected: string[]
}

export const BACKER_KINDS = ['ministry', 'church', 'pastor', 'person', 'other'] as const
export type BackerKind = (typeof BACKER_KINDS)[number]

export interface BackerInput {
  kind: BackerKind
  name: string
  phone: string
  email: string
}

export interface Backer extends BackerInput {
  id: string
}

export const SUBJECTS = ['testimony', 'spiritual_skills'] as const
export type Subject = (typeof SUBJECTS)[number]
/** `outdated`: it was verified once, and that verification no longer holds. */
export type VerificationState = 'verified' | 'outdated' | 'none'

interface DetailsRow {
  household: Household
  testimony: string
  home_country: string
  home_description: string
}

interface SkillRow {
  id: string
  category: SkillCategory
  name_es: string
  name_en: string
  active: boolean
}

const loadError = () => new Error(tError('loadProfileDetails'))

/** Why a write was refused, in words for the user. */
function writeError(error: { code?: string; message: string } | null): Error {
  if (error?.code === '42501') return new Error(tError('profileDenied'))
  if (error?.message.includes('too_many_backers')) return new Error(tError('tooManyBackers'))
  if (error?.message.includes('invalid_skill') || error?.message.includes('invalid_training')) return new Error(tError('invalidChoice'))
  return new Error(tError('actionFailed'))
}

/** An update or delete that RLS hides touches no row and reports no error. */
function expectRow({ data, error }: { data: unknown[] | null; error: { code?: string; message: string } | null }) {
  if (error) throw writeError(error)
  if (!data || data.length === 0) throw new Error(tError('profileDenied'))
}

/** Whether the signed-in user may edit this profile. */
export async function canEditProfile(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('can_edit_profile', { target: userId })
  if (error) throw loadError()
  return data === true
}

// --- Details ----------------------------------------------------------------------------------

export async function getProfileDetails(userId: string): Promise<ProfileDetails> {
  const { data, error } = await supabase
    .from('profile_details')
    .select('household, testimony, home_country, home_description')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) throw loadError()
  const row = data as DetailsRow
  return { household: row.household, testimony: row.testimony, homeCountry: row.home_country, homeDescription: row.home_description }
}

/** Writes only the fields given. */
export async function updateProfileDetails(userId: string, changes: Partial<ProfileDetails>): Promise<void> {
  const row: Partial<DetailsRow> = {
    household: changes.household,
    testimony: changes.testimony,
    home_country: changes.homeCountry,
    home_description: changes.homeDescription,
  }
  if (Object.values(row).every((v) => v === undefined)) return
  expectRow(await supabase.from('profile_details').update(row).eq('user_id', userId).select('user_id'))
}

// --- Skills and trainings ---------------------------------------------------------------------

export async function getSkillChoices(userId: string): Promise<Choices<Skill>> {
  const [catalog, held] = await Promise.all([
    supabase.from('skills').select('id, category, name_es, name_en, active').order('position').order('name_es'),
    supabase.from('user_skills').select('skill_id').eq('user_id', userId),
  ])
  if (catalog.error || held.error) throw loadError()
  return {
    catalog: (catalog.data as SkillRow[]).map((s) => ({ id: s.id, category: s.category, nameEs: s.name_es, nameEn: s.name_en, active: s.active })),
    selected: (held.data as { skill_id: string }[]).map((r) => r.skill_id),
  }
}

/** Replaces the user's skills of one category. */
export async function setUserSkills(userId: string, category: SkillCategory, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_user_skills', { target: userId, category, ids })
  if (error) throw writeError(error)
}

export async function getTrainingChoices(userId: string): Promise<Choices<Training>> {
  const [catalog, held] = await Promise.all([
    supabase.from('trainings').select('id, name, active').order('position').order('name'),
    supabase.from('user_trainings').select('training_id').eq('user_id', userId),
  ])
  if (catalog.error || held.error) throw loadError()
  return {
    catalog: catalog.data as Training[],
    selected: (held.data as { training_id: string }[]).map((r) => r.training_id),
  }
}

export async function setUserTrainings(userId: string, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_user_trainings', { target: userId, ids })
  if (error) throw writeError(error)
}

// --- Backers ----------------------------------------------------------------------------------

const trimmed = (b: BackerInput): BackerInput => ({ kind: b.kind, name: b.name.trim(), phone: b.phone.trim(), email: b.email.trim() })

export async function listBackers(userId: string): Promise<Backer[]> {
  const { data, error } = await supabase
    .from('profile_backers')
    .select('id, kind, name, phone, email')
    .eq('user_id', userId)
    .order('created_at')
  if (error) throw loadError()
  return data as Backer[]
}

export async function addBacker(userId: string, backer: BackerInput): Promise<void> {
  const { error } = await supabase.from('profile_backers').insert({ user_id: userId, ...trimmed(backer) })
  if (error) throw writeError(error)
}

export async function updateBacker(id: string, backer: BackerInput): Promise<void> {
  expectRow(await supabase.from('profile_backers').update(trimmed(backer)).eq('id', id).select('id'))
}

export async function deleteBacker(id: string): Promise<void> {
  expectRow(await supabase.from('profile_backers').delete().eq('id', id).select('id'))
}

// --- Verifications (read only here) -----------------------------------------------------------

export async function getVerificationStates(userId: string): Promise<Record<Subject, VerificationState>> {
  const { data, error } = await supabase.from('profile_verifications').select('subject, invalidated_at').eq('user_id', userId)
  if (error) throw loadError()
  const rows = data as { subject: Subject; invalidated_at: string | null }[]
  const stateOf = (subject: Subject): VerificationState => {
    const history = rows.filter((r) => r.subject === subject)
    if (history.some((r) => r.invalidated_at === null)) return 'verified'
    return history.length > 0 ? 'outdated' : 'none'
  }
  return { testimony: stateOf('testimony'), spiritual_skills: stateOf('spiritual_skills') }
}
