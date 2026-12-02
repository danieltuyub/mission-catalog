import { tError } from '../i18n'
import { SUBJECTS, type Subject } from './profileDetails'
import { supabase } from './supabaseClient'

export interface ReviewSkill {
  id: string
  nameEs: string
  nameEn: string
}

/** Content that was verified once and waits again. */
export interface Revision<T> {
  /** When the last verification was given. */
  verifiedAt: string
  /** What was verified then; null if it was not kept. */
  before: T | null
  now: T
}

export interface ProfileReview {
  /** Has content and no current verification. */
  pending: Record<Subject, boolean>
  /** Both only when pending and verified before. */
  testimony?: Revision<string>
  spiritualSkills?: Revision<ReviewSkill[]>
}

interface SkillRow {
  id: string
  name_es: string
  name_en: string
}

interface VerificationRow {
  subject: Subject
  verified_at: string
  invalidated_at: string | null
  content: unknown
}

const toSkill = (s: SkillRow): ReviewSkill => ({ id: s.id, nameEs: s.name_es, nameEn: s.name_en })

/** What a validator has to look at in a profile. */
export async function getProfileReview(userId: string): Promise<ProfileReview> {
  const [history, details, held] = await Promise.all([
    supabase
      .from('profile_verifications')
      .select('subject, verified_at, invalidated_at, content')
      .eq('user_id', userId)
      .order('verified_at', { ascending: false }),
    supabase.from('profile_details').select('testimony').eq('user_id', userId).maybeSingle(),
    supabase
      .from('user_skills')
      .select('skills!inner(id, name_es, name_en)')
      .eq('user_id', userId)
      .eq('skills.category', 'spiritual'),
  ])
  if (history.error || details.error || !details.data || held.error) throw new Error(tError('loadProfileDetails'))

  const rows = history.data as VerificationRow[]
  const testimony = (details.data as { testimony: string }).testimony
  const skills = (held.data as unknown as { skills: SkillRow }[]).map((r) => toSkill(r.skills))
  const hasContent: Record<Subject, boolean> = { testimony: testimony !== '', spiritual_skills: skills.length > 0 }
  const of = (subject: Subject) => rows.filter((r) => r.subject === subject)
  const pending = Object.fromEntries(
    SUBJECTS.map((s) => [s, hasContent[s] && !of(s).some((r) => r.invalidated_at === null)]),
  ) as Record<Subject, boolean>

  function revision<T>(subject: Subject, now: T, read: (content: unknown) => T): Revision<T> | undefined {
    const last = of(subject)[0]
    if (!pending[subject] || !last) return undefined
    return { verifiedAt: last.verified_at, before: last.content === null ? null : read(last.content), now }
  }

  return {
    pending,
    testimony: revision('testimony', testimony, (c) => c as string),
    spiritualSkills: revision('spiritual_skills', skills, (c) => (c as SkillRow[]).map(toSkill)),
  }
}
