import { beforeEach, describe, expect, it, vi } from 'vitest'

const from = vi.hoisted(() => vi.fn())
vi.mock('./supabaseClient', () => ({ supabase: { from } }))

import { getProfileReview } from './profileReview'

/** A query that answers `data`, whatever the filters. */
function query(data: unknown) {
  const q = {
    select: () => q,
    eq: () => q,
    order: () => q,
    maybeSingle: () => q,
    then: (done: (r: unknown) => unknown) => Promise.resolve({ data, error: null }).then(done),
  }
  return q
}

const tables: Record<string, unknown> = {}
const skill = { id: 's1', name_es: 'Enseñar', name_en: 'Teaching' }

beforeEach(() => {
  from.mockReset().mockImplementation((name: string) => query(tables[name]))
  tables.profile_details = { testimony: 'Ahora' }
  tables.user_skills = [{ skills: skill }]
})

describe('getProfileReview', () => {
  it('compares pending content with the last verification', async () => {
    // Newest first, as the query orders them.
    tables.profile_verifications = [
      { subject: 'testimony', verified_at: '2026-11-12', invalidated_at: '2026-11-13', content: 'Antes' },
      { subject: 'testimony', verified_at: '2026-11-01', invalidated_at: '2026-11-02', content: 'Mucho antes' },
      { subject: 'spiritual_skills', verified_at: '2026-11-12', invalidated_at: null, content: [skill] },
    ]
    expect(await getProfileReview('u1')).toEqual({
      pending: { testimony: true, spiritual_skills: false },
      testimony: { verifiedAt: '2026-11-12', before: 'Antes', now: 'Ahora' },
    })
  })

  it('has nothing to compare on a first verification or without content', async () => {
    tables.user_skills = []
    tables.profile_verifications = [
      { subject: 'spiritual_skills', verified_at: '2026-11-12', invalidated_at: '2026-11-13', content: null },
    ]
    expect(await getProfileReview('u1')).toEqual({ pending: { testimony: true, spiritual_skills: false } })
  })

  it('says when the verified version was not kept', async () => {
    tables.profile_verifications = [
      { subject: 'spiritual_skills', verified_at: '2026-11-12', invalidated_at: '2026-11-13', content: null },
    ]
    expect((await getProfileReview('u1')).spiritualSkills).toEqual({
      verifiedAt: '2026-11-12',
      before: null,
      now: [{ id: 's1', nameEs: 'Enseñar', nameEn: 'Teaching' }],
    })
  })
})
