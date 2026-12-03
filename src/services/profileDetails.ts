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

export interface SkillArea {
  id: string
  nameEs: string
  nameEn: string
  active: boolean
  position: number
}

export interface Skill {
  id: string
  category: SkillCategory
  nameEs: string
  nameEn: string
  active: boolean
  /** `manual` skills only. */
  area: SkillArea | null
}

export interface Training {
  id: string
  name: string
  active: boolean
}

/** Year each training was taken, by training id. One without a year is absent. */
export type TrainingYears = Record<string, number>

/** Where each training was taken, by training id. One without a place is absent. */
export type TrainingPlaces = Record<string, string>

export const MAX_TRAINING_PLACE = 100

export interface TrainingChoices extends Choices<Training> {
  years: TrainingYears
  places: TrainingPlaces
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

/** Who sends the person: at most one per profile. */
export interface SenderInput extends BackerInput {
  contactName: string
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
  area: { id: string; name_es: string; name_en: string; active: boolean; position: number } | null
}

const loadError = () => new Error(tError('loadProfileDetails'))

/** Why a write was refused, in words for the user. */
function writeError(error: { code?: string; message: string } | null): Error {
  if (error?.message.includes('outside_zone')) return new Error(tError('outsideZone'))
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

/** The whole skill catalog, inactive entries included, in catalog order. */
export async function listSkills(): Promise<Skill[]> {
  const { data, error } = await supabase
    .from('skills')
    .select('id, category, name_es, name_en, active, area:skill_areas(id, name_es, name_en, active, position)')
    .order('position').order('name_es')
  if (error) throw loadError()
  // Without generated types the client takes the embedded area for a list.
  return (data as unknown as SkillRow[]).map((s) => ({
    id: s.id,
    category: s.category,
    nameEs: s.name_es,
    nameEn: s.name_en,
    active: s.active,
    area: s.area && { id: s.area.id, nameEs: s.area.name_es, nameEn: s.area.name_en, active: s.area.active, position: s.area.position },
  }))
}

/** An inactive skill, or one of an inactive area, can be kept, never added. */
export const offeredSkills = (catalog: readonly Skill[], category: SkillCategory, kept: readonly string[]) =>
  catalog.filter((s) => s.category === category && ((s.active && s.area?.active !== false) || kept.includes(s.id)))

export async function getSkillChoices(userId: string): Promise<Choices<Skill>> {
  const [catalog, held] = await Promise.all([listSkills(), supabase.from('user_skills').select('skill_id').eq('user_id', userId)])
  if (held.error) throw loadError()
  return { catalog, selected: (held.data as { skill_id: string }[]).map((r) => r.skill_id) }
}

/** Replaces the user's skills of one category. */
export async function setUserSkills(userId: string, category: SkillCategory, ids: string[]): Promise<void> {
  const { error } = await supabase.rpc('set_user_skills', { target: userId, category, ids })
  if (error) throw writeError(error)
}

export async function getTrainingChoices(userId: string): Promise<TrainingChoices> {
  const [catalog, held] = await Promise.all([
    supabase.from('trainings').select('id, name, active').order('position').order('name'),
    supabase.from('user_trainings').select('training_id, year, place').eq('user_id', userId),
  ])
  if (catalog.error || held.error) throw loadError()
  const rows = held.data as { training_id: string; year: number | null; place: string | null }[]
  return {
    catalog: catalog.data as Training[],
    selected: rows.map((r) => r.training_id),
    years: Object.fromEntries(rows.flatMap((r) => (r.year === null ? [] : [[r.training_id, r.year]]))),
    places: Object.fromEntries(rows.flatMap((r) => (r.place ? [[r.training_id, r.place]] : []))),
  }
}

export async function setUserTrainings(userId: string, ids: string[], years: TrainingYears, places: TrainingPlaces): Promise<void> {
  const { error } = await supabase.rpc('set_user_trainings', { target: userId, ids, years, places })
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

// --- Sender -----------------------------------------------------------------------------------

const senderRow = ({ contactName, ...rest }: SenderInput) => ({ ...trimmed(rest), contact_name: contactName.trim() })

export async function getSender(userId: string): Promise<SenderInput | null> {
  const { data, error } = await supabase
    .from('profile_senders')
    .select('kind, name, contact_name, phone, email')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw loadError()
  if (!data) return null
  const { contact_name, ...rest } = data as BackerInput & { contact_name: string }
  return { ...rest, contactName: contact_name }
}

export async function addSender(userId: string, sender: SenderInput): Promise<void> {
  const { error } = await supabase.from('profile_senders').insert({ user_id: userId, ...senderRow(sender) })
  if (error) throw writeError(error)
}

export async function updateSender(userId: string, sender: SenderInput): Promise<void> {
  expectRow(await supabase.from('profile_senders').update(senderRow(sender)).eq('user_id', userId).select('user_id'))
}

export async function deleteSender(userId: string): Promise<void> {
  expectRow(await supabase.from('profile_senders').delete().eq('user_id', userId).select('user_id'))
}

// --- Verifications ----------------------------------------------------------------------------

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

/** When each verifiable content last changed, exactly as the database wrote it; null if never. */
export type ContentDates = Record<Subject, string | null>

export async function getContentDates(userId: string): Promise<ContentDates> {
  const { data, error } = await supabase
    .from('profile_details')
    .select('testimony_updated_at, spiritual_skills_updated_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) throw loadError()
  const row = data as { testimony_updated_at: string | null; spiritual_skills_updated_at: string | null }
  return { testimony: row.testimony_updated_at, spiritual_skills: row.spiritual_skills_updated_at }
}

/** The content is not the one the verifier read: nothing was written. */
export class ContentChangedError extends Error {}

/** Gives or removes a verification. `seen` is the content's date as the verifier read it. */
export async function verifyProfile(userId: string, subject: Subject, verified: boolean, seen: string | null): Promise<void> {
  const { error } = await supabase.rpc('verify_profile', { target: userId, subject, verified, seen_updated_at: seen })
  if (!error) return
  if (error.message.includes('content_changed')) throw new ContentChangedError(tError('verifyContentChanged'))
  if (error.message.includes('empty_content')) throw new Error(tError('verifyEmpty'))
  if (error.message.includes('own_profile')) throw new Error(tError('verifyOwn'))
  throw new Error(tError(error.code === '42501' ? 'verifyDenied' : 'actionFailed'))
}
